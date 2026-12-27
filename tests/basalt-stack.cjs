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
    const s={player:p,terrain,forestRoute:r,startX:200,elapsed:0,speed:320,coinCount:0,goldCollected:0,gunCooldownMs:0,
      trailCounter(){},puff(){},takeDamage(){throw Error('Unexpected fall');}};
    const c=s.campaign={scene:s,hard,slabRide:true,forgeWheel:true,chainHaul:true,basaltStack:true},f=c.encounter=new BasaltColossus(c);
    return {r,p,s,c,f,ride:f.ride,terrain};
  }
  const {joint}=await import('../assets/campaign/basalt-stack.js');
  let routes=0,joins=0,trials=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const {c,ride,p,r,s}=setup(hard,seed);
    const plates=[...r.slabs.keys()];
    const marks=plates.filter(x=>ride.stack.count(x));
    assert.deepEqual(marks.map(x=>Math.floor((x-200)/12000)),[1,2,3]);
    if(seed===33)assert.deepEqual(marks.map(x=>(x-200)/12),hard?[1169,2187,3101]:[1168,2109,3149]);
    for(const left of plates){
      const n=ride.stack.count(left);
      p.x=left-61;
      c.basaltStack=false;ride.stack.cut();assert.equal(p.stackEdge,undefined);
      c.basaltStack=true;
      p.sliding=false;ride.stack.cut();assert.equal(p.stackEdge,undefined);
      p.sliding=true;ride.stack.cut();assert.equal(p.stackEdge,n?left:undefined);
      p.x=left+1;ride.move(left-1,16);
      if(n){
        const r=p.slab;
        assert.equal(r.stack.limit,n);assert(!r.targets);
        ride.release();assert.equal(p.slab,r);assert(!ride.haul.shoot());
        p.grounded=false;ride.move(p.x,17);assert(!p.slab&&!s.goldCollected);
        p.grounded=true;
        // Late Cut on a normal ride starts a fresh tower, unless the
        // player has already chosen the gold seam.
        p.x=left+1;ride.move(left-1,16);ride.move(p.x,694);
        const held=p.slab;
        ride.release();ride.stack.cut();assert(!p.slab.stack);
        p.slab=held;ride.stack.cut();assert.equal(p.slab.stack.limit,n);
      }else{
        assert(!p.slab.stack);
        assert.equal(!!p.slab.targets,[plates[0],plates[1],plates.at(-1)].includes(left));
      }
      delete p.slab;
    }
    routes++;
  }

  // Sample the whole sweep, including the moment a very narrow stone can
  // be welded. A trim can never grow a tower wider than its support.
  for(const w of [18,29,43,62,80])for(let ms=0;ms<=1840;ms++){
    const {dx,kept,flush}=joint({layers:[{width:w}],ms});
    if(flush){assert(Math.abs(dx)<w);assert.equal(kept,80);}
    else if(kept){assert(kept>=18&&kept<w);assert.equal(kept,w-Math.abs(dx));}
    else assert(w-Math.abs(dx)<18);
    joins++;
  }
  for(const hard of [false,true])for(const hz of [30,60,90,120])for(const slow of [1,.45,.65])
  for(const pass of [-2,-3,-4,1,2,3])for(const hp of pass>0?[1,2,7]:[0])
  for(const mode of ['perfect','restore','miss','partial','timeout']){
    const {r,p,s,c,f,ride}=setup(hard),dt=1000*slow/hz;
    let left,b;
    if(pass>0){
      b=c.guardian={causeway:1,origin:200,hp,pass:pass-1};
      f.mark(b);
      if(b.double){
        p.x=b.left-24;f.step(dt);ride.stack.cut();assert.equal(p.stackEdge,undefined);
        p.x=b.right+6;f.step(dt);assert.equal(b.slab,1);
      }
      left=b.left;
      p.x=left-92;ride.stack.cut();
      p.x=left-20;f.step(dt);assert.equal(b.phase,'break');
    }else{
      left=[...r.slabs.keys()][-2*pass-2];p.x=left-20;ride.stack.cut();
    }
    const n=b?(hard?4:3):-pass;
    assert.equal(p.stackEdge,left);
    p.holdSlide=false;p.sliding=false;p.x=left+1;ride.move(left-1,dt);
    assert.equal(p.stackEdge,undefined);
    const first=p.slab,copy=structuredClone(first);
    assert.equal(first.stack.limit,n);
    let cuts=0;
    for(let i=0;i<16*hz/slow&&p.slab;i++){
      const t=p.slab.stack;
      if(t.launch==null&&mode!=='timeout'){
        const j=joint(t);
        if(mode==='miss'||mode==='partial'&&cuts===1||
           (mode==='restore'&&!cuts?j.kept&&!j.flush:j.flush)){
          ride.stack.cut();cuts++;
          if(mode==='restore')assert.equal(p.slab.stack.layers.at(-1).width===80,cuts>1);
        }
      }
      ride.move(p.x,dt);
      if(p.slab)p.y=ride.floor();
      if(b)f.step(dt);
    }
    const count=mode==='partial'?1:mode==='miss'||mode==='timeout'?0:n;
    assert.deepEqual(first,copy,'Earlier snapshot must not change');
    assert(!p.slab&&p.hp===3);
    assert.equal(s.goldCollected,b?0:count);assert.equal(s.coinCount,s.goldCollected);
    if(b){
      assert.equal(b.hp,Math.max(0,hp-count));
      assert.equal(p.stackDamage||0,Math.min(hp,count));
      assert.equal(b.phase,b.hp?'break':'fall');
    }else assert.equal(p.stackGold||0,count);
    trials++;
  }
  console.log('Basalt Stack passed',routes,'routes,',joins,'overlap samples and',trials,'crossings.');
})().catch(e=>{console.error(e);process.exitCode=1;});
