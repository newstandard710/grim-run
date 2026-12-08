'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');
const tap=(page,id)=>page.locator('#'+id).tap();
const clock=1000/60;

async function hear(page,muted,...expected){
  const {calls,starts}=await page.evaluate(()=>({calls:cueAudit.calls.splice(0),starts:cueAudit.starts.splice(0)}));
  const tracked=/^(?:delay-|cleave-|chasm-warn$)/;
  assert.deepEqual(calls.filter(id=>tracked.test(id)),expected);
  const played=starts.filter(s=>tracked.test(s.name));
  assert.deepEqual(played.map(s=>s.name),muted?[]:expected);
  for(const s of played)assert(s.peak>.05&&s.peak<1&&s.duration<.5,s.name);
}

async function stage(page,delay,cleave){
  await page.evaluate(({delay,cleave})=>{
    const s=grimRun.scene.scenes[0],p=s.player,x=s.startX;
    Object.assign(p,{x,y:s.terrain.groundAt(x),grounded:true,onSoulPlatform:false,velocityY:0,
      jumpHeld:false,holdSlide:false,slideConsumed:false,sliding:false,slideRiseMs:0,airTuck:false,
      attackMs:0,attackCooldownMs:0,slowMs:0,slowCooldownMs:0});
    delete p.cleaveSwing;
    s.distance=0;s.speed=GRIM_CORE.runSpeed(0);
    s.powerManager.levels.deathsDelay=delay;s.powerManager.levels.soulCleave=cleave;
    s.enemies=[];s.obstacles=[];s.fireballs=[];s.coins=[];s.souls=[];
    s.nextEnemySpawnX=s.nextGroundSpawnX=s.nextSnapSpawnX=s.nextEncounterX=x+4000;
    s.clearTrailFeedback();s.ui.showTimeSlow(false);s.refreshHud();s.drawScene();
  },{delay,cleave});
}
async function state(page){
  return page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],p=s.player;
    return {x:p.x,hp:p.hp,bank:s.meta.souls,rng:s.rng.state,elapsed:s.elapsed,
      slow:p.slowMs,recharge:p.slowCooldownMs,attack:p.attackMs,contact:p.cleaveSwing,
      obstacles:s.obstacles.length,meter:document.getElementById('delay-meter').value};
  });
}
async function slowTime(page,h,muted){
  for(const [rank,duration,scale] of [[1,800,.75],[2,1050,.65],[3,1300,.55],[4,1550,.45]]){
    await stage(page,rank,0);
    const before=await state(page);await tap(page,'slide-btn');
    await readable(page,'time-status','Death’s Delay · time slowed ');
    const start=await state(page);assert.equal(start.slow,duration);assert.equal(start.meter,20);
    await h.advance(page,'frames',1);
    assert(Math.abs((await state(page)).x-before.x-300*scale/60)<1e-7);
    await tap(page,'slide-btn');await hear(page,muted,'delay-start');
    await h.advance(page,'frames',Math.floor(duration/clock/2));
    const middle=await state(page);assert(middle.slow>0&&middle.meter>=9&&middle.meter<=11);
    await h.advance(page,'frames',Math.ceil(middle.slow/clock)+1);
    assert.equal((await state(page)).slow,0);
    assert.equal(await page.locator('#time-status').isVisible(),false);
    await readable(page,'trail-result','Normal speed restored');
    await tap(page,'slide-btn');await hear(page,muted,'delay-end');
  }
  // A tuck in midair and a ground slide share one charge.
  await stage(page,2,0);await h.holdControl(page,'jump',4);await tap(page,'slide-btn');
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.grounded),false);
  assert.equal((await state(page)).slow,1050);await hear(page,muted,'delay-start');
}

// Place a bramble one pixel either side of the upgraded limit on the final
// contact tick. Movement, the full-size target and the collision system stay live.
async function placeAtEdge(page,offset){
  await page.evaluate(offset=>{
    const s=grimRun.scene.scenes[0],c=GRIM_CONFIG,core=GRIM_CORE;
    let x=s.player.x,speed=s.speed;
    const lastTick=Math.ceil(c.attackDurationMs*c.attackActiveEnd/(1000/60));
    for(let i=0;i<lastTick;i++){
      x+=speed/60;speed=core.runSpeed((x-s.startX)/c.pxPerMeter);
    }
    const box=core.attackBox(x,0,126*s.powerManager.attackBonus());
    const left=box.x+box.width+offset;
    s.obstacles.push(core.obstacle('bramble',left,s.terrain.groundAt(left)));
  },offset);
}
async function cleaveEdges(page,h,muted){
  for(let rank=1;rank<=4;rank++){
    for(const offset of [-1,1]){
      await stage(page,0,rank);await placeAtEdge(page,offset);
      await tap(page,'attack-btn');await tap(page,'attack-btn');
      await h.advance(page,'frames',12);
      assert.equal((await state(page)).obstacles,1);
      await hear(page,muted);
      await h.advance(page,'frames',2);
      assert.equal((await state(page)).obstacles,offset<0?0:1);
      await readable(page,'trail-result',offset<0?'Soul Cleave · long-reach hit':'Soul Cleave · missed');
      await hear(page,muted,offset<0?'cleave-reach':'cleave-miss');
    }
  }
  await stage(page,0,4);await placeAtEdge(page,-1);
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],x=s.player.x+75;
    s.obstacles.push(GRIM_CORE.obstacle('bramble',x,s.terrain.groundAt(x)));
  });
  await tap(page,'attack-btn');await h.advance(page,'frames',4);
  await readable(page,'trail-result','Soul Cleave · hit');await hear(page,muted,'cleave-hit');
  await h.advance(page,'frames',12);
  assert.equal((await state(page)).obstacles,0);
  await readable(page,'trail-result','Soul Cleave · long-reach hit');await hear(page,muted,'cleave-reach');
  await stage(page,0,0);await tap(page,'slide-btn');await tap(page,'attack-btn');
  await h.advance(page,'frames',20);await hear(page,muted);
  assert.equal(await page.locator('#trail-result').textContent(),'');
  assert.equal(await page.locator('#time-status').isVisible(),false);
}

