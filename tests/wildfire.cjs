'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});

(async()=>{
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {CinderKeeper}=await import('../assets/campaign/cinder-hearth.js');
  const {formation,pots}=await import('../assets/campaign/wildfire.js');
  const {attackBox,overlaps}=window.GRIM_CORE;
  function scene(hard,width=844,seed=33){
    const p={x:5000,y:300,hp:3,grounded:true,invulMs:0,attackCooldownMs:0};
    const s={width,height:390,startX:p.x,player:p,terrain:{anchorAt:()=>300},
      forestRoute:forestRoute(seed,p.x,12,'ashlands',3,hard),state:'playing',gunCooldownMs:0,
      bullets:[],tips:[],coinCount:1,goldCollected:5,feetY:300,ui:{setArena(){},runNotice(){}},
      syncWorldScroll(){},puff(){},trailCounter(){}};
    const c=s.campaign={scene:s,hard,backdraft:true,coalJuggle:true,frostBolt:true,furnacePin:true,wildfire:true};
    const f=new CinderKeeper(c);
    f.prepare=()=>{};
    function road(i){
      p.ashPhase=null;p.nextEmber=i;p.x=s.forestRoute.embers[i];
      f.crossing(670);
    }
    function grate(slot,cycle){
      f.enter();
      const b=c.guardian;
      Object.assign(b,{phase:'latch',ms:120,cycle,destination:slot,source:slot===2?0:2,landing:[.12,.5,.88][slot]});
      p.x=f.hearth(b,slot)+(slot? -59:59);
      p.sliding=true;f.faceCoal(b);
      return b;
    }
    const cut=()=>f.cut(box=>overlaps(attackBox(p.x,p.y,0,p.sliding),box));
    return {s,c,p,f,road,grate,cut};
  }
  let runs=0;
  for(const hard of [false,true]){
    for(let seed=1;seed<=128;seed++){
      const {s,p,road,f}=scene(hard,320,seed),at=[];
      const r=s.forestRoute;
      for(const [i,x] of r.embers.entries()){
        road(i);
        if(!pots(f))continue;
        at.push([(x-s.startX)/12,pots(f)]);
        const next=Math.min(...[...r.encounters.keys(),...r.gaps.map(g=>g.x),...r.embers,
          ...[975,1975,2975,3975,r.end].map(m=>s.startX+m*12)].filter(v=>v>x));
        const seconds=(next-x)/window.GRIM_CORE.runSpeed(Math.min(800,(next-s.startX)/12));
        assert(seconds>3.6,'Room for the last blast before the next hazard at '+at.at(-1));
        assert.equal(p.hp,3);
      }
      assert.deepEqual(at,hard?[[52,2],[240,3],[4312,4]]:[[52,2],[168,3],[4355,4]]);
    }
    for(const action of ['legacy','rush','slide','air','miss']){
      const {s,c,p,f,road,cut}=scene(hard);
      road(0);
      c.wildfire=action!=='legacy';
      if(action==='rush')s.graveRush={};
      if(action==='slide')p.sliding=true;
      if(action==='air')p.grounded=false;
      if(action==='miss')f.cut(()=>false);else cut();
      assert.equal(p.ashPhase,'travel');
      const aim=f.target();
      f.strike(aim);
      assert.equal(p.ashPhase,action==='slide'?'skate':null);
    }
    for(const legacy of [true,false]){
      const {c,p,grate,cut}=scene(hard);
      c.wildfire=!legacy;
      const b=grate(2,0),hp=b.hp;
      p.sliding=legacy;cut();
      assert.deepEqual([b.hp,b.phase],[hp-2,'struck']);
    }
    for(const width of [320,344,680,844,1600])for(const hz of [30,60,90,120])
    for(const rate of [1,.45])for(const where of ['first','second','last',0,1,2])
    for(const choice of ['expire','early','full','late']){
      const {s,p,f,road,grate,cut}=scene(hard,width);
      const b=typeof where==='number'?grate(where,where):null;
      if(!b)road(where==='first'?0:where==='second'?(hard?2:1):s.forestRoute.embers.length-1);
      const v=b||p,dt=1000*rate/hz,step=()=>b?f.step(dt):f.crossing(dt);
      const old=f.target(),hp=b?.hp;
      cut();
      const n=v.wildCount;
      assert.equal(n,where==='first'?2:where==='second'?3:4);
      if(old)f.strike(old);
      let expected=0;
      if(choice!=='expire'){
        const delay=choice==='early'?150:choice==='full'?(b?hard?800:940:840):(b?hard?1510:1800:1580);
        for(let i=0;i*dt<delay;i++)step();
        const target=f.target();
        expected=choice==='full'?n:1;
        assert.equal(formation(f,b).linked,expected);
        f.lockWildfire();
        assert.equal(f.target(),null);
        assert.equal(f.target('wild-road-99'),null);
        s.width=width===320?1600:320;
        for(let i=0;i*dt<300;i++)step();
        assert.equal(formation(f,b).linked,expected);
        f.strike(target);step();
        const first=v.wildBurn;
        f.strike(target);assert.equal(v.wildBurn,first);
        assert.equal(v.wildHits,1);
      }
      for(let i=0;i<6*hz&&v.wildCount;i++)step();
      assert.equal(v.wildCount,undefined);
      assert.deepEqual([s.goldCollected,s.coinCount,p.wildGold||0],b?[5,1,0]:[5+expected,1+expected,expected]);
      if(b)assert.deepEqual([b.hp,p.wildDamage||0,b.phase],[hp-expected,expected,expected?'struck':'withdraw']);
      else assert.equal(p.ashPhase,null);
      runs++;
    }
    for(const hp of [1,2,3,4]){
      const {f,p,grate,cut}=scene(hard);
      const b=grate(0,1);b.hp=hp;cut();f.step(hard?800:940);
      const shot=f.target();f.lockWildfire();f.strike(shot);f.step(720);
      assert.deepEqual([p.wildDamage,b.hp,b.phase],[hp,0,'fall']);
    }
  }
  console.log('Wildfire:',runs,'road and grate trials, 256 routes, lethal chains, legacy saves and alternative shots passed.');
})().catch(err=>{console.error(err);process.exitCode=1;});
