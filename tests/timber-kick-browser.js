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
    const tap=id=>page.locator('#'+id).tap();
    const frames=n=>h.advance(page,'frames',n),meters=m=>h.advance(page,'meters',m);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-timber-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {enabled:s.campaign.timberKick,m:s.distance,hp:p.hp,souls:s.soulCount,gold:s.goldCollected,
        log:p.timber,bonus:p.timberGold,vines:p.vineCatches,moths:p.rescues,
        cue:document.querySelector('#trail-warning').textContent};
    });
    const audio=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('timber-')).map(a=>a.name));
    const reopen=async()=>{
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
    const wait=async control=>{
      await page.evaluate(control=>{
        const s=grimRun.scene.scenes[0],draw=s.drawScene;
        try{
          s.drawScene=()=>{};
          for(let i=0;i<100;i++){
            if(s.ui.lessonControl===control)return;
            s.update(0,1000/60);
          }
          throw Error('No '+control+' prompt at '+s.distance);
        }finally{s.drawScene=draw;s.drawScene();}
      },control);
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
      await observe(page);
      await h.touchApproach(page,211);
      assert.equal((await read()).log.m,212);
      assert.equal((await read()).enabled,true);
      await shot('roll');
      if(process.argv.includes('--timing'))await timing(page);
      await meters(221);await shot('first');
      const start=await read();
      assert.equal(start.cue,'Tap Slide to kick the log');
      assert(await page.locator('#slide-btn.lesson-ready').isVisible());
      await tap('slide-btn');await frames(5);await shot('kick');
      assert.equal((await read()).log.aim,1);
      assert.deepEqual(await audio(),hard?[]:['timber-roll','timber-kick']);
      if(!hard)await reopen();
      await meters(229);await shot('break');await meters(232);
      const first=await read();
      assert.deepEqual([first.hp,first.gold,first.bonus,first.souls],[3,start.gold+1,1,2]);
      assert.deepEqual(await audio(),hard?[]:['timber-crack']);
      console.log('First tree',hard,first);
      await wait('jump');await frames(5);await h.holdControl(page,'jump',14);
      await wait('attack');await frames(4);await tap('attack-btn');await frames(13);
      assert.equal((await read()).vines,1);
      await h.touchApproach(page,639);
      await wait('jump');await frames(9);await h.holdControl(page,'jump',25);
      await meters(680);
      const moth=await read();
      assert.equal(moth.moths,1);assert.equal(moth.log.m,635);
      if(process.argv.includes('--timing'))await timing(page);
      await meters(688);await shot('low');
      assert.equal((await read()).cue,'Slide low or wait for 2 Gold');
      if(hard)await reopen();
      if(!hard){
        await meters(695);await shot('bounce');
        assert.equal((await read()).cue,'Watch the bounce');
        await meters(700);await shot('high');
        assert.equal((await read()).cue,'Slide · Kick high for 2 Gold');
      }
      const points=hard?1:2;
      await tap('slide-btn');await frames(6);await shot('flight');
      assert.equal((await read()).log.aim,points);
      await tap('slide-btn');await meters(711);
      const second=await read();
      assert.deepEqual([second.hp,second.gold,second.bonus,second.souls],[3,moth.gold+points,1+points,2]);
      assert.deepEqual(await audio(),hard?[]:['timber-crack','timber-roll','timber-kick','timber-wing']);
      console.log('Second tree',hard,second);
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.runForest(page);await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert((await page.locator('#campaign-detail').innerText()).includes('Timber Kick · '+(points+1)+' Gold'));
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      console.log('Clear',hard,receipt);
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,213);
      await h.holdControl(page,'slide',()=>meters(228));
      await meters(233);
      const miss=await read();
      assert.deepEqual([miss.hp,miss.log,miss.bonus,miss.souls,miss.gold],[3,undefined,undefined,2,start.gold]);
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Timber Kick',viewport,errors,await read().catch(()=>null));throw e;}
    finally{await ctx.close();}
  }
};

// Replay every lit frame from the actual approach, including a slide
// which starts Death's Delay and a tap while the road is already slowed.
async function timing(page){
  const report=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,k=c.encounter.trail.timber,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,levels=s.powerManager.levels,rank=levels.deathsDelay;
    const play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    const windows=[],errors=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const speed of ['normal','on press','active']){
        const dt=1000/hz,step=()=>s.update(0,dt);
        levels.deathsDelay=speed==='normal'?0:4;
        s.applyRewindSnapshot(base);
        if(speed==='active')s.player.slowMs=2500;
        const taps=[],counts=[0,0];
        for(let i=0;i<4*hz&&s.player.timber;i++){
          const aim=k.aim(s.player.timber);
          if(aim){
            taps.push({snap:s.worldSnapshot(),aim});counts[aim-1]++;
          }
          step();
        }
        windows.push(...counts.slice(0,base.player.timber.pair?2:1).map(n=>n*dt));
        for(const {snap,aim} of taps){
          s.applyRewindSnapshot(snap);
          const p=s.player;
          s.startSlide();s.endSlide();
          for(let i=0;i<hz&&!p.timber?.hit;i++)step();
          step();trials++;
          if(snap.player.timber.kick!=null||p.timber?.aim!==aim||p.hp!==snap.player.hp||
             p.timberGold!==(snap.player.timberGold||0)+aim||s.goldCollected!==snap.goldCollected+aim||
             p.slideReleaseBufferMs>0)
            errors.push({hz,speed,aim,m:snap.distance,gold:s.goldCollected-snap.goldCollected});
        }
      }
    }finally{
      if(rank==null)delete levels.deathsDelay;else levels.deathsDelay=rank;
      s.applyRewindSnapshot(base);c.pendingFeedback.length=pending;
      GRIM_ACTION_AUDIO.play=play;c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {at:base.distance,trials,min:Math.round(Math.min(...windows)),failed:errors.length,errors:errors.slice(0,4)};
  });
  console.log('Timber timing',JSON.stringify(report));
  assert(report.min>=300);assert.equal(report.failed,0);
}
