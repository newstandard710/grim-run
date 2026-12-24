'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  for(const hard of [false,true]){
    // A pine and a short corn tangle. The second wall is always an oak.
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const seed=hard?33:30,first=205+seed%13;
    h.url.searchParams.set('seed',String(seed));
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
    const errors=[];
    ctx.on('page',tab=>tab.on('pageerror',e=>errors.push(e.message)));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const meters=m=>h.advance(page,'meters',m);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-fall-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,f=s.campaign.encounter.trail.fall;
      const tree=p.fallingTree;
      return {m:s.distance,hp:p.hp,gold:s.goldCollected,souls:s.soulCount,elapsed:s.elapsed,tree,
        cut:p.bite?.height,ground:p.grounded,ghosts:s.worldPolish.ghosts.length,
        shown:!!f.crown?.visible,stump:!!f.stump?.visible,angle:f.crown?.rotation,
        face:f.stump?.y,root:f.stump?.x,foot:tree&&s.terrain.anchorAt(tree.cx),
        front:f.crown?.depth,log:p.timber?.m,bonus:p.timberGold};
    });
    const audible=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('crown-')).map(a=>a.name));
    const until=async predicate=>{
      for(let i=0;i<45;i++){
        const r=await read();
        if(predicate(r))return r;
        await frames(1);
      }
      throw Error('Tree transition missing '+JSON.stringify(await read()));
    };
    const restore=async()=>{
      const before=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);await observe(page);
      assert.deepEqual(await read(),before);
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),'0.100.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,first-12);
      await meters(first-9);await observe(page);await shot('approach');
      assert.equal((await read()).tree,undefined);
      if(hard)await page.keyboard.press('a');else await tap('attack-btn');
      const hit=await until(r=>r.tree);
      console.log('First cut',hit);
      assert.equal(hit.tree.light,hard);
      assert.equal(hit.log,first);
      assert(hit.stump&&hit.shown&&hit.front<12&&hit.ghosts===0);
      assert(Math.abs(hit.foot-hit.face-hit.cut)<1e-6);
      await shot('contact');await frames(15);
      const falling=await read();
      assert(falling.angle>0&&falling.angle<Math.PI/2);
      assert.equal(falling.face,hit.face);
      assert.deepEqual(await audible(),[]);
      await shot('falling');
      if(!hard)await restore();
      const landed=await until(r=>r.tree&&r.tree.ms>=r.tree.drop);
      assert(landed.angle>1.25&&landed.angle<1.89);
      await frames(5);await shot('landed');
      assert.deepEqual(await audible(),[hard?'crown-rustle':'crown-land']);
      if(hard)await restore();
      await meters(first+9);
      assert(await page.locator('#slide-btn.lesson-ready').isVisible());
      await tap('slide-btn');await meters(first+21);
      const exit=await read();
      assert.deepEqual([exit.hp,exit.souls,exit.bonus,exit.tree,exit.shown,exit.stump],
        [3,2,1,undefined,false,false]);
      assert.deepEqual(await audible(),hard?[]:['crown-land']);
      console.log('After kick',exit);
      if(hard){
        await page.emulateMedia({reducedMotion:'reduce'});
        await page.evaluate(()=>document.getElementById('mute-actions').click());
      }
      await h.touchApproach(page,620);await meters(626);
      await page.keyboard.down('ArrowDown');await page.keyboard.press('a');
      const low=await until(r=>r.tree);
      await page.keyboard.up('ArrowDown');
      console.log('Low cut',low);
      assert.match(low.tree.key,/dead-oak/);
      assert(low.tree.height<hit.tree.height);
      await frames(16);await shot('oak');
      const oak=await read();
      assert.equal(oak.shown,!hard);
      assert.equal(oak.stump,true);
      await frames(42);
      assert.deepEqual(await audible(),hard?[]:['crown-land','crown-land']);
      assert.equal((await read()).hp,3);
      assert.deepEqual(errors,[]);
    }finally{await ctx.close();}
  }
};
