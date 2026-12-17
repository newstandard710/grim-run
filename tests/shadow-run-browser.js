'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');
const state=page=>page.evaluate(()=>{
  const s=grimRun.scene.scenes[0],c=s.campaign,r=s.player.race;
  return {time:s.elapsed,m:s.distance,hp:s.player.hp,gold:s.goldCollected,souls:s.soulCount,
    shadow:!!c.shadow,deltas:r?.deltas,lead:r?.lead,banked:r?.banked,clock:r?.clock,
    splits:r?.splits,visible:!!c.encounter.trail.stag.echo?.visible,phase:c.guardian?.phase};
});
module.exports=async(browser,h)=>{
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({hasTouch:true,viewport,reducedMotion:hard?'reduce':'no-preference',
      ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    const tier=hard?'hard':'normal',tap=id=>page.locator('#'+id).tap();
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+tier+'-'+name+'.png'});
    };
    const progress=()=>page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)));
    const playing=()=>page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    const frames=n=>h.advance(page,'frames',n);
    const finish=async name=>{
      await h.runForest(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      if(await page.getByRole('button',{name:'CONTINUE RUN'}).isVisible()){
        await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        await h.runForest(page);
      }
      const end=await state(page);console.log(tier,name,end);
      assert.equal(end.phase,'arrival');assert(!end.visible);assert.equal(end.hp,3);
      assert.equal(end.souls,2);assert.equal(end.gold,23);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      await page.locator('#shadow-race').waitFor();
      await shot(name);
      return end;
    };
    const start=async()=>{await tap('shadow-race');await playing();assert((await state(page)).shadow);};
    const bell=async()=>{
      await h.touchApproach(page,319);
      await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0];
        for(let i=0;i<70&&!s.ui.trailWarning?.includes('Cut now for speed');i++)s.update(0,1000/60);
      });
      await frames(6);await tap('attack-btn');await frames(15);
      const b=await state(page);assert(b.lead>0&&b.visible,JSON.stringify(b));await shot('overtake');
    };
    try{
      await h.boot(page);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{attempt:'normal',cleared:true,bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      await page.locator('#campaign-primary').waitFor();
      if(hard)await page.locator('#forest-hard').check();
      assert(await page.locator('#shadow-race').isHidden());
      await tap('stag-race');
      if(!hard)await tap('forest-story-skip');
      await playing();
      const base=await finish('baseline');
      assert.equal(base.banked,0);assert(!base.shadow);
      const before=(await progress()).forest;
      assert.equal(before.shadowBest[tier].legs.length,3);
      await start();
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      await h.touchApproach(page,274);await shot('start');
      assert(Math.abs((await state(page)).lead)<1e-7);
      assert.equal(await page.evaluate(()=>cueAudit.starts.some(c=>c.name==='stag-shadow'&&c.peak>0)),!hard);
      await bell();
      const mid=await state(page);
      await tap('pause-btn');await h.boot(page);await h.openChapters(page);
      await page.locator('#campaign-primary').waitFor();
      if(hard)await page.locator('#forest-hard').check();
      assert(await page.locator('#stag-race').isHidden());assert(await page.locator('#shadow-race').isHidden());
      assert.match(await page.locator('#campaign-primary').innerText(),/RESUME FOREST.*SHADOW/);
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await state(page),mid);
      await h.touchApproach(page,375);await shot('jump');
      await h.touchApproach(page,597);await shot('flag');
      await frames(22);await shot('split');
      const win=await finish('win');
      assert.deepEqual(await page.locator('.shadow-splits b').allTextContents(),['+10.8 m','Even','Even']);
      assert.equal(win.splits,'WTT');assert(win.banked>0&&win.time<base.time);
      assert.match(await page.locator('#campaign-detail').innerText(),/Shadow beaten/);
      const improved=(await progress()).forest;
      assert.equal(improved.shadowBest[tier].legs[0].gain,win.banked);
      assert.deepEqual(improved.stagBest,before.stagBest);
      assert(!improved.shadowBest[hard?'normal':'hard']);
      assert((await progress()).foothillsUnlocked);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
      if(process.env.GRIM_SHORT)continue;
      await start();
      await h.touchApproach(page,353);await shot('behind');assert((await state(page)).lead<0);
      const loss=await finish('loss');
      assert.equal(loss.splits,'LTT');
      assert.match(await page.locator('#campaign-detail').innerText(),/Shadow ahead/);
      assert.deepEqual((await progress()).forest.shadowBest,improved.shadowBest);
      await start();
      await page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.takeDamage(s.player.hp,'rock');});
      await frames(180);await tap('revive-no-btn');
      await page.getByRole('button',{name:'RETRY SHADOW RACE'}).tap();await playing();
      assert((await state(page)).shadow);assert.equal((await state(page)).clock,undefined);
      assert.deepEqual((await progress()).forest.shadowBest,improved.shadowBest);
    }finally{
      console.log(tier,'browser errors',errors);
      await ctx.close();
    }
    assert.deepEqual(errors,[]);
  }
};
