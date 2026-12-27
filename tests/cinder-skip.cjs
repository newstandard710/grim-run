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
      wildfire:true,bankShot:true,ashBurrow:true,cinderSkip:true};
    const f=c.encounter=new CinderKeeper(c);
    if(i)f.crossing(1000);
    else{f.prepare=()=>{};f.enter();f.step(1450);p.grounded=false;p.y-=28;}
    const cut=()=>f.cut(box=>overlaps(attackBox(p.x,p.y,0,p.sliding),box));
    const step=dt=>i?f.crossing(dt):f.step(dt);
    return {s,p,c,f,b:c.guardian,cut,step,route};
  }

  let entries=0,patterns=0,finishes=0;
  for(const hard of [false,true]){
    const spots=hard?[4,13,24]:[4,8,14];
    for(let seed=1;seed<=128;seed++){
      for(const [index,i] of spots.entries()){
        const {p,route,cut}=setup(hard,seed,i);
        cut();assert.equal(p.skipChain?.index,index);
        const next=Math.min(...[...route.encounters.keys(),...route.gaps.map(g=>g.x),...route.embers,
          ...[975,1975,2975,3975,route.end].map(m=>m*12)].filter(v=>v>p.x));
        const spare=(next-p.x)/runSpeed(800)-1-.22*[1.53,1.94,3.03][index];
        assert(spare>.8,'Room after a late entry for the next danger');
        entries++;
      }
    }
    for(const reason of ['air','platform','old','rush','late','miss','bolt','slide','burrow','heat','ground']){
      const {s,p,c,f,b,cut}=setup(hard,33,['heat','ground'].includes(reason)?0:reason==='burrow'?hard?5:3:4);
      if(reason==='air')p.grounded=false;
      if(reason==='ground')p.grounded=true;
      if(reason==='platform')p.onSoulPlatform='soul';
      if(reason==='old')c.cinderSkip=false;
      if(reason==='rush')s.graveRush={};
      if(reason==='late')p.ashMs=1001;
      if(reason==='slide'){p.sliding=true;p.rootSwing=s.swingSequence;}
      if(reason==='heat'){b.hot=1;p.x=f.hearth(b,1);}
      const aim=f.target();
      if(reason==='bolt')s.bullets.push({campaignTarget:aim.id});
      if(reason==='miss')f.cut(()=>false);else cut();
      assert(!p.skipChain,reason);
      if(reason==='bolt'){f.strike(aim);assert.equal(p.ashPhase,null);}
      if(reason==='burrow'||reason==='ground')assert(p.burrow);
    }
    // Exhaust every hit and miss combination. A clipped bar stays broken
    // even when the Reaper comes back down before the coal passes.
    for(const hz of [30,60,90,120])for(const i of [...spots,0]){
      const n=i?spots.indexOf(i)+1:hard?4:3;
      for(let mask=0;mask<2**n;mask++)for(const high of [false,true]){
        const {cut,p,s,b,step,f}=setup(hard,33,i);
        cut();const saved=p.skipChain;
        let prev=-1,hits=0;
        for(let j=0;p.skipChain&&j<5*hz;j++){
          const {next,ms}=p.skipChain;
          if(next!==prev){prev=next;hits+=(mask>>next)&1;}
          const low=i?n===3&&next===0:hard?next>=2:next===0;
          const hit=(mask>>next)&1;
          p.grounded=!hit&&!(low&&high);
          p.y=p.grounded?300:hit?268:199;
          if(b)assert.equal(b.hp,b.maxHp,'Damage waits for the chain to return');
          step(1000/hz);
          assert(ms<p.skipChain?.ms||!p.skipChain);
        }
        assert(!p.skipChain);assert.deepEqual(saved,{index:i?n-1:hard?4:3,ms:0,hits:0,next:0});
        if(!b)assert.deepEqual([p.skipGold||0,s.coinCount,s.goldCollected,p.ashPhase],[hits,1+hits,5+hits,null]);
        else{
          assert.deepEqual([p.skipDamage||0,b.hp,b.phase,s.coinCount],[hits,b.maxHp-hits,hits?'struck':'stoke',1]);
          if(!hits){
            p.grounded=false;cut();assert(!p.skipChain);
            step(f.duration(b));assert.equal(b.phase,'carry');
          }
        }
        patterns++;
      }
    }
    for(let hp=1;hp<=(hard?4:3);hp++){
      const {cut,p,b,step}=setup(hard,33,0);
      b.hp=hp;cut();
      for(let j=0;p.skipChain&&j<260;j++)step(17);
      assert.deepEqual([p.skipDamage,b.hp,b.phase],[hp,0,'fall']);
      step(1300);assert.equal(b.phase,'cleared');assert.equal(p.skipDamage,hp);
      finishes++;
    }
  }
  console.log('Cinder Skip:',entries,'late entries,',patterns,'hit patterns,',finishes,'finishing blows and earlier counters passed.');
})().catch(err=>{console.error(err);process.exitCode=1;});
