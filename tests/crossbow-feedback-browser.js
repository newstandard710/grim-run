'use strict';
const assert = require('node:assert/strict');
const {observe, readable} = require('./fixtures/run-feedback.js');
const frame = 1000/60;
const tap = (page,id) => page.locator('#'+id).tap();

async function sounds(page, muted, ...expected) {
  const {calls,starts} = await page.evaluate(() => ({
    calls:cueAudit.calls.splice(0), starts:cueAudit.starts.splice(0)
  }));
  const tracked = /^(?:flame-shot|bow-shot|bolt-ignite|bramble-burn|chain-[123]|power-blast|crawler-down|bat-down|chasm-warn|wisp-break)$/;
  assert.deepEqual(calls.filter(id => tracked.test(id)), expected);
  const played = starts.filter(v => tracked.test(v.name));
  assert.deepEqual(played.map(v=>v.name), muted ? [] : expected);
  for (const v of played) assert(v.peak>.06 && v.peak<1 && v.duration<=.5, v.name);
}

async function until(page, field, value) {
  await page.evaluate(({field,value,frame}) => {
    const s=grimRun.scene.scenes[0], draw=s.drawScene;
    s.drawScene=()=>{};
    try {
      for(let i=0;i<160 && s.state==='playing';i++) {
        if(document.getElementById(field).textContent.includes(value)) return;
        s.update(0,frame);
      }
      throw Error('Expected '+value+', saw '+document.getElementById(field).textContent+' in '+s.state);
    } finally { s.drawScene=draw; s.drawScene(); }
  }, {field,value,frame});
}

// Put uncommon combinations on a level stretch while retaining actual targeting, damage,
// burn timers, area selection, touch controls and both renderers.
async function stage(page, {power=1,chain=0,actors=[],plants=[],atGap=false}={}) {
  await page.evaluate(({power,chain,actors,plants,atGap}) => {
    const s=grimRun.scene.scenes[0],p=s.player;
    const gap=atGap && s.terrain.segments.find(v=>v.kind==='gap' && v.start>s.startX+190);
    const x=atGap?gap.start-180:s.startX;
    Object.assign(p,{x,y:s.terrain.groundAt(x),grounded:true,velocityY:0,invulMs:0,onSoulPlatform:false});
    s.distance=(x-s.startX)/GRIM_CONFIG.pxPerMeter; s.speed=GRIM_CORE.runSpeed(s.distance);
    s.clearTrailFeedback(); s.enemies=[]; s.bullets=[]; s.chainArcs=[]; s.obstacles=[]; s.fireballs=[];
    s.coins=[]; s.souls=[]; s.nextEnemySpawnX=s.nextGroundSpawnX=s.nextSnapSpawnX=s.nextEncounterX=x+3000;
    s.gunUnlocked=true; s.gunCooldownMs=0; s.blastCooldownMs=0;
    Object.assign(s.powerManager.levels,{powerShot:power,chainShot:chain});
    s.refreshHud(); s.ui.showGunCooldown(0);
    const reach=Math.min(330,s.width*(1-GRIM_CONFIG.reaperXRatio)-30);
    // The normal spawner spaces new enemies apart. Place its actors together to exercise a ricochet.
    const enemies=actors.map(([kind,position,hp])=>{
      if(!s.trySpawnCombat(x+90,kind))throw Error('Failed to stage '+kind);
      const actor=s.enemies.pop(); actor.x=x+reach*position;
      if(hp!==undefined)actor.hp=hp;
      return actor;
    });
    s.enemies=enemies;
    for(const [type,dx] of plants) {
      const ox=x+dx,baseY=s.terrain.anchorAt(ox);
      if(type==='airBramble')s.obstacles.push({type,x:ox,y:baseY-215,baseY,width:80,height:143,variant:0});
      else if(type==='snappingBramble')s.obstacles.push({type,x:ox,y:baseY-62,width:62,height:62,variant:0});
      else s.obstacles.push(GRIM_CORE.obstacle(type,ox,baseY));
    }
    s.syncWorldScroll(); s.drawScene();
  },{power,chain,actors,plants,atGap});
}

async function campaignWisp(page,h,muted) {
  const meters=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];
    s.powerManager.apply('powerShot',s.player); s.powerManager.apply('chainShot',s.player); s.refreshHud();
    return (s.forestRoute.wisps[0]-s.startX)/GRIM_CONFIG.pxPerMeter;
  });
  await h.touchApproach(page,meters-3);
  await page.evaluate(frame=>{
    const s=grimRun.scene.scenes[0]; for(let i=0;i<60 && !s.campaign.encounter.target();i++)s.update(0,frame);
    if(!s.campaign.encounter.target())throw Error('Wisp never arrived');
  },frame);
  await tap(page,'crossbow-btn');
  await until(page,'trail-result','Wisp dispersed');
  await readable(page,'trail-result','Wisp dispersed');
  await sounds(page,muted,'flame-shot','wisp-break');
}

