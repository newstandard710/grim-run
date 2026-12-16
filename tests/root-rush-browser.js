'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');
const knots=[111,294,502,853,1003,1302,1657,1855,2060,2400];
const read=page=>page.evaluate(()=>{
  const s=grimRun.scene.scenes[0],p=s.player,b=s.campaign.guardian;
  return {v:GRIM_CONFIG.version,enabled:s.campaign.rootRush,m:s.distance,time:s.elapsed,hp:p.hp,gold:s.goldCollected,
    souls:s.soulCount,dashes:p.rootDashes,chains:p.rootChains,focus:p.focusReady,
    phase:b?.phase,guardian:b?.hp,hit:p.rootCounters,twice:p.rootFinishes,stag:p.race?.wins};
});
async function enter(page,h,hard,race){
  await h.boot(page);
  if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
    JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
  await h.openChapters(page);
  if(hard)await page.locator('#forest-hard').check();
  await page.locator(race?'#stag-race':'#campaign-primary').tap();
  if(!hard)await page.locator('#forest-story-skip').tap();
  await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
}
async function approach(page,h,m){
  await h.touchApproach(page,m);
  if(await page.locator('#vendor-intro-skip').isVisible()){
    await page.locator('#vendor-intro-skip').tap();
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
    await h.touchApproach(page,m);
  }
}
async function wait(page,what){
  return page.evaluate(what=>{
    const s=grimRun.scene.scenes[0],draw=s.drawScene;
    let tip;
    try{
      s.drawScene=()=>{};
      for(let i=0;i<260&&s.state==='playing';i++){
        if(s.campaign.guardian)s.campaign.encounter.render();
        tip=s.campaign.guardian?s.campaign.encounter.grove.prompt.text:s.ui.trailWarning;
        if(tip?.includes(what))return;
        s.update(0,1000/60);
      }
      throw Error('No '+what+' at '+s.distance+' with '+tip+' '+JSON.stringify(s.campaign.guardian||s.player.thorn));
    }finally{s.drawScene=draw;s.drawScene();}
  },what);
}
async function slideCut(page,h,shot,where,boss=false){
  const touch=await page.context().newCDPSession(page);
  const point=async(id,selector,y)=>{
    const box=await page.locator(selector).boundingBox();
    return {id,x:box.x+box.width*.5,y:box.y+box.height*y};
  };
  const slide=await point(1,boss?'#arena-joystick':'#slide-btn',boss ? .82 : .5);
  const attack=await point(2,'#attack-btn',.5);
  const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
  try{
    await send('touchStart',slide);
    await wait(page,boss?'Cut the root':'Keep sliding');
    await h.advance(page,'frames',7);await shot('aim-'+where);
    await send('touchStart',slide,attack);
    if(where===111)await send('touchEnd');
    await h.advance(page,'frames',12);await shot('hit-'+where);
    if(where!==111)await send('touchEnd');
  }finally{await touch.detach();}
}
module.exports=async(browser,h)=>{
  const original=h.url.search;
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL),
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[],sounds=[];
    page.on('pageerror',e=>errors.push(e.message));
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const tap=id=>page.locator('#'+id+'-btn').tap();
    const frames=n=>h.advance(page,'frames',n);
    const collect=async()=>sounds.push(...await page.evaluate(()=>cueAudit.starts.filter(c=>c.name.startsWith('root-')&&c.peak>0).map(c=>c.name)));
    const reload=async()=>{
      const before=await read(page);await collect();await tap('pause');
      await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await page.locator('#campaign-primary').tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await observe(page);
      assert.deepEqual(await read(page),before);
    };
    try{
      if(!hard){h.url.searchParams.set('playtest','forest');h.url.searchParams.set('session','root-test');}
      await enter(page,h,hard,hard);
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      let chains=0;
      for(const [i,m] of knots.entries()){
        await approach(page,h,m-15);
        const paired=await page.evaluate(()=>grimRun.scene.scenes[0].player.thorn.paired);
        await slideCut(page,h,shot,m);
        const hit=await read(page);
        assert.deepEqual([hit.dashes,hit.hp],[i+1,3],JSON.stringify(hit));
        if(m===294)await reload();
        if(paired){
          await wait(page,'Cut again');
          await frames(7);await shot('second-'+m);
          await tap('attack');await frames(14);await shot('burst-'+m);
          const burst=await read(page);chains++;
          assert.deepEqual([burst.chains,burst.focus],[chains,true],JSON.stringify(burst));
        }
        if(hard&&m===294){
          await wait(page,'Cut now for speed');await frames(6);await tap('attack');await frames(13);
          assert(await page.evaluate(()=>grimRun.scene.scenes[0].player.race.rang));
        }
      }
      await h.runForest(page);
      const arrival=await read(page);console.log('Arrival',hard,arrival);
      assert.deepEqual([arrival.phase,arrival.hp,arrival.gold,arrival.souls],['arrival',3,23,2]);
      await h.untilBossPhase(page,'wind');
      await wait(page,'Hold Slide now');
      await frames(6);await slideCut(page,h,shot,'boss',true);
      const caught=await read(page);
      assert.deepEqual([caught.hit,caught.guardian,caught.hp],[1,arrival.guardian-1,3],JSON.stringify(caught));
      if(!hard)await reload();
      await wait(page,'Cut again');await frames(9);await shot('second-boss');await tap('attack');await frames(14);
      const twice=await read(page);console.log('Counter',hard,twice);
      assert.deepEqual([twice.twice,twice.guardian,twice.hp],[1,arrival.guardian-3,3]);
      await shot('burst-boss');await collect();
      if(hard)assert.deepEqual(sounds,[]);
      else for(const name of ['root-rush','root-burst'])assert(sounds.includes(name),JSON.stringify(sounds));
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await page.locator('#forest-story-skip').tap();
      await shot('clear');
      const text=await page.locator('#campaign-detail').innerText();
      assert.match(text,/Root Rush 10/);assert.match(text,/Roots severed 1 · Follow-ups 1/);
      const progress=await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)));
      assert(progress.foothillsUnlocked);
      if(!hard){
        assert.equal((await h.soulResult(page)).Wallet,'5');
        assert.equal(progress.forestStudy[0].choices.filter(c=>c.action==='Root Rush').length,10);
      }
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read(page)).dashes,undefined);
      await h.touchApproach(page,279);
      await slideCut(page,h,shot,'skip');
      await h.advance(page,'meters',325);
      const missed=await read(page);
      assert.deepEqual([missed.hp,missed.dashes,missed.chains],[3,1,undefined]);
      if(!hard){
        await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0];s.takeDamage(s.player.hp,'rock');
        });
        await frames(180);await page.locator('#revive-no-btn').tap();
        await page.getByRole('button',{name:'RETRY FOREST',exact:true}).tap();
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
        const fresh=await read(page);
        assert.deepEqual([fresh.enabled,fresh.dashes,fresh.chains,fresh.m],[true,undefined,undefined,0]);
      }
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
    }finally{h.url.search=original;await ctx.close();}
  }
};

