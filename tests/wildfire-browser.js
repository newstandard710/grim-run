'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-wildfire');
  h.url.searchParams.set('playtest','ashlands');
  h.url.searchParams.set('session','wildfire');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const press=key=>hard?page.keyboard.press(key==='attack'?'a':'f'):tap(key+'-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian,v=b||p;
      return {on:!!c.wildfire,hp:p.hp,phase:b?b.phase:p.ashPhase,ms:b?b.ms:p.ashMs,
        n:v.wildCount,hits:v.wildHits,lock:v.wildLock,burn:v.wildBurn,bolt:s.bullets[0]?.campaignTarget,
        boss:b?.hp,damage:p.wildDamage||0,earned:p.wildGold||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#ashlands-hard').check();
      await tap('campaign-ashlands');
    };
    const reload=async()=>{
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old,'Resume the same shot, links, blasts and rewards');
    };
    const fire=async(name,n)=>{
      const start=await read();
      assert.equal(start.n,n);
      await shot(name+'-loose');
      // Follow the visible preview, including on the reversed second throw.
      await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0];
        for(let i=0;i<150;i++){
          if(s.ui.lessonControl==='crossbow')return;
          s.update(0,1000/60);
        }
        throw Error('Missing full chain');
      });
      await frames(8);
      await readable(page,'trail-warning','Shoot · '+n+' of '+n+' linked');
      if(start.boss){
        const box=await page.locator('#trail-warning').boundingBox();
        assert(box.y>54,'Keep the fuses below the health pips');
      }
      await shot(name+'-linked');
      await press('crossbow');
      assert.match((await read()).bolt,/^wild-/);
      if(name==='first')await reload();
      await frames(15);
      const middle=await read();
      if(start.boss===2)assert.deepEqual([middle.phase,middle.boss],['fall',0]);
      else assert(middle.hits>0&&middle.hits<=2);
      await shot(name+'-blast');
      if(name==='last'||name==='keeper')await reload();
      await frames(36);
      const end=await read();
      assert.equal(end.hp,3);
      if(start.boss){
        const damage=Math.min(n,start.boss);
        assert.deepEqual([end.boss,end.damage,end.gold],[start.boss-damage,start.damage+damage,start.gold]);
      }else{
        assert.equal(end.earned,start.earned+n);
        assert(end.gold>=start.gold+n&&end.coins>=start.coins+n);
      }
      console.log(name,JSON.stringify(end));
    };
    const road=async(m,i,n,name)=>{
      await h.touchApproach(page,m);
      await h.untilRoadEmber(page,i,480);
      if(!before&&name==='first'&&process.argv.includes('--timing'))await timing(page,false);
      await h.untilRoadEmber(page,i,625);await frames(0);
      if(!before)await readable(page,'trail-warning','Cut the fuse');
      await shot(name+'-fuse');
      await press('attack');await frames(13);
      if(before){
        assert.equal((await read()).phase,'travel');
        await press('crossbow');await frames(23);
        assert.equal((await read()).phase,null);
      }else await fire(name,n);
    };
    const lowCut=async()=>{
      if(hard){
        await page.keyboard.down('ArrowDown');await frames(2);
        await press('attack');await frames(10);await page.keyboard.up('ArrowDown');
      }else{
        const touch=await ctx.newCDPSession(page);
        const down=await h.controlPoint(page,'slide'),cut=await h.controlPoint(page,'attack',2);
        const send=touchPoints=>touch.send('Input.dispatchTouchEvent',{type:touchPoints.length?'touchStart':'touchEnd',touchPoints});
        try{await send([down]);await frames(2);await send([down,cut]);await frames(10);await send([]);}
        finally{await touch.detach();}
      }
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.97.0':'0.108.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({ashlands:{cleared:true,bonus:3,bonusTotal:3}})));
      await open();await shot('intro');
      await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      assert.equal((await read()).on,!before);
      await road(52,1,2,'first');
      await road(hard?240:168,hard?3:2,3,'second');
      const last=hard?4312:4355;
      await h.touchApproach(page,last);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await road(last,await page.evaluate(()=>grimRun.scene.scenes[0].forestRoute.embers.length),4,'last');
      await h.touchApproach(page);
      const start=await read(),bank=(await h.wallet(page)).souls;
      console.log('Arrival',hard,JSON.stringify(start));
      assert.deepEqual([start.hp,start.boss,start.souls,start.earned],[3,hard?8:6,2,before?0:9]);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('cinder-hearth'));
      for(const name of ['keeper','return']){
        await h.untilBossPhase(page,'stoke');
        const goal=await page.evaluate(()=>{
          const c=grimRun.scene.scenes[0].campaign,b=c.guardian;
          return c.encounter.hearth(b,b.destination)+(b.destination===0?58:-58);
        });
        await h.moveInArena(page,goal,hard);
        await h.untilBossPhase(page,'latch',110);await frames(0);await shot(name+'-grate');
        if(name==='keeper'&&!before&&process.argv.includes('--timing'))await timing(page,true);
        if(name==='return')await observe(page);
        await lowCut();
        if(before){
          assert.equal((await read()).boss,start.boss-2);
          console.log('Original low cut',await read());break;
        }
        await fire(name,4);
      }
      if(before)continue;
      const end=await read();
      assert.deepEqual([end.boss,end.damage,end.souls],[0,start.boss,2]);
      assert.equal(await page.evaluate(()=>cueAudit.starts.some(v=>v.name==='coal-pop'&&v.peak>0)),!hard);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.getByText(hard?'ASHLANDS HARD CLEARED':'ASHLANDS CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Wildfire · 9 Gold · '+end.damage+' Keeper damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('clear');
      await page.getByRole('button',{name:/REPLAY ASHLANDS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,52);await h.untilRoadEmber(page,1,650);
      await press('attack');await frames(15);assert.equal((await read()).n,2);
      await frames(105);
      const miss=await read();
      assert.deepEqual([miss.earned,miss.damage,miss.hp,miss.phase],[0,0,3,null]);
      await h.touchApproach(page,hard?240:168);await h.untilRoadEmber(page,hard?3:2,625);
      await press('attack');await frames(12);await press('crossbow');await frames(34);
      assert.equal((await read()).earned,1);
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear, receipt, replay, expired fuse and early shot passed.');
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Run the real blade, slowdown, bolt and Rewind code on both sides of contact.
async function timing(page,boss){
  const report=await page.evaluate(boss=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),save=c.save,draw=s.drawScene;
    const levels=s.powerManager.levels,old={...levels},play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    const failures=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,1800])
      for(const when of (boss?[115,240,430]:[480,630,765,900]))for(const delay of [0,125,275]){
        s.applyRewindSnapshot(base);s.player.slowMs=slow;levels.deathsDelay=slow?4:0;
        const tick=()=>s.update(0,1000/hz);
        const ms=()=>boss?c.guardian.ms:s.player.ashMs;
        const v=()=>boss?c.guardian:s.player;
        const wait=fn=>{for(let i=0;i<5*hz;i++){if(fn())return true;tick();}return false;};
        const fail=stage=>failures.push({stage,hz,slow,when,delay,ms:ms()});
        trials++;
        wait(()=>ms()>=when);
        if(boss)s.startSlide();
        s.attack();
        if(!wait(()=>v().wildCount)){fail('contact');s.endSlide();continue;}
        if(boss)s.endSlide();
        if(!wait(()=>s.ui.lessonControl==='crossbow')){fail('chain');continue;}
        for(let i=0;i<Math.round(delay*hz/1000);i++)tick();
        s.fireCrossbow();
        if(!wait(()=>v().wildHits===1)){fail('first hit');continue;}
        const snap=s.worldSnapshot();
        for(let i=0;i<Math.ceil(.25*hz);i++)tick();
        s.applyRewindSnapshot(snap);
        wait(()=>!v().wildCount);
        if(s.player.hp!==3||(boss?c.guardian.hp!==base.guardian.hp-4||s.player.wildDamage!==4:
          s.player.wildGold!==2||s.goldCollected!==base.goldCollected+2))fail('payout');
      }
    }finally{
      Object.assign(levels,old);s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;
      c.pendingFeedback.length=pending;GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return {boss,trials,failed:failures.length,examples:failures.slice(0,8)};
  },boss);
  console.log('Timing',JSON.stringify(report));
  assert.equal(report.failed,0);
}
