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
  let wins=0,misses=0,expired=0;
  const orders=new Set();
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'finalRealm',3,hard);
    assert.deepEqual(route.gates.map(x=>(x-200)/12),[155,868,2150,2390,4250,4510,6230]);
    for(const [index,n] of [[0,1],[2,2],[5,3],[-2,3],[-3,4]])for(const choice of [-1,0,1,2]){
      const boss=index<0,dir=seed%2?1:-1,width=[320,390,844,1280][seed%4];
      const p={x:boss?200:route.gates[index],nextGate:index,grounded:true,y:300,hp:3,invulMs:0};
      const s={player:p,width,seed,forestRoute:route,terrain:{anchorAt:()=>300},coinCount:4,goldCollected:11,
        powerManager:{slowEffect:()=>({durationMs:0})},swingSequence:0,state:'playing',puff(){},trailCounter(){},ui:{setArena(){},arenaDirection:dir}};
      const c=s.campaign={scene:s,hard,bellDrop:true,shieldTurn:true,timeFracture:true,tripwire:true,keyShuffle:true};
      const f=c.encounter=new Gatekeeper(c),gate=()=>c.guardian||p.gate;
      const dt=1000/[30,60,90,120][seed%4]*(seed%3===0?.48:1);
      const step=()=>boss?f.step(dt):f.crossing(dt);
      function until(phase){
        for(let t=0;t<7000&&gate().phase!==phase;t+=dt)step();
        assert.equal(gate().phase,phase);
      }
      if(boss){
        const b=c.guardian={gatehouse:1,arena:true,standX:200,court:-index,hp:4+index};
        f.startCourt(b);
        if(dir>0){b.dir=1;b.keeper=.18;b.facing=-1;p.x=f.world(b,.68);}
      }else step();
      const hit=rect=>overlaps(attackBox(p.x,p.y,0,p.sliding),rect);
      function cut(i){
        Object.assign(p,{grounded:i!==0,sliding:i===2,y:i===0?190:300});
        s.swingSequence++;f.cut(()=>false);f.cut(hit);
      }
      const start=gate(),phase=start.phase,clock=f.target();
      c.keyShuffle=false;cut(1);assert.equal(gate().phase,phase,'legacy');
      c.keyShuffle=true;cut(2);cut(0);assert.equal(gate().phase,phase);
      cut(1);assert.equal(gate().phase,'shuffle');assert.equal(gate().keyPairs.length,n);
      if(!boss)assert.equal(start.phase,'arrival','an earlier Rewind frame stays intact');
      if(clock){f.strike(clock);assert.equal(gate().phase,'shuffle','stale bolt');}
      const at=p.x;
      if(boss){f.move(.3);assert.equal(p.x,at);}
      const row=['mask','key','mask'];
      for(const digit of gate().keyPairs){
        const a=Number(digit);
        [row[a],row[a+1]]=[row[a+1],row[a]];
      }
      orders.add(gate().keyPairs);
      cut(1);until('chooseKey');
      f.cut(hit);assert.equal(gate().phase,'chooseKey','no carryover');
      s.width=width===320?844:320;
      const decision=gate(),won=row[choice]==='key';
      if(choice<0){until('lostKey');expired++;}
      else{
        cut(choice);
        if(!boss)assert.equal(decision.phase,'chooseKey');
        assert.equal(gate().phase,won?'unlockKey':'lostKey');
        cut(row.indexOf('key'));assert.equal(gate().pick,choice,'one choice');
      }
      assert.equal(s.coinCount,4);assert.equal(p.keyHits,undefined);
      if(won){
        wins++;until(boss?(index===-3?'fall':'struck'):'passage');
      }else{
        misses++;until(boss?'measure':'warning');
        assert.equal(gate().ms,0,'full warning');
        if(!boss)assert.equal(gate().sweepIndex,0);
      }
      const gain=won&&!boss?n:0;
      for(let j=0;j<5;j++)step();
      assert.equal(gate().keyPairs,undefined);
      assert.deepEqual([p.keyGold||0,s.coinCount,s.goldCollected,p.hp],[gain,4+gain,11+gain,3]);
      if(boss)assert.deepEqual([gate().hp,p.keyHits||0],[4+index-Number(won),Number(won)]);
    }
  }
  assert.equal(orders.size,30,'all 1–4 swap sequences');
  console.log('Key Shuffle across 256 routes:',{wins,misses,expired,orders:orders.size});
})().catch(e=>{console.error(e);process.exitCode=1;});
