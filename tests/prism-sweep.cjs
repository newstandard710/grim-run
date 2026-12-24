'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
global.window={};
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});

(async()=>{
  const {PrismSentinel}=await import('../assets/campaign/prism-duel.js');
  const {sweepSpan}=await import('../assets/campaign/prism-sweep.js');
  function encounter(hard,boss,width,index=3){
    const p={x:960,y:310,hp:3,grounded:true,attackCooldownMs:0,invulMs:0,nextPrism:index-1};
    const s={width,height:width<500?882:390,player:p,state:'playing',elapsed:0,swingSequence:8,tips:[],
      terrain:{anchorAt:()=>310},powerManager:{slowEffect:()=>({durationMs:0})},
      coinCount:4,goldCollected:8,gunCooldownMs:0,
      forestRoute:{prisms:Array.from({length:3},()=>({x:p.x,high:false}))},
      get feetY(){return p.y;},get lowProfile(){return !!p.sliding;},takeDamage(){p.hp--;},puff(){},trailCounter(){}};
    const c=s.campaign={scene:s,hard,routeVersion:7,glassTwin:true,soulHook:true,prismRally:true,prismSweep:true};
    const f=new PrismSentinel(c);
    if(boss){f.prepare=()=>{};f.enter();f.step(1370);}
    else f.crossing(220);
    const b=c.guardian,h=b||p;
    const phase=()=>b?b.phase:p.prismPhase,ms=()=>b?b.ms:p.prismMs;
    const step=dt=>b?f.step(dt):f.crossing(dt);
    function stance(key){
      p.sliding=p.holdSlide=key==='L';
      p.grounded=key!=='H';p.y=p.grounded?310:196;
    }
    return {p,s,c,b,h,f,step,stance,phase,ms};
  }
  for(const boss of [false,true])for(const hard of [false,true]){
    const {p,s,c,b,f,step,stance,phase}=encounter(hard,boss,844);
    const hook=f.target();
    stance('L');
    const sweep=f.target();
    assert.match(sweep.id,/^sweep-/);
    assert.deepEqual(f.target(hook.id),hook);
    c.prismSweep=false;assert.deepEqual(f.target(),hook);
    f.strike(sweep);assert.equal(phase(),boss?'align':'warning');
    c.prismSweep=true;stance('');assert.deepEqual(f.target(sweep.id),sweep);
    s.graveRush={};assert.equal(f.target(),null);s.graveRush=null;
    f.strike(sweep);assert.equal(phase(),'sweep');
    assert.equal(f.target(hook.id),null);
    step(100);f.strike(sweep);f.cut(()=>true);
    assert.equal(phase(),'sweep');
    assert.equal(b?.hp,boss?hard?6:5:undefined);
    assert.equal(p.sweepGold,undefined);
  }
  let runs=0;
  for(const hard of [false,true])for(const boss of [false,true])for(const width of [320,344,844,1440])
    for(const hz of [30,60,90,120])for(const scale of [1,.45])for(const mask of [0,1,2,3,4,5,6,7])
      for(const reverse of boss?[false,true]:[false]){
        const {p,s,c,b,h,f,stance,phase,step,ms}=encounter(hard,boss,width);
        const dt=1000*scale/hz,span=sweepSpan(c),hp=b?.hp;
        if(reverse)b.cycle=1;
        stance('L');const aim=f.target();f.strike(aim);stance('');
        let previous=0,rotated=false;
        for(let frame=0;frame<hz*9&&phase()==='sweep';frame++){
          const i=Math.floor(ms()/span),bit=1<<i;
          const up=i%2===Number(reverse);
          stance((mask&bit)?up?'H':'L':'');
          if(!rotated&&ms()>span*1.44){
            rotated=true;
            [s.width,s.height]=[s.height,s.width];
            // Resume through a fresh scalar snapshot, then try a stale bolt.
            Object.assign(h,JSON.parse(JSON.stringify(h)));
            f.strike(aim);
          }
          assert.equal(h.sweepHits&previous,previous);
          previous=h.sweepHits;
          step(dt);
        }
        const n=(mask&1)+((mask>>1)&1)+(mask>>2);
        assert(rotated);
        assert.equal(phase(),mask?boss?'struck':null:boss?'align':'warning');
        assert.equal(b?.hp,boss?hp-n:undefined);
        assert.deepEqual([p.sweepDamage||0,p.sweepGold||0,s.coinCount,s.goldCollected,p.hp,h.sweepHits],
          [boss?n:0,boss?0:n,4+(boss?0:n),8+(boss?0:n),3,undefined]);
        if(!n){
          assert.equal(f.target(),null);
          stance('H');step(910);assert.equal(p.hp,3);
          assert.equal(phase(),boss?'pulse':'beam');
        }
        runs++;
      }
  for(const index of [1,2,3]){
    const {p,f,stance}=encounter(false,false,844,index);
    stance('L');f.strike(f.target());assert.equal(p.sweepCount,index);
  }
  const {p,b,f,step,stance,phase}=encounter(true,true,344);
  b.hp=1;stance('L');f.strike(f.target());stance('H');
  for(let i=0;i<340;i++)step(10);
  assert.deepEqual([phase(),b.hp,p.sweepDamage,b.sweepCount],['cleared',0,1,undefined]);
  console.log(runs,'Prism Sweep patterns, hit masks, re-armed misses, shot locks, rotation and finishing damage passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
