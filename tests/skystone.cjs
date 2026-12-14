'use strict';
// Exercise both sides of the illuminated takeoff window with actual jump
// velocities, fixed-size steps and the production contact/award logic.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const w={localStorage:{getItem(){return null;}},document:{getElementById:()=>null}};
w.window=w;
vm.createContext(w);
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
for(const [,body] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(body.includes('window.GRIM_CONFIG =')||body.includes('scope.GRIM_CORE =')||body.includes('scope.GRIM_META='))
    vm.runInContext(body,w);
}
function load(name,cls){
  const code=fs.readFileSync(__dirname+'/../assets/campaign/'+name+'.js','utf8');
  return vm.runInContext(code.replace('export ','')+'\n'+cls,w);
}
const route=load('route','forestRoute'),Pass=load('skystone','SkystonePass');
const cfg=w.GRIM_CONFIG;
for(const hard of [false,true]){
  for(const seed of [17,33,91,547]){
    const old=route(seed,100,12,'foothills',3,hard),path=route(seed,100,12,'foothills',6,hard);
    assert.equal(old.stones,undefined);
    assert.equal(path.first,old.first,'Preserve the opening runway on both tiers');
    assert.deepEqual([path.end,path.vendorCount,path.stones.length,path.stones[0].practice],[old.end,3,12,!hard]);
    let cursor=0;
    const segments=[];
    path.terrain((x,y,kind)=>{segments.push({x,y,kind});cursor=x;},()=>cursor,300,[]);
    for(const k of path.stones){
      const local=segments.filter((s,i)=>s.x>=k.x-250&&segments[i-1]?.x<=k.x+260);
      assert(local.length>=2);
      assert(local.every(s=>s.kind!=='gap'&&s.y===local[0].y),'Uneven shelf '+k.index+' on '+seed);
    }
  }
}
let cases=0;
for(const fps of [30,60,120])for(const high of [false,true])for(const rank of [0,1,2,3])
for(const slow of [false,true])for(const delay of [0,85,175])for(const plunge of [110,300,440]){
  const dt=1/fps,p={x:0,y:0,grounded:true,velocityY:0,slowMs:slow?1550:0};
  const s={player:p,width:344,speed:320,campaign:{},elapsed:0,runLoadout:{levels:{deathsLeap:rank}},
    powerManager:{slowEffect:()=>({multiplier:.45})},terrain:{anchorAt:()=>0},coins:[],
    puff(){},trailCounter(){},coinCount:0,goldCollected:0,takeDamage(){p.hit=true;}};
  const pass=new Pass({scene:s});
  pass.launch({x:364,high,paired:true});
  let pressAt;
  while(p.stone&&s.elapsed<4){
    if(!pressAt&&pass.cue()?.control==='jump')pressAt=s.elapsed+delay/1000;
    if(pressAt&&s.elapsed>=pressAt){
      p.velocityY=w.GRIM_META.jumpVelocity(cfg.jumpVelocity,s.runLoadout);
      p.y-=1;p.grounded=false;pressAt=Infinity;
    }
    if(p.stone.phase==='bounce'&&!p.stone.diving&&p.stone.age>=plunge)pass.dive();
    s.elapsed+=dt;
    p.x+=s.speed*dt*(p.slowMs>0?.45:1);
    p.slowMs=Math.max(0,p.slowMs-1000*dt);
    if(!p.grounded){
      p.y+=p.velocityY*dt;p.velocityY+=cfg.gravity*dt;
      if(p.y>=0){p.y=0;p.velocityY=0;p.grounded=true;}
    }
    pass.step();
  }
  const desc=JSON.stringify({fps,high,rank,slow,delay,plunge,hp:p.hit,skips:p.skips,dives:p.dives});
  assert.deepEqual([!!p.hit,p.skips,p.dives,s.coinCount,s.goldCollected],[false,1,1,2,2],desc);
  cases++;
}
console.log('PASS: 8 Foothills routes and '+cases+' takeoff and dive combinations.');
