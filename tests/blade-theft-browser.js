'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  if(process.argv.includes('--theft-rewind'))return interruptedRewind(browser,h);
  const before=process.argv.includes('--before-theft');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage(),rematch=false;
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    const fire=()=>hard?page.keyboard.press('f'):tap('crossbow-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian,g=b||p.gate;
      return {enabled:!!c.bladeTheft,hp:p.hp,m:s.distance,boss:b?.hp,phase:g?.phase,ms:g?.ms,
        carries:!!p.stolenSaw,flight:p.sawFlight,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,
        paid:p.theftGold||0,hits:p.theftHits||0};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');
    };
    async function reload(){
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old,'Suspended blade and payment state');
    }
    async function warn(m,ms){
      await h.touchApproach(page,m);
      await page.evaluate(ms=>{
        const s=grimRun.scene.scenes[0];
        for(let i=0;i<160;i++){
          const g=s.player.gate;
          if(g?.phase==='warning'&&g.ms>=ms)return;
          s.update(0,1000/60);
        }
        throw Error('Warning missing at '+s.distance);
      },ms);
    }
    async function take(m){
      await warn(m,740);
      if(!before){
        await readable(page,'trail-warning','Cut now to steal');
        if(m===155){
          if(process.argv.includes('--timing'))await timing(page);
          await observe(page);
        }
      }
      await shot('cut-'+m);
      await cut();await frames(12);
      const state=await read();
      assert.equal(state.carries,!before);
      if(before)return;
      assert.equal(state.phase,'disarm');
      if(m===155)assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='bell-snap'&&a.peak>0)),!hard);
      await shot('take-'+m);await frames(45);
      if(m===2390)await reload();
      assert((await read()).carries);
    }
    async function launch(name,kind,gain){
      const start=await read();
      await shot(name);
      await fire();await frames(3);
      const mid=await read();
      assert.equal(mid.flight?.kind,kind);
      assert.deepEqual([mid.carries,mid.gold,mid.boss],[false,start.gold,start.boss]);
      if(!rematch&&name==='gate'){
        for(const size of [{width:viewport.height,height:viewport.width},viewport]){
          await page.setViewportSize(size);
          await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
          await frames(0);assert.deepEqual(await read(),mid);await shot('rotation'+size.width);
        }
      }
      if(!rematch&&(name==='branch'||name==='last'))await reload();
      await fire();await frames(3);await shot(name+'-flight');await frames(18);
      const end=await read();
      assert.equal(end.flight,undefined);
      assert.deepEqual([end.hp,end.gold,end.coins,end.paid],[3,start.gold+gain,start.coins+gain,start.paid+gain]);
      if(kind==='keeper')assert.deepEqual([end.boss,end.hits],[start.boss-1,start.hits+1]);
      console.log(name,JSON.stringify(end));
    }
    async function keeper(){
      await h.untilBossPhase(page,'approach',2400);
      if(rematch){
        await fire();await h.untilBossPhase(page,'windGate',370);
        await cut();await frames(16);
      }
      await launch('first-lock','keeper',0);
      // The middle court still needs a duel. Turn the shield into its post.
      await h.untilBossPhase(page,'brace',230);await cut();await frames(16);
      assert.equal((await read()).phase,'bind');
      await h.holdControl(page,'right','lever');await h.holdControl(page,'left',8);
      await h.untilBossPhase(page,'approach',2400);
      await fire();await h.untilBossPhase(page,'windGate',460);
      await readable(page,'trail-warning','Cut now to steal');
      if(!rematch&&process.argv.includes('--timing'))await timing(page);
      await shot('boss-cut');await cut();await frames(21);
      await readable(page,'trail-warning','Shoot to break the seal');
      await launch('last','keeper',0);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.129.0':'0.140.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        lava:{cleared:true},...(hard?{finalRealm:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();const skip=page.getByRole('button',{name:'SKIP',exact:true});
      await skip.waitFor();await shot('lesson');await skip.tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await take(155);assert.equal((await read()).enabled,!before);
      await h.touchApproach(page,249);
      if(!before){
        await readable(page,'trail-warning','Shoot branch · +1 Gold');
        await launch('branch','branch',1);
      }
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await take(2390);await warn(4250,480);
      if(!before)await launch('gate','gate',2);
      await take(6230);await h.touchApproach(page);
      const start=await read(),bank=(await h.wallet(page)).souls;
      console.log('Arrival',hard,JSON.stringify(start));
      assert.deepEqual([start.paid,start.boss,start.hp,start.carries],[before?0:3,3,3,!before]);
      if(before)continue;
      await keeper();
      const end=await read();
      assert.deepEqual([end.hits,end.hp,end.boss,end.gold],[2,3,0,start.gold]);
      await frames(95);await tap('forest-story-skip');await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),/Blade Theft · 3 Gold · 2 seals/);
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('receipt');
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert.deepEqual([replay.m,replay.paid,replay.hits,replay.carries],[0,0,0,false]);
      await warn(155,0);await cut();await frames(14);
      assert.equal((await read()).carries,false,'Swing too early');
      await h.touchApproach(page,180);assert.equal((await read()).hp,3);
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
  if(!before)await interruptedRewind(browser,h);
};

