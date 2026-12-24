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
    const c=s.campaign={scene:s,hard,slabRide:true,forgeWheel:true},f=c.encounter=new BasaltColossus(c);
    return {r,p,s,c,f,ride:f.ride,terrain};
  }
  const {forgePattern}=await import('../assets/campaign/forge-wheel.js');
  let trials=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const {s,c,r,p,ride,terrain}=setup(hard,seed);
    const plates=[...r.slabs.keys()].filter(x=>forgePattern(s,x,false));
    assert.deepEqual(plates,[200+58*12,200+(hard?174:164)*12,[...r.slabs.keys()].at(-1)]);
    for(const left of plates){
      const edge=ride.edge(left);
      assert.equal(terrain.groundAt(edge.right),terrain.anchorAt(left));
      assert.equal(ride.edge(left-1),null);
    }
    const left=plates[0];
    // The regular release stays final, even with Cut before the bank.
    p.x=left+1;ride.move(left-1,12);ride.move(p.x,310);
    ride.release();ride.forge.begin();assert.equal(p.slab.release,'hit');
    assert(!p.slab.wheel);
    ride.move(p.x,155);assert.equal(p.slabGold,1);
    c.forgeWheel=false;
    p.x=left+1;ride.move(left-1,12);ride.forge.begin();
    assert(!p.slab.targets&&!p.slab.wheel);
  }

  // Use every subset of catches, including recovery after a middle miss.
  for(const hard of [false,true])for(const hz of [30,60,90,120])for(const slow of [1,.65,.45])
  for(const pass of [-1,-2,-3,1,2,3])for(const hp of pass<0?[0]:[1,2,7]){
    const n=pass===-1?2:3;
    for(let mask=0;mask<2**n;mask++){
      const {r,p,s,c,f,ride}=setup(hard),dt=1000*slow/hz;
      let left,b;
      if(pass>0){
        b=c.guardian={causeway:1,origin:200,hp,pass:pass-1};
        f.mark(b);
        if(b.double){
          assert.equal(forgePattern(s,b.left,true),undefined);
          f.mark(b,true);
        }
        left=b.left;p.x=left-51;f.step(dt);
      }else left=[...r.slabs.keys()].at(pass===-3?-1:-pass-1);
      const tick=()=>{
        const x=p.x;p.x+=dt*.32*(b?.scrollRate||1);s.elapsed+=dt/1000;
        ride.move(x,dt);
        if(p.slab)p.y=ride.floor();else p.y=s.terrain.anchorAt(left);
        if(b)f.step(dt);
      };
      p.x=left-1;
      while(!p.slab&&p.x<=left)tick();
      while(ride.cue()!=='RELEASE SLIDE'&&p.slab)tick();
      ride.forge.begin();
      const original=p.slab,copy=structuredClone(original);
      assert.equal(original.wheel.targets.length,n);
      const right=original.right;
      let caught=0;
      for(let i=0;i<n;i++){
        p.holdSlide=!!(mask&(1<<i));
        if(p.holdSlide){
          while(ride.cue()!=='RELEASE ON GOLD'&&p.slab.wheel.index===i)tick();
          for(let t=0;t<170;t+=dt)tick();
          assert.equal(ride.cue(),'RELEASE ON GOLD',JSON.stringify({pass,hz,slow,i,mask,w:p.slab.wheel}));
          ride.release();p.holdSlide=false;
          assert(p.slab.wheel.locked);caught++;
          // Repeated releases and swings cannot store a second copy.
          ride.release();ride.forge.begin();
        }
        while(p.slab.wheel.index===i)tick();
        assert.equal(p.slab.wheel.caught,caught);
        assert.equal(s.goldCollected,0);
        if(b)assert.equal(b.hp,hp);
        assert(p.x<right&&p.x>=left);
      }
      assert.deepEqual(original,copy);
      while(p.slab)tick();
      assert.equal(p.x,right);
      const gold=b?0:caught,damage=b?Math.min(hp,caught):0;
      assert.deepEqual([p.hp,s.coinCount,s.goldCollected,p.forgeGold||0,p.forgeDamage||0],[3,gold,gold,gold,damage]);
      assert(!p.slabGold&&!p.slabDamage);
      if(b){
        assert.equal(b.hp,hp-damage);
        assert.equal(b.phase,b.hp?'break':'fall');
        if(b.hp){p.x+=6;f.step(dt);assert.equal(b.phase,'plant');}
        else{f.step(1420);assert.equal(b.phase,'cleared');}
      }
      trials++;
    }
  }
  console.log('Forge Wheel passed 256 routes and',trials,'crossings, misses, recoveries and lethal impacts.');
})().catch(e=>{console.error(e);process.exitCode=1;});
