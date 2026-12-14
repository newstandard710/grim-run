'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

// Use the same clock, save system, controls and chapter menu as the Campaign pilot.
module.exports=async function thornTrail(browser,h){
  const tap=(p,id)=>p.locator('#'+id).tap();
  const errors=[];
  for(const normal of [false,true]){
    const viewport=normal?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,reducedMotion:normal?'reduce':'no-preference'});
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await p.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const until=async text=>p.evaluate(text=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<350&&s.state==='playing';i++){
          if(s.ui.trailWarning?.includes(text))return;
          s.update(0,1000/60);
        }
        throw Error('Missing '+text+' at '+s.distance+' with '+s.ui.trailWarning);
      }finally{s.drawScene=draw;s.drawScene();}
    },text);
    const frames=n=>h.advance(p,'frames',n);
    const at=m=>h.advance(p,'meters',m);
    const state=()=>p.evaluate(()=>{
      const s=grimRun.scene.scenes[0],a=s.player.thorn;
      return {action:a?.action,follow:a?.burr,hp:s.player.hp,focus:s.player.focusMs||0,gold:s.goldCollected,
        jump:s.player.jumpHeld,m:s.distance,wallet:s.totalSouls,cue:s.ui.trailWarning};
    });
    try{
      h.url.searchParams.set('tempo',normal?'normal':'auto');
      await h.boot(p);await h.openChapters(p);await tap(p,'campaign-primary');
      await tap(p,'forest-story-skip');
      await p.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await h.saved(p)).routeVersion,4);
      if(normal)await p.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(p);
      await h.touchApproach(p,90);
      await until('Cut now or hold Slide');await shot('ready');
      await frames(8);
      const before=await state();
      await tap(p,'attack-btn');await frames(13);await shot('split');
      const cut=await state();
      console.log('First cut',viewport,before,cut);
      assert.equal(cut.action,'cut');
      assert.equal(cut.focus>0,!normal);
      assert.equal(cut.wallet,1);
      if(!normal){
        await tap(p,'pause-btn');const save=await h.saved(p);
        await h.boot(p);await h.restoreForest(p);
        const restored=await h.saved(p);
        assert.equal(restored.id,save.id);
        assert.deepEqual(restored.world.player.thorn,save.world.player.thorn);
        assert.equal(restored.world.player.focusMs,save.world.player.focusMs);
        assert.deepEqual(restored.world.coins,save.world.coins);
        await h.resume(p);await observe(p);
      }
      await frames(9);await shot('choice');
      await h.holdControl(p,'jump',34);await shot('gold');
      await at(127);
      const earned=await state();
      assert.equal(earned.gold-before.gold,2,JSON.stringify(earned));
      assert.equal(earned.hp,3);
      await h.touchApproach(p,264);
      await until('Cut now or hold Slide');
      await frames(10);await shot('pair');
      if(normal){
        await h.holdControl(p,'slide',36);
        await until('Hold Jump now');
        await frames(7);await shot('roll');
        await h.holdControl(p,'jump',33);
        await at(324);
        const safe=await state();
        assert.deepEqual([safe.action,safe.follow,safe.hp],['evade','clear',3]);
      }else{
        const low=await state();
        await tap(p,'attack-btn');await frames(19);await shot('return');
        await frames(48);await shot('crushed');
        const pair=await state();
        assert.deepEqual([pair.action,pair.follow,pair.hp,pair.gold-low.gold],['cut','broken',3,1]);
      }
      const audio=await p.evaluate(()=>cueAudit.starts.filter(c=>c.name.startsWith('thorn-')));
      if(normal)assert.deepEqual(audio,[]);
      else for(const name of ['thorn-wind','thorn-split','thorn-crush'])
        assert(audio.some(c=>c.name===name&&c.peak>0&&c.duration>.12),JSON.stringify(audio));
      await h.runForest(p);
      await tap(p,'vendor-intro-skip');
      await p.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.runForest(p);
      const arrival=await h.saved(p);
      console.log('Forest arrival',viewport,arrival.world.distance,arrival.world.elapsed,arrival.world.player.hp,arrival.run.soulCount);
      assert.equal(arrival.world.player.hp,3);
      assert.equal(arrival.run.soulCount,2);
      assert.equal(arrival.world.guardian.phase,'arrival');
      await h.untilBossPhase(p,'bound');
      await p.evaluate(()=>{
        const s=grimRun.scene.scenes[0],f=s.campaign.encounter;
        for(let i=0;i<100;i++){
          if(f.chargeGuide(s.campaign.guardian))return;
          s.update(0,1000/60);
        }
        throw Error('No counter offered');
      });
      await shot('charge');
      await frames(9); // Include a 150 ms reaction delay.
      await tap(p,'attack-btn');await frames(16);
      const hit=await h.saved(p);
      await shot('stagger');
      assert.deepEqual([hit.world.guardian.countered,hit.world.guardian.hp,hit.world.player.hp],[true,5,3]);
      assert.equal(hit.world.player.focusMs>0,!normal);
      await h.defeatGuardian(p);
      await frames(90);await tap(p,'forest-story-skip');
      const receipt=await h.soulResult(p);
      assert.equal(receipt.Wallet,'5');
      assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked),true);
      const recap=await p.locator('#campaign-detail').innerText();
      assert.match(recap,/Charges broken 1/);
      assert.match(recap,normal?/Snares cut 9 · Dodged 1/:/Snares cut 10 · Dodged 0/);
      await shot('recap');
      await p.getByRole('button',{name:'REPLAY FOREST'}).tap();
      await p.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await h.saved(p);
      assert.notEqual(replay.id,arrival.id);
      assert.equal(replay.world.player.snareCuts,undefined);
      assert.equal(replay.world.player.chargesBroken,undefined);
      // Press a second time near the end of recovery. Exactly one new swing
      // should start, followed by an ordinary jump on the landing frame.
      await tap(p,'attack-btn');await frames(20);await tap(p,'attack-btn');await frames(8);
      assert.equal((await h.saved(p)).world.swingSequence,2);
      await h.holdControl(p,'jump',41);
      await h.holdControl(p,'jump',9);
      const landed=(await h.saved(p)).world.player;
      assert(landed.velocityY<0&&!landed.grounded,'Late Jump press carried into takeoff');
      assert.deepEqual(errors,[]);
      console.log('Touch, split reward, moving pair and charge counter passed',viewport);
    }finally{await ctx.close();}
  }
};
