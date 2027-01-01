'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
global.window={};
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
  if(/window\.GRIM_CONFIG =|scope\.GRIM_CORE =|scope\.GRIM_TERRAIN=/.test(js))vm.runInNewContext(js,{window});

(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {flight}=await import('../assets/campaign/burr-skip.js');
  for(const gust of [0,1.5,3,4.5]){
    const a={hits:1,start:0,from:0};
    assert.deepEqual(flight(a,gust),flight({...a,gust},gust));
    assert.deepEqual(flight(a,6),{m:7,h:0});
    assert.deepEqual(flight({...a,gust},9),{m:12,h:0});
  }
  let runs=0,crossings=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'forest',4,hard,true,true);
    const terrain=window.GRIM_TERRAIN.makeTerrain(seed,320,200,12,route);
    const hz=[30,60,90,120][seed%4],delay=[0,.12,.22,.37][Math.floor(seed/4)%4];
    const rate=[1,.48,.4,1][Math.floor(seed/16)%4];
    for(const [perch,n] of [[417,1],[1041,2],[1895,3]]){
      for(const mode of ['full','short','long','early','idle','tap','old']){
        const start=perch-(seed%2?5:9);
        const p={hp:3,x:200+start*12,grounded:true,attackCooldownMs:0};
        p.y=terrain.anchorAt(p.x);
        const s={player:p,startX:200,terrain,forestRoute:route,distance:start,speed:320,
          campaign:{hard,owlFlight:true,burrSkip:mode!=='old'},ui:{cutting:mode!=='tap'},
          elapsed:0,coins:[],puff(){},trailCounter(){}};
        const trail=new ThornTrail(s),owl=trail.owl;
        owl.cut(()=>true);
        assert(p.owl);
        const held=p.owl,copy=JSON.stringify(held);
        let first,old,due,pressed,over=false;
        for(let frame=0;p.owl&&frame<30*hz;frame++){
          const a=p.owl.skip;
          if(a&&a.done==null){
            if(a.start==null){
              if(owl.cue().control==='attack')due??=s.elapsed+delay;
              if(mode==='early'||mode!=='idle'&&s.elapsed>=due){
                owl.skip.drop();
                s.ui.cutting=false;
                first=p.owl;old=JSON.stringify(first);
                owl.skip.drop();owl.flap();assert.equal(p.owl,first);
              }
            }else if(a.hits&&pressed!==a.hits&&s.distance-a.start>=delay*rate*320/48){
              if(mode==='long'||mode==='full'&&owl.cue().control==='jump'){
                owl.flap();const after=p.owl;
                owl.flap();assert.equal(p.owl,after);
                pressed=a.hits;
              }
            }
          }
          s.elapsed+=1/hz;
          s.distance+=s.speed*rate*owl.speed()/(12*hz);p.x=200+s.distance*12;
          if(frame===21){terrain.shiftY(138);p.owl=JSON.parse(JSON.stringify(p.owl));}
          if(frame===29)terrain.shiftY(-138);
          owl.ride();
          if(terrain.groundAt(p.x)===null){over=true;assert(p.owl.skip.cross&&p.y<terrain.anchorAt(p.x));}
        }
        const expected=mode==='full'?n:mode==='short'?(n===3?2:1):mode==='long'?(n===2?2:1):0;
        assert.equal(JSON.stringify(held),copy);
        if(first)assert.equal(JSON.stringify(first),old);
        assert(!p.owl&&terrain.groundAt(p.x)!==null);
        assert.equal(p.skipGold||0,expected,JSON.stringify({seed,mode,n,hard,delay,hz,rate}));
        assert.equal(s.coins.filter(c=>c.kind==='burr').length,expected);
        if(!['old','tap'].includes(mode))assert.equal(s.coins.length,expected);
        assert.equal(over,expected===3);
        if(over){crossings++;assert(s.distance>=1984&&s.distance<1986);}
        else if(n===3)assert(s.distance<1945);
        trail.reset(p);assert(!p.skipGold);
        runs++;
      }
    }
  }
  console.log('Burr Skip',{runs,crossings});
})().catch(e=>{console.error(e);process.exitCode=1;});