// Branch at each real approach. Vary player reaction, the road clock, and
// whether Slide is released immediately. Restore before running on to the next.
module.exports.timing=async(browser,h)=>{
  let failed=0;
  for(const hard of [false,true]){
    const ctx=await browser.newContext({viewport:{width:680,height:320},hasTouch:true});
    const page=await ctx.newPage();
    try{
      await enter(page,h,hard,true);
      await page.evaluate(()=>document.getElementById('mute-actions').click());
      for(const m of knots){
        await approach(page,h,m-15);
        const result=await page.evaluate(m=>{
          const s=grimRun.scene.scenes[0],snapshot=s.worldSnapshot(),draw=s.drawScene,save=s.campaign.save;
          const errors=[],levels=s.powerManager.levels,old=levels.deathsDelay;
          let total=0,skips=0;
          try{
            s.drawScene=()=>{};s.campaign.save=()=>true;
            for(const fps of [30,60,120])for(const slow of [0,4])for(const early of [false,true])
              for(const delay of [0,120,210])for(const skip of snapshot.player.thorn.paired?[false,true]:[false]){
                s.applyRewindSnapshot(snapshot);levels.deathsDelay=slow;
                const p=s.player,dt=1000/fps,a=p.thorn;
                const frame=()=>s.update(0,dt);
                const until=check=>{
                  for(let i=0;i<5*fps&&s.state==='playing';i++){if(check())return;frame();}
                  throw Error('Missed '+check.toString());
                };
                const react=()=>{for(let i=0;i<Math.round(delay/dt);i++)frame();};
                try{
                  until(()=>a.x-p.x<=156);
                  s.startSlide();
                  until(()=>s.ui.trailWarning?.includes('Keep sliding'));react();s.attack();
                  if(early)s.endSlide();
                  until(()=>a.action);
                  if(a.action!=='rush')throw Error(a.action);
                  if(!early)s.endSlide();
                  if(a.paired&&!skip){
                    until(()=>s.ui.trailWarning?.includes('Cut again'));react();s.attack();
                  }
                  if(m===294){
                    until(()=>s.ui.trailWarning==='Cut now for speed');react();s.attack();
                    until(()=>s.distance>=333);
                    if(!p.race.rang||s.campaign.encounter.trail.speed()<=1)throw Error('bell boost');
                  }else until(()=>s.distance>=m+(m===111?17:30));
                  if(a.paired&&a.burr!==(skip?'shed':'broken'))throw Error('roller '+a.burr);
                  if(p.hp!==3||s.goldCollected<snapshot.goldCollected+1)throw Error('reward');
                  skip?skips++:total++;
                }catch(e){errors.push({fps,slow,early,delay,skip,why:e.message,distance:s.distance,hp:p.hp});}
              }
          }finally{
            s.campaign.save=save;levels.deathsDelay=old;
            s.applyRewindSnapshot(snapshot);s.drawScene=draw;s.drawScene();
          }
          return {total,skips,failed:errors.length,examples:errors.slice(0,3)};
        },m);
        failed+=result.failed;console.log(JSON.stringify({hard,m,...result}));
      }
    }finally{await ctx.close();}
  }
  assert.equal(failed,0);
};
