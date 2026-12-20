'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const errors=[];
    ctx.on('page',tab=>tab.on('pageerror',e=>errors.push(e.message)));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-moss-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {version:GRIM_CONFIG.version,enabled:s.campaign.mossRun,hp:p.hp,gold:s.goldCollected,souls:s.soulCount,
        x:p.x,y:p.y,m:s.distance,count:p.mossRuns||0,arc:p.mossArc,ground:p.grounded,ledge:p.onSoulPlatform,
        cue:s.ui.trailWarning,option:s.ui.trailResult,hit:s.lastDamage};
    });
    const sound=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name==='moss-run').length);
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await page.close();
      page=await ctx.newPage();await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),before);
      await observe(page);
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());

      for(const m of hard?[70,1375,2318]:[70,368,977,1375,1830,2318]){
        await h.touchApproach(page,m-16);
        if(await page.locator('#vendor-intro-skip').isVisible()){
          await tap('vendor-intro-skip');
          await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
          await h.touchApproach(page,m-16);
        }
        const approach=await read();
        assert(approach.enabled&&approach.hp===3&&approach.ground,JSON.stringify(approach));
        if(process.argv.includes('--timing'))await timing(page,m);
        await observe(page);
        await h.advance(page,'meters',m-9);
        const cue=await read();
        assert.equal(m===70?cue.option:cue.cue,m===70?'Or tap for Moss Run':'Tap Jump for Moss Run');
        assert(await page.locator('#jump-btn').evaluate(el=>el.classList.contains('lesson-ready')));
        if(m===70)await shot('choice');
        if(m===70)await tap('jump-btn');
        else await h.holdControl(page,'jump',4);
        await frames(6);
        const rising=await read();
        assert(rising.arc&&!rising.ground&&rising.count===approach.count);
        if(m===70&&!hard)await reload();
        await h.advance(page,'meters',m+2);
        const top=await read();
        console.log('Moss contact',m,top);
        assert.equal(top.ledge,'moss');
        assert.equal(top.count,approach.count+1);
        assert.equal(await sound(),hard?0:1);
        if(m===70){
          await shot('run');
          if(hard)await reload();
        }
        await frames(2);
        assert((await read()).x-top.x>15,'faster than two ordinary strides');
        if(m===1375){
          await tap('jump-btn');await frames(2);
          assert(!(await read()).ground,'jump off the rock');
          await shot('exit');
        }
        // Leave the full swing window for the knots at 1,003 and 1,855 m.
        await h.advance(page,'meters',m+([977,1830].includes(m)?16:23));
        const after=await read();
        assert.deepEqual([after.hp,after.count,after.arc,after.ground],[3,top.count,undefined,true]);
        if(m===70)assert.equal(after.souls,1);
      }
      await h.touchApproach(page);
      const finish=await read();
      assert.deepEqual([finish.hp,finish.souls,finish.count],[3,2,hard?3:6]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      assert((await page.locator('#campaign-detail').innerText()).includes('Moss Runs '+finish.count));
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).count,0);
      assert.deepEqual(errors,[]);
      console.log('Clear and replay',finish,receipt);
    }catch(e){console.error('Last frame',await read().catch(()=>null),errors);await shot('error').catch(()=>{});throw e;}
    finally{await ctx.close();}
  }
};

// Reuse the real approach frame. Keep the opening Soul and recording for
// the uninterrupted run, and exercise the first and last lit takeoffs.
async function timing(page,m){
  const report=await page.evaluate(m=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),draw=s.drawScene,save=c.save;
    const powers=s.powerManager.levels,delay=powers.deathsDelay,rank=s.runLoadout.levels.deathsLeap;
    const book=structuredClone(c.recording),errors=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,90,120])for(const leap of [0,3])for(const slow of [0,250,1550])
        for(const end of [false,true])for(const hold of [0,60,115]){
          s.applyRewindSnapshot(base);
          const dt=1000/hz,p=s.player,initial=p.mossRuns||0;
          p.openingGateX=-1;
          s.runLoadout.levels.deathsLeap=leap;
          powers.deathsDelay=slow?4:0;p.slowMs=slow;
          const run=c.encounter.trail.moss,tick=()=>s.update(0,dt);
          for(let i=0;i<2*hz&&!run.target();i++)tick();
          if(end&&run.target()){
            while(run.target()&&run.time(run.target().x-p.x-22)>.191+dt/1000)tick();
          }
          const lead=m*12+s.startX-p.x;
          if(!run.target()){errors.push({hz,slow,end,lead,missing:true});continue;}
          s.jump();
          for(let i=0;i<Math.floor(hold/dt);i++)tick();
          s.jumpEnd();
          let landed=false;
          for(let i=0;i<2*hz&&s.distance<m+9;i++){
            tick();
            if(p.onSoulPlatform==='moss')landed=true;
          }
          if(!landed||p.hp!==3||p.mossRuns!==initial+1||p.mossArc!=null)
            errors.push({hz,slow,leap,hold,end,lead,landed,hp:p.hp,arc:p.mossArc,count:p.mossRuns});
          trials++;
        }
    }finally{
      powers.deathsDelay=delay;s.runLoadout.levels.deathsLeap=rank;
      s.applyRewindSnapshot(base);c.recording=book;c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {trials,failed:errors.length,errors:errors.slice(0,6)};
  },m);
  console.log('Moss timing',m,JSON.stringify(report));
  assert.equal(report.failed,0);
}
