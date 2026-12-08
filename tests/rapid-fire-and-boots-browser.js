'use strict';
const assert = require('node:assert/strict');
const {observe, readable} = require('./fixtures/run-feedback.js');
const tap = (page,id) => page.locator('#'+id).tap();
const frame = 1000/60;

async function hear(page,muted,...expected) {
  const audio = await page.evaluate(()=>({calls:cueAudit.calls.splice(0),starts:cueAudit.starts.splice(0)}));
  const relevant = name => ['bow-shot','bow-ready','rapid-ready','fire-block','shield-ready','damage','fallen','lava-guard'].includes(name);
  assert.deepEqual(audio.calls.filter(relevant),expected);
  const played=audio.starts.filter(source=>relevant(source.name));
  assert.deepEqual(played.map(v=>v.name),muted?[]:expected);
  for(const cue of played)assert(cue.peak>.035 && cue.peak<1 && cue.duration<.65,cue.name);
}

async function step(page,frames,ms=frame) {
  await page.evaluate(({frames,ms})=>{
    const s=grimRun.scene.scenes[0],draw=s.drawScene;
    s.drawScene=()=>{};
    try{for(let i=0;i<frames;i++)s.update(0,ms);}
    finally{s.drawScene=draw;s.drawScene();}
  },{frames,ms});
}

async function equipment(page,rapid,boots){
  await page.evaluate(({rapid,boots})=>{
    const s=grimRun.scene.scenes[0],p=s.player;
    Object.assign(p,{x:s.startX,y:s.terrain.groundAt(s.startX),grounded:true,onSoulPlatform:false,
      hp:p.maxHp,invulMs:0,velocityY:0,fireproofCooldownMs:0});
    if(s.forestRoute){p.nextEmber=s.forestRoute.embers.length;p.ashPhase=null;}
    s.distance=0;s.speed=GRIM_CORE.runSpeed(0);s.gunUnlocked=true;s.gunCooldownMs=0;
    s.powerManager.levels.rapidFire=rapid;s.powerManager.levels.infernalBoots=boots;
    s.obstacles=[];s.enemies=[];s.fireballs=[];s.bullets=[];s.coins=[];s.souls=[];
    s.nextEnemySpawnX=s.nextEncounterX=s.nextGroundSpawnX=s.nextSnapSpawnX=p.x+15000;
    s.healthNotice=null;s.ui.showHealthNotice();s.clearTrailFeedback();s.refreshHud();
  },{rapid,boots});
}

async function reloads(page,muted){
  for(const [rank,interval] of [1000,850,700,550].entries()){
    await equipment(page,rank,0);
    assert.equal(await page.locator('#fire-shield-status').isVisible(),false);
    const label='⌁ BONE CROSSBOW'+(rank?' · '+(interval/1000).toFixed(2)+' s reload':'');
    await readable(page,'gun-status',label);
    for(const hz of rank?[30,60,120]:[30,50,120]){
      await tap(page,'crossbow-btn');
      await readable(page,'crossbow-cd',(interval/1000).toFixed(2)+'s');
      await hear(page,muted,'bow-shot');
      const dt=1000/hz;
      await step(page,Math.ceil(interval/dt-1e-8)-1,dt);
      assert.match(await page.locator('#crossbow-btn').getAttribute('aria-label'),/recharging/);
      const remaining=await page.evaluate(()=>grimRun.scene.scenes[0].gunCooldownMs);
      assert(remaining>0 && remaining<=dt+1e-7);
      await tap(page,'crossbow-btn');await hear(page,muted);
      await step(page,1,dt);
      assert.match(await page.locator('#crossbow-btn').getAttribute('aria-label'),/ready/);
      assert.equal(await page.locator('#crossbow-cd').isVisible(),false);
      await hear(page,muted,rank?'rapid-ready':'bow-ready');
    }
  }
}

// Resolve fire through ordinary contacts. The campaign fixture starts at the
// last instant of a travelling ember. Endless uses both a patch and an Imp bolt.
async function fireContact(page,projectile=false,dt=0){
  await page.evaluate(({projectile,dt})=>{
    const s=grimRun.scene.scenes[0],p=s.player;
    if(s.forestRoute){p.ashPhase='travel';p.ashMs=1380-dt;}
    else if(projectile)s.fireballs=[{x:p.x,y:p.y-32,vx:0,vy:0,ageMs:0}];
    else s.obstacles=[GRIM_CORE.obstacle('fire',p.x,s.terrain.groundAt(p.x))];
    s.update(0,dt);
  },{projectile,dt});
}

