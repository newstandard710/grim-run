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
  const {attackBox,overlaps}=window.GRIM_CORE;
  let full=0,partial=0,missed=0;
  // At the final road gate the red skull crosses first. At the final boss
  // lock it crosses last. Repeating a successful delay must fail there.
  const patterns=[
    [0,1,[[620,0],[1400,1],[2400,1]]],
    [2,2,[[1000,1],[1750,2],[2850,1]]],
    [5,3,[[950,1],[1750,0],[2230,3],[2670,2],[3200,0]]],
    [-1,2,[[1000,0],[1740,2]]],
    [-3,3,[[1100,0],[1750,3],[2230,0]]]
  ];
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'finalRealm',3,hard);
    assert.deepEqual([0,2,5].map(i=>(route.gates[i]-200)/12),[155,2150,4510]);
    for(const [index,n,cases] of patterns)for(const [when,gain] of [...cases,[null,0]]){
      const boss=index<0,x=boss?200:route.gates[index];
      const p={x,nextGate:index,y:300,grounded:true,hp:3,invulMs:0,sliding:true};
      let swings=0;
      const s={player:p,width:[320,344,640,1280][seed%4],height:390,seed,forestRoute:route,
        terrain:{anchorAt:()=>300},coinCount:6,goldCollected:7,state:'playing',bullets:[],
        swing(){swings++;},puff(){},trailCounter(){},ui:{setArena(){}}};
      const c=s.campaign={scene:s,hard,bellDrop:true,shieldTurn:true,keyShuffle:true,shadowDuel:true,
        tripwire:true,timeFracture:true,ceilingRun:true};
      const f=c.encounter=new Gatekeeper(c),gate=()=>c.guardian||p.gate;
      const dt=1000/[30,60,90,120][seed%4]*(seed%3===0?.48:1);
      const tick=()=>boss?f.step(dt):f.crossing(dt);
      function until(cond){
        for(let i=0;i<1800&&!cond();i++)tick();
        assert(cond(),JSON.stringify({index,when,ghost:p.ghost}));
      }
      if(boss)c.guardian={gatehouse:1,phase:'approach',court:-index,hp:4+index,standX:x,
        anchor:x+113,ms:0,arena:false,lockWaitMs:0};
      else{tick();p.gate.phase='seal';p.gate.ms=0;}
      const shot=f.target(),oldGate=gate(),phase=oldGate.phase;
      const hit=box=>overlaps(attackBox(p.x,p.y,0,true),box);
      f.cut(hit);assert(!p.ghost,'old save');
      c.ghostStep=true;
      p.grounded=false;f.cut(hit);assert(!p.ghost);p.grounded=true;
      s.graveRush=true;f.cut(hit);assert(!p.ghost);s.graveRush=false;
      s.bullets.push({campaignTarget:shot.id});f.cut(hit);assert(!p.ghost);s.bullets=[];
      f.cut(()=>false);assert.equal(gate().phase,phase);
      f.cut(hit);assert.equal(p.ghost.n,n);
      if(!boss)assert.equal(oldGate.phase,'seal');
      f.strike(shot);assert.equal(gate().phase,'ghost');
      const initial=p.ghost;
      s.width=s.width>400?344:844;
      if(when){
        until(()=>p.ghost.age>=when);
        f.ghost.blink();
      }else until(()=>p.ghost.at!=null);
      const result=p.ghost;
      assert.equal(initial.age,0,'Earlier Rewind sample is unchanged');
      assert.equal(result.gain,gain,JSON.stringify({when,result}));
      f.ghost.blink();assert.equal(p.ghost,result,'Repeated Cut ignored');
      until(()=>gate().ms-result.at>=200);
      assert.equal(p.x,x+(gain?result.dx:0));
      assert.equal(s.goldCollected,7,'No early payment');
      until(()=>!p.ghost);
      const paid=boss?0:gain;
      assert.deepEqual([swings,p.hp,p.y,s.coinCount,s.goldCollected,p.ghostGold||0],
        [Number(gain>0),3,300,6+paid,7+paid,paid]);
      if(boss){
        assert.equal(gate().hp,4+index-Number(gain>0));
        assert.equal(p.ghostHits||0,Number(gain>0));
      }
      if(!gain){
        assert.equal(gate().phase,phase);
        f.cut(hit);assert(!p.ghost,'No second try on the same seal');
        assert.equal(f.target().id,shot.id);
        f.strike(shot);assert(boss?gate().unlocked:gate().phase==='passage');
        missed++;
      }else if(gain<n)partial++;
      else full++;
      tick();
      assert.equal(s.goldCollected,7+paid);
    }
  }
  console.log({routes:256,full,partial,missed});
})().catch(e=>{console.error(e);process.exitCode=1;});
