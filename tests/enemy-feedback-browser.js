'use strict';
const assert = require('node:assert/strict');
const {observe,readable} = require('./fixtures/run-feedback.js');

const tap = (page,id) => page.locator('#'+id).tap();
const frame = 1000/60;

async function sounds(page,muted,...expected) {
  const audio=await page.evaluate(()=>({calls:cueAudit.calls.splice(0),starts:cueAudit.starts.splice(0)}));
  const tracked=name=>/^(bat-|skeletal-warn|crawler-|bramble-|damage$|fallen$|impact$|defeat$|plant$|bat$)/.test(name);
  assert.deepEqual(audio.calls.filter(tracked),expected);
  const starts=audio.starts.filter(s=>tracked(s.name));
  assert.deepEqual(starts.map(s=>s.name),muted?[]:expected);
  for(const source of starts){
    assert(source.duration>=.1&&source.duration<.65,source.name+' duration');
    assert(source.peak>.07&&source.peak<1,source.name+' peak');
  }
}

async function until(page,id,fragment) {
  const text=await page.evaluate(({id,fragment,frame})=>{
    const s=grimRun.scene.scenes[0],draw=s.drawScene;
    s.drawScene=()=>{};
    try{
      for(let i=0;i<270;i++){
        const text=document.getElementById(id).textContent;
        if(text.includes(fragment))return text;
        if(s.state!=='playing')break;
        s.update(0,frame);
      }
      throw Error('Expected '+fragment+'; saw '+document.getElementById('trail-warning').textContent+
        ', '+document.getElementById('trail-result').textContent+', '+document.getElementById('health-notice').textContent);
    }finally{s.drawScene=draw;s.drawScene();}
  },{id,fragment,frame});
  await readable(page,id,text);
  return text;
}

// Repeat encounters on the level opening runway. Leave movement, weapon selection,
// illustrated swing contacts, HP, update order and the real touch controls in charge.
async function stage(page,kinds) {
  await page.evaluate(kinds=>{
    const s=grimRun.scene.scenes[0],p=s.player;
    p.x=s.startX;p.y=s.terrain.groundAt(p.x);p.grounded=true;p.velocityY=0;p.invulMs=0;
    p.attackMs=p.attackCooldownMs=p.slowMs=0;p.hp=p.maxHp;s.clearTrailFeedback();
    s.healthNotice=null;s.ui.showHealthNotice();s.distance=0;s.speed=GRIM_CORE.runSpeed(0);
    s.obstacles=[];s.enemies=[];s.bullets=[];s.fireballs=[];s.coins=[];s.souls=[];
    s.nextEnemySpawnX=s.nextGroundSpawnX=s.nextSnapSpawnX=s.nextEncounterX=p.x+4000;
    s.gunUnlocked=!kinds.includes('plant');s.gunCooldownMs=0;
    s.ui.showGun(s.gunUnlocked);s.ui.showGunCooldown(0);
    for(const kind of kinds){
      if(kind==='plant'){
        const x=p.x+330;s.obstacles.push({type:'snappingBramble',x,y:s.terrain.anchorAt(x)-62,width:62,height:62,variant:1});
      }else{
        const lead=kind==='crawler'?216:kind==='bat'?175:197;
        if(!s.trySpawnCombat(p.x+lead,kind))throw Error('Cannot place '+kind);
      }
    }
  },kinds);
}

async function overlap(page,h,muted) {
  await stage(page,['skeletalBat','crawler']);
  await until(page,'trail-warning','Skeletal bat winding up · Shoot / Crawler approaching');
  await sounds(page,muted,'skeletal-warn','crawler-warn');
  const initial=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];return {state:s.worldSnapshot(),warn:s.player.trailWarning};
  });
  await h.advance(page,'frames',5);
  // Restoring the same frame, as Rewind does, redraws the warnings in silence.
  await page.evaluate(snap=>grimRun.scene.scenes[0].applyRewindSnapshot(snap),initial.state);
  await readable(page,'trail-warning',initial.warn);await sounds(page,muted);
  await tap(page,'pause-btn');
  const {width,height}=page.viewportSize();await page.setViewportSize({width:height,height:width});
  await h.resume(page);
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];
    for(let i=0;i<30&&s.state==='countdown';i++)s.update(0,250);
  });
  await h.advance(page,'frames',1);
  await until(page,'trail-warning','Skeletal bat winding up · Shoot / Crawler approaching');
  await sounds(page,muted);
  await tap(page,'crossbow-btn');
  await until(page,'trail-result','Skeletal bat hit');
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].enemies.find(e=>e.kind==='skeletalBat').hp),1);
  await sounds(page,muted,'bat-hit');
  const warning=await until(page,'trail-warning','Crawler close · Cut');
  assert(!warning.includes('Shoot'),'The charged target hint clears while the bow reloads');
  await tap(page,'attack-btn');await until(page,'trail-result','Crawler down');
  await until(page,'trail-warning','Skeletal bat diving · Shoot');
  await sounds(page,muted,'crawler-close','crawler-down','bat-dive');
  await tap(page,'crossbow-btn');
  const outcomes=await until(page,'trail-result','Skeletal bat down');
  assert(outcomes.includes('Crawler down'),'Both defeats stay legible');
  await sounds(page,muted,'bat-down');
  assert.deepEqual(await page.evaluate(()=>{const s=grimRun.scene.scenes[0];return [s.player.hp,s.enemies.length,s.player.trailWarning||''];}),[3,0,'']);
}

