'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  global.window={};
  function setup(dir=1,width=844,vine=false){
    const f=Object.create(ForestGuardian.prototype),slot=dir>0?0:1;
    const p={grounded:true,hp:3,y:400,attackCooldownMs:0};
    const b={overhaul:2,standX:1000,phase:vine?'wind':'open',ms:530,pass:0,dir:-dir,
      facing:dir,armed:vine?-1:slot,spent:-1,hp:7,lastSwing:-1,flash:0,caught:!vine,cuts:0};
    const c=f.campaign={brakeCut:true,guardian:b,routeVersion:4,chaseCut:true};
    const s=f.scene={width,height:width<500?882:390,elapsed:1,campaign:c,player:p,state:'playing',
      ui:{arenaDirection:dir},terrain:{anchorAt:()=>400},swingSequence:0,puff(){}};
    f.trail={observe(){}};
    b.anchor=vine?1-slot:f.catchU(b,slot);
    p.x=(vine?f.vinePoint(b,slot):f.heart(b)).x-dir*16;
    const tap=()=>{p.attackMs=260;s.swingSequence++;f.beginSwing(b);};
    const move=dt=>{s.elapsed+=dt;p.attackMs-=dt*1000;f.move(dt);};
    return {f,p,b,c,s,tap,move,slot};
  }

  let cases=0;
  for(const dir of [-1,1])for(const w of [344,390,680,844,1280])for(const vine of [false,true]){
    const {f,p,b,s,tap,move,slot}=setup(dir,w,vine);
    tap();assert.equal(b.brake.dir,dir);
    const snapshot={...b},saved=structuredClone(b);
    move(.05);f.cut(()=>true);
    assert.equal(b.hp,7);
    assert.equal(b.armed,vine?-1:slot);
    const width=w<500?844:344;
    f.resizeArena(b,p,w,width);s.width=width;
    s.ui.arenaDirection=0;
    move(.065);
    const x=f.target().x;
    assert(Math.abs((x-p.x)*dir-68)<.001);
    f.cut(()=>false);
    assert.equal(p.brakeCuts,undefined,'a plant without blade contact cannot score');
    const blade=box=>Math.abs(box.x+box.width/2-(p.x+68))<.001;
    f.cut(blade);f.cut(blade);
    assert.equal(b.hp,vine?7:6);
    assert.equal(b.armed,slot);
    assert.equal(p.brakeCuts,1);
    assert.equal(b.brake,undefined);
    assert.deepEqual(snapshot,saved,'an earlier Rewind frame is immutable');
    s.ui.arenaDirection=dir;const before=p.x;move(.016);
    assert.equal(p.x,before,'plant through follow-through');
    p.attackMs=40;move(.016);
    assert((p.x-before)*dir>0);
    cases++;
  }
  for(const cancel of ['reverse','slide','jump','other swing','closed','rush','expired']){
    const {b,p,s,move,tap}=setup();
    tap();move(.03);
    if(cancel==='reverse')s.ui.arenaDirection=-1;
    if(cancel==='slide')p.holdSlide=true;
    if(cancel==='jump')p.grounded=false;
    if(cancel==='other swing')s.swingSequence++;
    if(cancel==='closed')b.phase='rise';
    if(cancel==='rush')s.graveRush=true;
    if(cancel==='expired')p.attackMs=0;
    move(.02);
    assert.equal(b.brake,undefined,cancel);
    assert.equal(p.brakeCuts,undefined);
  }
  for(const change of [
    ({c})=>c.brakeCut=false, ({p})=>p.grounded=false, ({s})=>s.lowProfile=true,
    ({p})=>p.holdSlide=true, ({s})=>s.graveRush=true, ({s})=>s.ui.arenaDirection=0,
    ({s})=>s.ui.arenaDirection=-1, ({p})=>p.attackCooldownMs=1,
    ({b})=>b.cuts=1, ({b})=>b.phase='bound', ({p})=>p.x-=133,
    ({b,f})=>b.ms=f.duration(b)-229
  ]){
    const match=setup();change(match);
    assert.equal(match.f.brakeTarget(match.b),undefined,String(change));
  }
  // The marked heart can move through the boots during a normal reaction.
  for(const age of [.15,.19]){
    const {f,p,b,s,tap,move}=setup();
    move(.016);
    assert(b.runIn);
    p.x=f.heart(b).x+43;
    s.ui.arenaDirection=0;
    move(age);
    tap();
    assert.equal(!!b.brake,age<.18);
  }
  const {b,tap}=setup();
  Object.assign(b,{slipped:true,ms:150,caught:false,armed:-1});
  tap();assert.equal(b.chaseSwing,1);assert.equal(b.brake,undefined);
  console.log('Brake Cut passed',cases,'rotated strikes, releases, cancellation and Chase Cut priority.');
})().catch(error=>{console.error(error);process.exitCode=1;});