// Start from a real lit hub. Vary frame timing and upgrades, then restore a
// snapshot taken during the catch or return and check for duplicate payments.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),boss=!!c.guardian;
    const save=c.save,draw=s.drawScene,play=GRIM_ACTION_AUDIO.play,feedback=c.pendingFeedback.length;
    const levels=s.powerManager.levels,old={...levels},failures=[];
    let trials=0;
    try{
      c.save=()=>true;s.drawScene=()=>{};GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const cleave of [0,3])
      for(const waitMs of [0,100,200]){
        s.applyRewindSnapshot(base);
        levels.deathsDelay=slow;levels.soulCleave=cleave;
        if(slow)s.player.slowMs=1300;
        const tick=()=>s.update(0,1000/hz);
        const until=fn=>{for(let i=0;i<hz*6;i++){if(fn())return;tick();}throw Error('Timeout');};
        trials++;
        try{
          for(let i=0;i<Math.round(waitMs*hz/1000);i++)tick();
          draw.call(s);s.attack();until(()=>s.player.stolenSaw);
          if(boss){s.fireCrossbow();tick();if(!s.player.sawFlight)throw Error('Missing return');}
          const mid=s.worldSnapshot();
          for(const restore of [false,true]){
            if(restore)s.applyRewindSnapshot(mid);
            until(()=>boss?!s.player.sawFlight:s.player.gate?.phase==='passage');
            if(s.player.hp!==3||s.goldCollected!==base.goldCollected||
               (boss?c.guardian.hp!==0||s.player.theftHits!==2:!s.player.stolenSaw))throw Error('Settlement');
          }
        }catch(e){failures.push({hz,slow,cleave,waitMs,error:e.message});}
      }
    }finally{
      Object.assign(levels,old);s.applyRewindSnapshot(base);
      c.save=save;s.drawScene=draw;GRIM_ACTION_AUDIO.play=play;c.pendingFeedback.length=feedback;s.drawScene();
    }
    return {boss,trials,failed:failures.length,examples:failures.slice(0,3)};
  });
  console.log('Timing',result);assert.equal(result.failed,0);
}

// Cross a paid impact backwards, interrupt playback and resume on a rotated phone.
async function interruptedRewind(browser,h){
  const search=h.url.search;
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,
    ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
  ctx.setDefaultTimeout(90000);
  const errors=[];
  ctx.on('weberror',e=>errors.push(e.error().message));
  try{
    h.url.searchParams.set('playtest','finalRealm');
    h.url.searchParams.set('session','theft-rewind');
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const open=async()=>{await h.boot(page);await h.openChapters(page);await tap('campaign-final');};
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {mode:s.state,m:s.distance,carried:!!p.stolenSaw,gold:s.goldCollected,hp:p.hp,earned:p.theftGold||0,
        cooldown:s.rewindCooldownMs,playback:s.rewindPlayback?.elapsedMs};
    });
    await open();
    await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
    await h.touchApproach(page,155);await frames(106);await tap('attack-btn');await frames(45);
    await h.touchApproach(page,249);await tap('crossbow-btn');await frames(288);
    const paid=await read();
    assert.equal(paid.earned,1);
    await tap('rewind-btn');await frames(14);
    const cut=await read();
    assert.equal(cut.mode,'rewinding');assert(cut.playback>0);
    await page.close();
    page=await ctx.newPage();await page.setViewportSize({width:390,height:844});
    await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.equal((await read()).playback,cut.playback);
    await h.resume(page);
    for(let i=0;i<120&&(await read()).mode==='rewinding';i++)await frames(1);
    const restored=await read();
    assert.equal(restored.mode,'playing');assert(restored.cooldown>0);
    assert.deepEqual([restored.carried,restored.earned],[true,0]);
    await h.touchApproach(page,249);await tap('crossbow-btn');await frames(34);
    const impact=await read();
    assert.deepEqual([impact.earned,impact.gold,impact.hp,impact.carried],[1,paid.gold,3,false]);
    assert.deepEqual(errors,[]);
    console.log('Interrupted Rewind',restored.m,'Gold',paid.gold,restored.gold,impact.gold);
  }finally{h.url.search=search;await ctx.close();}
}
