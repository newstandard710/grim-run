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
  let wins=0,misses=0,timeouts=0;
  for(const hard of [false,true])for(let seed=1;seed<=64;seed++){
    const route=forestRoute(seed,200,12,'finalRealm',3,hard);
    assert.deepEqual([0,1,4].map(i=>(route.gates[i]-200)/12),[155,868,4250]);
    for(const [index,n] of [[0,1],[1,2],[4,3],[-2,2],[-3,3]])
    for(let mask=0;mask<2**(n-1);mask++)for(let fail=-1;fail<n+(n>1?1:0);fail++){
      const boss=index<0;
      const p={x:boss?200:route.gates[index],nextGate:index,grounded:true,hp:3,invulMs:0};
      const s={player:p,feetY:300,width:[320,390,844,1280][seed%4],seed,forestRoute:route,
        terrain:{anchorAt:()=>300},coinCount:4,goldCollected:11,lowProfile:false,
        powerManager:{slowEffect:()=>({durationMs:0})},swingSequence:0,state:'playing',
        puff(){},trailCounter(){},ui:{setArena(){},arenaDirection:1}};
      const c=s.campaign={scene:s,hard,bellDrop:true,shieldTurn:true,timeFracture:true,tripwire:true,keyShuffle:true};
      const f=c.encounter=new Gatekeeper(c),gate=()=>c.guardian||p.gate;
      const dt=1000/[30,60,90,120][seed%4]*(seed%3===0?.48:1);
      const step=()=>boss?f.step(dt):f.crossing(dt);
      function until(phase){
        for(let t=0;t<4800&&gate().phase!==phase;t+=dt)step();
        assert.equal(gate().phase,phase);
      }
      if(boss){
        const b=c.guardian={gatehouse:1,arena:true,standX:200,court:-index,hp:4+index};
        f.startCourt(b);
      }else step();
      const hit=rect=>overlaps(attackBox(p.x,300,0,p.sliding),rect);
      const start=gate(),phase=start.phase,clock=f.target();
      p.sliding=true;
      f.cut(hit);assert.equal(gate().phase,phase,'legacy slide');
      c.shadowDuel=true;s.graveRush=true;f.cut(hit);s.graveRush=false;
      assert.equal(gate().phase,phase);
      const tape='L'+Array.from({length:n-1},(_,i)=>mask&(1<<i)?'H':'L').join('');
      for(let i=0;i<n;i++){
        if(i)while(gate().ms<(i===1?480:1450))step();
        p.sliding=tape[i]==='L';s.swingSequence++;
        const prev=gate();
        f.cut(()=>false);assert.equal(gate().duel?.length||0,i);
        f.cut(hit);f.cut(hit);
        assert.equal(gate().duel.length,i+1,'no second contact from the same swing');
        if(!boss)assert.equal(prev.duel?.length||0,i,'earlier Rewind frame');
        if(!i&&clock){f.strike(clock);assert(gate().duel,'ignore a stale bolt');}
        if(fail===n){until('caught');timeouts++;break;}
      }
      const order=index===-3?[...tape].reverse().join(''):tape;
      if(fail!==n){
        assert.equal(gate().duel,order);
        if(n===3)assert.equal(gate().intervals[0]>gate().intervals[1],index===-3);
        if(boss){const x=p.x;f.move(.4);assert.equal(p.x,x);}
        const old=s.width;s.width=old===320?844:320;
        if(boss)f.resizeArena(gate(),p,old,s.width);
        for(let i=0;i<n;i++){
          until('echo');assert.equal(gate().stroke,i);
          const low=order[i]==='L';
          s.feetY=low&&i!==fail?214:300;
          s.lowProfile=p.sliding=!low&&i!==fail;
          p.grounded=s.feetY===300;
          until(i===fail?'caught':'pierce');
          assert.equal(s.coinCount,4);
          assert.equal(p.duelHits,undefined);
          if(i===fail){misses++;break;}
        }
      }
      if(fail<0){
        wins++;until(boss?(index===-3?'fall':'struck'):'passage');
      }else{
        until(boss?'measure':'warning');assert.equal(gate().ms,0,'full warning restored');
      }
      for(let t=0;t<5;t++)step();
      const gain=fail<0&&!boss?1+[...tape].slice(1).filter((v,i)=>v!==tape[i]).length:0;
      assert.equal(gate().duel,undefined);
      assert.deepEqual([p.hp,p.duelGold||0,s.coinCount,s.goldCollected],[3,gain,4+gain,11+gain]);
      if(boss)assert.deepEqual([gate().hp,p.duelHits||0],[4+index-Number(fail<0),Number(fail<0)]);
    }
  }
  console.log('Shadow Duel across 128 routes:',{wins,misses,timeouts});
})().catch(e=>{console.error(e);process.exitCode=1;});
