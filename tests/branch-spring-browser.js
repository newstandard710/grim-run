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
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-spring-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {enabled:s.campaign.branchSpring,m:s.distance,hp:p.hp,souls:s.soulCount,ground:p.grounded,
        slide:p.sliding,tuck:p.airTuck,charge:p.focusReady,shaves:p.closeShaves,backcuts:p.backcuts,
        count:p.springs||0,spring:p.spring,cue:s.ui.trailWarning,hit:s.lastDamage};
    });
    const sounds=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('spring-')).map(a=>a.name));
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
      await h.touchApproach(page,90);
      await meters(138);
      assert.equal((await read()).cue,'Tap Slide now');
      if(process.argv.includes('--timing'))await timing(page);
      await observe(page);
      await h.holdControl(page,'slide',4);
      await meters(144);
      assert.equal((await read()).cue,'Tap Jump to spring');
      assert(await page.locator('#jump-btn.lesson-ready').isVisible());
      await shot('ready');
      if(hard)await h.holdControl(page,'jump',7);
      else {await tap('jump-btn');await frames(7);}
      const loaded=await read();
      assert(loaded.slide&&loaded.ground&&loaded.spring&&!loaded.charge&&loaded.hp===3);
      assert.deepEqual(await sounds(),hard?[]:['spring-bend']);
      await shot('loaded');
      if(!hard)await reload();
      await tap('jump-btn');
      assert.deepEqual((await read()).spring,loaded.spring,'second tap keeps the first bend');
      await meters(158);
      const air=await read();
      assert.deepEqual([air.hp,air.ground,air.tuck,air.shaves,air.charge,air.count],[3,false,true,1,true,1]);
      assert.deepEqual(await sounds(),hard?[]:['spring-release']);
      await shot('air');
      if(hard)await reload();
      await meters(169);
      const first=await read();
      console.log('First landing',hard,first);
      assert(first.ground&&!first.spring&&first.hp===3&&first.souls===1);
      assert.equal(first.cue,'Cut behind you');
      await tap('attack-btn');await meters(182);
      assert.equal((await read()).backcuts,1);
      // Hold Slide early, then release both buttons under the next branch.
      await h.touchApproach(page,435);
      await page.keyboard.down('ArrowDown');await meters(446);
      await page.keyboard.down('ArrowUp');await page.keyboard.up('ArrowDown');
      await meters(460);await page.keyboard.up('ArrowUp');
      const next=await read();
      assert(next.spring?.at!=null&&next.count===2&&next.hp===3);
      await meters(469);
      await page.keyboard.down('ArrowDown');await frames(3);
      await tap('attack-btn');await frames(10);await page.keyboard.up('ArrowDown');await meters(483);
      const second=await read();
      console.log('Second landing',hard,second);
      assert.deepEqual([second.hp,second.count,second.shaves,second.backcuts],[3,2,1,2]);
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible()){
        await tap('vendor-intro-skip');
        await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        await h.touchApproach(page);
      }
      const finish=await read();
      assert.deepEqual([finish.hp,finish.souls,finish.count],[3,2,2]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      assert.match(await page.locator('#campaign-detail').innerText(),/Branch Springs 2/);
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

// Replay the same approach with the game clock and the real branch collider.
// Rewind back under the branch after the first release and repeat the landing.
async function timing(page){
  const report=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const levels=s.powerManager.levels,delay=levels.deathsDelay,save=c.save,draw=s.drawScene;
    const book=structuredClone(c.recording),pending=c.pendingFeedback.length,errors=[];
    let trials=0;
    try{
      c.save=()=>true;s.drawScene=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,1,4])for(const hold of [false,true])
        for(const mark of [141,144,147,150])for(const release of [false,true]){
          s.applyRewindSnapshot(base);
          levels.deathsDelay=slow;
          const tick=()=>s.update(0,1000/hz);
          s.startSlide();tick();
          if(!hold)s.endSlide();
          for(let i=0;i<hz*3&&s.distance<mark;i++)tick();
          s.jump();
          if(release)s.jumpEnd();
          if(hold){for(let i=0;i<hz&&s.player.slideMs<155;i++)tick();s.endSlide();}
          const wound=s.worldSnapshot();
          for(const rewind of [false,true]){
            if(rewind)s.applyRewindSnapshot(wound);
            const p=s.player;
            let air=false;
            for(let i=0;i<hz*3&&p.spring;i++){
              tick();
              if(!p.grounded){
                air=true;
                if(p.x-27<wound.player.spring.x+74)throw Error('Left the ground under the branch');
              }
            }
            if(!air||p.hp!==3||!p.grounded||p.springs!==1||!!p.focusReady===hold||
               p.spring||wound.player.spring?.at!=null)
              errors.push({hz,slow,hold,mark,release,rewind,air,hp:p.hp,m:s.distance,
                ready:p.focusReady,count:p.springs});
            trials++;
          }
        }
    }finally{
      levels.deathsDelay=delay;s.applyRewindSnapshot(base);c.recording=book;
      c.pendingFeedback.length=pending;c.save=save;s.drawScene=draw;s.refreshHud();s.drawScene();
    }
    return {trials,failed:errors.length,errors:errors.slice(0,4)};
  });
  console.log('Branch Spring timing',JSON.stringify(report));
  assert.equal(report.failed,0);
}
