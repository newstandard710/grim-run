'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
}

(async()=>{
  const {PrismSentinel}=await import('../assets/campaign/prism-duel.js');
  const {attackBox,overlaps}=window.GRIM_CORE;
  let lanterns=0,duels=0,misses=0,lethal=0;
  for(const hard of [false,true])for(const hz of [30,60,120])for(const rate of [1,.5])
  for(const width of [320,344,680,844,1280])for(const high of [false,true]){
    function setup(duel,glassTwin=true){
      const p={x:2000,y:300,hp:3,grounded:true,sliding:false,invulMs:0,slowCooldownMs:0,attackCooldownMs:0};
      const s={width,height:width<500?882:390,player:p,state:'playing',elapsed:0,swingSequence:8,tips:[],
        terrain:{anchorAt:()=>300},powerManager:{slowEffect:()=>({durationMs:0})},coinCount:3,goldCollected:7,
        forestRoute:{prisms:[{x:p.x,high}]},get feetY(){return p.y;},get lowProfile(){return p.sliding;},
        takeDamage(){p.hp--;},puff(){},trailCounter(){}};
      const c=s.campaign={scene:s,hard,routeVersion:7,glassTwin},f=new PrismSentinel(c);
      if(duel){f.prepare=()=>{};f.enter();c.guardian.cycle=Number(high);}
      const b=c.guardian,h=b||p,phase=()=>b?b.phase:p.prismPhase;
      const until=done=>{
        for(let i=0;i<hz*12&&!done();i++){
          if(b)f.step(1000*rate/hz);else f.crossing(1000*rate/hz);
        }
        assert(done(),JSON.stringify(h));
      };
      const pose=kind=>{p.grounded=kind!=='jump';p.y=p.grounded?300:197;p.sliding=kind==='slide';};
      function evade(mode){
        until(()=>phase()===(b?'align':'warning'));
        const upper=b?b.high:p.prismHigh;
        pose(mode||(upper?'slide':'jump'));
        until(()=>phase()===(b?'pulse':'beam'));
        until(()=>phase()!==(b?'pulse':'beam'));
      }
      function swing(kind){
        pose(kind);s.swingSequence++;
        f.cut(box=>overlaps(box,attackBox(p.x,p.y,0,p.sliding)));
      }
      const split=()=>swing(h.glassHigh?'jump':'slide');
      return {p,s,f,b,h,phase,until,evade,swing,pose,split};
    }
    for(const duel of [false,true]){
      for(const pair of duel?[false,true]:[hard]){
        const {p,s,f,b,h,phase,until,evade,split}=setup(duel);
        evade();if(pair)evade();
        const aim=f.target(),n=pair?2:1;
        assert.equal(h.glassCount,n);
        assert.equal(p.hp,3);
        const hp=b?.hp;
        split();
        assert.equal(phase(),'converge');assert.equal(f.target(),null);
        // Repeated hits and an already flying bolt cannot spend the same opening.
        f.strike(aim);split();
        assert.deepEqual([s.coinCount,b?.hp],[3,hp]);
        const saved=structuredClone(h);
        until(()=>phase()!=='converge');f.strike(aim);
        assert.equal(saved.glassCount,n);
        if(duel){
          assert.deepEqual([b.hp,p.glassDamage,b.phase],[hp-n,n,'expose']);
          until(()=>b.ms>=440);f.cut(()=>true);f.cut(()=>true);
          assert.equal(b.hp,hp-n-1,'One wick hit even on a paired cut');
          duels++;
        }else{
          assert.deepEqual([s.coinCount,s.goldCollected,p.glassGold,p.prismPhase],[3+n,7+n,n,null]);
          lanterns++;
        }
      }
      for(const reason of ['legacy','hit','invulnerable','rush','standing','same lane','old swing','no contact','bolt','late']){
        const {p,s,f,b,h,phase,until,evade,swing,pose,split}=setup(duel,reason!=='legacy');
        if(!duel&&hard)evade();
        if(reason==='invulnerable')p.invulMs=1000;
        if(reason==='rush')s.graveRush={};
        evade(['hit','invulnerable'].includes(reason)?'stand':null);
        const aim=f.target();
        if(reason==='standing')swing('stand');
        else if(reason==='same lane')swing(h.glassHigh?'slide':'jump');
        else if(reason==='old swing'){pose(h.glassHigh?'jump':'slide');f.cut(()=>true);}
        else if(reason==='no contact'){pose(h.glassHigh?'jump':'slide');s.swingSequence++;f.cut(()=>false);}
        else{
          if(reason==='bolt')f.strike(aim);
          if(reason==='late')until(()=>phase()!==(duel?'facet':'open'));
          split();
        }
        assert.notEqual(phase(),'converge',reason);
        if(reason==='bolt')assert.equal(phase(),duel?'turn':null);
        if(reason==='hit')assert.equal(p.hp,2);
        assert.deepEqual([s.coinCount,p.glassDamage,p.glassGold],[3,undefined,undefined]);
        misses++;
      }
    }
    {
      const {b,p,evade,split,until}=setup(true);
      evade();evade();b.hp=1;split();until(()=>b.phase==='fall');
      assert.deepEqual([b.hp,p.glassDamage],[0,1]);
      lethal++;
    }
    if(high&&!hard){
      const {p,evade,split,until}=setup(false);
      evade('jump');assert.equal(p.glassHigh,false);
      split();until(()=>!p.prismPhase);assert.equal(p.glassGold,1);
    }
  }
  console.log('Glass Twin passed',{lanterns,duels,misses,lethal});
})().catch(error=>{console.error(error);process.exitCode=1;});
