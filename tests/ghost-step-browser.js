'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-ghost');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage(),rematch=false;
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const press=key=>hard?page.keyboard.press(key==='jump'?'Space':'a'):tap(key+'-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian,g=b||p.gate;
      return {on:!!c.ghostStep,hp:p.hp,m:s.distance,boss:b?.hp,phase:g?.phase,ms:g?.ms,x:p.x,run:p.ghost,
        earned:p.ghostGold||0,hits:p.ghostHits||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount};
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
      assert.deepEqual(await read(),old,'Restore blade position and pending blink without payment');
    };
    async function gate(m){
      await h.touchApproach(page,m);
      const sweeps=await page.evaluate(()=>grimRun.scene.scenes[0].player.gate.sweeps);
      for(let i=0;i<sweeps;i++){
        const high=await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0],g=()=>s.player.gate;
          for(let j=0;j<200;j++){
            if(g().phase==='warning'&&g().ms>=1030)return g().high;
            s.update(0,1000/60);
          }
          throw Error('No gate sweep');
        });
        await h.holdControl(page,high?'slide':'jump',25);await frames(20);
      }
      await frames(11);
      assert.equal((await read()).phase,'seal');
    }
    async function cast(){
      if(hard){
        await page.keyboard.down('ArrowDown');await frames(3);
        await page.keyboard.press('a');await frames(12);await page.keyboard.up('ArrowDown');
        return;
      }
      const touch=await ctx.newCDPSession(page);
      const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
      try{
        const down=await h.controlPoint(page,'slide');
        await send('touchStart',down);await frames(3);
        await send('touchStart',down,await h.controlPoint(page,'attack',2));await frames(12);
      }finally{await send('touchEnd');await touch.detach();}
    }
    async function play(name,n,when,gain=n){
      const start=await read();
      await shot(name+'-offer');
      if(!rematch&&process.argv.includes('--timing')&&(name==='last'||name==='last-lock'))await timing(page);
      await cast();
      if(before){
        assert.equal((await read()).phase,'seal');
        await tap('crossbow-btn');await frames(15);return;
      }
      const entry=await read();
      assert.equal(entry.run?.n,n,JSON.stringify(entry));
      if(name==='first')await observe(page);
      const fly=age=>page.evaluate(age=>{
        const s=grimRun.scene.scenes[0];
        for(let j=0;j<300;j++){
          if(s.player.ghost.age>=age)return;
          s.update(0,1000/60);
        }
        throw Error('Blade stalled');
      },age);
      if(name==='last'){
        await fly(1580);
        const old=await read();
        assert.equal(old.run.lit,-1);
        for(const size of [{width:viewport.height,height:viewport.width},viewport]){
          await page.setViewportSize(size);
          await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
          await frames(0);assert.deepEqual(await read(),old);await shot('rotate'+size.width);
        }
      }
      if(!rematch&&name==='second'){await fly(1090);await reload();}
      await fly(when);
      const at=await read();
      assert.equal(Math.max(0,at.run.lit),gain);
      await shot(name+'-line');
      await press('attack');await frames(6);
      const dash=await read();
      assert.equal(dash.run?.gain,gain);
      assert.equal(dash.x>start.x,gain>0);
      assert.deepEqual([dash.earned,dash.gold,dash.boss],[start.earned,start.gold,start.boss]);
      await shot(name+'-dash');
      if(!rematch&&(name==='last-lock'||name==='last'))await reload();
      await press('attack');await frames(30);
      const end=await read();
      assert.equal(end.hp,3);assert.equal(end.run,undefined);
      if(start.boss)assert.deepEqual([end.boss,end.hits,end.gold],[start.boss-1,start.hits+1,start.gold]);
      else assert.deepEqual([end.earned,end.coins,end.gold],[start.earned+gain,start.coins+gain,start.gold+gain]);
      if(name==='first')assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='seal-break'&&a.peak>0)),!hard);
      console.log(name,JSON.stringify(end));
    }
    async function keeper(){
      await h.untilBossPhase(page,'approach',2400);
      await play('first-lock',2,1820);
      // Shield Turn is still available in the free-movement court.
      await h.untilBossPhase(page,'brace',230);
      await tap('attack-btn');await frames(16);
      assert.equal((await read()).phase,'bind');
      await h.holdControl(page,'right','lever');await h.holdControl(page,'left',8);
      await h.untilBossPhase(page,'approach',2400);
      await play('last-lock',3,1750);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.121.0':'0.127.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Supply only the unlocks. Enter the chapter through the player buttons.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        lava:{cleared:true},...(hard?{finalRealm:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();const skip=page.getByRole('button',{name:'SKIP',exact:true});
      await skip.waitFor();await shot('lesson');await skip.tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await gate(155);assert.equal((await read()).on,!before);await play('first',1,1280);
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await gate(2150);await play('second',2,1900);
      await gate(4510);await play('last',3,2220);
      await h.touchApproach(page);
      const arrival=await read(),bank=(await h.wallet(page)).souls;
      console.log('Arrival',hard,JSON.stringify(arrival));
      assert.deepEqual([arrival.earned,arrival.boss,arrival.hp],[before?0:6,3,3]);
      if(before)continue;
      await keeper();
      const end=await read();
      assert.deepEqual([end.hits,end.hp,end.boss,end.gold],[2,3,0,arrival.gold]);
      await frames(95);await tap('forest-story-skip');await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),/Ghost Step · 6 Gold · 2 seals/);
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('receipt');
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert.deepEqual([replay.m,replay.earned,replay.hits],[0,0,0]);
      await gate(155);await play('miss',1,580,0);await h.touchApproach(page,180);
      const after=await read();assert.deepEqual([after.hp,after.earned],[3,0]);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-finalRealm-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.distance>=180);
        rematch=true;await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=finalRealm]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.gatehouse);
          await keeper();await frames(95);
          await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
      }
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard clear, replay, recovery and both rematches':'Normal clear, replay and recovery');
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Exercise the real input path from the third road seal and last boss lock.
// Rewind into the dash and let the same strike settle again.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),boss=!!c.guardian;
    const save=c.save,draw=s.drawScene,play=GRIM_ACTION_AUDIO.play,feedback=c.pendingFeedback.length;
    const levels=s.powerManager.levels,old={...levels},failures=[];
    let trials=0;
    try{
      c.save=()=>true;s.drawScene=()=>{};GRIM_ACTION_AUDIO.play=()=>{};
      const cases=boss?[[600,0],[960,0],[1610,3],[1980,3],[2230,0],[null,0]]:
        [[600,0],[935,1],[1620,0],[2220,3],[2680,2],[null,0]];
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const cleave of [0,3])
      for(const [age,gain] of cases){
        s.applyRewindSnapshot(base);
        levels.deathsDelay=slow;levels.soulCleave=cleave;
        const tick=()=>s.update(0,1000/hz),active=()=>s.player.ghost;
        const wait=fn=>{for(let i=0;i<hz*7;i++){if(fn())return;tick();}throw Error('Timeout');};
        trials++;
        try{
          draw.call(s);s.startSlide();tick();s.attack();wait(active);s.endSlide();
          if(slow)s.player.slowMs=1300;
          if(age){
            wait(()=>active().age>=age);
            s.attack();
          }else wait(()=>active().at!=null);
          if(active().gain!==gain)throw Error('Wrong targets');
          s.attack();s.jump();s.startSlide();tick();
          const snap=s.worldSnapshot(),gold=boss?0:gain;
          for(let run=0;run<2;run++){
            if(run)s.applyRewindSnapshot(snap);
            wait(()=>!active());
            const p=s.player;
            if(p.hp!==base.player.hp||!p.grounded||Math.abs(p.y-s.terrain.anchorAt(p.x))>1||
               Math.abs(p.x-base.player.x-(gain?snap.player.ghost.dx:0))>.01||
               s.goldCollected!==base.goldCollected+gold||s.coinCount!==base.coinCount+gold||
               (boss&&c.guardian.hp!==base.guardian.hp-Number(gain>0))||
               (!gain&&!c.encounter.target()))throw Error('Settlement');
          }
        }catch(e){failures.push({hz,slow,cleave,age,reason:e.message,state:active()});}
      }
    }finally{
      Object.assign(levels,old);s.applyRewindSnapshot(base);
      c.save=save;s.drawScene=draw;GRIM_ACTION_AUDIO.play=play;c.pendingFeedback.length=feedback;s.drawScene();
    }
    return {boss,trials,failed:failures.length,examples:failures.slice(0,3)};
  });
  console.log('Timing',JSON.stringify(result));assert.equal(result.failed,0);
}
