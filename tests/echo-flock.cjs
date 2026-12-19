'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {markRoosts,EchoFlock}=await import('../assets/campaign/echo-flock.js');
  global.window={GRIM_CORE:{makeRng(seed){
    return {integer(lo,hi){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return lo+Math.floor(seed/4294967296*(hi-lo+1));}};
  }}};
  const origin=200,unit=12;
  for(const hard of [false,true])for(let seed=1;seed<=10000;seed++){
    const route=forestRoute(seed,origin,unit,'caves',3,hard);
    const marked=markRoosts(route,origin,unit);
    assert.equal(marked.size,5);
    const stops=[...route.spiders,...route.encounters.keys(),...route.gaps.map(a=>a.x)];
    for(const [x,{row,rock}] of marked){
      assert(route.spiders.includes(x));
      if(row<2){assert.equal(rock,undefined);continue;}
      assert.equal(route.encounters.get(rock).type,'rock');
      assert(rock>=x+30*unit&&rock<=x+40*unit);
      assert(!stops.some(next=>next>rock&&next-rock<90*unit));
      if(row>=3)assert(rock+90*unit<=origin+(row*route.vendorInterval-28)*unit);
    }
  }
  const scene={width:344,speed:310,terrain:{anchorAt:()=>300},player:{x:0},
    forestRoute:{roosts:new Map([[100,{row:0}],[1300,{row:1}]])},
    trailCounter(){},puff(){},swingSequence:1,goldCollected:0,coinCount:0};
  const flock=new EchoFlock(scene),p=scene.player;
  flock.wake(15);assert(!p.flock);
  p.spiderHit=true;flock.wake(100);assert(!p.flock);
  p.spiderHit=false;flock.wake(100);
  const before={...p};
  assert.equal(flock.target(),null);
  flock.step(900);
  const shot=flock.target();
  assert.equal(shot.id,'echo-0-0');
  assert.equal(flock.target('silk-1'),null);
  flock.cut(()=>true);assert(!p.echoHits);
  flock.step(130);
  assert.equal(flock.target(),null);
  assert.equal(flock.target(shot.id).id,shot.id,'a bolt launched on the last frame still connects');
  flock.hit(shot);flock.hit(shot);
  assert.equal(before.flock.ms,0);
  assert.equal(p.echoClears,1);assert.equal(scene.goldCollected,1);
  flock.wake(1300);flock.step(500);flock.cut(()=>true);
  assert.equal(p.flock.index,0,'spider swing cannot hit a second time');
  scene.swingSequence++;
  flock.cut(()=>false);assert.equal(p.flock.index,0);
  assert.equal(flock.target(),null,'divers ignore bolts');
  flock.cut(()=>true);
  const snapshot={...p};
  assert.equal(p.flock.index,1);
  flock.step(800);
  assert.equal(flock.target(shot.id),null);
  const late=flock.target();
  flock.step(1000);flock.hit(late);
  assert(!p.flock);assert.equal(scene.coinCount,1,'no partial reward');
  assert.equal(snapshot.flock.ms,500);
  Object.assign(p,snapshot);
  flock.step(800);flock.hit(flock.target());
  assert.deepEqual([p.echoHits,p.echoClears,scene.goldCollected,scene.coinCount],[3,2,2,2]);
  flock.wake(100);scene.graveRush={};flock.step(10);assert(!p.flock);
  console.log('Echo Flock passed 20,000 Caves routes, late bolts, misses, snapshot and reward checks.');
})().catch(error=>{console.error(error);process.exitCode=1;});
