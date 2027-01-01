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
  const {board}=await import('../assets/campaign/iron-pinball.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const sizes=[[320,640],[344,882],[640,320],[844,390],[1280,720]];
  for(const [width,height] of sizes){
    const {cx,top,w,h}=board({width,height,cameraX:0,renderCameraY:0});
    const edge=width>height?145:8;
    assert(cx-w-16>=edge&&cx+w+16<=width-edge);
    assert(top>=100&&top+h+33<height-60);
  }
  let routes=0,boards=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const r=forestRoute(seed,200,12,'finalRealm',3,hard);
    assert.deepEqual([0,2,5].map(i=>(r.gates[i]-200)/12),[155,2150,4510]);
    routes++;
  }
  // Courts use negative indices. Test both firing orders, a blocked shot,
  // a drain, a repeated target and both sides of the gold timing window.
  for(const hard of [false,true])for(const hz of [30,60,90,120])for(const rate of [1,.48])
  for(const i of [0,2,5,-2,-3])for(const reverse of [false,true])
  for(const outcome of ['center','early','late','chain','drain','repeat','miss']){
    const boss=i<0,dt=1000/hz*rate;
    const p={x:200,hp:3,grounded:true,nextGate:i},s={player:p,width:640,height:320,bullets:[],
      forestRoute:{gates:{[i]:200}},terrain:{anchorAt:()=>245},coinCount:2,goldCollected:5,
      puff(){},trailCounter(){},refreshTrailFeedback(){},ui:{setArena(){}}};
    const c=s.campaign={scene:s,hard},f=c.encounter=new Gatekeeper(c);
    const gate=()=>c.guardian||p.gate;
    if(boss)c.guardian={gatehouse:1,arena:true,phase:'doors',ms:0,standX:200,court:-i,
      exchange:0,dir:-1,facing:1,keeper:.82,hp:-i===2?2:1};
    const tick=()=>boss?f.step(dt):f.crossing(dt);
    function until(test){
      for(let t=0;t<1000&&!test();t++)tick();
      assert(test(),JSON.stringify(gate()));
    }
    tick();
    const orig={...gate()},start=gate();
    const hit=()=>true;
    f.cut(hit);assert(!gate().pin);
    c.ironPinball=true;f.cut(hit);assert(!gate().pin);
    p.grounded=false;p.airTuck=true;f.cut(hit);assert(!gate().pin);p.airTuck=false;
    s.bullets=[{campaignTarget:'clock'}];f.cut(hit);assert(!gate().pin);s.bullets=[];
    f.cut(()=>false);assert(!gate().pin);
    f.cut(hit);assert(gate().pin);
    if(!boss)assert.deepEqual(start,orig);
    const n=i===0?1:i===2||i===-2?2:boss&&hard?4:3;
    assert.equal(gate().pin.n,n);
    const order=[[],[0],[-.58,.58],[-.68,.68,0],[-.75,.75,-.25,.25]][n];
    let expected=0;
    for(let j=0;j<n;j++){
      const previous=gate().pin;
      f.pinball.flip(gate());assert.equal(gate().pin,previous,'No flips on the rebound');
      until(()=>gate().pin.stage==='roll');
      assert.equal(previous.stage,'drop','No history mutation');
      const a=gate().pin;
      assert.equal(a.side,(i===-3?-1:1)*(j%2?-1:1));
      if(outcome==='drain')break;
      const lose=outcome==='miss'||outcome==='chain'&&n>=3&&j===1||outcome==='repeat'&&j===1;
      const x=(reverse?-1:1)*(outcome==='miss'?(n===1?.8:n===3?.34:0):
        lose?(outcome==='repeat'?order[0]:order[2]):order[j]);
      const offset=outcome==='early'?-125:outcome==='late'?125:0;
      until(()=>gate().ms>=a.span*(1+x*a.side)/2+offset);
      const cue=f.pinball.prompt(gate());
      assert.equal(cue.control==='attack',!lose,JSON.stringify({hard,i,hz,x,offset,outcome,cue}));
      const old=gate();
      f.pinball.flip(gate());
      if(!boss)assert.equal(old.pin.stage,'roll');
      assert.equal(gate().pin.stage,'fire');
      until(()=>gate().pin.stage!=='fire');
      if(lose)break;
      expected++;
      assert.equal(gate().pin.hits,expected);
    }
    assert.deepEqual([s.coinCount,s.goldCollected,p.pinballGold,p.pinballHits],[2,5,undefined,undefined]);
    until(()=>!gate().pin);
    if(boss){
      const won=expected===n;
      assert.equal(gate().phase,won?(orig.hp===1?'fall':'struck'):'measure');
      assert.deepEqual([gate().hp,p.pinballHits||0,s.goldCollected],[orig.hp-Number(won),Number(won),5]);
    }else{
      assert.equal(gate().phase,expected?'passage':'recover');
      if(!expected)until(()=>gate().phase==='warning');
      assert.deepEqual([s.coinCount,s.goldCollected,p.pinballGold||0],[2+expected,5+expected,expected]);
    }
    assert.equal(p.hp,3);
    boards++;
  }
  console.log('Iron Pinball passed',routes,'seeded routes and',boards,'gate and arena trials');
})().catch(e=>{console.error(e);process.exitCode=1;});
