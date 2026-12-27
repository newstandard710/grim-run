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
  const {landing}=await import('../assets/campaign/magma-volley.js');
  function setup(hard,seed=33){
    const route=forestRoute(seed,200,12,'lava',3,hard);
    route.slabs=markSlabs(route,200,12);
    const terrain=window.GRIM_TERRAIN.makeTerrain(seed,300,200,12,route);
    const p={x:200,y:300,grounded:true,hp:3};
    const s={player:p,terrain,forestRoute:route,elapsed:0,speed:320,coinCount:2,goldCollected:5,
      gunUnlocked:true,gunCooldownMs:0,ui:{cutting:false},trailCounter(){},puff(){},
      takeDamage(){throw Error('Unexpected fall');}};
    const c=s.campaign={scene:s,hard,slabRide:true,forgeWheel:true,chainHaul:true,basaltStack:true,magmaVolley:true};
    const f=c.encounter=new BasaltColossus(c);
    return {p,s,c,f,ride:f.ride,volley:f.ride.volley,marks:[...route.slabs.keys()]};
  }

  let routes=0,trials=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const {p,s,c,ride,volley,marks}=setup(hard,seed);
    const launch=[marks[0],marks[1],marks.at(-1)];
    if(seed===33)assert.deepEqual(launch.map(x=>(x-200)/12),hard?[58,174,4120]:[58,164,4247]);
    for(const {x} of s.forestRoute.gaps){
      p.x=x-10;
      assert.equal(volley.offer(),launch.includes(x)?x:undefined);
    }
    p.x=marks[0]-1;
    for(const [owner,key,value] of [[c,'magmaVolley',false],[p,'holdSlide',true],[p,'sliding',true],
      [p,'grounded',false],[s,'gunCooldownMs',1],[s,'graveRush',true],[s,'gunUnlocked',false]]){
      const old=owner[key];owner[key]=value;assert(!volley.shoot());owner[key]=old;
    }
    assert(volley.shoot());assert(!volley.shoot());
    p.grounded=false;ride.move(p.x,17);assert.equal(p.volleyEdge,undefined);
    p.grounded=true;
    s.terrain.fillGaps(p.x,marks[0]+180,0);
    assert(!volley.shoot(),'No ride on a rubble bridge');
    routes++;
  }

  // Different parts of a real catch must send the next coal to different
  // places. Track the marker again after a rebound, even off either wall.
  const destinations=new Set();
  for(const hard of [false,true])for(const hz of [30,60,90,120])for(const scale of [1,.65,.45])
  for(const pass of [-1,-2,-3,1,2,3])for(const hp of pass>0?[1,2,3,7]:[0]){
    const n=pass<0?-pass:hard?4:3,dt=1000*scale/hz;
    for(let catches=0;catches<=n;catches++)for(const bias of [-.085,0,.085]){
      const {p,s,c,f,ride,volley,marks}=setup(hard);
      let left,b;
      if(pass>0){
        b=c.guardian={causeway:1,origin:200,hp,pass:pass-1};
        f.mark(b);
        if(b.double){
          p.x=b.left-30;f.step(dt);assert(!volley.shoot());
          p.x=b.right+6;f.step(dt);assert.equal(b.slab,1);
        }
        left=b.left;
        p.x=left-40;f.step(dt);assert.equal(b.phase,'break');
      }else{
        left=marks[[0,1,marks.length-1][n-1]];
        p.x=left-1;
      }
      assert(volley.shoot());
      p.x=left+1;ride.move(left-1,dt);
      const original=p.slab,copy=structuredClone(original);
      assert.equal(original.volley.n,n);
      ride.release();assert(!ride.haul.shoot());
      for(let i=0;i<hz*7/scale&&p.slab;i++){
        const v=p.slab.volley,aim=landing(v);
        if(pass===-3&&v.hits===1&&v.finish==null)destinations.add(Math.round(aim*100));
        s.ui.cutting=v.hits<catches?v.blade<aim+bias:aim<.5;
        ride.move(p.x,dt);
        if(p.slab)p.y=ride.floor();
        if(b)f.step(dt);
      }
      assert.deepEqual(original,copy);
      assert(!p.slab&&p.hp===3&&p.x===original.right);
      assert.deepEqual([s.goldCollected-5,s.coinCount-2,p.volleyGold||0],Array(3).fill(b?0:catches));
      if(b){
        assert.deepEqual([b.hp,p.volleyDamage||0],[Math.max(0,hp-catches),Math.min(hp,catches)]);
        assert.equal(b.phase,b.hp?'break':'fall');
      }
      trials++;
    }
  }
  assert(destinations.size>=3);
  console.log('Magma Volley passed',routes,'routes,',trials,'crossings and',destinations.size,'return positions.');
})().catch(e=>{console.error(e);process.exitCode=1;});
