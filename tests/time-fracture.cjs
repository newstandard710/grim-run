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
  function setup(hard,width,hz){
    const route=forestRoute(33,200,12,'finalRealm',3,hard);
    const p={x:200,y:300,hp:3,grounded:true,invulMs:0};
    const s={player:p,width,forestRoute:route,terrain:{anchorAt:()=>300},coinCount:0,goldCollected:0,
      swingSequence:0,state:'playing',get feetY(){return p.y;},get lowProfile(){return p.sliding;},
      powerManager:{slowEffect:()=>({durationMs:0})},ui:{setArena(){}},
      puff(){},trailCounter(){},takeDamage(){p.hp--;}};
    const c=s.campaign={scene:s,hard,bellDrop:true,shieldTurn:true,timeFracture:true},f=c.encounter=new Gatekeeper(c);
    const hit=box=>window.GRIM_CORE.overlaps(window.GRIM_CORE.attackBox(p.x,p.y,0,p.sliding),box);
    const cut=bit=>{
      Object.assign(p,{y:bit===4?190:300,grounded:bit!==4,sliding:bit===2});
      s.swingSequence++;
      f.cut(()=>false);
      f.cut(hit);
      // A swing that crosses a second mark cannot store two hits.
      p.sliding=bit!==2;p.grounded=true;
      f.cut(()=>true);
    };
    const tick=()=>c.guardian?f.step(1000/hz):f.crossing(1000/hz);
    return {c,s,f,p,cut,tick};
  }
  let gates=0,duels=0,misses=0;
  for(const hard of [false,true])for(const width of [344,680,844,1280])for(const hz of [30,60,120]){
    for(const order of [[1,2,4],[1,4,2],[2,1,4],[2,4,1],[4,1,2],[4,2,1]]){
      const {c,s,f,p,cut,tick}=setup(hard,width,hz);
      for(const [i,x] of s.forestRoute.gates.entries()){
        p.x=x;tick();
        const required=[1,3,0,6,0,0,7][i],gate=p.gate;
        if(!required){assert.equal(f.target(),null);p.gate=null;continue;}
        const target=f.target();assert(target);
        c.timeFracture=false;assert.equal(f.target(),null);f.strike(target);
        assert.equal(p.gate.phase,'arrival');
        c.timeFracture=true;
        f.strike({...target,id:'clock-gate-10'});assert.equal(p.gate.phase,'arrival');
        f.strike(target);assert.equal(p.gate.required,required);
        assert.equal(gate.phase,'arrival','Rewind retains the pre-shot gate');
        assert.equal(f.target(),null);
        const before=s.coinCount;
        let mask=0;
        for(const bit of order){
          const snap=p.gate;cut(bit);assert.equal(snap.cuts,mask);
          mask|=bit&required;assert.equal(p.gate.cuts,mask);
          cut(bit);assert.equal(p.gate.cuts,mask);
          assert.equal(s.coinCount,before);
          if(mask===required)break;
          for(let j=0;j<hz/2;j++)tick();
        }
        assert.equal(p.gate.phase,'shatter');
        for(let k=0;k<hz;k++)tick();
        assert.equal(p.gate.phase,'passage');assert.equal(p.fractureGold,before+(i===6?2:1));
        p.x=p.gate.standX;tick();assert.equal(p.gate,null);gates++;
      }
      assert.deepEqual([p.hp,s.goldCollected,s.coinCount],[3,5,5]);
      for(const court of [2,3])for(const dir of [-1,1]){
        const b=c.guardian={gatehouse:1,phase:'brace',hp:4-court,court,arena:true,high:hard,
          exchange:1,ms:0,standX:200,dir,keeper:dir<0?.82:.18,facing:-dir};
        p.x=f.world(b,dir<0?.32:.68);
        const target=f.target();assert(target);
        b.rung=true;assert.equal(f.target(),null);b.rung=false;
        b.returning=true;assert.equal(f.target(),null);b.returning=false;
        b.ms=f.duration(b)-10;assert.equal(f.target(),null);assert.equal(f.target(target.id).id,target.id);
        b.ms=0;f.strike(target);
        assert.equal(b.required,court===3?7:hard?3:5);
        for(const bit of order)cut(bit);
        assert.equal(b.phase,'shatter');
        for(let k=0;k<hz/2;k++)tick();
        assert.deepEqual([b.phase,b.hp,p.hp,s.goldCollected],[court===2?'struck':'fall',3-court,3,5]);
        duels++;
      }
      assert.equal(p.fractureHits,4);
    }
    for(const arena of [false,true]){
      const {c,f,s,p,cut,tick}=setup(hard,width,hz);
      if(arena)c.guardian={gatehouse:1,court:3,hp:1,arena:true,standX:200,exchange:2,ms:0,keeper:.82,phase:'brace',dir:-1,facing:1};
      else {p.nextGate=6;p.x=s.forestRoute.gates[6];tick();}
      const shot=f.target();f.strike(shot);
      cut(1);cut(1);assert.equal((c.guardian||p.gate).cuts,1);
      for(let j=0;j<4*hz&&(c.guardian||p.gate).phase==='fracture';j++)tick();
      f.strike(shot);f.cut(()=>true);
      const g=c.guardian||p.gate;
      assert.deepEqual([g.phase,g.ms,g.cuts,s.coinCount,p.hp,f.target()],[arena?'brace':'warning',0,0,0,3,null]);
      if(arena){assert.equal(g.hp,1);f.startMeasure(g);g.phase='brace';assert.notEqual(f.target().id,shot.id);}
      else assert.equal(g.sweeps,hard?3:2);
      misses++;
    }
  }
  console.log({gates,duels,misses});
})().catch(e=>{console.error(e);process.exitCode=1;});
