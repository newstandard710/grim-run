'use strict';
const assert=require('node:assert/strict');
(async()=>{
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  function fight({hard=false,hp=7,caught=true,enabled=true,ms=460,rescues=0}={}){
    const f=Object.create(ForestGuardian.prototype);
    const b={overhaul:2,phase:'open',standX:1000,ms,hp,maxHp:hard?9:7,dir:-1,facing:1,
      anchor:.25,cuts:0,lastSwing:-1,pass:0,armed:caught?0:-1,caught,flash:0};
    const p={x:965,y:400,grounded:true,rescues};
    const c=f.campaign={guardian:b,hard,heartwoodBreak:enabled,routeVersion:4,mothlight:true};
    const s=f.scene={width:844,height:390,campaign:c,player:p,state:'playing',elapsed:1,
      swingSequence:0,terrain:{anchorAt:()=>400},puff(){}};
    f.trail=new ThornTrail(s);
    const sounds=[];
    global.window={GRIM_ACTION_AUDIO:{play:name=>sounds.push(name)}};
    const tap=()=>{s.swingSequence++;f.beginSwing(b);};
    const hit=()=>{f.cut(()=>true);f.cut(()=>true);};
    const tick=dt=>{s.elapsed+=dt/1000;f.step(dt);};
    return {f,b,p,s,sounds,tap,hit,tick};
  }

  for(const hard of [false,true])for(const hp of [2,3,4,7])for(const delay of [350,499,500,650,900,901,1000]){
    const {b,p,f,sounds,tap,hit,tick}=fight({hard,hp,ms:hard?1970:2370});
    tap();hit();assert.equal(b.hp,hp-1);
    const strong=delay>=500&&delay<=900;
    assert.equal(f.duration(b)-b.ms,1250,'a late first hit pins the full follow-up');
    tick(delay);tap();
    // Judge input even when the blade lands on the opposite side of the edge.
    tick(140);f.cut(()=>false);assert.equal(b.hp,hp-1);
    hit();assert.equal(b.hp,Math.max(0,hp-(strong?3:2)));
    assert.equal(b.phase,b.hp?'rise':'fall');
    assert.equal(p.heartBreaks||0,+strong);
    assert.equal(sounds.filter(n=>n==='heart-break').length,+strong);
    assert.equal(sounds.filter(n=>n==='heart-pulse').length,+(delay+140>=500));
  }
  for(const which of ['old','first bolt','second bolt','miss','expired','untrapped']){
    const {b,p,f,sounds,tap,hit,tick}=fight({enabled:which!=='old',caught:which!=='untrapped'});
    if(which==='first bolt')f.strike(f.target());else {tap();hit();}
    if(which==='untrapped'){assert.equal(b.phase,'rise');assert.equal(b.pulseAt,undefined);continue;}
    tick(600);tap();
    if(which==='second bolt')f.strike(f.target());
    else if(which==='miss'){f.cut(()=>false);tick(450);tap();hit();}
    else if(which==='expired'){
      tick(f.duration(b)-b.ms);assert.equal(b.phase,'rise');
      assert.equal(b.breakSwing,undefined);assert.equal(b.pulseAt,undefined);continue;
    }else hit();
    assert.equal(b.hp,5,which);assert(!p.heartBreaks);
    if(['old','first bolt'].includes(which))assert(!sounds.includes('heart-pulse'));
  }
  for(const hp of [2,4,5,7]){
    const {b,p,tap,hit,tick}=fight({hp,rescues:2});
    tap();hit();tick(200);
    if(hp===2){assert.equal(b.phase,'fall');assert(!p.heartBreaks);continue;}
    tick(400);tap();hit();tick(200);
    assert.equal(p.heartBreaks,1);
    assert.equal(b.hp,Math.max(0,hp-5));
    assert.equal(p.echoHits,hp>4?2:1);
    if(!b.hp)assert.equal(b.phase,'fall');
  }
  console.log('Heartwood Break passed timing boundaries, late pins, misses, saved rules, bolt isolation, moths and lethal hits.');
})().catch(error=>{console.error(error);process.exitCode=1;});
