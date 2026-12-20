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
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-hare-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {enabled:s.campaign.hareStep,hp:p.hp,gold:s.goldCollected,souls:s.soulCount,
        x:p.x,y:p.y,m:s.distance,vy:p.velocityY,at:s.elapsed,ground:p.grounded,
        step:p.hare,land:p.hareLand,queued:p.hareTap,best:p.hareBest,gain:p.race?.gain};
    });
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
    const sounds=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('hare-')).map(a=>a.name));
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
      await frames(1);await observe(page);
      assert((await read()).enabled);
      if(process.argv.includes('--timing'))await timing(page);
      await shot('start');
      await tap('jump-btn');await frames(22);
      assert.equal(await page.locator('#trail-warning').textContent(),'Tap Jump now');
      await tap('jump-btn');
      assert((await read()).queued);
      if(!hard)await reopen();
      await frames(23);
      assert.equal((await read()).step.count,1);
      assert.deepEqual(await sounds(),hard?[]:['hare-1']);
      await tap('jump-btn');await frames(12);
      const second=await read();
      assert.equal(second.step.count,2);
      assert.deepEqual(await sounds(),hard?[]:['hare-1','hare-2']);
      await shot('second');
      if(hard)await reopen();
      await frames(27);
      const end=await read();
      assert(end.ground&&end.m>46&&end.m<47&&!end.step&&end.hp===3);
      console.log('Opening',hard,end);
      await h.touchApproach(page,100);
      assert.deepEqual([(await read()).hp,(await read()).souls],[3,1]);
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      // Use the physical button after touchdown on hills of either slope.
      for(const [m,steps] of [[1228,2],[1676,3],[2134,2]]){
        await h.touchApproach(page,m);
        const before=await read();
        assert(before.ground&&before.hp===3);
        await tap('jump-btn');
        for(let i=1;i<=steps;i++){
          await page.evaluate(()=>{
            const s=grimRun.scene.scenes[0];
            for(let j=0;j<70&&!s.player.grounded;j++)s.update(0,1000/60);
          });
          await frames(2);
          assert((await read()).land,'expected landing at '+m+' step '+i);
          await tap('jump-btn');await frames(8);
          assert.equal((await read()).step.count,i);
        }
        await shot('at-'+m);
        await frames(20);
        const after=await read();
        // The second sprint gets both bursts. The last flag cuts the
        // second burst short. Only the distance before 2170 m counts.
        if(hard&&m===1228)assert(Math.abs(after.gain-before.gain-11)<1e-6);
        if(hard&&m===2134)assert(Math.abs(after.gain-before.gain-8.63883)<.001);
        console.log('Clearing',m,steps,after.m,after.gain);
      }
      await h.touchApproach(page);
      const finish=await read();
      assert.deepEqual([finish.hp,finish.souls,finish.best,finish.step],[3,2,3,undefined]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert.match(await page.locator('#campaign-detail').innerText(),/Best Hare Step ×3/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      console.log('Clear',hard,finish,receipt);
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).best,undefined);
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last frame',await read().catch(()=>null),errors);await shot('error').catch(()=>{});throw e;}
    finally{await ctx.close();}
  }
};

// Replay the same takeoff and vary the second press relative to the actual
// terrain crossing. This also covers the earlier rules for interrupted jumps.
async function timing(page){
  const report=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,draw=s.drawScene,save=c.save;
    const base=s.worldSnapshot(),rank=s.runLoadout.levels.deathsLeap;
    const errors=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,90,120])for(const leap of [0,3])for(const held of [0,80,210]){
        const tick=()=>s.update(0,1000/hz);
        const start=()=>{
          s.applyRewindSnapshot(base);
          s.runLoadout.levels.deathsLeap=leap;
          s.jump();
          for(let i=0;i<Math.round(held*hz/1000);i++)tick();
          s.jumpEnd();
        };
        start();
        let n=0;
        while(!s.player.grounded&&n<hz){tick();n++;}
        for(const offset of [-167,-100,-50,0,50,100,167])for(const current of [false,true]){
          c.hareStep=current;
          start();
          const delta=Math.round(offset*hz/1000);
          for(let i=0;i<n+delta;i++)tick();
          s.jump();s.jumpEnd();
          for(let i=0;i<hz*.56;i++)tick();
          const want=current&&Math.abs(delta/hz)<=.12?1:0;
          const p=s.player;
          if((p.hareBest||0)!==want||!p.grounded||p.hare||p.hareTap!=null||p.hp!==3)
            errors.push({hz,leap,held,offset,current,want,actual:p.hareBest,m:s.distance});
          trials++;
        }
      }
    }finally{
      s.applyRewindSnapshot(base);s.runLoadout.levels.deathsLeap=rank;c.hareStep=true;
      c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {trials,failed:errors.length,errors:errors.slice(0,4)};
  });
  console.log('Hare Step timing',JSON.stringify(report));
  assert.equal(report.failed,0);
}
