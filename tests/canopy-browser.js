'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');
const forks=[502,1302,2060];

async function enter(page,h,hard){
  await h.boot(page);
  if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
    JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
  await h.openChapters(page);
  if(hard)await page.locator('#forest-hard').check();
  await page.locator('#campaign-primary').tap();
  if(!hard)await page.locator('#forest-story-skip').tap();
  await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
}

async function shop(page){
  await page.locator('#vendor-intro-skip').tap();
  await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
}

module.exports=async function canopy(browser,h){
  const original=h.url.search;
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,reducedMotion:hard?'reduce':'no-preference',
      ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id+'-btn').tap({timeout:4000});
    const frames=n=>h.advance(page,'frames',n);
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,a=p.thorn;
      return {hp:p.hp,bank:!!p.focusReady,gold:s.goldCollected,path:a?.path,ledge:p.onSoulPlatform,
        cleared:!!a?.burst,climbs:p.boughs||0,winds:p.tailwinds||0,x:p.x,y:p.y,
        seconds:s.elapsed,meters:s.distance,shops:s.lastVendorNumber,souls:s.soulCount};
    });
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-canopy-'+name+'.png'});
    };
    const wait=cue=>page.evaluate(cue=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let n=0;n<150&&s.state==='playing';n++){
          if(s.ui.trailWarning?.includes(cue))return;
          s.update(0,1000/60);
        }
        throw Error('No '+cue+' at '+s.distance+' with '+s.ui.trailWarning);
      }finally{s.drawScene=draw;s.drawScene();}
    },cue);
    const restore=async()=>{
      const before=await read();
      await tap('pause');await h.boot(page);await h.restoreForest(page);await h.resume(page);
      assert.deepEqual(await read(),before);
      await observe(page);
    };
    try{
      if(!hard){h.url.searchParams.set('playtest','forest');h.url.searchParams.set('session','canopy-test');}
      await enter(page,h,hard);
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      for(const [i,m] of forks.entries()){
        await h.touchApproach(page,m-2);
        const before=await read();
        assert.equal(before.path,'open',JSON.stringify(before));
        await shot(m+'-open');
        await h.holdControl(page,'jump',34);
        await frames(6);
        const landed=await read();
        console.log('Climb',m,landed);
        assert.equal(landed.ledge,'canopy');
        assert.equal(landed.gold,before.gold+1);
        assert(await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0],body=s.motionArt.body[0];
          return body.visible&&Math.abs(body.y-s.player.y)<16;
        }),'The touchdown drawing must stand on the bough, above the trail');
        await shot(m+'-land');
        if(!hard&&i===0){
          await restore();
          for(const size of [{width:390,height:844},viewport]){
            await page.setViewportSize(size);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            assert(await page.evaluate(()=>{
              const s=grimRun.scene.scenes[0];
              return s.soulPlatform[0].id==='canopy'&&Math.abs(s.soulPlatform[0].y-s.player.y)<.01;
            }));
          }
        }
        if(i===2)await tap('crossbow');
        await wait(i===1?'Slide for wind':'Cut now for wind');
        await frames(8);
        await shot(m+'-cue');
        if(i===1)await h.holdControl(page,'slide',31);
        else{await tap('attack');await frames(14);}
        const rush=await read();
        console.log('Wind',m,rush);
        assert.equal(rush.winds,i+1);
        assert(rush.bank,'Cutting a swinging seed refills Slow Time');
        assert.equal(rush.gold,before.gold+2);
        if(!hard&&i===0)await restore();
        await frames(13);
        await shot(m+'-wind');
        await h.advance(page,'meters',[598,1391,2142][i]);
        const exit=await read();
        assert(exit.cleared&&exit.hp===3);
        await shot(m+'-exit');
        if(!i){
          await h.runForest(page);
          await shop(page);
        }
      }
      const calls=await page.evaluate(()=>cueAudit.starts.filter(c=>c.name.startsWith('canopy-')&&c.peak>0).map(c=>c.name));
      if(hard)assert.deepEqual(calls,[]);
      else for(const id of ['canopy-rise','canopy-step','canopy-wind'])assert(calls.includes(id),JSON.stringify(calls));
      await h.runForest(page);
      const arrival=await read();
      console.log(hard?'Hard':'Normal','arrival',arrival);
      assert.deepEqual([arrival.climbs,arrival.winds,arrival.hp,arrival.shops,arrival.souls],[3,3,3,3,2]);
      assert.equal(arrival.gold,26);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await page.locator('#forest-story-skip').tap();
      await shot('clear');
      assert.match(await page.locator('#campaign-detail').innerText(),/Climbs 3 · Shortcuts 3/);
      if(!hard){
        assert.equal((await h.soulResult(page)).Wallet,'5');
        const record=await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)));
        assert(record.foothillsUnlocked);
        assert.deepEqual(record.forestStudy[0].choices.filter(c=>c.action.startsWith('Tailwind')).map(c=>c.at),forks);
        await page.getByRole('button',{name:'REPLAY FOREST'}).tap();
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
        assert.equal((await read()).winds,0);
        await h.touchApproach(page,500);
        await h.holdControl(page,'jump',34);
        await h.touchApproach(page,611);
        const missed=await read();
        assert.deepEqual([missed.hp,missed.climbs,missed.winds,missed.ledge],[3,1,0,false]);
      }
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
    }finally{h.url.search=original;await ctx.close();}
  }
};

