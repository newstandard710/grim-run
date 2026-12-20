'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','ashlands');
  h.url.searchParams.set('session','pin');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const boss=(phase,ms)=>h.untilBossPhase(page,phase,ms);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player;
      return {version:GRIM_CONFIG.version,enabled:c.furnacePin,b:c.guardian,hp:p.hp,damage:p.pinDamage||0,
        x:p.x,gold:s.goldCollected,souls:s.soulCount,lock:s.bullets.at(-1)?.campaignTarget};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#ashlands-hard').check();
      await tap('campaign-ashlands');
    };
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),before);
      await observe(page);
    };
    const slide=async dir=>{
      const touch=await ctx.newCDPSession(page);
      const pad=await page.locator('#arena-joystick').boundingBox();
      try{
        await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[h.stickPoint(pad,dir,1)]});
        await frames(15);
        await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      }finally{await touch.detach();}
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({ashlands:{cleared:true,bonus:3,bonusTotal:3}})));
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).waitFor();
      await shot('intro');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.locator('#mute-actions').evaluate(el=>el.click());
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await h.touchApproach(page);
      const start=await read(),health=hard?8:6,bank=(await h.wallet(page)).souls;
      assert.deepEqual([start.enabled,start.b.hp,start.hp,start.souls],[true,health,3,2]);
      console.log(viewport,start.version,'Arrival',start.gold,'Gold',start.souls,'Souls');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('cinder-hearth'));
      for(const power of (hard?[1,2,4,2]:[2,4])){
        await boss('stoke');
        const safe=await page.evaluate(()=>{
          const c=grimRun.scene.scenes[0].campaign,b=c.guardian;
          return c.encounter.world(b,b.hot===0?.7:.3);
        });
        await h.moveInArena(page,safe);
        await boss('carry',185);await tap('crossbow-btn');
        const before=await boss('open',100);
        assert(before.pinReady);
        const dir=(before.landing<.5?1:-1)*(power===2?-1:1);
        const goal=await page.evaluate(dir=>{
          const c=grimRun.scene.scenes[0].campaign,f=c.encounter,{left,right}=f.bounds(c.guardian);
          return Math.max(left+4,Math.min(right-4,f.art.body.x-dir*54));
        },dir);
        await h.moveInArena(page,goal);await shot('open'+power);
        if(power===4&&process.argv.includes('--timing'))await timing(page,dir);
        await observe(page);await slide(dir);
        const kicked=await read();
        assert.equal(kicked.b.phase,'skid');
        assert.equal(kicked.b.pinPower,power===1?4:power);
        await shot('kick'+power);
        if(power===2&&before.hp>2)await reload();
        if(power===1){
          await boss('skid',640);await tap('crossbow-btn');
          assert.equal((await read()).lock,undefined);
        }else{
          await boss('pin',160);await shot('pin'+power);
          assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].ui.lessonControl),'crossbow');
          await tap('crossbow-btn');
          assert.match((await read()).lock,/^furnace-pin-/);
          if(power===4)await reload();
        }
        const hit=await boss(before.hp<=power?'fall':'struck',85);
        assert.deepEqual([hit.hp,hit.playerHp,hit.pinned],[Math.max(0,before.hp-power),3,power!==1]);
        await shot('impact'+power);
        const audio=await page.evaluate(()=>cueAudit.starts.filter(a=>a.name.startsWith('pin-')&&a.peak>0).map(a=>a.name));
        if(hard)assert.deepEqual(audio,[]);
        else assert(audio.includes('pin-drive'));
        console.log('Keeper',before.hp,'→',hit.hp,'shot',before.landing,'direction',dir,'sounds',audio);
      }
      const end=await read();
      assert.deepEqual([end.hp,end.b.hp,end.damage,end.gold,end.souls],[3,0,health,start.gold,2]);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.getByText(hard?'ASHLANDS HARD CLEARED':'ASHLANDS CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Furnace Pin · '+health+' Keeper damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      await shot('receipt');
      await page.getByRole('button',{name:hard?'REPLAY ASHLANDS HARD':'REPLAY ASHLANDS'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const retry=await read();assert.deepEqual([retry.hp,retry.b,retry.damage,retry.enabled],[3,null,0,true]);
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','pins, reload, audio, clear, rewards and replay passed');
    }catch(e){console.error('Last frame',await read(),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Repeat the last kick from a real Campaign approach. Shoot on the first
// lit frame, after a reaction delay, and on the final frame of the ring.
async function timing(page,dir){
  const result=await page.evaluate(dir=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,base=s.worldSnapshot(),levels=s.powerManager.levels;
    const draw=s.drawScene,save=c.save,old={...levels},direction=dir>0?'right':'left';
    let count=0,late=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const slow of [0,1,2,3,4])for(const rapid of [0,3])
      for(const delay of [0,230,420,'last']){
        s.applyRewindSnapshot(base);
        levels.deathsDelay=slow;levels.rapidFire=rapid;
        const b=c.guardian,dt=1000/hz,step=()=>s.update(0,dt);
        const until=check=>{
          for(let i=0;i<6*hz&&!check();i++)step();
          if(!check())throw Error(JSON.stringify({hz,slow,rapid,delay,b}));
        };
        s.ui.pressHold(direction,'trial');s.startSlide();
        until(()=>b.phase==='skid');
        s.endSlide();s.ui.releaseHold(direction,'trial');
        until(()=>b.phase==='pin');
        if(delay==='last')until(()=>b.ms+dt*(s.player.slowMs>0?s.powerManager.slowEffect().multiplier:1)>=f.duration(b));
        else for(let i=0;i*dt<delay;i++)step();
        if(s.ui.lessonControl!=='crossbow'||!s.fireCrossbow())throw Error('No shot at '+b.ms);
        step();
        if(b.phase==='pinFlight')late++;
        until(()=>b.phase==='struck'||b.phase==='fall');
        if(!b.pinned||b.hp!==base.guardian.hp-4||s.player.hp!==3)throw Error(JSON.stringify(b));
        count++;
      }
    }finally{
      s.ui.releaseHold(direction,'trial');Object.assign(levels,old);
      s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {count,late};
  },dir);
  console.log('Pin timing',result);
  assert.equal(result.count,120);assert(result.late>0);
}
