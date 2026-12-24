'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

// Follow the visible swaps on seed 33. Do not read the answer from the game.
module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-keys');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian,g=b||p.gate;
      return {on:!!c.keyShuffle,hp:p.hp,m:s.distance,boss:b?.hp,phase:g?.phase,ms:g?.ms,keyPairs:g?.keyPairs,
        pick:g?.pick,earned:p.keyGold||0,hits:p.keyHits||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');
    };
    const reload=async()=>{
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old,'Same key, permutation, deadline and reward');
    };
    async function cut(which){
      if(hard){
        const key=which==='high'?'Space':which==='low'?'ArrowDown':null;
        if(key){await page.keyboard.down(key);await frames(which==='high'?10:5);}
        await page.keyboard.press('a');await frames(13);
        if(key)await page.keyboard.up(key);
      }else if(which==='middle'){await tap('attack-btn');await frames(13);}
      else{
        const touch=await ctx.newCDPSession(page);
        const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
        try{
          const move=await h.controlPoint(page,which==='low'?'slide':'jump');
          await send('touchStart',move);await frames(which==='high'?10:5);
          await send('touchStart',move,await h.controlPoint(page,'attack',2));await frames(13);
        }finally{await send('touchEnd');await touch.detach();}
      }
    }
    async function play(name,n,answer){
      const start=await read();
      await shot(name+'-start');
      await cut('middle');const first=await read();
      assert.equal(first.phase,'shuffle',JSON.stringify(first));assert.equal(first.keyPairs.length,n);
      await shot(name+'-reveal');
      await frames(50);await shot(name+'-swap');
      if(name==='first')await reload();
      if(name==='second'){
        for(const size of [{width:viewport.height,height:viewport.width},viewport]){
          const old=await read();
          await page.setViewportSize(size);
          await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
          await frames(0);assert.deepEqual(await read(),old);
        }
      }
      await frames(Math.ceil(n*(hard?530:670)*.06));
      const ready=await read();assert.equal(ready.phase,'chooseKey',JSON.stringify(ready));
      await shot(name+'-choose');
      if(name==='last'||name==='duel')await reload();
      if(name==='first')await observe(page);
      await cut(answer);const contact=await read();
      assert.equal(contact.phase,name==='miss'?'lostKey':'unlockKey',JSON.stringify(contact));
      assert.deepEqual([contact.earned,contact.hits],[start.earned,start.hits]);
      if(name==='finish')await reload();
      await frames(11);await shot(name+'-strike');
      await frames(20);const end=await read();
      if(name==='miss'){
        assert.equal(end.phase,'recover');await frames(45);
        assert.equal((await read()).phase,'warning');return;
      }
      if(name==='first')assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='seal-break'&&a.peak>0)),!hard);
      assert.equal(end.hp,3);
      if(start.boss)assert.deepEqual([end.boss,end.hits,end.gold],[start.boss-1,start.hits+1,start.gold]);
      else assert.deepEqual([end.earned,end.coins,end.gold],[start.earned+n,start.coins+n,start.gold+n]);
      await shot(name+'-open');
      console.log(name,answer,JSON.stringify(end));
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.99.0':'0.110.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Only supply the prior wins needed to make these Campaign buttons available.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        lava:{cleared:true},...(hard?{finalRealm:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();const skip=page.getByRole('button',{name:'SKIP',exact:true});
      await skip.waitFor();await shot('lesson');await skip.tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,155);assert.equal((await read()).on,!before);
      if(!before){
        if(process.argv.includes('--timing'))await timing(page,false);
        await play('first',1,'low');
      }
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      if(!before){
        await h.touchApproach(page,2150);await play('second',2,'high');
        await h.touchApproach(page,4510);await play('last',3,'middle');
      }
      await h.touchApproach(page);
      const arrival=await read();console.log('Arrival',hard,JSON.stringify(arrival));
      assert.deepEqual([arrival.earned,arrival.boss,arrival.hp],[before?0:6,3,3]);
      if(before)continue;
      await h.breachGate(page,1,hard);await tap('attack-btn');await h.untilBossPhase(page,'struck');
      await h.untilBossPhase(page,'doors',230);
      if(process.argv.includes('--timing'))await timing(page,true);
      await play('duel',3,'middle');
      await h.breachGate(page,3,hard);await h.untilBossPhase(page,'doors',230);
      await play('finish',4,'low');
      const end=await read(),bank=(await h.wallet(page)).souls;
      assert.deepEqual([end.hits,end.hp,end.boss,end.gold],[2,3,0,arrival.gold]);
      await frames(95);await tap('forest-story-skip');await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),/Key Shuffle · 6 Gold · 2 seals/);
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('receipt');
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert.deepEqual([replay.m,replay.earned,replay.hits],[0,0,0]);
      await h.touchApproach(page,155);await play('miss',1,'middle');await h.touchApproach(page,180);
      const after=await read();assert.deepEqual([after.hp,after.earned],[3,0]);
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear, replay and recovery');
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Branch from a real arrival. Exercise the swing on the last lit frame,
// then roll back across contact and settlement without duplicating credit.
async function timing(page,boss){
  const report=await page.evaluate(boss=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,souls=s.soulCount,base=s.worldSnapshot(),save=c.save,draw=s.drawScene;
    const kit=s.runLoadout.levels,levels=s.powerManager.levels,prior={...kit},old={...levels};
    const pending=c.pendingFeedback.length,play=GRIM_ACTION_AUDIO.play,failures=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const jump of [0,1,2,3])
      for(const lane of [0,1,2])for(const late of [false,true]){
        s.applyRewindSnapshot(base);
        kit.deathsLeap=jump;levels.deathsDelay=slow;levels.soulCleave=slow?3:0;
        const dt=1000/hz,tick=()=>s.update(0,dt),gate=()=>c.guardian||s.player.gate;
        const wait=fn=>{for(let i=0;i<hz*6;i++){if(fn())return;tick();}throw Error('Missed phase');};
        const steps=ms=>{for(let i=0;i<Math.round(ms/dt);i++)tick();};
        trials++;
        try{
          draw.call(s);s.attack();wait(()=>gate().phase==='shuffle');
          // Force each ending at the same scale and with the same live weapon.
          gate().keyPairs=['0','00','1'][lane];
          wait(()=>gate().phase==='chooseKey');
          const delay=lane===0?160:lane===2?70:0;
          if(late)wait(()=>gate().ms+Math.round(delay/dt)*dt+dt>=(c.hard?1750:2250)-.00001);
          if(lane===0)s.jump();
          if(lane===2)s.startSlide();
          steps(delay);draw.call(s);s.attack();steps(220);
          if(lane===0)s.jumpEnd();
          if(lane===2)s.endSlide();
          if(gate().phase!=='unlockKey')throw Error('Cut missed');
          const snap=s.worldSnapshot();
          for(let run=0;run<2;run++){
            if(run)s.applyRewindSnapshot(snap);
            wait(()=>!gate().keyPairs);
            const n=lane===1?2:1;
            if(s.player.hp!==base.player.hp||s.soulCount!==souls||
              (boss?c.guardian.hp!==base.guardian.hp-1||s.player.keyHits!==1:
                s.player.keyGold!==n||s.goldCollected!==base.goldCollected+n||s.coinCount!==base.coinCount+n))
              throw Error('Wrong payout');
          }
        }catch(e){failures.push({hz,slow,jump,lane,late,reason:e.message,phase:gate()?.phase,ms:gate()?.ms});}
      }
    }finally{
      Object.assign(levels,old);Object.assign(kit,prior);s.applyRewindSnapshot(base);
      s.drawScene=draw;c.save=save;c.pendingFeedback.length=pending;GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return {boss,trials,failed:failures.length,examples:failures.slice(0,6)};
  },boss);
  console.log('Timing',JSON.stringify(report));assert.equal(report.failed,0);
}