// Replay a cut on the actual route. Test the first highlighted input,
// a delayed response, and a missed follow-up with the trail still intact.
module.exports.timing=async function timing(browser,h){
  for(const hard of [false,true]){
    const ctx=await browser.newContext({viewport:{width:680,height:320},hasTouch:true});
    const page=await ctx.newPage();
    try{
      await enter(page,h,hard);
      await page.evaluate(()=>document.getElementById('mute-actions').click());
      for(const m of forks){
        await h.touchApproach(page,m-2);
        const result=await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0],draw=s.drawScene,initial=s.worldSnapshot();
          const c=s.campaign.encounter.trail.canopy;
          const rank=s.runLoadout.levels.deathsLeap;
          const errors=[];
          let trials=0,recoveries=0,minRecovery=Infinity;
          try{
            s.drawScene=()=>{};
            for(const fps of [30,60,120])for(const leap of [0,1,2,3])
              for(const jumpDelay of [0,165])for(const slow of [false,true])
                for(const response of [0,150,null]){
                  s.applyRewindSnapshot(initial);
                  s.runLoadout.levels.deathsLeap=leap;
                  const p=s.player,a=p.thorn,dt=1000/fps;
                  const step=()=>s.update(0,dt);
                  const delay=ms=>{for(let n=0;n<Math.round(ms/dt);n++)step();};
                  const until=fn=>{
                    for(let n=0;n<fps*5&&s.state==='playing';n++){if(fn())return;step();}
                    throw Error(JSON.stringify({fps,leap,jumpDelay,slow,response,x:p.x,path:a.path,state:s.state}));
                  };
                  const error=why=>errors.push({why,fps,leap,jumpDelay,slow,response,path:a.path,x:p.x-a.launch});
                  delay(jumpDelay);s.jump();
                  until(()=>a.path==='high'||a.path==='miss');
                  if(a.path!=='high'){error('Landing');continue;}
                  if(slow&&!s.fireCrossbow())error('Slow Time');
                  const base=initial.goldCollected;
                  if(response===null){
                    until(()=>p.onSoulPlatform===false&&p.grounded);
                    minRecovery=Math.min(minRecovery,(a.gate-p.x)/s.speed);
                    if(s.goldCollected!==base+1||!s.obstacles.some(o=>o.x===a.gate&&!o.destroyed))error('Fallback');
                    const ob=s.obstacles.find(o=>o.x===a.gate);
                    until(()=>a.gate-p.x<=(ob.type==='branch'?66:108));
                    if(ob.type==='branch')s.startSlide();
                    else if(ob.type==='rock')s.jump();
                    else s.attack();
                    until(()=>p.x>a.gate+156);
                    if(p.hp!==3)error('Ground hazard');
                    recoveries++;continue;
                  }
                  until(()=>c.cue(a)?.control||a.path==='miss');
                  delay(response);
                  if(a.fork==='slide')s.startSlide();else s.attack();
                  until(()=>a.path!=='high');
                  if(a.path!=='wind'){error('Follow-up');continue;}
                  if(s.goldCollected!==base+2)error('Gold');
                  s.endSlide();
                  until(()=>p.x>a.gate+300);
                  if(!a.burst||p.hp!==3||!p.grounded||p.onSoulPlatform!==false)error('Exit');
                  trials++;
                }
          }finally{
            s.runLoadout.levels.deathsLeap=rank;
            s.applyRewindSnapshot(initial);s.drawScene=draw;s.drawScene();
          }
          return {trials,recoveries,minRecovery,count:errors.length,errors:errors.slice(0,6)};
        });
        console.log(hard?'Hard':'Normal',m,result);
        assert.equal(result.count,0);
        assert.deepEqual([result.trials,result.recoveries],[96,48]);
        if(m===502){await h.runForest(page);await shop(page);}
      }
    }finally{await ctx.close();}
  }
};
