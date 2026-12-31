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
  let steals=0,throws=0,seals=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'finalRealm',3,hard);
    assert.deepEqual([0,3,6].map(i=>(route.gates[i]-200)/12),[155,2390,6230]);
    for(const i of [0,3,6,-1,-3]){
      const boss=i<0,x=boss?200:route.gates[i],dt=1000/[30,60,90,120][seed%4]*(seed%3===0?.48:1);
      const p={x,nextGate:i,y:300,grounded:true,hp:3,invulMs:0};
      const s={player:p,width:[320,344,640,1280][seed%4],seed,forestRoute:route,
        terrain:{anchorAt:()=>300,nextOpenGap:()=>null},coinCount:1,goldCollected:3,state:'playing',
        bullets:[],obstacles:[],cameraX:x-100,feetY:300,ui:{setArena(){}},puff(){},trailCounter(){},
        powerManager:{slowEffect:()=>({durationMs:0})},removeCutSign(){},
        destroyObstacle(o){if(o.destroyed)return false;o.destroyed=true;return true;}};
      const c=s.campaign={scene:s,hard,bellDrop:true,timeFracture:true,tripwire:true,keyShuffle:true,
        shadowDuel:true,shieldTurn:true,ceilingRun:true,ghostStep:true};
      const f=c.encounter=new Gatekeeper(c),gate=()=>c.guardian||p.gate;
      const tick=()=>boss?f.step(dt):f.crossing(dt);
      function wait(test){
        for(let j=0;j<1500&&!test();j++)tick();
        assert(test(),JSON.stringify({i,seed,gate:gate()}));
      }
      if(boss)c.guardian={gatehouse:1,phase:'windGate',court:-i,hp:4+i,anchor:x+113,ms:0,unlocked:true};
      else wait(()=>p.gate?.phase==='warning');
      const hit=box=>overlaps(attackBox(p.x,p.y,0,false),box);
      c.bladeTheft=true;f.cut(hit);assert(!p.stolenSaw,'too early');
      wait(()=>f.theft.hub(gate())?.lit);
      const prev=gate(),phase=prev.phase;
      c.bladeTheft=false;f.cut(hit);assert(!p.stolenSaw,'old attempt');
      c.bladeTheft=true;
      s.bullets.push({campaignTarget:'clock'});f.cut(hit);assert(!p.stolenSaw);s.bullets=[];
      p.grounded=false;assert(!f.theft.hub(prev));p.grounded=true;
      p.sliding=true;assert(!f.theft.hub(prev));p.sliding=false;
      f.cut(()=>false);assert(!p.stolenSaw);
      f.cut(hit);assert.equal(gate().phase,'disarm');assert(p.stolenSaw);
      if(!boss)assert.equal(prev.phase,phase);
      else if(seed%4===0){
        wait(()=>!p.stolenSaw);
        assert.deepEqual([gate().phase,gate().hp,p.theftHits],['passing',4+i,undefined]);
        continue;
      }
      let reward=0;
      if(!boss){
        steals++;
        assert(!f.theft.shoot());
        wait(()=>p.gate.phase==='passage');
        p.x=p.gate.standX;tick();assert(!p.gate);
        assert(!f.theft.shoot(),'empty road keeps blade');
        if(i===3){
          p.x=route.gates[4];wait(()=>p.gate?.phase==='warning');
          assert.equal(f.theft.target().kind,'gate');
          reward=2;
        }else{
          s.cameraX=p.x-95;
          const ob={x:p.x+140,y:245,width:60,height:55,type:'bramble'};
          s.obstacles.push(ob);
          assert(!f.theft.shoot(),'ordinary bow still targets brambles');
          ob.type=i===0?'branch':'rock';
          if(i===0)Object.assign(ob,{y:-1700,height:1923});
          assert(f.theft.target().y>170);
          reward=1;
        }
      }else seals++;
      assert(f.theft.shoot());throws++;
      const flight=p.sawFlight;
      assert(!f.theft.shoot());tick();assert.equal(flight.ms,0);
      assert.equal(s.goldCollected,3);
      wait(()=>!p.sawFlight);
      if(boss)assert.deepEqual([gate().hp,p.theftHits],[3+i,1]);
      else if(i===3)assert.equal(p.gate.phase,'passage');
      else assert(s.obstacles[0].destroyed);
      tick();
      assert.deepEqual([p.stolenSaw,p.hp,s.goldCollected,s.coinCount,p.theftGold||0],
        [undefined,3,3+reward,1+reward,reward]);
    }
  }
  console.log({routes:256,steals,throws,seals});
})().catch(error=>{console.error(error);process.exitCode=1;});
