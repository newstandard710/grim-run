'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))
    vm.runInNewContext(js,{window});
}
const {runSpeed,overlaps,attackBox}=window.GRIM_CORE;

(async()=>{
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {roadValue}=await import('../assets/campaign/backdraft.js');
  const {CinderKeeper}=await import('../assets/campaign/cinder-hearth.js');
  function setup(hard=false,seed=33,backdraft=true){
    const p={x:200,y:300,grounded:true,velocityY:0,jumpAgeMs:0,invulMs:0,hp:3};
    const s={width:844,height:390,player:p,startX:p.x,terrain:{anchorAt:()=>300},ui:{arenaDirection:0},
      forestRoute:forestRoute(seed,p.x,12,'ashlands',3,hard),state:'playing',
      bullets:[],coinCount:0,goldCollected:0,get feetY(){return p.y;},
      takeDamage(n){p.hp-=n;},blockFireHit:()=>false,puff(){},trailCounter(){}};
    const c=s.campaign={scene:s,hard,backdraft},f=new CinderKeeper(c);
    const hits=box=>overlaps(attackBox(p.x,p.y),box);
    const jump=()=>{p.y=185;p.grounded=false;};
    return {s,p,c,f,hits,jump};
  }
  const counts=[[],[]];
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const {s}=setup(hard,seed),r=s.forestRoute;
    const vents=r.embers.map((x,i)=>roadValue(s,i));
    assert.equal(vents[0],1);assert.equal(vents.at(-1),2);
    assert.equal(vents[hard?2:1],2);
    if(hard)assert.equal(vents[1],0);
    counts[+hard].push(vents.filter(Boolean).length);
    const stops=[...r.encounters.keys(),...r.embers,...r.gaps.map(g=>g.x),
      ...[975,1975,2975,3975,4500].map(m=>s.startX+12*m)];
    for(const [i,x] of r.embers.entries()){
      const end=Math.min(...stops.filter(stop=>stop>x));
      if(vents[i])assert((end-x)/runSpeed((end-s.startX)/12)>=3.05);
    }
  }
  for(const reason of ['old','ground','shield','rush','early','late','landed','stale','tuck','miss']){
    const {s,p,f,jump}=setup(false,33,reason!=='old');
    p.x=s.forestRoute.embers[0];f.crossing(1000);
    const ember=f.target();
    if(reason==='early'){
      f.strike(ember);assert.equal(p.ashPhase,null);assert(!p.ashGold);continue;
    }
    if(reason==='rush')s.graveRush={};
    if(reason==='shield')s.blockFireHit=()=>true;
    if(!['ground','shield'].includes(reason))jump();
    f.crossing(400);
    if(reason==='late')f.crossing(330);
    if(['old','ground','shield','rush','late'].includes(reason)){
      assert(!f.target());assert.equal(p.hp,reason==='ground'?2:3);continue;
    }
    const aim=f.target();assert(aim);
    if(reason==='landed')p.grounded=true;
    f.strike(reason==='stale'?ember:aim);
    if(reason==='landed'||reason==='stale'){assert.equal(p.ashPhase,'erupt');continue;}
    s.lowProfile=reason==='tuck';f.crossing(220);
    f.cut(()=>reason!=='miss');f.crossing(500);
    assert.equal(p.ashPhase,null);assert.equal(s.goldCollected,0);
  }
  let lifts=0,duels=0;
  for(const hard of [false,true])for(const hz of [30,60,120])for(const factor of [1,.45]){
    const dt=1000*factor/hz;
    for(const index of [0,hard?2:1])for(const ms of [30,180,320]){
      const {p,s,f,jump,hits}=setup(hard);
      p.nextEmber=index;p.x=s.forestRoute.embers[index];jump();
      f.crossing(1380+ms);const aim=f.target();
      assert.equal(aim.id,'draft-'+(index+1));
      s.bullets=[{campaignTarget:aim.id}];
      f.crossing(90);assert.equal(f.target(aim.id).id,aim.id);
      if(ms===320)assert.equal(f.target(),null);
      f.strike(aim);assert.equal(p.ashPhase,'lift');assert(p.velocityY<0);
      p.y=146;
      for(let i=0;i<Math.ceil(300/dt);i++)f.crossing(dt);
      f.cut(hits);f.cut(hits);f.strike(aim);
      assert.equal(p.ashPhase,'split');
      assert.deepEqual([p.ashGold,s.coinCount,s.goldCollected],Array(3).fill(index===0?1:2));
      lifts++;
    }
    for(const destination of [0,1,2])for(const dx of [-65,0,65])for(const hp of [1,2,3,6]){
      const {p,c,f,jump,hits}=setup(hard);
      const b=c.guardian={standX:440,phase:'blast',ms:90,destination,source:(destination+1)%3,hearthHunt:1,
        hot:-1,cycle:3,hp,maxHp:6,landing:[.12,.5,.88][destination],facing:dx>0?-1:1};
      jump();const x=f.hearth(b,destination);
      p.x=x+102;assert(!f.target());p.x=x+dx;
      b.blastHit=true;assert(!f.target());b.blastHit=false;
      const aim=f.target();assert(aim);f.strike(aim);f.strike(aim);
      assert.equal(b.hp,hp-1);assert.equal(b.phase,hp===1?'fall':'lift');
      p.y=148;
      for(let i=0;i<Math.ceil(220/dt);i++)f.step(dt);
      f.cut(()=>false);assert.equal(b.hp,hp-1);
      f.cut(hits);f.cut(hits);
      assert.equal(b.phase,hp<=3?'fall':'struck');
      assert.equal(p.ashDamage,Math.min(hp,3));
      assert.equal(b.hp,Math.max(0,hp-3));assert.equal(p.hp,3);
      duels++;
    }
  }
  console.log('Backdraft passed',lifts,'lifts,',duels,'Keeper attacks, 256 routes. Vent counts by difficulty',
    counts.map(v=>[Math.min(...v),Math.max(...v)]));
})().catch(e=>{console.error(e);process.exitCode=1;});
