'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  global.window={GRIM_CONFIG:{reaperXRatio:.32},GRIM_CORE:{
    collisionBox:(x,y)=>({x:x-20,y:y-79,width:42,height:79})}};
  function setup(width,hard,dir,slot,hp=7){
    const f=Object.create(ForestGuardian.prototype);
    const b={overhaul:2,phase:'wind',ms:250,pass:0,standX:1000,anchor:dir<0?1:0,dir,
      facing:-dir,armed:-1,spent:-1,hp,maxHp:hard?9:7,lastSwing:-1,flash:0,cuts:0};
    const c=f.campaign={briarBow:true,guardian:b,routeVersion:4,hard};
    const p={hp:3,grounded:true,y:400,invulMs:0};
    const s=f.scene={width,height:width<500?882:390,elapsed:1,campaign:c,player:p,state:'playing',
      ui:{arenaDirection:0},terrain:{anchorAt:()=>400},swingSequence:0,puff(){},takeDamage(){p.hp--;}};
    const cues=[];
    window.GRIM_ACTION_AUDIO={play:key=>cues.push(key)};
    f.trail={observe(){}};
    const post=f.vinePoint(b,slot).x;
    p.x=post+dir*48;
    const hits=box=>Math.abs(box.x+box.width/2-(b.facing<0?2*p.x-post:post))<.01;
    const cut=()=>{s.swingSequence++;f.beginSwing(b);f.cut(hits);f.cut(hits);};
    const tick=(dt,rate=1)=>{s.elapsed+=dt;f.move(dt);f.step(1000*dt*rate);};
    const back=()=>{s.ui.arenaDirection=dir;for(let i=0;i<14;i++)tick(1/60);s.ui.arenaDirection=0;};
    return {f,b,s,p,c,post,cut,tick,back,cues};
  }
  let trials=0;
  for(const w of [344,390,680,844,1280])for(const hard of [false,true])
    for(const dir of [-1,1])for(const slot of [0,1])for(const hz of [30,60,90,120])
      for(const rate of [1,.48,.3])for(const hp of [1,7]){
        const {f,b,s,p,cut,tick,cues}=setup(w,hard,dir,slot,hp);
        cut();
        assert.equal(b.armed,slot);
        const original=b.bow;
        s.ui.arenaDirection=dir;
        for(let i=0;i<hz*.23;i++)tick(1/hz,rate);
        assert(b.bow.ready&&!original.ready,'draw must leave earlier snapshots unchanged');
        const start=p.x;
        s.ui.arenaDirection=0;
        b.ms=f.duration(b)-400;
        cut();
        const saved=b.bow;
        for(let i=0;i<hz*.30;i++)tick(1/hz,rate);
        assert.equal(b.hp,hp,'wait for the thorn to arrive');
        assert(!saved.flying&&b.bow.flying);
        assert((start-p.x)*dir>0,'spring toward the post');
        const width=w===344?844:344;
        s.width=width;s.height=width<500?882:390;
        f.resizeArena(b,p,w,width);
        for(let i=0;i<Math.ceil(hz*.35)-Math.ceil(hz*.30);i++)tick(1/hz,rate);
        assert.equal(b.hp,hp-1);assert.equal(p.briarHits,1);
        assert.equal(b.phase,hp===1?'fall':'wind');
        assert.deepEqual(cues.filter(k=>k.startsWith('briar-')),['briar-draw','briar-loose','briar-hit']);
        for(let i=0;i<12*hz&&b.phase!=='open'&&b.phase!=='cleared';i++)tick(1/hz,rate);
        assert.equal(b.phase,hp===1?'cleared':'open');
        assert.equal(b.hp,hp===1?0:5);
        assert.equal(p.hp,3);
        assert.equal(p.briarHits,1);
        trials++;
      }
  for(const mode of ['legacy','short','wrong way','slide','jump','rush','slack','late','bolt','charge']){
    const {f,b,c,p,s,cut,tick,back}=setup(844,false,-1,0);
    if(mode==='legacy')c.briarBow=false;
    if(mode==='charge'){b.phase='bound';b.ms=12;}
    if(mode==='bolt')f.strike(f.target());
    else cut();
    if(mode==='wrong way'){s.ui.arenaDirection=1;tick(.06);}
    else if(mode!=='short')back();
    if(mode==='slide')s.lowProfile=true;
    if(mode==='jump')p.grounded=false;
    if(mode==='rush')s.graveRush={};
    if(mode==='slack'){s.ui.arenaDirection=1;tick(.15);}
    if(mode==='late')b.ms=f.duration(b)-399;
    cut();assert.equal(b.bow?.shot,undefined,mode);
    assert.equal(b.hp,7,mode);
  }
  for(const phase of ['hoof','burr']){
    const {f,b,cut,back,tick,p}=setup(390,true,1,1);
    b.phase=phase;cut();assert(b.bowPending&&!b.bow);
    while(b.phase!=='wind')f.transition(b);
    back();cut();tick(.15);
    p.grounded=false;tick(.05);
    const x=p.x;tick(.17);
    assert.equal(p.x,x,'jump breaks the pull');
    assert.equal(p.briarHits,1,'an airborne thorn finishes its flight');
  }
  console.log('Briar Bow:',trials,'shots across both posts and directions, rotation, slow time, misses and early snares passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
