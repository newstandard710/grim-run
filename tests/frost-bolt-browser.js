'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','ashlands');
  h.url.searchParams.set('session','frost');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {version:GRIM_CONFIG.version,on:c.frostBolt,hp:p.hp,m:s.distance,boss:b?.hp,
        phase:b?b.phase:p.ashPhase,ms:b?b.ms:p.ashMs,pass:(b||p).icePass,lock:s.bullets.at(-1)?.campaignTarget,
        coins:s.coinCount,gold:s.goldCollected,earned:p.iceGold||0,damage:p.iceDamage||0,souls:s.soulCount};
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
      await h.resume(page);await frames(0);await observe(page);
      assert.deepEqual(await read(),before);
    };
    const freeze=async name=>{
      const touch=await ctx.newCDPSession(page);
      const slide=await h.controlPoint(page,'slide'),shoot=await h.controlPoint(page,'crossbow',2);
      const press=touchPoints=>touch.send('Input.dispatchTouchEvent',{type:touchPoints.length?'touchStart':'touchEnd',touchPoints});
      try{
        await press([slide]);await frames(2);await shot(name+'-aim');
        await press([slide,shoot]);await press([]);
        assert.match((await read()).lock,/^ice-/);
      }finally{await touch.detach();}
    };
    // Follow the actual caption. No fixed jump times or arena coordinates
    // are needed to read the return, even after changing the viewport.
    const leap=async(name,again=false)=>{
      await page.evaluate(again=>{
        const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter;
        const draw=s.drawScene;
        s.drawScene=()=>{};
        try{
          for(let i=0;i<220;i++){
            s.update(0,1000/60);f.render();
            const label=c.guardian?f.art.caption:f.label;
            if(label?.visible&&label.text===(again?'JUMP AGAIN':'JUMP THE ICE'))return;
          }
        }finally{s.drawScene=draw;s.drawScene();}
        throw Error('Jump cue missing at '+s.distance);
      },again);
      await shot(name+'-jump');await frames(10);
      await h.holdControl(page,'jump',26);await shot(name+'-pass');
    };
    const audio=()=>page.evaluate(()=>[...new Set(cueAudit.starts.filter(a=>a.name?.startsWith('ice-')&&a.peak>0).map(a=>a.name))].sort());
    const road=async(name,index,count)=>{
      await h.untilRoadEmber(page,index,270);
      const before=await read();
      assert(before.on&&before.hp===3);
      if(process.argv.includes('--timing'))await timing(page,count);
      await freeze(name);
      if(index===1)await reload();
      await leap(name);
      if(count===2){
        if(name==='last')await reload();
        await leap(name+'-return',true);
      }
      const end=await read();
      // On seed 33 the first hop at 240 m also collects a trail coin.
      const total=count+Number(hard&&index===3);
      assert.deepEqual([end.earned-before.earned,end.gold-before.gold,end.coins-before.coins,end.hp],
        [count,total,total,3]);
      await frames(45);
      assert.equal((await read()).earned,end.earned);
      console.log(name,end.version,end.m,end.earned);
    };
    try{
      await h.boot(page);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({ashlands:{cleared:true,bonus:3,bonusTotal:3}})));
      await open();
      await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      await h.touchApproach(page,52);await road('first',1,1);
      await h.touchApproach(page,hard?240:168);await road('second',hard?3:2,2);
      assert.deepEqual(await audio(),hard?[]:['ice-double','ice-freeze','ice-skip']);
      const last=hard?4312:4355;
      await h.touchApproach(page,last);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,last);
      await road('last',await page.evaluate(()=>grimRun.scene.scenes[0].forestRoute.embers.length),2);
      await h.touchApproach(page);
      const start=await read();
      assert.deepEqual([start.hp,start.boss,start.phase,start.earned,start.souls],[3,hard?8:6,'arrival',5,2]);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('cinder-hearth'));
      for(let i=0;i<(hard?3:2);i++){
        await h.untilBossPhase(page,'stoke');
        const goal=await page.evaluate(i=>{
          const c=grimRun.scene.scenes[0].campaign;
          return c.encounter.world(c.guardian,i%2 ? .69 : .31);
        },i);
        await h.moveInArena(page,goal);
        const before=await h.untilBossPhase(page,'carry',160);
        await freeze('boss'+i);await leap('boss'+i);
        if(i===0)await reload();
        await leap('boss'+i+'-return',true);
        assert.equal((await read()).phase,'ricochet');
        if(i===1)await reload();
        const hit=await h.untilBossPhase(page,before.hp<=3?'fall':'struck',85);
        await shot('boss'+i+'-hit');
        assert.deepEqual([hit.hp,hit.playerHp],[Math.max(0,before.hp-3),3]);
        if(!i)assert.deepEqual(await audio(),hard?[]:['ice-break','ice-double']);
      }
      const end=await read(),bank=(await h.wallet(page)).souls;
      assert.deepEqual([end.hp,end.boss,end.damage,end.gold],[3,0,hard?8:6,start.gold]);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.getByText(hard?'ASHLANDS HARD CLEARED':'ASHLANDS CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Frost Bolt · 5 Gold · '+end.damage+' Keeper damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      await shot('receipt');
      await page.getByRole('button',{name:hard?'REPLAY ASHLANDS HARD':'REPLAY ASHLANDS'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,56);await freeze('miss');await frames(80);
      const retry=await read();assert.deepEqual([retry.hp,retry.phase,retry.damage,retry.earned],[3,null,0,0]);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear, receipt, replay and missed jump passed',end);
    }catch(e){console.error('Last frame',await read(),errors);throw e;}
    finally{await ctx.close();}
  }
};

// Restore the same warning for every trial. Use the real slide, bolt, gravity,
// terrain and slowdown clocks. Vary reaction time after the arrows appear.
async function timing(page,count){
  const report=await page.evaluate(async count=>{
    const {track,jumpReady}=await import(new URL('assets/campaign/frost-bolt.js',document.baseURI));
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),draw=s.drawScene,save=c.save;
    const levels=s.powerManager.levels,old={...levels},load=s.runLoadout;
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const rank of [0,1,2,3])for(const slow of [0,1,2,3,4])
      for(const delay of [0,150,320])for(const late of [false,true]){
        s.applyRewindSnapshot(base);
        const p=s.player,dt=1000/hz;
        levels.deathsDelay=slow;
        s.runLoadout={...load,levels:{...load.levels,deathsLeap:rank}};
        const until=test=>{
          for(let i=0;i<5*hz;i++){
            if(test())return;
            s.update(0,dt);
          }
          throw Error(JSON.stringify({hz,rank,slow,delay,late,phase:p.ashPhase,ms:p.ashMs,pass:p.icePass}));
        };
        if(late)until(()=>p.ashMs>=800-dt);
        s.startSlide();s.fireCrossbow();s.endSlide();
        until(()=>p.ashPhase==='skate');
        for(let i=0;i<count;i++){
          until(()=>p.grounded&&jumpReady(s,track(c.encounter,null).eta));
          const when=s.elapsed+delay/1000;
          until(()=>s.elapsed>=when);s.jump();
          until(()=>p.icePass===i+1);s.jumpEnd();
        }
        until(()=>p.grounded&&!p.ashPhase);
        if(p.hp!==3||p.iceGold!==(base.player.iceGold||0)+count)throw Error('Bad landing or reward');
        trials++;
      }
    }finally{
      Object.assign(levels,old);s.runLoadout=load;s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return trials;
  },count);
  assert.equal(report,360);console.log(report,'jump trials passed');
}
