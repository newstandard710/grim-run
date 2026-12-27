'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});

(async()=>{
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {CinderKeeper}=await import('../assets/campaign/cinder-hearth.js');
  const {attackBox,overlaps,runSpeed}=window.GRIM_CORE;
  function setup(hard,seed,i){
    const route=forestRoute(seed,0,12,'ashlands',3,hard);
    const p={x:route.embers[i-1]??54000,y:300,hp:3,grounded:true,sliding:false,attackCooldownMs:0,nextEmber:i-1};
    const s={width:344,height:882,player:p,terrain:{anchorAt:()=>300},startX:0,forestRoute:route,
      state:'playing',gunCooldownMs:0,bullets:[],tips:[],coinCount:1,goldCollected:5,swingSequence:1,
      ui:{setArena(){},runNotice(){}},syncWorldScroll(){},puff(){},trailCounter(){}};
    const c=s.campaign={scene:s,hard,backdraft:true,coalJuggle:true,frostBolt:true,furnacePin:true,
      wildfire:true,bankShot:true,ashBurrow:true};
    const f=c.encounter=new CinderKeeper(c);
    if(i)f.crossing(1099);
    else{f.prepare=()=>{};f.enter();f.step(1450);}
    const cut=()=>f.cut(box=>overlaps(attackBox(p.x,p.y,0,p.sliding),box));
    const step=dt=>i?f.crossing(dt):f.step(dt);
    return {s,p,c,f,b:c.guardian,cut,step,route};
  }

  let spacing=0,runs=0;
  for(const hard of [false,true]){
    const spots=hard?[5,9,23]:[3,6,15];
    for(let seed=1;seed<=128;seed++){
      for(const [course,i] of spots.entries()){
        const {p,route,cut}=setup(hard,seed,i);
        cut();assert.equal(p.burrow?.index,course);
        const next=Math.min(...[...route.encounters.keys(),...route.gaps.map(g=>g.x),...route.embers,
          ...[975,1975,2975,3975,route.end].map(m=>m*12)].filter(v=>v>p.x));
        const recovery=(next-p.x)/runSpeed(800)-1.1-.40*[1.85,3.50,3.57][course];
        assert(recovery>.65,'Late entry leaves time to recover before the next obstacle');
        spacing++;
      }
    }
    for(const reason of ['air','platform','old','rush','late','miss','bolt','slide','other','heat']){
      const {s,p,c,f,b,cut}=setup(hard,33,reason==='heat'?0:reason==='other'?1:spots[0]);
      if(reason==='air')p.grounded=false;
      if(reason==='platform')p.onSoulPlatform='soul';
      if(reason==='old')c.ashBurrow=false;
      if(reason==='rush')s.graveRush={};
      if(reason==='late')p.ashMs=1101;
      if(reason==='slide'){p.sliding=true;p.rootSwing=s.swingSequence;}
      if(reason==='heat'){b.hot=1;p.x=f.hearth(b,1);}
      const aim=f.target();
      if(reason==='bolt')s.bullets.push({campaignTarget:aim.id});
      if(reason==='miss')f.cut(()=>false);else cut();
      assert(!p.burrow,reason);
      if(reason==='bolt'){f.strike(aim);assert.equal(p.ashPhase,null);}
      if(reason==='other')assert.equal(p.ashPhase,'wildfire');
    }
    for(const hz of [30,60,90,120])for(const speed of [.45,1])
    for(const lag of [0,110,250])for(const i of [...spots,0])
    for(const choice of ['air','deep','miss','late','between']){
      const {p,cut,s,b,step,f}=setup(hard,33,i);
      cut();const start=p.burrow,idx=start.index;
      const air=[0,1810,2020,1650,1890][idx],dt=speed*1000/hz;
      const full=[2,3,4,3,4][idx],first=[2,1,2,1,2][idx];
      for(let j=0;p.burrow&&j<6*hz/speed;j++){
        const ms=p.burrow.ms;
        p.holdSlide=choice!=='miss'&&ms>=lag&&(
          !air||choice==='deep'||ms<air-(choice==='between'?155:610-lag)||
          (choice==='air'&&ms>=air+lag));
        step(dt);
        if(b&&p.burrow)assert.equal(b.hp,b.maxHp,'Impact occurs on emergence');
      }
      assert(!p.burrow);assert.equal(p.y,300);assert.equal(start.depth,0);assert.equal(start.hits,0);
      const hits=choice==='miss'?0:choice==='air'||!air?full:choice==='deep'?first+1:first;
      if(!b)assert.deepEqual([p.burrowGold||0,s.coinCount,s.goldCollected,p.ashPhase],[hits,1+hits,5+hits,null]);
      else{
        assert.deepEqual([p.burrowDamage||0,b.hp,b.phase,s.coinCount],[hits,b.maxHp-hits,hits?'struck':'stoke',1]);
        if(!hits){
          cut();assert(!p.burrow);step(f.duration(b));assert.equal(b.phase,'carry');
        }
      }
      runs++;
    }
    for(const hp of [1,2,3]){
      const {p,b,cut,step}=setup(hard,33,0);
      b.hp=hp;cut();p.holdSlide=true;step(1400);p.holdSlide=false;step(600);
      p.holdSlide=true;step(1500);
      assert.deepEqual([p.burrowDamage,b.hp,b.phase],[hp,0,'fall']);
      step(1300);assert.equal(b.phase,'cleared');assert.equal(p.burrowDamage,hp);
    }
  }
  console.log('Ash Burrow:',spacing,'late entries,',runs,'breath and depth trials, priority and finishing blows passed.');
})().catch(err=>{console.error(err);process.exitCode=1;});
