'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-spike');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('page',tab=>tab.on('pageerror',e=>errors.push(e.message)));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const meters=m=>h.advance(page,'meters',m);
    const cut=()=>hard?page.keyboard.press('KeyA'):tap('attack-btn');
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {m:s.distance,hp:p.hp,gold:s.goldCollected,souls:s.soulCount,ground:p.grounded,
        height:s.terrain.anchorAt(p.x)-p.y,a:p.spike,burst:p.shellBurst,earned:p.shellGold||0,cue:s.ui.trailWarning};
    });
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const reopen=async()=>{
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      const current=await read();
      assert(Math.abs(old.height-current.height)<1e-6);
      assert.deepEqual({...current,height:old.height},old);
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.117.0':'0.130.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      let earned=0;
      for(const [m,n] of [[30,1],[1255,2],[1717,3]]){
        await h.touchApproach(page,m-14);
        if(await page.locator('#vendor-intro-skip').isVisible()){
          await tap('vendor-intro-skip');
          await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
          await h.touchApproach(page,m-14);
        }
        if(!before&&process.argv.includes('--timing'))await timing(page,m,n);
        if(m===30)await observe(page);
        await meters(m);
        const start=await read();
        await shot('approach-'+m);
        if(!before){
          assert.equal(start.cue,'Cut to launch the beetle');
          assert(await page.locator('#attack-btn.lesson-ready').isVisible());
        }
        await cut();await frames(56);
        await shot('aim-'+m);
        if(!before)assert.equal((await read()).cue,'Cut now · Spike ×'+n);
        if(!before&&n===2)await reopen();
        if(!before&&n===3){
          const turn=hard?{width:640,height:320}:{width:390,height:844};
          await page.setViewportSize(turn);
          await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,turn.width);
          await frames(0);await shot('turn');
          if(hard)assert(await page.locator('#trail-warning').evaluate(e=>e.getBoundingClientRect().top>innerHeight*.78));
        }
        await cut();await frames(12);
        if(!before&&n===3){
          assert((await read()).a.fall!=null);
          await reopen();
        }
        await frames(9);
        await shot('impact-'+m);
        if(!before)earned+=n;
        const result=await read();
        assert(result.ground&&result.hp===3&&!result.a);
        assert.equal(result.earned,earned);
        if(!before){
          assert.equal(result.gold,start.gold+n);
          if(n===1){
            const heard=await page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&
              ['anvil-lift','dive-drop','anvil-smash'].includes(a.name)).map(a=>a.name));
            assert.deepEqual(heard,hard?[]:['anvil-lift','dive-drop','anvil-smash']);
          }
          if(n===3){
            await page.setViewportSize(viewport);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,viewport.width);
            await frames(1);
          }
        }
      }
      await h.touchApproach(page);
      const finish=await read();
      console.log('Forest clearing',hard,finish);
      assert.deepEqual([finish.hp,finish.souls,finish.earned],[3,2,earned]);
      await h.checkArenaLayout(page);await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      if(!before)assert((await page.locator('#campaign-detail').innerText()).includes('Shell Spike · 6 Gold'));
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await meters(30);await cut();await meters(53);
      const miss=await read();
      assert(miss.ground&&!miss.a&&!miss.earned);
      await h.touchApproach(page,100);
      assert.equal((await read()).hp,3);
      assert.deepEqual(errors,[]);
      console.log('Cleared and replayed',hard,receipt);
    }catch(e){console.error('Shell Spike',hard,errors,await read().catch(()=>null));await shot('error').catch(()=>{});throw e;}
    finally{await ctx.close();}
  }
};

// Exercise both ends of the on-screen launch and spike cues. Each alternate
// strike starts from a real frame, with the same blade rig and terrain sweep.
async function timing(page,m,n){
  const report=await page.evaluate(({m,n})=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,spike=c.encounter.trail.spike;
    const base=s.worldSnapshot(),draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play;
    const levels=s.powerManager.levels,original={...levels},pending=c.pendingFeedback.length;
    let hits=0,misses=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,2000])for(const reach of [0,3]){
        const tick=()=>s.update(0,1000/hz);
        const check=(ok,why)=>{if(!ok)throw Error(JSON.stringify({m,hz,slow,reach,why,
          distance:s.distance,hp:s.player.hp,a:s.player.spike,cue:spike.cue(),ground:s.player.grounded}));};
        levels.deathsDelay=slow?4:0;levels.soulCleave=reach;
        s.applyRewindSnapshot(base);s.player.slowMs=slow;
        const launches=[];
        for(let i=0;i<4*hz&&s.distance<m+6;i++){
          if(spike.cue()?.control==='attack')launches.push(s.worldSnapshot());
          tick();
        }
        check(launches.length>=hz*.32,'short launch');
        for(const launch of [launches[0],launches.at(-1)]){
          s.applyRewindSnapshot(launch);s.attack();
          const aims=[],full=[];
          for(let i=0;i<2*hz;i++){
            tick();
            if(spike.cue()?.control!=='attack'||!s.player.spike)continue;
            const frame=s.worldSnapshot();
            aims.push(frame);
            if(spike.cue().text.endsWith('×'+n))full.push(frame);
          }
          check(full.length>=hz*.27,'missing full group');
          check(s.player.grounded&&!s.player.spike&&s.goldCollected===launch.goldCollected,'miss');
          misses++;
          for(const frame of [aims[0],full[0],full.at(-1),aims.at(-1)]){
            const frozen=JSON.stringify(frame.player.spike);
            s.applyRewindSnapshot(frame);
            const wanted=full.includes(frame)?n:1;
            s.attack();s.attack();
            for(let i=0;i<.58*hz;i++)tick();
            check(s.player.grounded&&!s.player.spike&&s.player.hp===3,'landing');
            check(s.goldCollected===frame.goldCollected+wanted,'payout '+wanted);
            check(JSON.stringify(frame.player.spike)===frozen,'changed Rewind frame');
            hits++;
          }
        }
      }
    }finally{
      Object.assign(levels,original);
      s.applyRewindSnapshot(base);c.pendingFeedback.length=pending;
      GRIM_ACTION_AUDIO.play=play;s.drawScene=draw;c.save=save;s.drawScene();
    }
    return {hits,misses};
  },{m,n});
  console.log('Timing',m,report);
  assert.deepEqual(report,{hits:128,misses:32});
}
