'use strict';
const assert = require('node:assert/strict');
const {observe, readable} = require('./fixtures/run-feedback.js');
const tap = (page,id) => page.locator('#'+id).tap();
const frame = 1000/60;

async function hear(page, muted, ...expected) {
  const {calls,starts} = await page.evaluate(() => ({
    calls:cueAudit.calls.splice(0), starts:cueAudit.starts.splice(0)
  }));
  const tracked = /^(rush(?:-.*)?|bones-.*|chasm-warn|chasm-land|damage)$/;
  assert.deepEqual(calls.filter(name=>tracked.test(name)),expected);
  const played = starts.filter(source=>tracked.test(source.name));
  assert.deepEqual(played.map(source=>source.name),muted?[]:expected);
  for(const {name,peak,duration} of played) assert(peak>.06 && peak<1 && duration<.55,name);
}

// Stage rare contacts on the seeded road. Keep normal input, terrain, collision,
// encounter guards, effect scheduling and the Campaign save path active.
async function position(page, place) {
  return page.evaluate(place=>{
    const s=grimRun.scene.scenes[0],p=s.player,unit=GRIM_CONFIG.pxPerMeter;
    const gap=s.terrain.segments.find(section=>section.kind==='gap');
    let x=s.startX;
    if(place==='bridge')x=gap.start-95;
    if(place==='vendor')x=s.startX+s.vendorInterval*unit-170;
    if(place==='gate')x=s.forestRoute.gates[0]-135;
    if(place==='entrance')x=s.campaign.entranceX-135;
    Object.assign(p,{x,y:s.terrain.groundAt(x),grounded:true,velocityY:0,invulMs:0,onSoulPlatform:false});
    if(s.forestRoute?.gates){
      p.nextGate=s.forestRoute.gates.filter(at=>at<x).length;
      p.gate=null;
    }
    s.distance=(x-s.startX)/unit; s.speed=GRIM_CORE.runSpeed(s.distance);
    s.enemies=[];s.obstacles=[];s.fireballs=[];s.coins=[];s.souls=[];
    s.nextEnemySpawnX=s.nextGroundSpawnX=s.nextSnapSpawnX=s.nextEncounterX=x+4000;
    s.nextVendorNumber=1+Math.floor(s.distance/s.vendorInterval);s.vendorIntroSeen.angel=true;
    s.rushNoticeMs=0;s.rushCooldownMs=0;s.graveRush=null;
    s.powerManager.levels.graveRush=1;s.clearTrailFeedback();s.refreshHud();
    s.cameraX=x-s.width*GRIM_CONFIG.reaperXRatio;s.cameraY=p.y-s.groundY;
    s.syncWorldScroll();s.drawScene();return x;
  },place);
}

async function rushHits(page,h,campaign,muted) {
  const x=await position(page,'start');
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],x=s.player.x;
    if(!s.trySpawnCombat(x+110,'crawler'))throw Error('Crawler placement failed');
    s.enemies[0].hp=3;
    s.obstacles.push(GRIM_CORE.obstacle('rock',x+128,s.terrain.groundAt(x+128)));
  });
  await tap(page,'rush-btn');await tap(page,'rush-btn');
  await readable(page,'trail-result','Grave Rush');
  await h.advance(page,'frames',4);
  await readable(page,'trail-result','Rush · 1 wounded');
  await hear(page,muted,'rush','rush-impact');
  const state=()=>page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],r=s.graveRush;
    return [s.player.x,s.player.hp,s.enemies[0].hp,s.rushCooldownMs,r?.elapsed,r?.hit.size,s.meta.souls,s.rng.state];
  });
  const mid=await state();assert.equal(mid[2],1);assert.equal(mid[5],1);
  if(campaign){
    await tap(page,'pause-btn');await tap(page,'campaign-save-menu');
    const {width,height}=page.viewportSize();await page.setViewportSize({width:height,height:width});
    await h.boot(page);await observe(page);await h.openChapters(page);await tap(page,'campaign-final');
    await page.locator('#pause-screen').waitFor();await h.resume(page);
    assert.deepEqual(await state(),mid);
    await readable(page,'trail-result','Rush · 1 wounded');await hear(page,muted);
  }
  await h.advance(page,'frames',11);
  await readable(page,'trail-result','Rush · 1 cleared, 1 wounded');
  const after=await state();
  assert.deepEqual(after.slice(0,3),[x+216,3,1]);
  assert(after[3]>44000 && !after[4]);
  await tap(page,'rush-btn');await hear(page,muted,'rush-land');
  await position(page,'start');await tap(page,'rush-btn');await h.advance(page,'frames',15);
  await readable(page,'trail-result','Rush landed');await hear(page,muted,'rush','rush-land');
}

