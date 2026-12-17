'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL),
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-thread-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,t=p.thread;
      return {version:GRIM_CONFIG.version,enabled:s.campaign.lastThread,hp:p.hp,bank:!!p.focusReady,
        saves:p.threadSaves||0,gold:s.goldCollected,souls:s.soulCount,falls:s.fallCount,
        distance:s.distance,elapsed:s.elapsed,ground:p.grounded,vy:p.velocityY,age:t?s.elapsed-t.at:null,
        cut:t?.cut!=null,text:s.ui.trailWarning,control:s.ui.lessonControl,gain:p.race?.gain};
    });
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await h.boot(page);
      if(hard){
        await h.openChapters(page);await page.locator('#forest-hard').check();
        await page.getByRole('button',{name:'RESUME FOREST HARD'}).tap();
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      }else await h.restoreForest(page);
      await h.resume(page);await observe(page);
      const after=await read();
      assert.deepEqual({...after,text:'',control:''},{...before,text:'',control:''});
    };
    try{
      await h.boot(page);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      if(!hard){
        await h.runForest(page);
        if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
        await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      }
      const gap=hard?368:823;
      await h.touchApproach(page,gap-10);
      const approach=await read();
      console.log('Approach',approach);
      assert.deepEqual([approach.enabled,approach.bank,approach.hp],[true,true,3]);
      if(process.argv.includes('--timing'))await timing(page);
      await observe(page);
      const audio=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.name.startsWith('thread-')&&a.peak>0).map(a=>a.name));
      await frames(46);await shot('catch');
      const caught=await read();console.log('Hanging',caught);
      assert.deepEqual([caught.bank,caught.control,caught.text,caught.hp],[true,'attack','Cut · Use Slow Time to escape',3]);
      const heard=await audio();
      if(hard)await reload();
      await tap('attack-btn');await frames(2);
      assert.equal((await read()).bank,true,'no charge before blade contact');
      if(!hard)await reload();
      await frames(13);await shot('lift');
      const lift=await read();console.log('Lifting',lift);
      assert.deepEqual([lift.cut,lift.bank,lift.saves,lift.hp],[true,false,1,3]);
      assert.deepEqual(heard.concat(await audio()),hard?[]:['thread-catch','thread-lift']);
      await frames(24);
      const landed=await read();console.log('Landing',landed);
      assert.deepEqual([landed.ground,landed.hp,landed.falls,landed.saves],[true,3,0,1]);
      if(hard)assert(Math.abs(landed.gain-approach.gain)<1e-8,'no sprint boost for a rescue');
      await h.runForest(page);
      if(hard){
        if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
        await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        await h.runForest(page);
      }
      const arrival=await read();console.log('Guardian',arrival);
      assert.deepEqual([arrival.hp,arrival.saves,arrival.souls,arrival.gold],[3,1,2,23]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      await shot('clear');
      assert.match(await page.locator('#campaign-detail').innerText(),/Last Thread saves 1/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(!hard)assert.equal((await h.soulResult(page)).Wallet,'5');
      else assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).saves,0);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
    }finally{await ctx.close();}
  }
};

// Compare walking off, a jump released too early, an existing swing and an
// ordinary full jump on the very same approach. Use the actual blade sweep.
async function timing(page){
  const report=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),draw=s.drawScene,save=c.save;
    const powers=s.powerManager.levels,old={...powers},book=structuredClone(c.recording);
    const gap=s.terrain.segments.find(g=>g.kind==='gap'&&g.start>s.player.x);
    let saves=0,normal=0,edges=0,gapRecovered;
    const errors=[];
    try{
      s.drawScene=()=>{};c.save=()=>true;
      // The old terrain sweep can still recover some very short hops.
      // Compare identical takeoffs right across that boundary.
      for(const hz of [30,60,120])for(let lead=30;lead<=90;lead+=3){
        for(const enabled of [false,true]){
          c.lastThread=enabled;
          s.applyRewindSnapshot(base);
          const dt=1000/hz;
          for(let i=0;i<hz&&s.player.x<gap.start-lead;i++)s.update(0,dt);
          s.jump();s.jumpEnd();
          for(let i=0;i<hz&&!s.player.grounded&&!s.player.thread&&s.player.y<gap.y1+85;i++)s.update(0,dt);
          if(!enabled)gapRecovered=s.player.grounded;
          else {
            if(!!s.player.thread===gapRecovered||s.player.grounded!==gapRecovered)
              errors.push({why:'lip',hz,lead,gapRecovered,x:s.player.x-gap.start,y:s.player.y-gap.y1});
            edges++;
          }
        }
      }
      for(const hz of [30,60,120])for(const slow of [false,true])for(const cleave of [0,3])
        for(const jump of ['none','hop','swing','tuck','held'])for(const ms of [0,400,765]){
          s.applyRewindSnapshot(base);
          const p=s.player,dt=1000/hz,step=()=>s.update(0,dt);
          const fail=why=>errors.push({why,hz,slow,cleave,jump,ms,x:p.x-gap.start,y:p.y-gap.y0,hp:p.hp,t:p.thread});
          powers.soulCleave=cleave;powers.deathsDelay=slow?4:0;
          const lead=jump==='hop'?99:57;
          for(let i=0;i<hz&&p.x<gap.start-lead;i++)step();
          if(jump==='hop'||jump==='held'){s.jump();if(jump==='hop')s.jumpEnd();}
          if(jump==='tuck')s.startSlide();
          if(jump==='swing')s.attack();
          for(let i=0;i<hz*1.3&&!p.thread&&p.x<gap.end+5&&s.state==='playing';i++)step();
          if(jump==='held'){
            if(p.thread||!p.focusReady||p.hp!==3)fail('normal jump');
            normal++;continue;
          }
          if(!p.thread){fail('no thread');continue;}
          if(slow)s.activateSlowTime();
          const hanging=s.worldSnapshot(),gain=p.race?.gain||0;
          for(let i=0;i<Math.round(ms/dt);i++)step();
          if(!p.thread||!p.focusReady||p.x!==hanging.player.x)fail('early spend');
          s.attack();
          for(let i=0;i<hz*2&&!p.grounded&&s.state==='playing';i++)step();
          if(!p.grounded||p.x<gap.end||p.x>gap.end+110||p.hp!==3||p.threadSaves!==1||
            p.focusReady||p.thread||Math.abs((p.race?.gain||0)-gain)>1e-8)fail('landing');
          if(hanging.player.thread.swing!=null||!hanging.player.focusReady)fail('rewind mutation');
          saves++;
        }
    }finally{
      s.applyRewindSnapshot(base);c.lastThread=true;c.recording=book;Object.assign(powers,old);
      s.drawScene=draw;c.save=save;draw.call(s);
    }
    return {saves,normal,edges,failed:errors.length,errors:errors.slice(0,5)};
  });
  console.log('Last Thread timing',JSON.stringify(report));
  assert.equal(report.failed,0);
}
