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
  function setup(hard,width){
    const route=forestRoute(33,200,12,'finalRealm',3,hard);
    const p={x:200,y:300,hp:3,grounded:true,invulMs:0};
    const s={player:p,width,forestRoute:route,terrain:{anchorAt:()=>300},coinCount:0,goldCollected:0,
      state:'playing',get feetY(){return p.y;},get lowProfile(){return p.sliding;},
      powerManager:{slowEffect:()=>({durationMs:0})},ui:{setArena(){}},
      puff(){},trailCounter(){},takeDamage(){p.hp--;}};
    const c=s.campaign={scene:s,hard,bellDrop:true},f=c.encounter=new Gatekeeper(c);
    const dodge=high=>Object.assign(p,{y:high?300:191,grounded:high,sliding:high});
    const hit=box=>window.GRIM_CORE.overlaps(window.GRIM_CORE.attackBox(p.x,p.y,0,p.sliding),box);
    return {f,s,c,p,dodge,hit};
  }
  let drops=0,hits=0;
  for(const hard of [false,true])for(const width of [344,680,844,1280])for(const hz of [30,60,120]){
    const {f,s,p,dodge,hit}=setup(hard,width),dt=1000/hz;
    const until=phase=>{
      for(let i=0;i<hz*2&&p.gate?.phase!==phase;i++)f.crossing(dt);
      assert.equal(p.gate?.phase,phase);
    };
    for(const [i,x] of s.forestRoute.gates.entries()){
      p.x=x;until('warning');
      const count=p.gate.sweeps;
      assert.equal(count,hard?[1,1,2,2,2,2,3][i]:i<5?1:2);
      for(let n=0;n<count;n++){
        until('warning');
        const saved=p.gate;
        dodge(!saved.high);f.cut(()=>true);assert.equal(p.gate,saved);
        dodge(saved.high);f.cut(()=>false);assert.equal(p.gate,saved);
        f.cut(hit);f.cut(hit);
        assert.equal(saved.links,n,'previous Rewind frame is unchanged');
        assert.equal(p.gate.links,n+1);
        assert.equal(p.gate.phase,n+1===count?'drop':'unhook');
        assert.equal(f.target(),null);
        assert.equal(p.bellGold||0,i);
      }
      until('passage');
      f.crossing(dt);f.cut(hit);
      assert.deepEqual([p.bellGold,s.coinCount,s.goldCollected,p.hp],[i+1,i+1,i+1,3]);
      p.x=p.gate.standX;f.crossing(dt);assert.equal(p.gate,null);drops++;
    }

    for(const court of [2,3])for(const bell of [.11,.89]){
      const {f,c,p,s,dodge,hit}=setup(hard,width);
      const dir=bell<.5?-1:1;
      const b=c.guardian={gatehouse:1,court,hp:4-court,standX:200,arena:true,ms:0,
        keeper:1-bell,phase:'measure',exchange:1,high:(court===3)!==hard,bell,facing:dir};
      p.x=f.world(b,bell)-dir*64;
      const shot=f.target();
      f.strike(shot);assert(b.rung&&b.post&&b.stop===bell);
      f.step(f.duration(b));assert.equal(b.phase,'brace');
      dodge(b.high);
      b.facing=-dir;f.cut(hit);assert.equal(b.phase,'brace','must face the chain');
      b.facing=dir;c.bellDrop=false;f.cut(hit);assert.equal(b.phase,'brace');
      c.bellDrop=true;f.cut(hit);assert.equal(b.phase,'haul');
      assert.equal(b.hp,4-court);
      for(let i=0;i<hz&&b.phase==='haul';i++){f.cut(hit);f.step(dt);}
      assert(Math.abs(b.keeper-bell)<1e-10);
      assert.deepEqual([b.phase,b.hp,p.hp,p.bellHits,s.goldCollected],[court===2?'struck':'fall',3-court,3,1,0]);
      f.cut(hit);f.step(dt);assert.equal(p.bellHits,1);hits++;
    }
  }

  // Miss the middle link on Hard. The next dodge still opens the original
  // seal. Neither a stale bolt nor a partial chain can pay the Gold.
  {
    const {f,s,p,hit,dodge}=setup(true,390);
    p.nextGate=6;p.x=s.forestRoute.gates[6];f.crossing(1050);
    dodge(false);f.cut(hit);f.crossing(320);
    dodge(true);f.crossing(1280);f.crossing(210);
    dodge(false);f.cut(hit);assert.equal(p.gate.phase,'warning');
    f.crossing(1280);f.crossing(210);
    const stale=f.target();assert(stale);
    f.crossing(1750);f.crossing(670);assert.equal(p.gate.links,0);
    for(const high of [false,true,false]){
      dodge(high);f.crossing(1280);f.crossing(210);
    }
    f.strike(stale);assert.equal(p.gate.phase,'seal');
    f.strike(f.target());assert.equal(p.gate.phase,'passage');
    assert.equal(s.goldCollected,0);
  }
  console.log(drops+' gate drops and '+hits+' bell hits, partial chains, wrong lanes, old rules and stale bolts passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
