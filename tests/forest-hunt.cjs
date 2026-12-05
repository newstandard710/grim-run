'use strict';
const assert = require('node:assert/strict');

(async () => {
  const {ForestGuardian} = await import('../assets/campaign/forest-hunt.js');
  const {hartPose, rollingBurr, chargeBurr} = await import('../assets/campaign/forest-hunt-art.js');
  global.window = {
    GRIM_CONFIG:{reaperXRatio:.32, damageInvulnerabilityMs:1100},
    GRIM_CORE:{collisionBox:(x,y,low)=>low?{x:x-27,y:y-29,width:56,height:29}:{x:x-20,y:y-79,width:42,height:79}}
  };
  function encounter(width,hard) {
    const f=Object.create(ForestGuardian.prototype);
    const p={x:1000,y:400,hp:3,attackMs:0,invulMs:0};
    f.scene={width,height:390,player:p,state:'playing',terrain:{anchorAt:()=>400},ui:{arenaDirection:0},
      swingSequence:1,puff(){},takeDamage(n){p.hp-=n;}};
    f.campaign={hard,guardian:{standX:1000,overhaul:2,arena:true,dir:-1,facing:1,
      phase:'wind',ms:300,hp:hard?9:7,maxHp:hard?9:7,anchor:1,pass:0,
      armed:-1,spent:-1,hit:false,caught:false,second:false,returning:false,cuts:0,flash:0,lastSwing:-1}};
    return f;
  }
  for (const width of [344,390,680,844,1280]) for (const hard of [false,true]) {
    const f=encounter(width,hard),b=f.campaign.guardian,p=f.scene.player;
    const hp=b.hp;
    for(const dir of [-1,1])for(const slot of [0,1]){
      Object.assign(b,{phase:'wind',ms:0,dir,armed:-1,spent:-1,hp,caught:false,hit:false,cuts:0,lastSwing:-1});
      const knot=f.vinePoint(b,slot);
      p.x=knot.x-48;b.facing=1;f.scene.swingSequence++;
      const hits=box=>Math.abs(box.x+box.width/2-knot.x)<1;
      f.cut(hits);
      assert.equal(b.armed,slot);assert.equal(b.hp,hp,'cutting the knot alone deals no damage');
      b.phase='bound'; b.ms=0;
      while(b.phase==='bound') f.step(1000/30);
      assert.equal(b.phase,'snag');assert.equal(b.hp,hp-1);
      assert(Math.abs(f.world(b,b.anchor)-knot.x)<50,'antlers catch at the chosen tree');
      f.step(f.duration(b));assert.equal(b.phase,'open');
      f.cut(()=>true);assert.equal(b.hp,hp-1,'the same swing cannot cut the knot and the heart');
      for(let i=0;i<2;i++){f.scene.swingSequence++;f.cut(()=>true);f.cut(()=>true);}
      assert.equal(b.phase,'rise');assert.equal(b.hp,hp-3);
      f.step(f.duration(b));assert.equal(b.spent,slot);assert(!f.vineReady(b,slot));
      assert(f.vineReady(b,1-slot),'another gate is always available');
    }
    Object.assign(b,{phase:'bound',dir:-1,ms:0,armed:-1,spent:-1,hp:2,caught:false,returning:false});
    f.step(f.duration(b));assert.equal(b.phase,'land');f.step(f.duration(b));assert.equal(b.phase,'open');
    f.scene.swingSequence++;f.cut(()=>true);assert.equal(b.phase,'rise','an untrapped landing offers one counter');
    f.step(f.duration(b));assert(b.returning);assert.equal(b.phase,'wind','the return gets a fresh tell');
    b.phase='bound';b.ms=f.duration(b)*.99;assert.equal(f.targets(b).length,0,'a passed vine cannot catch retroactively');
    Object.assign(b,{phase:'burr',ms:310,hit:false,dir:1});const burr=rollingBurr(f,b);p.x=burr.x;p.y=400;p.invulMs=0;p.hp=3;
    f.step(1);assert.equal(p.hp,2);p.invulMs=0;f.step(1);assert.equal(p.hp,2);
    b.phase='bound';b.ms=380;const bob=chargeBurr(f,hartPose(f,b));assert.equal(bob.y+bob.radius,323);
    const saved=JSON.parse(JSON.stringify(b)),frac=(p.x-f.world(b,0))/f.span();
    f.resizeArena(b,p,width,910);f.scene.width=910;assert(Math.abs((p.x-f.world(b,0))/f.span()-frac)<.0001);
    assert.deepEqual(b,saved,'rotation keeps phase, cut, time and charge direction');
    const copy=encounter(910,hard);Object.assign(copy.campaign.guardian,saved);Object.assign(copy.scene.player,p);
    for(let i=0;i<100;i++){f.step(1000/60);copy.step(1000/60);}
    assert.deepEqual(b,copy.campaign.guardian,'mid-charge save and uninterrupted play resolve identically');
  }
  console.log('Forest hart catches, both gateposts, attack contact, missed charges and interrupted fights passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
