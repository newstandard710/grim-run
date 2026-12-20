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
    const meters=m=>h.advance(page,'meters',m);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-split-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {enabled:s.campaign.trunkSplit,m:s.distance,hp:p.hp,souls:s.soulCount,slide:p.sliding,
        count:p.trunkSplits||0,split:p.split,log:p.timber?.m,bonus:p.timberGold,moths:p.rescues,
        cue:s.ui.trailWarning,result:p.trailResult,hit:s.lastDamage};
    });
    const audio=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('trunk-')).map(a=>a.name));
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
      await h.touchApproach(page,182);
      if(process.argv.includes('--timing'))await timing(page);
      await observe(page);
      await meters(208);await tap('attack-btn');await frames(12);
      const caught=await read();
      console.log('Caught',hard,caught);
      assert(caught.enabled&&caught.split?.total===650&&caught.hp===3);
      assert.equal(caught.cue,'Tap Slide to split the trunk');
      assert(await page.locator('#slide-btn.lesson-ready').isVisible());
      assert.deepEqual(await audio(),hard?[]:['trunk-catch']);
      await shot('caught');
      if(!hard)await reopen();
      await tap('attack-btn');await tap('jump-btn');await frames(9);
      const held=await read();
      assert.equal(held.m,caught.m);
      assert(held.split.left<caught.split.left);
      await tap('slide-btn');await frames(5);
      const cut=await read();
      assert(cut.slide&&!cut.split&&cut.count===1&&cut.log===212&&cut.result==='Trunk Split');
      assert.deepEqual(await audio(),hard?[]:['trunk-rip']);
      await shot('pull');
      await meters(221);await tap('slide-btn');await meters(233);
      const first=await read();
      assert.deepEqual([first.hp,first.souls,first.bonus,first.count],[3,2,1,1]);
      console.log('Soul and Timber Kick',hard,first);
      await h.touchApproach(page,610);await meters(631.8);
      await page.keyboard.press('a');await frames(13);
      const second=await read();
      assert.equal(second.split?.total,480);
      await shot('second');
      if(hard)await reopen();
      await page.keyboard.press('ArrowDown');await frames(6);
      assert.equal((await read()).count,2);
      await meters(652);await h.holdControl(page,'jump',25);
      await meters(680);
      const flight=await read();
      console.log('Moth',hard,flight);
      assert.deepEqual([flight.hp,flight.log,flight.moths],[3,635,1]);
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.runForest(page);
      assert.equal((await read()).hp,3);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      assert.match(await page.locator('#campaign-detail').innerText(),/Trunk Splits 2/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).count,0);
      assert.deepEqual(errors,[]);
      console.log('Clear and replay',hard,receipt);
    }catch(e){console.error('Last frame',await read().catch(()=>null),errors);await shot('error').catch(()=>{});throw e;}
    finally{await ctx.close();}
  }
};

// Replay from a real approach, allowing the regular blade to win before the
// body collider. Stop before the permanent Soul to keep each run independent.
async function timing(page){
  const report=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),draw=s.drawScene,save=c.save;
    const levels=s.powerManager.levels,delay=levels.deathsDelay,book=structuredClone(c.recording);
    const pending=c.pendingFeedback.length,damage=s.lastDamage,health=s.healthNotice,errors=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,90,120])for(const slow of [0,1,4])for(const path of ['early','late','miss','idle']){
        s.applyRewindSnapshot(base);
        s.lastDamage=damage;s.healthNotice=health;levels.deathsDelay=slow;
        const dt=1000/hz,tick=()=>s.update(0,dt);
        const x=s.cutLessons[0],lead=path==='early'?106:slow?26:36;
        for(let i=0;i<2*hz&&x-s.player.x>lead+.01;i++)
          s.update(0,Math.min(dt,(x-s.player.x-lead)*1000/s.speed));
        if(slow)s.player.slowMs=1500;
        if(path!=='idle')s.attack();
        for(let i=0;i<hz&&!s.player.split&&s.player.hp===3&&!s.player.timber;i++)tick();
        const grip=s.worldSnapshot(),caught=!!grip.player.split;
        if(caught!==(path==='late'||path==='miss'))errors.push({hz,slow,path,caught,m:s.distance});
        for(const rewind of (caught?[false,true]:[false])){
          if(rewind)s.applyRewindSnapshot(grip);
          const p=s.player;
          if(caught&&path==='late'){
            for(let i=0;i<Math.floor(hz*(rewind?.62:.18));i++)tick();
            if(p.x!==grip.player.x||p.attackMs!==grip.player.attackMs||grip.player.split.left!==650)
              errors.push({hz,slow,rewind,reason:'moved during catch'});
            s.startSlide();s.endSlide();s.startSlide();s.endSlide();
          }
          for(let i=0;i<2*hz&&s.distance<214;i++)tick();
          const win=path==='early'||path==='late';
          if(p.hp!==(win?3:2)||!!p.timber!==win||!!p.heartCrow===win||p.split||
             (p.trunkSplits||0)!==Number(path==='late')||s.souls.filter(o=>o.kind==='bramble').length!==Number(win))
            errors.push({hz,slow,path,rewind,hp:p.hp,count:p.trunkSplits,m:s.distance});
          trials++;
        }
      }
    }finally{
      levels.deathsDelay=delay;s.applyRewindSnapshot(base);c.recording=book;
      s.lastDamage=damage;s.healthNotice=health;s.ui.showHealthNotice(health?.message);
      c.pendingFeedback.length=pending;c.save=save;s.drawScene=draw;s.refreshHud();s.drawScene();
    }
    return {trials,failed:errors.length,errors:errors.slice(0,5)};
  });
  console.log('Trunk Split timing',JSON.stringify(report));
  assert.equal(report.failed,0);
}