async function blockedRush(page,h,campaign,muted) {
  if(campaign){
    for(const [place,code,label] of [['gate','GATE','Gate'],['entrance','BOSS','Boss']]){
      const x=await position(page,place);await tap(page,'rush-btn');await tap(page,'rush-btn');
      await readable(page,'rush-status',code);
      await readable(page,'trail-result',label+' blocks Rush · charge ready');
      assert.deepEqual(await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0];return [s.player.x,s.rushCooldownMs,s.graveRush];
      }),[x,0,null]);
      await hear(page,muted,'rush-block');
    }
  }
  const x=await position(page,'vendor');
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],exit=s.rushBoundary()-8;
    s.obstacles.push(GRIM_CORE.obstacle('branch',exit,s.terrain.groundAt(exit)));
  });
  await tap(page,'rush-btn');await tap(page,'rush-btn');
  await readable(page,'trail-result','No safe landing · charge ready');await hear(page,muted,'rush-block');
  await page.evaluate(()=>{grimRun.scene.scenes[0].obstacles=[];});
  await tap(page,'rush-btn');
  await h.advance(page,'frames',5);
  // A solid enters the last available exit partway through the charge.
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],x=s.graveRush.limit-8;
    s.obstacles.push(GRIM_CORE.obstacle('branch',x,s.terrain.groundAt(x)));
  });
  await h.advance(page,'frames',10);
  await readable(page,'rush-status','NO EXIT');
  await readable(page,'trail-result','No safe landing · charge refunded');
  assert.deepEqual(await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];return [s.state,s.player.x,s.player.grounded,s.player.hp,s.rushCooldownMs];
  }),['playing',x,true,3,0]);
  await hear(page,muted,'rush','rush-refund');
}

async function bridge(page,h,muted) {
  await position(page,'bridge');
  await h.advance(page,'frames',1);await hear(page,muted,'chasm-warn');
  const expected=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],p=s.player;
    s.powerManager.levels.brittleBones=1;
    const rock=GRIM_CORE.obstacle('rock',p.x+12,s.terrain.groundAt(p.x+12));
    s.obstacles.push(rock);
    window.beforeBones=s.worldSnapshot();
    const gaps=s.terrain.segments.filter(g=>g.kind==='gap'&&g.start>=p.x-12&&
      g.end<=p.x+s.powerManager.brittleRangeMeters()*GRIM_CONFIG.pxPerMeter);
    window.testBridge=gaps[0];
    return gaps.length;
  });
  assert(expected>=1);await h.advance(page,'frames',1);
  const label='Brittle Bones · '+expected+(expected===1?' bridge formed':' bridges formed')+', 1 cleared';
  await readable(page,'trail-result',label);await readable(page,'health-notice','Rock · −1 HP');
  assert.equal(await page.locator('#trail-warning').textContent(),'');
  await hear(page,muted,'bones-bridge','damage');
  const crossed=await page.evaluate(frame=>{
    const s=grimRun.scene.scenes[0],g=window.testBridge;
    const after=s.worldSnapshot(),view=s.boneBridges.views.get(g);
    if(!view?.image.visible || g.kind!=='rubble' || g.formedAt!==s.elapsed)throw Error('Missing new bridge');
    s.applyRewindSnapshot(window.beforeBones);s.drawScene();
    if(g.kind!=='gap'||g.formedAt!=null||s.boneBridges.views.has(g))throw Error('Stale bridge after Rewind');
    s.applyRewindSnapshot(after);s.drawScene();
    if(g.formedAt!==s.elapsed)throw Error('Bridge did not restore at its saved age');
    const draw=s.drawScene;s.drawScene=()=>{};
    try{
      for(let i=0;i<240&&s.player.x<g.end+8;i++){
        s.update(0,frame);
        if(!s.player.grounded || s.state!=='playing')throw Error('Lost footing on the bridge');
      }
    }finally{s.drawScene=draw;s.drawScene();}
    return [s.player.x>=g.end+8,s.player.hp];
  },frame);
  assert.deepEqual(crossed,[true,2]);await hear(page,muted);
  // Another hit covering the same terrain must not announce another bridge.
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];s.applyRewindSnapshot(window.beforeBones);
    const x=s.player.x;
    s.terrain.fillGaps(x-12,x+s.powerManager.brittleRangeMeters()*GRIM_CONFIG.pxPerMeter);
    s.obstacles=[];s.triggerBrittleBones();s.drawScene();
  });
  await readable(page,'trail-result','Brittle Bones burst');await hear(page,muted,'bones-burst');
}

module.exports=async function(browser,h){
  for(const campaign of [false,true])for(const muted of [false,true]){
    const viewport=muted?{width:768,height:832}:{width:344,height:882};
    const ctx=await browser.newContext({viewport,hasTouch:true,reducedMotion:muted?'reduce':'no-preference',
      ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
    const errors=[];ctx.on('weberror',e=>errors.push(e.error().message));
    try{
      await ctx.addInitScript(muted=>{
        if(!location.protocol.startsWith('http'))return;
        localStorage.setItem('grimRun.actionSoundsMuted',muted?'1':'0');
        localStorage.setItem('grimRun.musicMuted','1');
      },muted);
      const page=await ctx.newPage();await h.boot(page);await observe(page);
      if(campaign){
        await page.evaluate(()=>{
          localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({lava:{cleared:true}}));
          localStorage.setItem('grim-run-finalRealm-intro-seen','1');
        });
        await h.openChapters(page);await tap(page,'campaign-final');
      }else{await tap(page,'home-enter-btn');await tap(page,'start-btn');}
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas'),process.env.GRIM_RENDERER||'canvas');
      await rushHits(page,h,campaign,muted);await blockedRush(page,h,campaign,muted);await bridge(page,h,muted);
      assert.deepEqual(errors,[]);console.log(campaign?'The Last Gate':'Endless',muted?'muted':'audible','Rush and Brittle Bones passed');
    }finally{await ctx.close();}
  }
};
