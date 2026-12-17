'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

async function timing(page){
  return page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,base=s.worldSnapshot();
    const save=c.save,draw=s.drawScene,levels=s.powerManager.levels,old={...levels};
    let count=0,skips=0;
    const errors=[];
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const fps of [30,60,120])for(const dir of [-1,1])for(const slow of [0,4])
        for(const cleave of [0,3])for(const delay of [0,190,500])for(const u of [.2,.5,.8]){
          const dt=1000/fps;
          s.applyRewindSnapshot(base);
          const b=c.guardian,p=s.player;
          const frame=()=>s.update(0,dt);
          levels.deathsDelay=slow;levels.soulCleave=cleave;
          Object.assign(b,{dir,anchor:dir>0?0:1,phase:'bound',ms:0});
          p.x=f.world(b,u);
          const hp=b.hp;
          let near=false,ready=false;
          // Slide across the live hitbox, then pursue from different distances.
          for(let i=0;i<fps*5;i++){
            const thorn=f.chargeTarget(b);
            if(!near&&thorn&&Math.abs(thorn.x-p.x)<(s.width<500?38:65)){
              s.startSlide();near=true;
            }
            if(b.phase==='land'&&u!==.5)s.endSlide();
            if(f.chaseReady(b)){ready=true;break;}
            if(b.phase==='open')break;
            frame();
          }
          for(let i=0;i<Math.round(delay/dt);i++)frame();
          const saved=s.worldSnapshot();
          s.attack();
          for(let i=0;i<Math.ceil(300/dt);i++)frame();
          count++;
          if(!ready||b.hp!==hp-2||p.chaseHits!==1||p.hp!==3){
            if(errors.length<6)errors.push({fps,dir,slow,cleave,delay,u,ready,b,x:p.x,px:f.heart(b).x,hp:p.hp});
          }
          // Restore the exact decision, let the window close and verify
          // that a patient player can still position for a normal cut.
          if(delay===0){
            s.applyRewindSnapshot(saved);
            for(let i=0;i<fps*2&&f.chaseReady(c.guardian);i++)frame();
            const after=c.guardian;
            if(after.hp!==hp||after.phase!=='open'||f.chaseReady(after)||s.player.chaseHits)
              throw Error('Chase must be optional and expire before the ordinary opening closes');
            skips++;
          }
        }
    }finally{
      s.applyRewindSnapshot(base);Object.assign(levels,old);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {count,skips,errors};
  });
}

module.exports=async(browser,h)=>{
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL),
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    try{
      await h.boot(page);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await page.locator(hard?'#stag-race':'#campaign-primary').tap();
      if(!hard)await page.locator('#forest-story-skip').tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.runForest(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await page.locator('#vendor-intro-skip').tap();
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.runForest(page);
      await h.untilBossPhase(page,'wind');
      const max=hard?9:7;
      const shot=async name=>{
        if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-chase-'+name+'.png'});
      };
      const frames=n=>h.advance(page,'frames',n);
      const state=()=>page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],b=s.campaign.guardian;
        return {v:GRIM_CONFIG.version,hp:s.player.hp,x:s.player.x,ms:b.ms,phase:b.phase,guardian:b.hp,
          time:s.elapsed,gold:s.goldCollected,souls:s.soulCount,cuts:s.player.chaseHits,
          prompt:s.campaign.encounter.grove.prompt.text,enabled:s.campaign.chaseCut};
      });
      if(process.argv.includes('--timing')){
        const result=await timing(page);
        console.log(hard,JSON.stringify(result));assert.deepEqual(result.errors,[]);
      }
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      const sounds=()=>page.evaluate(()=>cueAudit.starts.filter(c=>c.name.startsWith('chase-')&&c.peak>0).map(c=>c.name));
      // Cross the clearing with the real joystick. Let the charge pass overhead.
      await h.holdControl(page,'right',hard?25:32);
      await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],f=s.campaign.encounter,draw=s.drawScene;
        try{
          s.drawScene=()=>{};
          for(let i=0;i<260;i++){
            f.render();
            if(f.grove.prompt.text.includes('Hold Slide now'))return;
            s.update(0,1000/60);
          }
          throw Error('Missing dodge cue '+f.grove.prompt.text);
        }finally{s.drawScene=draw;s.drawScene();}
      });
      await frames(8);await shot('incoming');
      await h.holdControl(page,'slide','land');
      await h.untilBossPhase(page,'land',215);await shot('landing');
      await h.untilBossPhase(page,'open',100);await shot('ready');
      const offer=await state();console.log('Offer',hard,offer);
      assert.equal(offer.prompt,'Tap Cut · Chase the stag');
      assert.deepEqual([offer.guardian,offer.hp,offer.gold,offer.souls],[max,3,23,2]);
      await page.locator('#attack-btn').tap();
      await frames(4);await shot('lunge');
      const midway=await state(),audio=await sounds();
      assert(midway.x<offer.x-12&&midway.guardian===max);
      if(!hard){
        await page.locator('#pause-btn').tap();
        await h.boot(page);await h.restoreForest(page);await h.resume(page);
        await observe(page);
        const restored=await state();
        assert.deepEqual([restored.x,restored.ms,restored.time],[midway.x,midway.ms,midway.time]);
      }
      await frames(10);await shot('impact');
      const hit=await state();console.log('Hit',hard,hit);
      assert.deepEqual([hit.cuts,hit.guardian,hit.hp],[1,max-2,3]);
      assert.equal(hit.prompt,'Chase Cut · −2');
      assert.deepEqual(hard?await sounds():audio.concat(await sounds()),hard?[]:['chase-step','chase-hit']);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await page.locator('#forest-story-skip').tap();
      await shot('clear');
      assert.match(await page.locator('#campaign-detail').innerText(),/Chase Cuts 1/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(!hard)assert.equal((await h.soulResult(page)).Wallet,'5');
      else assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.chaseHits),undefined);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
    }finally{await ctx.close();}
  }
};