async function individual(page,h,muted) {
  await stage(page,['bat']);await until(page,'trail-warning','Bat winding up');
  await h.advance(page,'frames',19);
  const bank=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],view=s.combatArt.bats[0].find(v=>v.visible);
    return {angle:view.rotation,mode:s.enemies[0].mode};
  });
  assert.equal(bank.mode,'telegraph');assert(bank.angle>.15);
  await until(page,'trail-warning','Bat diving');await until(page,'health-notice','Bat · −1 HP');
  await sounds(page,muted,'bat-warn','bat-dive','damage');
  await stage(page,['crawler']);await until(page,'trail-warning','Crawler approaching');
  await until(page,'trail-warning','Crawler close');await until(page,'health-notice','Crawler · −1 HP');
  await sounds(page,muted,'crawler-warn','crawler-close','damage');
  assert.equal(await page.locator('#trail-result').textContent(),'');
  await stage(page,['plant']);await until(page,'trail-warning','Bramble winding up');
  await until(page,'trail-warning','Bramble snapping');await until(page,'health-notice','Snapping bramble · −1 HP');
  await sounds(page,muted,'bramble-warn','bramble-snap','damage');
  assert.equal(await page.locator('#trail-result').textContent(),'');
  await stage(page,['plant']);await until(page,'trail-warning','· Cut');
  await tap(page,'attack-btn');await until(page,'trail-result','Bramble cut');
  await h.advance(page,'frames',25);
  const audio=await page.evaluate(()=>cueAudit.calls.filter(s=>s.startsWith('bramble-')));
  assert.deepEqual(audio.filter(s=>s!=='bramble-snap'),['bramble-warn','bramble-break']);
  assert(audio.indexOf('bramble-snap')<audio.indexOf('bramble-break'));
  await sounds(page,muted,...audio);
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.hp),3);
}

async function lastCut(page,kind){
  await stage(page,[kind]);
  const warning=await page.evaluate(frame=>{
    const s=grimRun.scene.scenes[0];let last;
    for(let i=0;i<180;i++){
      s.update(0,frame);
      if(s.player.trailWarning?.includes('· Cut'))last=s.worldSnapshot();
      else if(last)break;
    }
    if(!last)throw Error('No Cut prompt in approach');
    s.applyRewindSnapshot(last);
    return s.player.trailWarning;
  },frame);
  await readable(page,'trail-warning',warning);
  await tap(page,'attack-btn');
  await until(page,'trail-result',kind==='plant'?'Bramble cut':'Crawler down');
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.hp),3);
}

async function mixedHazards(page){
  await stage(page,['skeletalBat','crawler']);
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],x=s.player.x+285;
    s.obstacles.push(GRIM_CORE.obstacle('fire',x,s.terrain.groundAt(x)));
  });
  await until(page,'trail-warning','Flames ahead / Skeletal bat winding up · Shoot / Crawler approaching');
}

module.exports=async function(browser,h) {
  for(const muted of [false,true]){
    const viewport=muted?{width:768,height:832}:{width:344,height:882};
    const ctx=await browser.newContext({viewport,hasTouch:true,reducedMotion:muted?'reduce':'no-preference',
      ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
    const errors=[];ctx.on('weberror',e=>errors.push(e.error().message));
    try{
      await ctx.addInitScript(muted=>{
        if(!location.protocol.startsWith('http'))return;
        localStorage.setItem('grimRun.musicMuted','1');
        localStorage.setItem('grimRun.actionSoundsMuted',muted?'1':'0');
      },muted);
      const page=await ctx.newPage();await h.boot(page);await observe(page);
      await tap(page,'home-enter-btn');await tap(page,'start-btn');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas'),process.env.GRIM_RENDERER||'canvas');
      await overlap(page,h,muted);await individual(page,h,muted);
      await lastCut(page,'plant');await lastCut(page,'crawler');await mixedHazards(page);
      assert.deepEqual(errors,[]);
      console.log('Endless enemy warnings, contact, hits and defeats passed',viewport,muted?'muted':'audible');
    }finally{await ctx.close();}
  }
};