async function burn(page,h,campaign,muted) {
  await stage(page,{actors:[['crawler',.99,3]]});
  await tap(page,'crossbow-btn'); await tap(page,'crossbow-btn');
  assert.deepEqual(await page.evaluate(()=>grimRun.scene.scenes[0].bullets.map(b=>[b.kind,b.flame,b.damage])),[['enemy',true,2]]);
  await until(page,'trail-result','Crawler burning');
  await sounds(page,muted,'flame-shot','bolt-ignite');
  const state=()=>page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],e=s.enemies[0];
    return [e.hp,e.burnMs,s.gunCooldownMs,s.elapsed,s.player.x,s.player.hp,s.meta.souls,s.rng.state];
  });
  const burning=await state();
  assert.deepEqual(burning.slice(0,2),[1,700]);
  if(campaign) {
    await tap(page,'pause-btn'); await tap(page,'campaign-save-menu');
    const {width,height}=page.viewportSize(); await page.setViewportSize({width:height,height:width});
    await h.boot(page); await observe(page); await h.openChapters(page); await tap(page,'campaign-tundra');
    await page.locator('#pause-screen').waitFor(); await h.resume(page);
    assert.deepEqual(await state(),burning);
    await readable(page,'trail-result','Crawler burning'); await sounds(page,muted);
  }
  await h.advance(page,'frames',41);
  assert.equal((await state())[0],1);
  await until(page,'trail-result','Burn · Crawler down');
  await sounds(page,muted,'crawler-down');
  await stage(page,{plants:[['airBramble',140]]});
  await tap(page,'crossbow-btn');
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].bullets[0].kind),'free');
  await sounds(page,muted,'flame-shot');
  for(const [power,type,text] of [[1,'bramble','Bramble burned'],[1,'snappingBramble','Snapping bramble burned'],[2,'airBramble','Hanging bramble burned']]) {
    await stage(page,{power,plants:[[type,140]]});
    await tap(page,'crossbow-btn'); await until(page,'trail-result',text);
    await sounds(page,muted,'flame-shot','bramble-burn');
  }
}

async function chains(page,h,muted) {
  for(const rank of [1,2,3]){
    const actors=[['bat',.42],['skeletalBat',.61,3],['bat',.78],['bat',.96],['crawler',.5,3]];
    await stage(page,{chain:rank,actors});
    await tap(page,'crossbow-btn');
    await until(page,'trail-result','Chain Shot');
    const summary=rank===1?'1 wounded':(rank-1)+' down, 1 wounded';
    await readable(page,'trail-result','Bat down / Chain Shot · '+summary);
    await sounds(page,muted,'flame-shot','bat-down','chain-'+rank);
    assert.deepEqual(await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];
      return [s.enemies.find(e=>e.kind==='skeletalBat').hp,s.enemies.find(e=>e.kind==='crawler').hp,s.chainArcs.length];
    }),[1,3,rank]);
    const restored=await page.evaluate(frame=>{
      const s=grimRun.scene.scenes[0],snapshot=s.worldSnapshot();
      for(let i=0;i<17;i++)s.update(0,frame);
      s.applyRewindSnapshot(snapshot); s.drawScene();
      return s.chainArcs.map(a=>a.lifeMs);
    },frame);
    assert.deepEqual(restored,Array(rank).fill(250));
    await readable(page,'trail-result','Bat down / Chain Shot · '+summary);
    await sounds(page,muted);
  }
  await stage(page,{power:0,chain:3,actors:[['skeletalBat',.67]]});
  await tap(page,'crossbow-btn'); await until(page,'trail-result','Skeletal bat hit');
  await sounds(page,muted,'bow-shot');
}