async function overlap(page,h,muted){
  await stage(page,3,3);
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],p=s.player;
    const gap=s.terrain.segments.find(g=>g.kind==='gap'&&g.start>s.startX+180);
    p.x=gap.start-125;p.y=s.terrain.groundAt(p.x);
    s.distance=(p.x-s.startX)/GRIM_CONFIG.pxPerMeter;s.speed=GRIM_CORE.runSpeed(s.distance);
    s.nextEnemySpawnX=s.nextGroundSpawnX=s.nextSnapSpawnX=s.nextEncounterX=p.x+4000;
  });
  await tap(page,'slide-btn');await tap(page,'attack-btn');await h.advance(page,'frames',14);
  await readable(page,'trail-warning','Chasm ahead');
  await readable(page,'trail-result','Soul Cleave · missed');
  await hear(page,muted,'delay-start','chasm-warn','cleave-miss');
}
async function approachingCrawler(page,h,muted){
  await stage(page,0,4);
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];
    if(!s.trySpawnCombat(s.player.x+230,'crawler'))throw Error('Crawler could not spawn');
    s.enemies[0].hp=2;
  });
  await h.advance(page,'frames',1);await readable(page,'trail-warning','Crawler approaching · Cut');
  await tap(page,'attack-btn');await h.advance(page,'frames',15);
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].enemies[0].hp),1);
  await readable(page,'trail-result','Crawler hit / Soul Cleave · long-reach hit');await hear(page,muted,'cleave-reach');
}
async function savedContact(page,h,muted){
  await stage(page,3,4);
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],x=s.player.x+190;
    s.obstacles.push(GRIM_CORE.obstacle('bramble',x,s.terrain.groundAt(x)));
  });
  await tap(page,'slide-btn');await tap(page,'attack-btn');await h.advance(page,'frames',6);
  const mid=await state(page);assert.equal(mid.contact,'reach');assert(mid.slow>0&&mid.attack>0);
  await hear(page,muted,'delay-start','cleave-reach');
  await tap(page,'pause-btn');await tap(page,'campaign-save-menu');
  const {width,height}=page.viewportSize();await page.setViewportSize({width:height,height:width});
  await h.boot(page);await observe(page);await h.openChapters(page);await tap(page,'campaign-primary');
  await page.locator('#pause-screen').waitFor();await h.resume(page);
  assert.deepEqual(await state(page),mid);
  await readable(page,'time-status','Death’s Delay · time slowed ');
  await readable(page,'trail-result','Soul Cleave · long-reach hit');await hear(page,muted);
  await h.advance(page,'frames',Math.ceil(mid.slow/clock)+1);
  await readable(page,'trail-result','Normal speed restored');await hear(page,muted,'delay-end');
}
async function leftFacingVine(page,h,muted){
  await stage(page,0,3);
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],fight=s.campaign.encounter;
    fight.enter();
    const b=s.campaign.guardian;b.phase='wind';b.ms=0;b.facing=-1;
    const knot=fight.vinePoint(b,0);
    s.player.x=knot.x+185;s.player.y=s.terrain.groundAt(s.player.x);
    s.cameraX=fight.cameraX();s.syncWorldScroll();s.drawScene();
  });
  await tap(page,'attack-btn');await h.advance(page,'frames',15);
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.armed),0);
  await readable(page,'trail-result','Soul Cleave · long-reach hit');await hear(page,muted,'cleave-reach');
}
module.exports=async function(browser,h){
  for(const campaign of [false,true])for(const muted of [false,true]){
    const ctx=await browser.newContext({viewport:muted?{width:768,height:832}:{width:344,height:882},
      reducedMotion:muted?'reduce':'no-preference',hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
    const errors=[];ctx.on('weberror',e=>errors.push(e.error().message));
    try{
      await ctx.addInitScript(muted=>{
        if(!location.protocol.startsWith('http'))return;
        localStorage.setItem('grim-run-forest-opening-seen-v1','1');
        localStorage.setItem('grimRun.actionSoundsMuted',muted?'1':'0');localStorage.setItem('grimRun.musicMuted','1');
      },muted);
      const page=await ctx.newPage();await h.boot(page);await observe(page);
      if(campaign){await h.openChapters(page);await tap(page,'campaign-primary');}
      else{await tap(page,'home-enter-btn');await tap(page,'start-btn');}
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas'),process.env.GRIM_RENDERER||'canvas');
      await slowTime(page,h,muted);await cleaveEdges(page,h,muted);await overlap(page,h,muted);
      if(campaign){await savedContact(page,h,muted);await leftFacingVine(page,h,muted);}
      else await approachingCrawler(page,h,muted);
      assert.deepEqual(errors,[]);console.log(campaign?'Forest':'Endless',muted?'muted':'audible','all four slowdown and reach ranks passed');
    }finally{await ctx.close();}
  }
};
