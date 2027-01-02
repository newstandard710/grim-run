'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
}

(async()=>{
  const {Gatekeeper}=await import('../assets/campaign/gatehouse.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  let runs=0,exclusions=0,shortestShot=Infinity,shortestCut=Infinity;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'finalRealm',3,hard);
    assert.deepEqual([2,4,5].map(i=>(route.gates[i]-200)/12),[2150,4250,4510]);
  }

  function setup(i,hard,dt){
    const boss=i<0,p={x:200,y:246,hp:3,grounded:true,nextGate:i};
    const s={player:p,width:640,height:320,bullets:[],gunUnlocked:true,gunCooldownMs:0,
      forestRoute:{gates:{[i]:200}},terrain:{anchorAt:()=>246},coinCount:2,goldCollected:5,
      puff(){},trailCounter(){},swing(){this.swings=(this.swings||0)+1;},ui:{setArena(){}}};
    const c=s.campaign={scene:s,hard,boltLadder:true,timeFracture:true,soulRescue:true};
    const f=c.encounter=new Gatekeeper(c);
    if(boss)c.guardian={gatehouse:1,arena:true,phase:'doors',ms:0,standX:200,court:-i,
      exchange:0,dir:-1,facing:1,keeper:.82,hp:4+i};
    const tick=()=>boss?f.step(dt):f.crossing(dt);
    const gate=()=>c.guardian||p.gate;
    const a=()=>gate().rescue;
    function until(test){
      for(let t=0;t<1600&&!test();t++)tick();
      assert(test(),JSON.stringify(gate()));
    }
    tick();
    return {p,s,c,f,gate,a,tick,until,r:f.rescue};
  }

  const encounters=[2,4,5,-2,-3];
  for(const hard of [false,true]){
    for(const i of [0,1,3,6]){
      const {f,r,gate}=setup(i,hard,16);
      assert(!r.start(gate()));assert.equal(f.target().id,'clock-gate-'+i);exclusions++;
    }
    for(const i of encounters)for(const change of [
      ({c})=>c.soulRescue=false,({p})=>p.grounded=false,({p})=>p.hp=0,({p})=>p.attackMs=80,
      ({p})=>p.onSoulPlatform=true,({p})=>p.holdSlide=true,({p})=>p.sliding=true,
      ({p})=>p.sawFlight={},({s})=>s.graveRush={},({s})=>s.gunUnlocked=false,
      ({s})=>s.gunCooldownMs=1,({s})=>s.bullets=[{campaignTarget:'clock'}],
      ({gate})=>gate().phase=i<0?'brace':'warning'
    ]){
      const o=setup(i,hard,16);
      change(o);assert(!o.r.start(o.gate()));assert(!o.a());exclusions++;
    }
  }

  // Trigger pulls on both edges of the visible cues, plus the early shot,
  // a shorter rescue, no input and a swing just before the jaws reach the chain.
  for(const hard of [false,true])for(const hz of [30,60,90,120])for(const rate of [1,.68,.48])
  for(const i of encounters)for(const mode of ['first','last','all','cash','early','caught','short','waste']){
    const dt=1000/hz*rate,{s,p,r,gate,a,tick,until}=setup(i,hard,dt);
    const boss=i<0,n=({2:1,4:2,5:3,'-2':2,'-3':hard?4:3})[i],initial=gate(),hp=initial.hp;
    assert(r.start(initial));
    assert(!r.start(gate()));assert.equal(a().n,n);
    if(!boss)assert.equal(initial.phase,'arrival');
    const launch=a();
    r.cut(gate());assert(!r.repel(gate()));assert.equal(a().end,undefined);
    const cue=()=>r.prompt(gate()).control;
    const time=t=>until(()=>gate().ms>=t*a().pace);
    let saved=0;
    if(mode==='caught'){
      until(()=>a().caught);r.cut(gate());assert(!r.repel(gate()));
    }else if(mode==='early'){
      time(700);r.cut(gate());
    }else if(n>1&&mode==='cash'){
      until(()=>a().safe===1);saved=1;r.cut(gate());
    }else if(n>1&&mode==='waste'){
      time(1000);assert(r.repel(gate()));time(2770);
      saved=n===4?3:2;assert.equal(a().safe,saved);r.cut(gate());
    }else{
      if(n>1){
        until(()=>cue()==='crossbow');
        const start=gate().ms;
        if(mode==='last'||mode==='short'){
          const stop=[0,2660,2120,2400,2600][n]*a().pace;
          while(gate().ms+dt<stop-.001)tick();
          shortestShot=Math.min(shortestShot,gate().ms-start);
        }
        const before=a();
        assert.equal(cue(),'crossbow');assert(r.repel(gate()));
        assert.equal(before.shot,undefined);
        assert(!r.repel(gate()));assert.equal(cue(),undefined);
      }
      until(()=>cue()==='attack');
      const start=gate().ms;
      if(mode==='short'||mode==='first'){
        // Probe the deadline on a copy. Even the earliest highlighted shot
        // must leave a real opportunity for a fresh press on the slowest display.
        const clone=setup(i,hard,dt);
        Object.assign(clone.gate(),gate());
        clone.until(()=>clone.a().caught);
        shortestCut=Math.min(shortestCut,clone.gate().ms-start-dt);
        if(mode==='short')while(gate().ms+dt<clone.gate().ms-.001)tick();
      }
      assert.equal(a().safe,n);
      saved=n;r.cut(gate());
    }
    assert.equal(a().saved,saved);
    const locked=a();
    r.cut(gate());assert(!r.repel(gate()));assert.equal(s.swings||0,mode==='caught'?0:1);
    assert.deepEqual([s.coinCount,s.goldCollected,gate().hp],[2,5,hp]);
    until(()=>!a());
    assert.equal(locked.cut,undefined);assert.equal(launch.open,undefined);
    assert.equal(p.hp,3);
    if(boss){
      const won=saved===n;
      assert.equal(gate().phase,won?(hp===1?'fall':'struck'):'measure');
      assert.deepEqual([gate().hp,p.rescueHits||0,s.goldCollected],[hp-Number(won),Number(won),5]);
    }else{
      assert.equal(gate().phase,saved?'passage':'recover');
      if(!saved)until(()=>gate().phase==='warning');
      assert.deepEqual([s.coinCount,s.goldCollected,p.rescueGold||0],[2+saved,5+saved,saved]);
    }
    runs++;
  }
  assert(shortestShot>=365&&shortestCut>=445);
  console.log('Soul Rescue passed 256 routes,',runs,'chases and',exclusions,'exclusions.',
    'Minimum windows in game ms:',Math.floor(shortestShot),'Shoot,',Math.floor(shortestCut),'Cut.');
})().catch(e=>{console.error(e);process.exitCode=1;});