// Tap the actual warning source and the game's weapon submix into two meter channels.
// Accumulate RMS only in audio blocks in which both signals are present.
async function meterOverlap(page) {
  // The preceding fixture reset the ten-second blast cooldown. Its audio is
  // still on the same weapon bus even though the simulation has moved on.
  await page.waitForFunction(() => cueAudit.active.size === 0);
  await page.evaluate(async()=>{
    const audio=GRIM_ACTION_AUDIO,ctx=audio.context,merge=ctx.createChannelMerger(2);
    const code=`registerProcessor('bow-overlap',class extends AudioWorkletProcessor {
      constructor(){super();this.sums=[0,0];this.blocks=0;
        this.port.onmessage=()=>this.port.postMessage({sums:this.sums,blocks:this.blocks});}
      process(inputs){const [a,b]=inputs[0];
        if(a&&b){let x=0,y=0;for(let i=0;i<a.length;i++){x+=a[i]*a[i];y+=b[i]*b[i];}
          if(x>1e-9&&y>1e-9){this.sums[0]+=x;this.sums[1]+=y;this.blocks++;}}
        return true;}
    });`;
    const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
    try{await ctx.audioWorklet.addModule(url);}finally{URL.revokeObjectURL(url);}
    const meter=new AudioWorkletNode(ctx,'bow-overlap',{channelCount:2,channelCountMode:'explicit'});
    merge.connect(meter).connect(ctx.destination);
    const original=audio.play,connect=AudioBufferSourceNode.prototype.connect;
    let cue,armed=true;
    audio.play=function(name,...args){cue=name;try{return original.call(this,name,...args);}finally{cue=null;}};
    AudioBufferSourceNode.prototype.connect=function(dest,...args){
      const value=connect.call(this,dest,...args);
      if(cue==='power-blast'&&armed){dest.connect(merge,0,0);armed=false;}
      if(cue==='chasm-warn')connect.call(this,merge,0,1);
      return value;
    };
    window.readBowMix=()=>new Promise(resolve=>{
      meter.port.onmessage=({data})=>resolve(data);meter.port.postMessage('read');
    });
  });
}

async function blasts(page,h,muted) {
  await stage(page,{power:3,actors:[['crawler',.75,3]]});
  await h.advance(page,'frames',1);
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].blastCooldownMs),0);
  await sounds(page,muted);
  await stage(page,{power:3,actors:[['skeletalBat',.8,3],['crawler',.55,3]],plants:[['rock',100],['bramble',145]]});
  await h.advance(page,'frames',1);
  await readable(page,'trail-result','Power Shot · 2 cleared, 1 wounded');
  assert.deepEqual(await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];return [s.blastCooldownMs,s.enemies[0].hp,s.enemies[1].hp];
  }),[10000,1,3]);
  await h.advance(page,'frames',3); await sounds(page,muted,'power-blast');
  // The bolt lands on the frame the passive blast recharges. Keep all three outcomes.
  await stage(page,{power:3,chain:1,actors:[['bat',.45],['skeletalBat',.8,3]],plants:[['rock',145]]});
  await tap(page,'crossbow-btn');
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],b=s.bullets[0];
    b.x=b.ref.x; b.y=b.ref.y; s.blastCooldownMs=1;
  });
  await h.advance(page,'frames',1);
  await readable(page,'trail-result','Bat down / Chain Shot · 1 wounded / Power Shot · 2 cleared');
  await sounds(page,muted,'flame-shot','bat-down','chain-1','power-blast');
  await stage(page,{power:3,atGap:true,plants:[['rock',75]]});
  if(!muted)await meterOverlap(page);
  await h.advance(page,'frames',1);
  await readable(page,'trail-warning','Chasm ahead');
  await readable(page,'trail-result','Power Shot · 1 cleared');
  await sounds(page,muted,'power-blast','chasm-warn');
  if(!muted) {
    await page.waitForTimeout(395);
    const {blocks,sums}=await page.evaluate(()=>readBowMix());
    const db=10*Math.log10(sums[1]/sums[0]);
    assert(blocks>=8 && db>8,'overlap '+JSON.stringify({blocks,sums,db}));
    console.log('Warning over automatic blast:',db.toFixed(1),'dB RMS in',blocks,'audio blocks');
  }
}

module.exports=async function(browser,h) {
  for(const campaign of [false,true]) for(const muted of [false,true]){
    const viewport=muted?{width:768,height:832}:{width:344,height:882};
    const ctx=await browser.newContext({viewport,hasTouch:true,reducedMotion:muted?'reduce':'no-preference',
      ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
    const errors=[];ctx.on('weberror',e=>errors.push(e.error().message));
    try{
      await ctx.addInitScript(muted=>{
        if(!location.protocol.startsWith('http'))return;
        localStorage.setItem('grimRun.musicMuted','1');
        localStorage.setItem('grimRun.actionSoundsMuted',muted?'1':'0');
      },muted);
      const page=await ctx.newPage();await h.boot(page);await observe(page);
      if(campaign){
        await page.evaluate(()=>{
          localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({forest:{cleared:true},foothills:{cleared:true}}));
          localStorage.setItem('grim-run-tundra-intro-seen','1');
        });
        await h.openChapters(page);await tap(page,'campaign-tundra');
      }else{await tap(page,'home-enter-btn'); await tap(page,'start-btn');}
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas'),process.env.GRIM_RENDERER||'canvas');
      if(campaign)await campaignWisp(page,h,muted);
      await burn(page,h,campaign,muted); await chains(page,h,muted); await blasts(page,h,muted);
      assert.deepEqual(errors,[]);
      console.log(campaign?'Tundra':'Endless',muted?'muted':'audible','crossbow outcomes passed');
    }finally{await ctx.close();}
  }
};
