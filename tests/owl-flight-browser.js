'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const baseline=process.argv.includes('--before-owl');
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
    const press=button=>hard?page.keyboard.press(button==='jump'?'ArrowUp':'KeyA'):tap(button+'-btn');
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {m:s.distance,hp:p.hp,gold:s.goldCollected,souls:s.soulCount,ground:p.grounded,
        height:s.terrain.anchorAt(p.x)-p.y,owl:p.owl,feathers:p.owlGold||0,cue:s.ui.trailWarning};
    });
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-owl-'+name+'.png'});
    };
    const reopen=async()=>{
      const before=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),before);
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),baseline?'0.93.0':'0.104.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      let count=0;
      for(const [perch,rings] of [[417,[426]],[1041,[1051,1066]],[1895,[1905,1920,1935]]]){
        await h.touchApproach(page,perch-16);
        if(await page.locator('#vendor-intro-skip').isVisible()){
          await tap('vendor-intro-skip');
          await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
          await h.touchApproach(page,perch-16);
        }
        if(!baseline&&process.argv.includes('--timing'))await timing(page,perch,rings);
        if(perch===417)await observe(page);
        await meters(perch-11);
        const start=await read();
        await shot('tether-'+perch);
        if(!baseline){
          assert.equal(start.cue,'Cut to ride the owl');
          assert(await page.locator('#attack-btn.lesson-ready').isVisible());
        }
        await press('attack');
        for(const [i,m] of rings.entries()){
          if(i%2===0){
            await meters(m-8);
            if(!baseline){
              assert.equal((await read()).cue,'Tap Jump to flap');
              assert(await page.locator('#jump-btn.lesson-ready').isVisible());
            }
            await shot('flap-'+m);await press('jump');
          }else if(!baseline)assert.equal((await read()).cue,'Glide low · wait');
          await meters(m-1);await shot('ring-'+m);
          if(!baseline&&!hard&&m===1051)await reopen();
          await meters(m+1);
          if(!baseline&&hard&&m===1920)await reopen();
          if(!baseline)count++;
          assert.equal((await read()).feathers,count);
        }
        await meters(rings.at(-1)+9);
        const exit=await read();
        console.log('Owl Flight',hard,perch,exit);
        assert(exit.hp===3&&exit.ground&&!exit.owl);
        if(!baseline&&perch===417){
          const heard=await page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&
            ['flock-rise','raven-hover','flock-clear'].includes(a.name)).map(a=>a.name));
          assert.deepEqual(heard,hard?[]:['flock-rise','raven-hover','flock-clear']);
        }
      }
      await h.touchApproach(page);
      const finish=await read();
      console.log('Forest clearing',finish);
      assert.deepEqual([finish.hp,finish.souls,finish.feathers],[3,2,baseline?0:6]);
      await h.checkArenaLayout(page);await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      if(!baseline)assert((await page.locator('#campaign-detail').innerText()).includes('Owl Flight · 6 Gold'));
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,406);
      await press('attack');await meters(427);
      const miss=await read();
      assert.equal(miss.feathers,0);
      if(!baseline)assert.equal(miss.owl?.hits,0);
      await h.touchApproach(page,455);
      assert.equal((await read()).hp,3);
      assert.deepEqual(errors,[]);
      console.log('Cleared and replayed',hard,receipt);
    }catch(e){console.error('Owl Flight',hard,errors,await read().catch(()=>null));await shot('error').catch(()=>{});throw e;}
    finally{await ctx.close();}
  }
};

// Try the leading and trailing edges of the real Cut cue, then replay
// the flight from an airborne snapshot with and without a wingbeat.
async function timing(page,perch,rings){
  const result=await page.evaluate(({perch,rings})=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,t=c.encounter.trail;
    const base=s.worldSnapshot(),draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play;
    const levels=s.powerManager.levels,original={...levels},pending=c.pendingFeedback.length;
    let flights=0,misses=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,1700])for(const reach of [0,3]){
        const tick=()=>s.update(0,1000/hz);
        const check=(ok,why)=>{if(!ok)throw Error(JSON.stringify({perch,hz,slow,reach,why,
          m:s.distance,hp:s.player.hp,owl:s.player.owl,cue:t.cue(),low:s.lowProfile}));};
        const go=m=>{
          for(let i=0;i<5*hz&&s.distance<m;i++)tick();
          check(s.distance>=m,'stopped');
        };
        levels.deathsDelay=slow?4:0;levels.soulCleave=reach;
        s.applyRewindSnapshot(base);
        s.player.slowMs=slow;
        const cuts=[];
        while(s.distance<perch&&s.state==='playing'){
          if(t.owl.cue()?.control==='attack')cuts.push(s.worldSnapshot());
          tick();
        }
        check(cuts.length>=hz*.14,'short cut cue');
        for(const cut of [cuts[0],cuts.at(-1)]){
          s.applyRewindSnapshot(cut);s.attack();
          go(rings[0]-9);
          check(s.player.owl&&t.owl.cue()?.control==='jump','no mount at '+cut.distance);
          const mounted=s.worldSnapshot(),state=JSON.stringify(mounted.player.owl);
          const initial=s.player.owlGold||0;
          for(const miss of [true,false]){
            s.applyRewindSnapshot(mounted);
            for(const [i,m] of rings.entries()){
              go(m-8);
              if((i%2===0)!==miss){s.jump();s.jumpEnd();}
              go(m+1);
              check(s.player.owl?.hits===(miss?0:i+1),'gate '+m);
              check(!t.dive.approach(),'false dive cue');
            }
            go(rings.at(-1)+9);
            check(!s.player.owl&&s.player.grounded&&s.player.hp===3,'landing');
            check((s.player.owlGold||0)===initial+(miss?0:rings.length),'feathers');
            check(JSON.stringify(mounted.player.owl)===state,'changed Rewind frame');
            if(miss)misses++;else flights++;
          }
        }
      }
    }finally{
      Object.assign(levels,original);
      s.applyRewindSnapshot(base);c.pendingFeedback.length=pending;
      GRIM_ACTION_AUDIO.play=play;s.drawScene=draw;c.save=save;s.drawScene();
    }
    return {flights,misses};
  },{perch,rings});
  console.log('Timing',perch,result);
  assert.deepEqual(result,{flights:32,misses:32});
}
