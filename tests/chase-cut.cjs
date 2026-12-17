'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');

(async()=>{
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const world=global.window={};world.window=world;
  const html=fs.readFileSync(__dirname+'/../index.html','utf8');
  for(const [,body] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
    if(body.includes('window.GRIM_CONFIG =')||body.includes('scope.GRIM_CORE ='))vm.runInNewContext(body,world);
  }
  const core=world.GRIM_CORE;
  function fight(width=844,dir=1,hard=false,hp=7){
    const f=Object.create(ForestGuardian.prototype);
    const b={standX:1000,dir,phase:'bound',ms:0,anchor:dir>0?0:1,hp,maxHp:hard?9:7,armed:-1,
      spent:-1,overhaul:2,flash:0,hit:false,caught:false,cuts:0,facing:-dir,lastSwing:-1};
    const p={grounded:true,sliding:true,y:400,hp:3,attackCooldownMs:0,attackMs:0,invulMs:0};
    const c=f.campaign={hard,guardian:b,chaseCut:true,mothlight:true,routeVersion:4};
    const s=f.scene={player:p,campaign:c,width,height:390,terrain:{anchorAt:()=>400},ui:{arenaDirection:0},
      swingSequence:0,elapsed:1,state:'playing',get lowProfile(){return p.sliding;},puff(){},takeDamage(){p.hp--;}};
    p.x=f.world(b,.5);f.trail=new ThornTrail(s);
    const pass=()=>{while(b.phase==='bound')f.step(1000/60);};
    const cut=()=>{p.attackMs=260;s.swingSequence++;f.beginChase(b);};
    return {s,f,p,b,c,pass,cut};
  }

  for(const reason of ['old','invulnerable','outside','hit','stood up','tuck','trap','rush']){
    const {s,f,p,b,c,pass}=fight();
    if(reason==='old')c.chaseCut=false;
    if(reason==='invulnerable')p.invulMs=1100;
    if(reason==='outside')p.x=f.bounds(b).left;
    if(reason==='tuck')p.grounded=false;
    if(reason==='hit')p.sliding=false;
    if(reason==='trap')b.armed=1;
    if(reason==='rush')s.graveRush=true;
    if(reason==='stood up'){
      while(!b.slipped&&b.phase==='bound')f.step(8);
      assert(b.slipped);p.sliding=false;
    }
    pass();f.step(f.duration(b));
    assert(!f.chaseReady(b),reason);
    assert.equal(p.hp,['hit','stood up'].includes(reason)?2:3);
  }
  for(const width of [344,390,680,844,1280])for(const dir of [-1,1])for(const hard of [true,false])
    for(const hp of [1,2,3,7]){
      const {s,f,p,b,pass,cut}=fight(width,dir,hard,hp);
      p.rescues=1;
      pass();assert.equal(b.phase,'land');assert(!f.chaseReady(b));
      f.step(290);assert(f.chaseReady(b));cut();assert(!p.sliding);assert(!f.chaseReady(b));
      s.elapsed+=.06;f.move(.06);f.step(60);
      assert.equal(b.hp,hp);
      const next=width===344?844:344;
      f.resizeArena(b,p,width,next);s.width=next;
      Object.assign(b,JSON.parse(JSON.stringify(b)));
      s.elapsed+=.04;f.move(.04);f.step(40);f.cut(()=>true);
      assert.equal(b.hp,hp,'no impact before the lunge arrives');
      s.elapsed+=.04;f.move(.04);f.step(40);
      assert.equal(b.facing,dir);
      assert(Math.abs((f.heart(b).x-p.x)*dir-78)<.001);
      f.cut(()=>false);assert.equal(b.hp,hp,'never award damage just for moving');
      const swing=()=>f.cut(box=>core.overlaps(core.attackBox(p.x,p.y),box));
      swing();swing();
      assert.equal(b.hp,Math.max(0,hp-2));assert.equal(b.chaseDamage,Math.min(hp,2));
      assert.equal(p.chaseHits,1);assert.equal(b.phase,hp<=2?'fall':'rise');
      assert.equal(!!b.echoMs,hp>2);
      if(hp>2){
        f.step(b.echoMs);assert.equal(b.hp,hp-3);assert.equal(p.echoHits,1);
        if(hp===3)assert.equal(b.phase,'fall');
      }
    }

  {
    const {f,b,p,pass,cut}=fight();
    pass();f.step(380);f.step(520);assert(!f.chaseReady(b));
    cut();f.cut(()=>true);
    assert.equal(b.hp,6,'a late hit is an ordinary single cut');assert(!p.chaseHits);
    f.startBound(b);assert(!b.slipped);
  }
  {
    const {f,b,p,pass,cut}=fight();
    pass();f.step(380);cut();f.strike(f.target());
    assert.equal(b.hp,6,'a bolt never gets the Scythe bonus');assert(!p.chaseHits);
  }
  {
    const {f,b,p,pass,cut}=fight();
    pass();f.step(380);cut();p.grounded=false;
    assert(!f.chasing(b),'jump releases movement');
  }
  console.log('Chase Cut passed dodge eligibility, 80 rotated strikes, timing, blade contact, echoes and finishes.');
})().catch(error=>{console.error(error);process.exitCode=1;});