const timers = page=>page.evaluate(()=>{
  const s=grimRun.scene.scenes[0];
  return {reload:s.gunCooldownMs,shield:s.player.fireproofCooldownMs,hp:s.player.hp,wallet:s.meta.souls};
});

async function interrupt(page,h,campaign,muted){
  await tap(page,'crossbow-btn');await hear(page,muted,'bow-shot');await step(page,8);
  const before=await timers(page);
  assert(before.reload>0 && before.shield>0);
  await tap(page,'pause-btn');await step(page,65);assert.deepEqual(await timers(page),before);
  const v=page.viewportSize();
  await page.setViewportSize({width:v.height,height:v.width});
  await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,v.height);
  if(campaign){
    await tap(page,'campaign-save-menu');await h.boot(page);await observe(page);
    await h.openChapters(page);await tap(page,'campaign-ashlands');
  }
  await h.resume(page);
  // Endless uses a frozen countdown on resume.
  if(!campaign)await page.evaluate(()=>{const s=grimRun.scene.scenes[0];while(s.state==='countdown')s.update(0,200);});
  assert.deepEqual(await timers(page),before);
  await readable(page,'fire-shield-status','Fire shield · '+Math.ceil(before.shield/1000)+'s');
  assert.match(await page.locator('#crossbow-btn').getAttribute('aria-label'),/recharging/);
  await hear(page,muted);
}

async function shields(page,h,campaign,muted){
  for(const [rank,seconds] of [0,10,8,6,4].entries()){
    await equipment(page,2,rank);
    if(rank)await readable(page,'fire-shield-status','Fire shield ready');
    await fireContact(page);
    if(!rank){
      await readable(page,'health-notice',(campaign?'Wraith eruption':'Fire')+' · −1 HP');
      await hear(page,muted,'damage');continue;
    }
    const fresh=await timers(page);
    assert.equal(fresh.shield,seconds*1000);assert.equal(fresh.hp,3);
    await readable(page,'trail-result','Fire shield held');
    await readable(page,'fire-shield-status','Fire shield · '+seconds+'s');
    await hear(page,muted,'fire-block');
    if(rank===2)await interrupt(page,h,campaign,muted);
    const elapsedFrames=rank===2?8:0;
    await step(page,30-elapsedFrames);
    await fireContact(page,true);
    await readable(page,'health-notice',(campaign?'Wraith eruption':'Fireball')+' · −1 HP');
    await hear(page,muted,'damage');
    await step(page,seconds*60-31);
    if(rank===2)await hear(page,muted,'rapid-ready');
    await readable(page,'fire-shield-status','Fire shield · 1s');
    await step(page,1);
    assert.deepEqual(await timers(page),{reload:0,shield:0,hp:2,wallet:fresh.wallet});
    await readable(page,'fire-shield-status','Fire shield ready');
    await hear(page,muted,'shield-ready');
    await fireContact(page,true);await hear(page,muted,'fire-block');
    assert.equal((await timers(page)).hp,2);
  }
  // A fire hit on the recharge frame spends it immediately. No false ready chime.
  await step(page,239);await fireContact(page,true,frame);
  await hear(page,muted,'fire-block');
  await readable(page,'fire-shield-status','Fire shield · 4s');
}

async function lavaFall(page,rank,hp,charging,basalt=false){
  return page.evaluate(({rank,hp,charging,basalt})=>{
    const s=grimRun.scene.scenes[0],p=s.player,C=GRIM_CONFIG;
    const group=basalt?s.terrain.sequences[0]:s.terrain.sequences.find(g=>g.startX>=s.startX+8000*C.pxPerMeter);
    const gap=s.terrain.sectionAt(group.startX+1);
    if(gap.kind!=='gap')throw Error('Expected an open gap');
    p.x=(gap.start+gap.end)/2;p.y=s.terrain.anchorAt(p.x)+C.abyssFallDepthPx+2;
    Object.assign(p,{grounded:false,onSoulPlatform:false,velocityY:350,invulMs:0,hp});
    s.powerManager.levels.infernalBoots=rank;p.fireproofCooldownMs=charging?2300:0;
    if(!basalt)s.hasTeleported=s.shrineClaimed=true;
    s.distance=(p.x-s.startX)/C.pxPerMeter;
    s.refreshHud();s.update(0,1);
    return {hp:p.hp,state:s.state,left:p.fireproofCooldownMs,respawnX:group.respawnX,x:p.x};
  },{rank,hp,charging,basalt});
}

