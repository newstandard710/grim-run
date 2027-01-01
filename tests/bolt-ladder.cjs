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
  let runs=0,exclusions=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'finalRealm',3,hard);
    assert.deepEqual([1,3,6].map(i=>(route.gates[i]-200)/12),[868,2390,6230]);
  }

  function init(i,hard,dt){
    const boss=i<0,p={x:200,y:250,hp:3,grounded:true,nextGate:i,sliding:true,holdSlide:true};
    const s={player:p,width:640,height:320,bullets:[],gunUnlocked:true,gunCooldownMs:0,
      forestRoute:{gates:{[i]:200}},terrain:{anchorAt:()=>250},coinCount:2,goldCollected:5,
      puff(){},trailCounter(){},swing(){this.slashes=(this.slashes||0)+1;},ui:{setArena(){}}};
    const c=s.campaign={scene:s,hard,boltLadder:true,timeFracture:true};
    const f=c.encounter=new Gatekeeper(c);
    if(boss)c.guardian={gatehouse:1,arena:true,phase:'doors',ms:0,standX:200,court:-i,
      exchange:0,dir:-1,facing:1,keeper:.82,hp:4+i};
    const tick=()=>boss?f.step(dt):f.crossing(dt);
    const gate=()=>c.guardian||p.gate;
    function until(test){
      for(let t=0;t<1300&&!test();t++)tick();
      assert(test(),JSON.stringify(gate()));
    }
    tick();
    return {p,s,c,f,gate,tick,until,l:f.ladder};
  }
  for(const hard of [false,true])for(const i of [1,3,6,-2,-3]){
    for(const change of [
      ({c})=>c.boltLadder=false,({p})=>p.grounded=false,({p})=>p.hp=0,({p})=>p.attackMs=80,
      ({p})=>p.onSoulPlatform='a',({p})=>p.holdSlide=false,({p})=>p.sliding=false,
      ({p})=>p.sawFlight={},({s})=>s.graveRush={},({s})=>s.gunUnlocked=false,
      ({s})=>s.gunCooldownMs=1,({s})=>s.bullets=[{campaignTarget:'clock'}],
      ({gate})=>gate().phase=i<0?'brace':'warning'
    ]){
      const o=init(i,hard,16);
      change(o);assert.equal(o.l.shoot(o.gate()),false);
      assert(!o.gate().ladder);
      if(i>0&&o.gate().phase==='arrival')assert.equal(o.f.target().id,'clock-gate-'+i);
      exclusions++;
    }
  }
  for(const i of [0,2,4,5]){
    const {gate,l}=init(i,false,16);assert(!l.shoot(gate()));exclusions++;
  }

  const outcomes=['top','cash','timeout','miss','wrong','late','fall','noCut','barred','repeat'];
  for(const hard of [false,true])for(const hz of [30,60,90,120])for(const rate of [1,.68,.48])
  for(const i of [1,3,6,-2,-3])for(const offset of [-125,0,125])for(const outcome of outcomes){
    const {s,p,l,gate,until,tick}=init(i,hard,1000/hz*rate);
    const boss=i<0,path=({1:'*',3:'*D',6:'*DU','-2':'*D','-3':hard?'DUUD':'UDU'})[i];
    const orig=gate(),hp=orig.hp;
    assert(l.shoot(orig));
    if(!boss)assert.equal(orig.phase,'arrival');
    assert.equal(gate().ladder.path,path);
    const a=()=>gate().ladder;
    const history=a();
    assert(!l.shoot(gate()));
    until(()=>a().stage==='leap');
    assert.equal(history.stage,'launch');
    let won=0;
    for(const [k,dir] of Array.from(path).entries()){
      if(outcome==='timeout'||outcome==='fall'&&k===1)break;
      const reverse=(outcome==='wrong'&&dir==='U'||outcome==='barred'&&dir==='D');
      const late=dir==='D'&&!reverse||dir==='U'&&reverse||dir==='*'&&outcome==='late';
      const miss=outcome==='miss'||reverse;
      const moment=(outcome==='miss'?.5:late?.79:.21)*a().period+offset;
      until(()=>gate().ms>=moment);
      assert.equal(l.prompt(gate()).control==='crossbow',!miss);
      const old=a();
      assert(l.shoot(gate()));assert.equal(old.stage,'leap');
      assert(!l.shoot(gate()));
      if(miss){assert.equal(a().stage,'fall');break;}
      l.cut(gate());l.leap(gate());
      assert.equal(a().stage,'catch');
      until(()=>a().stage==='perch');
      assert.equal(p.y,250-(k+1)*54);
      assert.equal(a().count,k+1);
      if(outcome==='noCut')break;
      if(k+1===path.length||!boss&&outcome==='cash'){
        won=k+1;l.cut(gate());
        assert.equal(a().stage,'dive');
        if(outcome==='repeat'){tick();l.cut(gate());l.leap(gate());assert(!l.shoot(gate()));}
        break;
      }
      if(boss){l.cut(gate());assert.equal(a().stage,'perch');}
      l.leap(gate());assert.equal(a().stage,'leap');
    }
    assert.deepEqual([s.coinCount,s.goldCollected,gate().hp],[2,5,hp]);
    until(()=>!a());
    assert.deepEqual([p.grounded,p.y,p.hp,s.slashes||0],[true,250,3,+!!won]);
    if(boss){
      assert.equal(gate().phase,won?(hp===1?'fall':'struck'):'measure');
      assert.deepEqual([gate().hp,p.ladderHits||0,s.goldCollected],[hp-Number(!!won),+!!won,5]);
    }else{
      assert.equal(gate().phase,won?'passage':'recover');
      if(!won)until(()=>gate().phase==='warning');
      assert.deepEqual([s.coinCount,s.goldCollected,p.ladderGold||0],[2+won,5+won,won]);
    }
    runs++;
  }
  console.log('Bolt Ladder passed 256 routes,',runs,'climbs and',exclusions,'exclusions');
})().catch(e=>{console.error(e);process.exitCode=1;});
