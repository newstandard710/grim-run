'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('scope.GRIM_TERRAIN=')||js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))
    vm.runInNewContext(js,{window});
}

(async()=>{
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {markSlabs}=await import('../assets/campaign/slab-ride.js');
  const {BasaltColossus}=await import('../assets/campaign/basalt-causeway.js');
  function setup(hard,seed=33){
    const r=forestRoute(seed,200,12,'lava',3,hard);
    r.slabs=markSlabs(r,200,12);
    const terrain=window.GRIM_TERRAIN.makeTerrain(seed,300,200,12,r);
    const p={x:200,y:300,grounded:true,sliding:true,holdSlide:true,hp:3};
    const s={player:p,terrain,forestRoute:r,startX:200,elapsed:0,coinCount:0,goldCollected:0,
      trailCounter(){},puff(){},takeDamage(){throw Error('Unexpected fall');}};
    const c=s.campaign={scene:s,hard,slabRide:true},f=c.encounter=new BasaltColossus(c);
    return {r,p,s,c,f,ride:f.ride,terrain};
  }
  let roads=0,fists=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const {r,p,ride,terrain}=setup(hard,seed);
    assert.equal(r.slabs.size,10);
    assert.equal(r.slabs.get(200+58*12),false);
    assert.equal(r.slabs.get(200+(hard?174:164)*12),true);
    for(const gap of [r.gaps[2],r.gaps.at(-2)])assert(!r.slabs.has(gap.x));
    const count=[0,0,0,0,0];
    for(const gap of terrain.sequences){
      const x=gap.startX;
      assert.equal(!!ride.edge(x),r.slabs.has(x));
      if(!r.slabs.has(x))continue;
      count[Math.floor((x-200)/12000)]++;
      assert.equal(ride.edge(x).right,gap.endX);
      assert.equal(terrain.anchorAt(x),terrain.groundAt(gap.endX));
      assert(terrain.groundAt(x-116)!=null);
      p.x=x+1;ride.move(x-2,10);
      assert(p.slab);assert.equal(p.slab.late,r.slabs.get(x));delete p.slab;
      roads++;
    }
    assert.deepEqual(count,[2,2,2,2,2]);
  }
  for(const reason of ['rubble','air','rush','expired','released','late entry']){
    const {s,p,r,terrain,ride}=setup(false),x=r.gaps[0].x;
    if(reason==='rubble')terrain.fillGaps(x-15,x+200,0);
    if(reason==='air')p.grounded=false;
    if(reason==='rush')s.graveRush={};
    if(reason==='expired')p.sliding=false;
    if(reason==='released')p.holdSlide=false;
    p.x=x+2;ride.move(reason==='late entry'?x+1:x-2,15);
    assert(!p.slab,reason);assert.equal(s.goldCollected,0);
  }
  // Include a hinge, the second break in a Hard pair and a final blow.
  for(const hard of [false,true])for(const hz of [30,60,120])for(const rate of [1,.75,.65,.55,.45])
  for(const pass of [1,2,3,4])for(const hp of [1,4])for(const release of ['hit','early','late','held']){
    const {c,f,s,p,ride}=setup(hard),dt=1000*rate/hz;
    const b=c.guardian={causeway:1,origin:200,hp,pass:pass-1};
    f.mark(b);
    if(hard&&pass===3)f.mark(b,true);
    p.x=b.left-50;f.step(dt);assert.equal(b.phase,'break');
    let entered=false;
    for(let frame=0;frame<5*hz;frame++){
      const prev=p.x;
      p.x+=320*dt*.001*b.scrollRate;
      s.elapsed+=dt*.001;ride.move(prev,dt);
      if(p.slab){
        entered=true;p.y=ride.floor();
        const r=p.slab,t=(p.x-r.left)/(r.right-r.left);
        assert.equal(r.late,hard&&(pass===2||pass===3));
        if(!r.release&&release!=='held'&&t>=({early:.10,hit:r.late?.72:.46,late:.925})[release]){
          assert.equal(ride.cue()==='RELEASE SLIDE',release==='hit');
          ride.release();assert.equal(r.release,undefined);
          assert.equal(p.slab.release,release);
          ride.release();assert.equal(p.slab.release,release);
        }
      }else p.y=f.floor();
      f.step(dt);
      if(entered&&!p.slab)break;
    }
    assert(entered&&!p.slab);
    const damage=Number(release==='hit');
    assert.deepEqual([b.hp,p.slabDamage||0,s.goldCollected,p.hp],[hp-damage,damage,0,3]);
    assert.equal(b.phase,b.hp?'break':'fall');
    if(!b.hp){
      assert.equal(f.art.caption(b),'FIST SHATTERED');
      f.step(1420);assert.equal(b.phase,'cleared');
    }else{
      p.x=b.right+6;f.step(dt);assert.equal(b.phase,'plant');
    }
    fists++;
  }
  console.log('Slab Ride passed 256 routes,',roads,'marked edges and',fists,'Colossus crossings.');
})().catch(e=>{console.error(e);process.exitCode=1;});