async function falls(page,muted,basalt){
  for(const rank of basalt?[0,4]:[0,1,2,3,4]){
    for(const charging of rank&&!basalt?[false,true]:[false]){
      const r=await lavaFall(page,rank,3,charging,basalt);
      assert.equal(r.state,'respawning');assert.equal(r.x,r.respawnX);
      assert.equal(r.left,charging?2299:0);
      const damage=rank||basalt?1:2;assert.equal(r.hp,3-damage);
      await readable(page,'health-notice',basalt?'Broken basalt · −1 HP':rank?'Lava · −1 HP · Boots saved 1 HP':'Lava · −2 HP');
      await hear(page,muted,rank&&!basalt?'lava-guard':'damage');
      await step(page,6,250);
    }
  }
  if(!basalt){
    const r=await lavaFall(page,4,1,true);assert.equal(r.state,'dying');
    await readable(page,'health-notice','Fallen · Lava · −1 HP');await hear(page,muted,'fallen');
  }
}

async function furnace(page,muted){
  await equipment(page,0,4);
  await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.enter());
  for(const [phase,field] of [['carry','hotHit'],['blast','blastHit']]){
    const hit=await page.evaluate(({phase,field})=>{
      const s=grimRun.scene.scenes[0],b=s.campaign.guardian,p=s.player,f=s.campaign.encounter;
      Object.assign(b,{phase,ms:0,hot:1,destination:1,[field]:false});
      p.x=f.hearth(b,1);p.y=s.terrain.anchorAt(p.x);p.grounded=true;p.invulMs=0;
      s.update(0,1000/60);s.update(0,1000/60);
      return [p.hp,b[field]];
    },{phase,field});
    assert.deepEqual(hit,[phase==='carry'?3:2,true]);
    await hear(page,muted,phase==='carry'?'fire-block':'damage');
    if(phase==='carry')await readable(page,'fire-shield-status','Fire shield · 4s');
    else await readable(page,'health-notice','Hearth eruption · −1 HP');
  }
}

module.exports=async function(browser,h){
  for(const campaign of [true,false])for(const muted of [false,true]){
    const ctx=await browser.newContext({viewport:muted?{width:768,height:832}:{width:344,height:882},
      hasTouch:true,reducedMotion:muted?'reduce':'no-preference',ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
    const errors=[];ctx.on('weberror',e=>errors.push(e.error().message));
    try{
      await ctx.addInitScript(muted=>{
        if(!location.protocol.startsWith('http'))return;
        localStorage.setItem('grimRun.musicMuted','1');localStorage.setItem('grimRun.actionSoundsMuted',muted?'1':'0');
      },muted);
      const page=await ctx.newPage();await h.boot(page);await observe(page);
      if(campaign){
        await page.evaluate(()=>{
          localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({crystals:{cleared:true},ashlands:{cleared:true}}));
          localStorage.setItem('grim-run-ashlands-intro-seen','1');localStorage.setItem('grim-run-lava-intro-seen','1');
        });
        await h.openChapters(page);await tap(page,'campaign-ashlands');
      }else{await tap(page,'home-enter-btn');await tap(page,'start-btn');}
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas'),process.env.GRIM_RENDERER||'canvas');
      await reloads(page,muted);await shields(page,h,campaign,muted);
      if(campaign){
        await furnace(page,muted);
        await h.boot(page);await observe(page);await h.openChapters(page);await tap(page,'campaign-lava');
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      }
      await falls(page,muted,campaign);assert.deepEqual(errors,[]);
      console.log(campaign?'Campaign':'Endless',muted?'muted':'audible','all reload and shield ranks, fire contacts and falls passed');
    }finally{await ctx.close();}
  }
};
