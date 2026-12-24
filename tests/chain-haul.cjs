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
    const s={player:p,terrain,forestRoute:r,startX:200,elapsed:0,coinCount:0,goldCollected:0,gunCooldownMs:0,
      trailCounter(){},puff(){},takeDamage(){throw Error('Unexpected fall');}};
    const c=s.campaign={scene:s,hard,slabRide:true,forgeWheel:true,chainHaul:true},f=c.encounter=new BasaltColossus(c);
    return {r,p,s,c,f,ride:f.ride,terrain};
  }
  let routes=0,trials=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const {s,c,r,p,ride}=setup(hard,seed);
    const plates=[...r.slabs.keys()];
    for(const [i,left] of plates.entries()){
      const capacity=i===0?2:i===1?3:i===plates.length-1?4:0;
      p.x=left+1;ride.move(left-1,12);
      const entry=p.slab;
      assert(entry);
      c.chainHaul=false;assert.equal(ride.haul.shoot(),false);c.chainHaul=true;
      s.gunCooldownMs=1;assert.equal(ride.haul.shoot(),false);s.gunCooldownMs=0;
      ride.release();assert.equal(ride.haul.shoot(),false);
      p.slab=entry;ride.forge.begin();assert.equal(ride.haul.shoot(),false);
      p.slab=entry;
      if(capacity){
        ride.move(p.x,680);
        assert(ride.haul.shoot());
        assert.equal(p.slab.haul.capacity,capacity);
        assert.equal(ride.haul.shoot(),false);
        ride.haul.cut();assert.equal(p.slab.haul.finish,undefined,'Empty Cut cannot cash out');
        p.grounded=false;ride.move(p.x,20);p.grounded=true;
        assert(!p.slab&&!p.haulGold,'A jump abandons the load');
      }else{
        assert.equal(ride.haul.shoot(),false);delete p.slab;
      }
    }
    routes++;
  }
  // Replay the same frame through a range of ordinary and slowed clocks.
  for(const hard of [false,true])for(const hz of [30,60,90,120])for(const slow of [1,.45,.65])
  for(const pass of [-1,-2,-3,1,2,3])for(const hp of pass>0?[1,2,7]:[0])
  for(const mode of ['full','cut','idle','miss','unbraced']){
    const {r,p,s,c,f,ride}=setup(hard),dt=1000*slow/hz;
    let left,b;
    if(pass>0){
      b=c.guardian={causeway:1,origin:200,hp,pass:pass-1};
      f.mark(b);
      if(b.double){
        p.x=b.left-1;f.step(dt);p.x=b.left+1;ride.move(b.left-1,dt);
        assert(!ride.haul.shoot(),'The first half of a double break remains a normal slab');
        delete p.slab;p.x=b.right+6;f.step(dt);
        assert.equal(b.slab,1);
      }
      left=b.left;p.x=left-48;f.step(dt);
    }else left=[...r.slabs.keys()].at(pass===-3?-1:-pass-1);
    const tick=()=>{
      const x=p.x;p.x+=dt*.32*(b?.scrollRate||1);s.elapsed+=dt/1000;
      ride.move(x,dt);
      p.y=p.slab?ride.floor():s.terrain.anchorAt(left);
      if(b)f.step(dt);
    };
    p.x=left-1;while(p.x<left)tick();assert(ride.haul.shoot());
    const snap=p.slab,copy=structuredClone(snap),n=snap.haul.capacity;
    assert.equal(n,pass===-1?2:pass===-2?3:4);
    let count=0;
    while(p.slab.haul.finish==null){
      assert(++count<=hz*7/slow,'Timeout must return the slab');
      const h=p.slab.haul;
      p.holdSlide=mode==='idle'||(mode!=='unbraced'&&(mode!=='miss'||h.next>0)&&h.pulls[h.next]-h.ms<=340);
      if(!p.holdSlide)ride.release();
      if(mode==='cut'&&h.ms>=980){ride.haul.cut();ride.haul.cut();}
      tick();
      if(h.next===0&&p.slab.haul.next===1&&['miss','unbraced'].includes(mode)){
        assert(!p.slab.haul.blocked&&p.slab.haul.travel<h.travel,'An unbraced pull steals progress');
      }
      assert(p.x>=left&&p.x<snap.right);
      assert(!s.goldCollected&&!p.haulDamage);
      if(b)assert.equal(b.hp,hp);
    }
    assert.deepEqual(snap,copy);
    const flight=p.slab,check=structuredClone(flight);
    do{ride.haul.cut();tick();}while(p.slab);
    assert.deepEqual(flight,check);
    assert.equal(p.x,snap.right);
    const result=b?p.haulDamage||0:p.haulGold||0;
    const expect=mode==='idle'?0:mode==='cut'?1:mode==='full'?n:null;
    if(expect!=null)assert.equal(result,b?Math.min(hp,expect):expect);
    else if(mode==='unbraced')assert(result<n,'Ignoring all the shocks costs ore');
    else assert(result>0&&result<=n,'Reeling again recovers a load');
    assert.deepEqual([p.hp,s.coinCount,s.goldCollected],[3,b?0:result,b?0:result]);
    assert(!p.slabGold&&!p.forgeGold&&!p.slabDamage&&!p.forgeDamage);
    if(b){
      assert.equal(b.hp,hp-result);
      assert.equal(b.phase,b.hp?'break':'fall');
      if(b.hp){p.x+=6;f.step(dt);assert.equal(b.phase,'plant');}
      else{f.step(1420);assert.equal(b.phase,'cleared');}
    }
    trials++;
  }
  console.log('Chain Haul passed',routes,'routes and',trials,'crossings including partial loads, double breaks and finishing blows.');
})().catch(e=>{console.error(e);process.exitCode=1;});
