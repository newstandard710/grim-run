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
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-shave-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,b=s.campaign.guardian;
      return {enabled:s.campaign.closeShave,m:s.distance,hp:p.hp,shave:p.shave,count:p.closeShaves,
        slide:p.sliding,held:p.holdSlide,ready:p.focusReady,souls:s.soulCount,gold:s.goldCollected,
        phase:b?.phase,ms:b?.ms,boss:b?.hp,chase:p.chaseHits};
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
    const sounds=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('shave-')).map(a=>a.name));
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
      // Leave the practice knot alone and start with an empty hourglass.
      await meters(130);
      assert((await read()).enabled);
      assert(!(await read()).ready);
      if(process.argv.includes('--timing'))await timing(page,false);
      await observe(page);
      await shot('approach');
      await meters(138);
      assert.equal(await page.locator('#trail-warning').textContent(),'Tap Slide now');
      await shot('tap');
      await h.holdControl(page,'slide',4);
      await meters(144);
      const under=await read();
      assert(under.slide&&!under.held&&under.shave?.tapped&&!under.ready);
      assert.deepEqual(await sounds(),hard?[]:['shave-skim']);
      await shot('under');
      if(!hard)await reopen();
      await meters(154);
      const after=await read();
      console.log('First exit',hard,after);
      assert.deepEqual([after.hp,after.count,after.ready,after.slide,after.souls],[3,1,true,false,1]);
      assert.deepEqual(await sounds(),hard?[]:['shave-clear']);
      await shot('exit');
      await tap('crossbow-btn');
      assert.equal((await read()).ready,false);
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page);
      await h.untilBossPhase(page,'wind');
      if(process.argv.includes('--timing'))await timing(page,true);
      const arrival=await read();
      assert.deepEqual([arrival.hp,arrival.souls,arrival.count],[3,2,1]);
      await h.holdControl(page,'right',hard?25:32);
      await tap('crossbow-btn');
      assert.equal((await read()).ready,false);
      // Use the visible dodge prompt. Down is a joystick tap in the clearing.
      await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],f=s.campaign.encounter,draw=s.drawScene;
        try{
          s.drawScene=()=>{};
          for(let i=0;i<310;i++){
            f.render();
            if(f.grove.prompt.text.includes('Tap Slide now'))return;
            s.update(0,1000/60);
          }
          throw Error('Missing tap cue '+f.grove.prompt.text);
        }finally{s.drawScene=draw;s.drawScene();}
      });
      await shot('charge');
      await h.holdControl(page,'slide',4);
      await frames(7);
      assert((await read()).shave?.tapped);
      if(hard)await reopen();
      await h.untilBossPhase(page,'open',100);
      const passed=await read();
      assert.deepEqual([passed.hp,passed.count,passed.ready,passed.boss],[3,2,true,hard?9:7]);
      await tap('attack-btn');await frames(16);
      const chase=await read();
      assert.deepEqual([chase.chase,chase.boss],[1,passed.boss-2]);
      console.log('Chase',hard,chase);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert.match(await page.locator('#campaign-detail').innerText(),/Close Shaves 2/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      console.log('Clear',hard,receipt);
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).count,undefined);
      await h.touchApproach(page,90);await meters(132);
      await h.holdControl(page,'slide',hard?48:4);
      await meters(155);
      const miss=await read();
      assert.deepEqual([miss.hp,miss.count,!!miss.ready],[hard?3:2,undefined,false]);
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Close Shave',viewport,errors,await read().catch(()=>null));throw e;}
    finally{await ctx.close();}
  }
};

async function timing(page,boss){
  const report=await page.evaluate(boss=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,draw=s.drawScene,save=c.save;
    const base=s.worldSnapshot(),levels=s.powerManager.levels,old=levels.deathsDelay;
    const errors=[],pending=c.pendingFeedback.length;
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,90,120])for(const delay of [0,4])for(const focus of [0,900])
        for(const dir of boss?[-1,1]:[0])for(const u of boss?[.2,.5,.8]:[0])
          for(const wait of [0,80,130])for(const hold of [0,65,130]){
            s.applyRewindSnapshot(base);
            const p=s.player,b=c.guardian,dt=1000/hz;
            levels.deathsDelay=delay;
            Object.assign(p,{focusReady:false,focusMs:focus,slowMs:0,slowCooldownMs:0});
            if(boss){
              Object.assign(b,{dir,anchor:dir>0?0:1,phase:'wind',ms:f.duration(b)-300});
              p.x=f.world(b,u);
            }
            const frames=n=>{for(let i=0;i<n;i++)s.update(0,dt);};
            let i=0;
            while(i++<hz*4&&!f.trail.shave.approach()?.ready)frames(1);
            frames(Math.floor(wait/dt));
            s.startSlide();frames(Math.round(hold/dt));s.endSlide();
            const snapshot=s.worldSnapshot();
            for(let i=0;i<hz*3&&(p.shave||p.sliding);i++)frames(1);
            if(!p.focusReady||p.closeShaves!==(base.player.closeShaves||0)+1||
               p.hp!==base.player.hp||!snapshot.player.shave?.tapped||p.sliding)
              errors.push({hz,delay,focus,dir,u,wait,hold,hp:p.hp,x:p.x,count:p.closeShaves,
                tapped:snapshot.player.shave,phase:b?.phase});
            trials++;
          }
    }finally{
      s.applyRewindSnapshot(base);levels.deathsDelay=old;
      c.pendingFeedback.length=pending;c.save=save;s.drawScene=draw;s.refreshHud();s.drawScene();
    }
    return {trials,failed:errors.length,errors:errors.slice(0,5)};
  },boss);
  console.log('Close Shave timing',boss?'Guardian':'Forest',JSON.stringify(report));
  assert.equal(report.failed,0);
}
