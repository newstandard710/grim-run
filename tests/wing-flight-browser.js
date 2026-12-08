'use strict';
const assert = require('node:assert/strict');
const {observe,readable} = require('./fixtures/run-feedback.js');
const tap = (page,id) => page.locator('#'+id).tap();

// Use the banks of a generated open chasm. Stage the inventory and approach
// only. Both banks, the jump input, flight integration and contacts stay live.
async function approach(page,raven,bone){
  return page.evaluate(({raven,bone})=>{
    const s=grimRun.scene.scenes[0],p=s.player;
    const g=s.terrain.segments.find(g=>g.kind==='gap'&&g.start>s.startX+120);
    const distance=(g.start-s.startX)/GRIM_CONFIG.pxPerMeter;
    s.speed=GRIM_CORE.runSpeed(s.forestRoute?Math.min(800,distance):distance);
    const x=g.start-s.speed*.30;
    Object.assign(p,{x,y:s.terrain.groundAt(x),grounded:true,onSoulPlatform:false,coyoteMs:0,
      velocityY:0,jumpsUsed:0,airJumpUsed:false,jumpHeld:false,hovering:false,hoverPressKind:'none'});
    s.powerManager.levels.ravenWings=raven;s.powerManager.levels.skeletalWings=bone;s.refillFlightHover();
    s.distance=(x-s.startX)/GRIM_CONFIG.pxPerMeter;
    s.obstacles=[];s.enemies=[];s.fireballs=[];s.coins=[];s.souls=[];
    s.nextEnemySpawnX=s.nextGroundSpawnX=s.nextSnapSpawnX=s.nextEncounterX=x+4000;
    s.nextVendorNumber=1+Math.floor(s.distance/s.vendorInterval);
    s.clearTrailFeedback();s.refreshHud();
    s.cameraX=x-s.width*GRIM_CONFIG.reaperXRatio;s.cameraY=p.y-s.groundY;
    s.syncWorldScroll();s.drawScene();
    return {start:g.start,end:g.end};
  },{raven,bone});
}
async function flight(page){
  return page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],p=s.player;
    return {x:p.x,grounded:p.grounded,hp:p.hp,hover:p.hovering,budget:p.hoverBudgetMs,
      used:p.airJumpUsed,held:p.jumpHeld,vy:p.velocityY,rng:s.rng.state,wallet:s.meta.souls,
      frames:s.powerArt.wingSprites.filter(v=>v.visible).map(v=>[v.texture.key,Number(v.frame.name)])};
  });
}
async function hear(page,muted,...expected){
  const trace=await page.evaluate(()=>({calls:cueAudit.calls.splice(0),starts:cueAudit.starts.splice(0)}));
  const tracked=/^(jump|chasm-warn|chasm-land|raven-hover|skeletal-(kick|fold)|gravewing-(kick|hover)|wing-(fold|spent)|damage)$/;
  assert.deepEqual(trace.calls.filter(id=>tracked.test(id)),expected);
  const played=trace.starts.filter(s=>tracked.test(s.name));
  // The base jump is an oscillator. Every wing or chasm phrase is a buffer.
  assert.deepEqual(played.map(s=>s.name),muted?[]:expected.filter(id=>id!=='jump'));
  for(const s of played)assert(s.peak>.05&&s.peak<1&&s.duration<.5,s.name);
}
async function land(page,h,gap,muted,capacity){
  for(let i=0;i<12&&!(await flight(page)).grounded;i++)await h.advance(page,'frames',6);
  const p=await flight(page);
  assert(p.grounded&&p.x>=gap.end&&p.hp===3&&p.budget===capacity&&!p.used);
  await readable(page,'trail-result','Chasm cleared / Wings ready');
  await hear(page,muted,'chasm-land');
}
async function ravenFlight(page,h,muted){
  const gap=await approach(page,1,0);
  await h.advance(page,'frames',1);
  await h.holdControl(page,'jump',async()=>{
    await h.advance(page,'frames',28);
    const p=await flight(page);
    assert(p.hover&&p.budget<700&&p.x>gap.start&&p.x<gap.end);
    await readable(page,'trail-result','Raven Wings · hovering');
    await hear(page,muted,'chasm-warn','jump','raven-hover');
  });
  const released=await flight(page);
  assert(!released.hover&&released.budget>0);
  await readable(page,'trail-result','Hover released');
  await hear(page,muted,'wing-fold');
  await h.holdControl(page,'jump',async()=>{
    assert.equal((await flight(page)).budget,released.budget);
    await h.advance(page,'frames',Math.ceil(released.budget/(1000/60))+1);
    const p=await flight(page);assert(!p.hover&&p.budget===0&&!p.grounded);
    await readable(page,'trail-result','Hover spent');
    await hear(page,muted,'raven-hover','wing-spent');
  });
  await tap(page,'jump-btn');await hear(page,muted);
  await land(page,h,gap,muted,700);
}
async function boneFlight(page,h,muted){
  const gap=await approach(page,0,2);
  await h.advance(page,'frames',1);await h.holdControl(page,'jump',20);
  await h.holdControl(page,'jump',async()=>{
    const kick=await flight(page);
    assert(kick.used&&!kick.hover&&kick.x>gap.start&&kick.x<gap.end&&kick.vy===-665);
    await readable(page,'trail-result','Skeletal Wings · air jump');
    await h.advance(page,'frames',4);await hear(page,muted,'chasm-warn','jump','skeletal-kick');
  });
  await readable(page,'trail-result','Air jump shortened');await hear(page,muted,'skeletal-fold');
  const released=await flight(page);
  await tap(page,'jump-btn');assert.deepEqual(await flight(page),released);await hear(page,muted);
  await land(page,h,gap,muted,0);
}
async function combinedFlight(page,h,campaign,muted){
  const gap=await approach(page,2,2);
  await h.advance(page,'frames',1);await h.holdControl(page,'jump',18);
  let hovering;
  await h.holdControl(page,'jump',async()=>{
    await h.advance(page,'frames',8);
    const kick=await flight(page);
    assert(kick.used&&!kick.hover&&kick.budget===1050&&kick.frames.length&&kick.frames.every(([key])=>key==='gravewing-wings'));
    await readable(page,'trail-result','Gravewing · air jump');
    await h.advance(page,'frames',3);hovering=await flight(page);
    assert(hovering.hover&&hovering.used&&hovering.budget<1050&&hovering.x>gap.start&&hovering.x<gap.end,
      JSON.stringify({hovering,gap}));
    if(muted)assert.deepEqual(hovering.frames,[['gravewing-wings',2]]);
    await readable(page,'trail-result','Gravewing · hovering');
    await hear(page,muted,'chasm-warn','jump','gravewing-kick','gravewing-hover');
    if(campaign)await page.keyboard.press('Escape');
  });
  if(campaign){
    await tap(page,'campaign-save-menu');
    const {width,height}=page.viewportSize();
    await page.setViewportSize({width:height,height:width});
    await h.boot(page);await observe(page);await h.openChapters(page);await tap(page,'campaign-lava');
    await page.locator('#pause-screen').waitFor();await h.resume(page);
    assert.deepEqual(await flight(page),hovering);
    await readable(page,'trail-result','Gravewing · hovering');
    // The first touch reconnects to the held jump from the saved frame.
    await h.holdControl(page,'jump',async()=>{
      assert.deepEqual(await flight(page),hovering);await hear(page,muted);
      await h.advance(page,'frames',3);
    });
  }
  await readable(page,'trail-result','Hover released');await hear(page,muted,'wing-fold');
  await h.advance(page,'frames',1);
  assert.deepEqual((await flight(page)).frames,[['gravewing-wings',9]]);
  await land(page,h,gap,muted,1050);
}
async function landingEdges(page,h,muted){
  await approach(page,0,1);await h.advance(page,'frames',1);
  await h.holdControl(page,'jump',21);await h.advance(page,'frames',40);
  await readable(page,'trail-result','Chasm cleared');
  await hear(page,muted,'chasm-warn','jump','chasm-land');
  const gap=await approach(page,1,0);
  await h.advance(page,'frames',1);
  // An already missed bank: opening the wings below it may slow the fall,
  // but passing its far edge cannot grant a successful touchdown.
  await page.evaluate(g=>{
    const s=grimRun.scene.scenes[0];
    Object.assign(s.player,{x:g.start+4,y:Math.max(s.terrain.anchorAt(g.start),s.terrain.anchorAt(g.end+2))+30,
      grounded:false,coyoteMs:0,velocityY:90});
  },gap);
  await h.holdControl(page,'jump',4);
  for(let i=0;i<20&&(await flight(page)).hp===3;i++)await h.advance(page,'frames',6);
  assert.equal((await flight(page)).hp,2);
  assert.doesNotMatch(await page.locator('#trail-result').textContent(),/cleared|ready/i);
  await hear(page,muted,'chasm-warn','raven-hover','wing-fold','damage');
}
async function hoverThenJump(page,h,muted){
  const gap=await approach(page,1,1);
  await h.advance(page,'frames',1);
  await h.holdControl(page,'jump',async()=>{
    await h.advance(page,'frames',28);
    const p=await flight(page);
    assert(p.hover&&!p.used&&p.x>gap.start&&p.x<gap.end);
    await h.advance(page,'frames',Math.ceil(p.budget/(1000/60))+1);
    const spent=await flight(page);
    assert(!spent.grounded&&!spent.used&&spent.budget===0);
    await readable(page,'trail-result','Hover spent');
    await hear(page,muted,'chasm-warn','jump','gravewing-hover','wing-spent');
  });
  await h.holdControl(page,'jump',async()=>{
    await h.advance(page,'frames',2);
    const kicked=await flight(page);
    assert(kicked.used&&kicked.vy<0&&!kicked.hover&&kicked.budget===0);
    assert(kicked.frames.length&&kicked.frames.every(([key,n])=>key==='gravewing-wings'&&n<8));
    await readable(page,'trail-result','Gravewing · air jump');await hear(page,muted,'gravewing-kick');
    await h.advance(page,'frames',11);
  });
  await land(page,h,gap,muted,700);
}
module.exports=async function(browser,h){
  for(const campaign of [false,true])for(const muted of [false,true]){
    const ctx=await browser.newContext({viewport:muted?{width:768,height:832}:{width:344,height:882},
      hasTouch:true,reducedMotion:muted?'reduce':'no-preference',ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
    const errors=[];ctx.on('weberror',e=>errors.push(e.error().message));
    try{
      await ctx.addInitScript(muted=>{
        if(!location.protocol.startsWith('http'))return;
        localStorage.setItem('grimRun.actionSoundsMuted',muted?'1':'0');localStorage.setItem('grimRun.musicMuted','1');
      },muted);
      const page=await ctx.newPage();await h.boot(page);await observe(page);
      if(campaign){
        await page.evaluate(()=>{
          localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({ashlands:{cleared:true}}));
          localStorage.setItem('grim-run-lava-intro-seen','1');
        });
        await h.openChapters(page);await tap(page,'campaign-lava');
      }else{await tap(page,'home-enter-btn');await tap(page,'start-btn');}
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas'),process.env.GRIM_RENDERER||'canvas');
      await ravenFlight(page,h,muted);await boneFlight(page,h,muted);await combinedFlight(page,h,campaign,muted);
      await hoverThenJump(page,h,muted);await landingEdges(page,h,muted);
      assert.deepEqual(errors,[]);console.log(campaign?'Lava':'Endless',muted?'muted':'audible','all three wings and both Gravewing input orders passed');
    }finally{await ctx.close();}
  }
};
