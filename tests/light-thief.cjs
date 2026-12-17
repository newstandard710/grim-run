'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {PrismSentinel}=await import('../assets/campaign/prism-duel.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  global.window={GRIM_CONFIG:{reaperXRatio:.32,damageInvulnerabilityMs:1100},GRIM_CORE:{
    collisionBox:(x,y,low)=>({x,y:y-(low?52:79),width:30,height:low?52:79}),
    makeRng(seed){return {integer(lo,hi){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return lo+Math.floor(seed/4294967296*(hi-lo+1));
    }};}
  }};
  const route=(seed,hard,version=7)=>forestRoute(seed,120,12,'crystals',version,hard);
  function setup(hard=false,version=7,high=false,paired=true){
    const p={x:200,grounded:true,hp:3,attackCooldownMs:0,invulMs:0,slowCooldownMs:0};
    const s={width:344,height:882,player:p,feetY:300,elapsed:0,cameraX:90,
      terrain:{anchorAt:()=>300},powerManager:{slowEffect:()=>({durationMs:0})},
      forestRoute:{prisms:[{x:200,high,paired}]},state:'playing',coinCount:0,goldCollected:0,
      takeDamage(n){p.hp-=n;},puff(){},trailCounter(){}};
    const c={scene:s,hard,routeVersion:version},f=new PrismSentinel(c);
    return {p,s,c,f};
  }
  function until(f,test,dt=16){
    for(let i=0;i<1800;i++){
      if(test())return;
      if(f.campaign.guardian)f.step(dt);else f.crossing(dt);
    }
    throw Error('Unreachable phase '+JSON.stringify(f.campaign.guardian||f.scene.player));
  }
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const old=route(seed,hard,3),fresh=route(seed,hard);
    assert.deepEqual(fresh.gaps,old.gaps);
    assert.deepEqual(fresh.encounters,old.encounters);
    assert.deepEqual(fresh.prisms.map(({x,high})=>({x,high})),hard?old.prisms:old.prisms.slice(0,-1));
    assert.equal(fresh.prisms.filter(v=>v.paired).length,hard?13:2);
    for(const a of fresh.prisms){
      // Count the whole flight window and at least 300 ms for the next input.
      const stop=Math.min(...[...fresh.encounters.keys(),...fresh.gaps.map(g=>g.x),
        ...fresh.prisms.map(v=>v.x),...[975,1975,2975,3975,4300].map(m=>120+m*12)].filter(x=>x>a.x));
      const speed=300+.025*(stop-120)/12;
      assert((stop-a.x)/speed>(a.paired?4.88:2.44)+.30,JSON.stringify({a,hard,seed,stop}));
    }
  }
  for(const reason of ['early','late','old','jump','slide','rush','cooldown','left ground']){
    const {p,s,f}=setup(false,reason==='old'?3:7);
    f.crossing(reason==='early'?889:reason==='late'?1250:1050);
    if(reason==='jump')p.grounded=false;
    if(reason==='slide')s.lowProfile=true;
    if(reason==='rush')s.graveRush={};
    if(reason==='cooldown')p.attackCooldownMs=25;
    f.raiseMirror();
    if(reason==='left ground')p.grounded=false;
    f.crossing(390);
    assert(!p.lightGuard&&!p.stolenLight,reason);
    if(['early','late','old','cooldown'].includes(reason))assert.equal(p.hp,2);
  }
  let shots=0,duels=0;
  for(const hard of [false,true])for(const high of [false,true])
    for(const hz of [30,60,120])for(const factor of [1,.5])
    for(const lead of [350,190,40]){
      const dt=1000*factor/hz;
      for(const mode of ['single','bank','drop','avoid','late','timeout']){
        const {p,s,f}=setup(hard,7,high,mode!=='timeout');
        const guard=()=>{until(f,()=>p.prismPhase==='warning'&&p.prismMs>=1250-lead,dt);f.raiseMirror();};
        const opened=()=>until(f,()=>p.prismPhase==='open',dt);
        guard();opened();
        const saved={...p},first=f.target();
        assert.equal(saved.stolenLight,1);
        if(mode==='timeout'){
          until(f,()=>!p.prismPhase,dt);f.strike(first);
          assert.equal(s.goldCollected,0);assert(!p.stolenLight);continue;
        }
        if(mode!=='single'){
          until(f,()=>p.prismRepeat,dt);
          assert.equal(p.prismHigh,!high);
          if(mode==='drop'||mode==='avoid'){
            if(mode==='avoid')s.feetY=p.prismHigh?300:240;
            if(mode==='avoid'&&p.prismHigh)s.lowProfile=true;
            until(f,()=>!p.prismPhase,dt);
            assert.equal(p.hp,mode==='drop'?2:3);assert(!p.stolenLight&&!s.goldCollected);
            continue;
          }
          guard();opened();f.strike(first);
          assert.equal(p.stolenLight,2);assert.equal(s.goldCollected,0);
          if(mode==='late'){
            const second=f.target();
            until(f,()=>!p.prismPhase,dt);f.strike(second);
            assert(!s.goldCollected&&!p.stolenLight);continue;
          }
        }
        const aim=f.target(),n=mode==='bank'?2:1;
        f.strike(aim);f.strike(aim);
        assert.deepEqual([p.hp,p.lightGold,s.coinCount,s.goldCollected],[3,n,n,n]);
        assert(!p.stolenLight&&!p.prismPhase);assert.equal(saved.stolenLight,1);shots++;
      }
      for(const mode of ['single','bank','miss','late','lethal','old']){
        const {p,c,f}=setup(hard,mode==='old'?3:7,high);
        const b=c.guardian={mirrorDuel:1,phase:'align',ms:0,high,hp:mode==='lethal'?1:5,cycle:0,
          twin:false,musicStart:0,hit:false};
        const wait=phase=>until(f,()=>b.phase===phase,dt);
        const guard=()=>{until(f,()=>b.ms>=f.duration(b)-lead,dt);f.raiseMirror();wait('facet');};
        guard();
        if(mode==='old'){assert.equal(p.hp,2);assert(!b.stolenLight);continue;}
        assert.equal(b.stolenLight,1);
        if(['bank','miss','late'].includes(mode)){
          const stale=f.target();
          wait('align');
          if(mode==='miss'){wait('facet');assert(!b.stolenLight);assert.equal(p.hp,2);continue;}
          guard();f.strike(stale);
          assert.equal(b.phase,'facet');assert.equal(b.stolenLight,2);
          if(mode==='late'){wait('recover');assert(!b.stolenLight&&!p.lightDamage);continue;}
        }
        const hit=f.target();
        f.strike(hit);f.strike(hit);wait('return');
        assert.equal(p.lightDamage,undefined);
        if(mode==='lethal'){wait('fall');assert.equal(b.hp,0);assert.equal(p.lightDamage,1);continue;}
        wait('expose');assert.equal(p.lightDamage,mode==='bank'?2:1);
        assert.equal(b.hp,5-p.lightDamage);
        f.cut(()=>true);assert.equal(b.phase,'expose');
        until(f,()=>b.ms>=400,dt);f.cut(()=>true);f.cut(()=>true);
        assert.equal(b.hp,4-p.lightDamage);assert.equal(p.hp,3);
        wait('align');assert(!b.stolenLight);duels++;
      }
    }
  console.log('Light Thief passed',shots,'returns,',duels,'wick follow-ups, both difficulties and 256 routes.');
})().catch(error=>{console.error(error);process.exitCode=1;});
