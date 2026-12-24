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
  const {pots}=await import('../assets/campaign/wildfire.js');
  const {targets}=await import('../assets/campaign/bank-shot.js');
  const {attackBox,overlaps,runSpeed}=window.GRIM_CORE;
  function fixture(hard,width=844,seed=33){
    const p={x:5000,hp:3,grounded:true,sliding:true,attackCooldownMs:0,rootSwing:1};
    const s={width,height:390,startX:p.x,player:p,terrain:{anchorAt:()=>300},renderCameraY:0,
      forestRoute:forestRoute(seed,p.x,12,'ashlands',3,hard),state:'playing',gunCooldownMs:0,
      bullets:[],tips:[],coinCount:1,goldCollected:5,feetY:300,ui:{setArena(){},runNotice(){}},
      swingSequence:1,syncWorldScroll(){},puff(){},trailCounter(){}};
    const c=s.campaign={scene:s,hard,backdraft:true,coalJuggle:true,frostBolt:true,furnacePin:true,wildfire:true,bankShot:true};
    const f=new CinderKeeper(c);
    f.prepare=()=>{};
    const road=(i,ms=690)=>{
      p.ashPhase=null;p.nextEmber=i;p.x=s.forestRoute.embers[i];f.crossing(ms);
    };
    function boss(cycle){
      f.enter();
      const b=c.guardian;
      Object.assign(b,{phase:'stoke',ms:130,cycle,facing:cycle%2?-1:1});
      return b;
    }
    const cut=()=>f.cut(box=>overlaps(attackBox(p.x,s.feetY,0,true),box));
    return {s,c,p,f,road,boss,cut};
  }
  let spacing=0,runs=0;
  for(const hard of [false,true]){
    for(let seed=1;seed<=128;seed++){
      const {s,p,f,road,cut}=fixture(hard,320,seed),r=s.forestRoute,spots=[];
      for(const [i,x] of r.embers.entries()){
        road(i,1050);
        if(!pots(f))continue;
        const next=Math.min(...[...r.encounters.keys(),...r.gaps.map(g=>g.x),...r.embers,
          ...[975,1975,2975,3975,r.end].map(m=>s.startX+m*12)].filter(v=>v>x));
        const seconds=(next-x)/runSpeed(Math.min(800,(next-s.startX)/12));
        spots.push((x-s.startX)/12);
        cut();f.crossing(2099);assert(f.fireBank());f.crossing(760);
        assert(!p.bank&&seconds>4.30,'Room to recover after a last-frame shot');
        spacing++;
      }
      assert.deepEqual(spots,hard?[52,240,4312]:[52,168,4355]);
    }
    for(const action of ['old','air','rush','cooldown','standing','bolt','late','miss','high']){
      const {c,s,p,road,cut,f}=fixture(hard);
      road(0,action==='late'?1140:650);
      if(action==='old')c.bankShot=false;
      if(action==='air')p.grounded=false;
      if(action==='rush')s.graveRush={};
      if(action==='cooldown')s.gunCooldownMs=90;
      if(action==='standing')p.sliding=false;
      if(action==='high')delete p.rootSwing;
      const aim=f.target();
      if(action==='bolt')s.bullets.push({campaignTarget:aim.id});
      if(action==='miss')f.cut(()=>false);else cut();
      assert.equal(p.bank,undefined);
      assert.equal(p.ashPhase,action==='standing'?'wildfire':'travel');
      if(action==='bolt'||action==='old'){
        f.strike(aim);assert.equal(p.ashPhase,'skate');
      }
    }
    for(const width of [320,344,680,844,1600])for(const hz of [30,60,90,120])
    for(const rate of [1,.45])for(const where of ['first','second','last',0,1])
    for(const choice of ['expire','straight','one','all','early','late']){
      const {s,p,f,road,boss,cut}=fixture(hard,width);
      const b=typeof where==='number'?boss(where):null;
      if(!b)road(where==='first'?0:where==='second'?(hard?2:1):s.forestRoute.embers.length-1);
      const dt=1000*rate/hz,step=()=>b?f.step(dt):f.crossing(dt),hp=b?.hp;
      cut();
      const initial=p.bank,pattern=b?1+where:where==='first'?1:2;
      assert.equal(initial.pattern,pattern);
      assert.equal(f.target(),null);
      let expected=0;
      if(choice!=='expire'){
        const taps=choice==='straight'?0:choice==='one'?1:pattern;
        for(let i=0;i<taps;i++)f.tiltBank();
        assert.equal(initial.angle,0,'Aim snapshot is immutable');
        const delay=choice==='early'?80:choice==='late'?1940:380;
        for(let i=0;i*dt<delay;i++)step();
        assert(f.fireBank());
        const lock=p.bank;
        assert(!f.fireBank());f.tiltBank();assert.equal(p.bank,lock);
        expected=targets(lock,lock.fired).filter(a=>a.hit).length;
        if(choice==='all')assert.equal(expected,initial.count);
        if(choice==='early'&&initial.count===4)assert.equal(expected,3);
        if(choice==='straight'&&initial.count<4)assert.equal(expected,1);
        s.width=width===320?1600:320;
      }
      for(let i=0;i<7*hz&&p.bank;i++)step();
      assert(!p.bank);
      assert.deepEqual([s.goldCollected,s.coinCount,p.bankGold||0],b?[5,1,0]:[5+expected,1+expected,expected]);
      if(b){
        assert.deepEqual([b.hp,p.bankDamage||0,b.phase],[hp-expected,expected,expected?'struck':'stoke']);
        if(!expected){
          cut();assert(!p.bank,'Only one attempt on a throw');
          f.step(f.duration(b));assert.equal(b.phase,'carry');
        }
      }else assert.equal(p.ashPhase,null);
      runs++;
    }
    if(hard)for(const slot of [0,1,2]){
      const {f,p,s,boss,cut}=fixture(true);
      const b=boss(1);b.hot=slot;
      s.lowProfile=true;
      p.x=f.hearth(b,slot)+40;
      assert(f.overHotGrate(b));
      assert(!f.wildfireCue(),'The hot grate takes priority over the Bank Shot hint');
      cut();assert.equal(b.phase,'stoke');
      p.x-=90;
      assert(!f.overHotGrate(b));
      assert.equal(f.wildfireCue().control,'attack');
      cut();assert.equal(b.phase,'bank');
    }
    for(const hp of [1,2,3,4]){
      const {f,p,boss,cut}=fixture(hard);
      const b=boss(0);b.hp=hp;cut();f.tiltBank();f.step(405);f.fireBank();f.step(800);
      assert.deepEqual([p.bankDamage,b.hp,b.phase,p.bank],[hp,0,'fall',undefined]);
    }
  }
  console.log('Bank Shot:',runs,'shot and timeout cases,',spacing,'late shots, lethal hits, shot priority and old controls passed.');
})().catch(err=>{console.error(err);process.exitCode=1;});
