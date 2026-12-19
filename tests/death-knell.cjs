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
  const {BasaltColossus}=await import('../assets/campaign/basalt-causeway.js');
  function setup(hard,seed=33){
    const r=forestRoute(seed,200,12,'lava',3,hard);
    const terrain=window.GRIM_TERRAIN.makeTerrain(seed,300,200,12,r);
    const p={x:200,y:300,grounded:true,hp:3};
    const s={player:p,terrain,forestRoute:r,elapsed:1,coinCount:0,goldCollected:0,
      tips:[],trailCounter(){},puff(){},takeDamage(){throw Error('Unexpected fall');}};
    const c=s.campaign={scene:s,hard,slabRide:true,faultLine:true,deathKnell:true};
    const f=c.encounter=new BasaltColossus(c);
    f.prepare=()=>{};
    return {s,p,c,f,k:f.knell};
  }
  function cross({p,k},x,y){
    Object.assign(p,{x:x+1,y:y-55,jumpsUsed:1,grounded:false,velocityY:-120});
    k.step(x-2);
  }
  function land({s,p,k},right,y,offset){
    const initial=p.knell;
    if(offset<0){s.elapsed=2+offset;k.cut();assert(!initial.cut);}
    Object.assign(p,{x:right+11,y,velocityY:0,grounded:true,jumpsUsed:0});
    s.elapsed=2;k.step(p.x-4);
    if(offset>=0){s.elapsed+=offset;k.step(p.x);k.cut();}
    // No repeat credit for a second input, even in the same update.
    if(p.knellWave)k.cut();
    k.step(p.x);
    if(offset<0)assert.equal(initial.landed,undefined);
  }
  let roads=0,bosses=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const env=setup(hard,seed),{s,p}=env;
    const marks=[];
    for(const gap of s.terrain.sequences){
      cross(env,gap.startX,gap.initialY);
      if(!p.knell)continue;
      marks.push([(gap.startX-200)/12,p.knell.double]);
      assert.equal(p.knell.right,gap.endX);
      assert(Math.abs(s.terrain.groundAt(gap.endX+180)-gap.initialY)<1e-6);
      delete p.knell;
    }
    assert.deepEqual(marks,[[58,false],[hard?174:164,true],[hard?4558:4482,true]]);
  }
  const trials=[[-.21,0],[-.2,1],[-.14,1],[-.10,2],[0,2],[.12,2],[.14,1],[.25,1],[.26,0]];
  for(const hard of [false,true])for(const index of [0,1,-1])for(const [offset,n] of trials){
    const env=setup(hard),{s,p}=env;
    const gap=s.terrain.sequences.at(index),value=index===0?Math.min(1,n):n;
    cross(env,gap.startX,gap.initialY);
    land(env,gap.endX,gap.initialY,offset);
    assert.deepEqual([s.coinCount,s.goldCollected,p.knellGold||0,p.hp],[value,value,value,3]);
    roads++;
  }
  for(const reason of ['filled','rush','ride','fall','too far','platform','walk','mid-gap']){
    const env=setup(false),{p,s,k}=env,gap=s.terrain.sequences[0],x=gap.startX;
    if(reason==='filled')s.terrain.fillGaps(x-10,x+190,0);
    if(reason==='rush')s.graveRush={};
    if(reason==='ride')p.slab={left:x};
    cross(env,reason==='mid-gap'?x+14:x,gap.initialY);
    if(reason==='walk'){delete p.knell;p.jumpsUsed=0;k.step(x-1);}
    if(reason==='fall')p.y=gap.initialY+16;
    if(reason==='too far')p.x=gap.endX+240;
    if(reason==='platform'){p.grounded=true;p.onSoulPlatform='ledge';p.x=gap.endX+50;}
    k.step(p.x);k.cut();
    assert(!p.knell,reason);assert(!p.knellWave,reason);assert.equal(s.coinCount,0);
  }
  for(const hard of [false,true])for(const pass of [1,2,3])for(const hp of [1,2,5])
  for(const [offset,n] of trials){
    const env=setup(hard),{s,c,p,k,f}=env;
    f.enter();
    const b=c.guardian;b.pass=pass-1;b.hp=hp;f.mark(b);
    p.x=b.left-60;f.step(16);
    if(b.double){
      cross(env,b.left,f.floor());assert(!p.knell);
      p.x=b.right+8;p.grounded=true;p.y=f.floor();f.step(16);
      p.x=b.left-60;f.step(16);assert.equal(b.slab,1);
    }
    cross(env,b.left,f.floor());
    assert(p.knell?.boss);
    if(offset>=0){
      p.x=b.right+11;p.grounded=true;p.y=f.floor();s.elapsed=2;
      k.step(p.x-3);f.step(16);assert.equal(b.phase,'plant');
    }
    // Rotate between takeoff and contact. No screen Y belongs in the save.
    s.terrain=window.GRIM_TERRAIN.makeTerrain(33,630,200,12,s.forestRoute);
    land(env,b.right,f.floor(),offset);
    f.step(16);
    const damage=Math.min(hp,n);
    assert.deepEqual([p.hp,b.hp,p.knellDamage||0,s.goldCollected],[3,hp-damage,damage,0]);
    if(b.hp)assert.equal(b.phase,'plant');
    else{
      assert.equal(f.art.caption(b),'DEATH KNELL');f.step(1420);assert.equal(b.phase,'cleared');
    }
    bosses++;
  }
  console.log('Death Knell passed 256 routes,',roads,'road strikes, 8 exclusions and',bosses,'Colossus landings.');
})().catch(e=>{console.error(e);process.exitCode=1;});
