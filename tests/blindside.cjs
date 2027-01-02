'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
global.window={};
const context=vm.createContext({window});
for(const [,body] of read('index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(body.includes('window.GRIM_CONFIG =')||body.includes('scope.GRIM_CORE ='))vm.runInContext(body,context);
}
for(const file of ['assets/motion/v0180/animation-data.js','assets/visuals/motion-animations.js'])
  vm.runInContext(read(file),context);

(async()=>{
  const {Broodmother}=await import('../assets/campaign/brood-ambush.js');
  const {ambushPose}=await import('../assets/campaign/brood-ambush-art.js');
  const {exposed}=await import('../assets/campaign/blindside.js');
  const C=window.GRIM_CONFIG;
  function setup(hard=false,width=844,side=1,molted=false,u=.35){
    const p={x:1000,y:310,hp:3,grounded:true};
    const s={player:p,width,height:width===344?882:340,elapsed:0,state:'playing',tips:[],swingSequence:0,
      terrain:{anchorAt:()=>310},textures:{exists:()=>true},ui:{setArena(){},runNotice(){},arenaDirection:0},
      puff(){},syncWorldScroll(){},feetY:310};
    const c=s.campaign={scene:s,hard,active:true,blindside:true,crossStitch:true};
    const f=c.encounter=new Broodmother(c);
    f.enter();
    const b=c.guardian;
    Object.assign(b,{phase:'pinned',ms:140,landing:.45,molted});
    p.x=f.world(b,side>0?u:1-u);
    function start(){
      const aim=f.target();
      assert.equal(aim.id,'eye-0');
      assert.equal(f.target('brood-anchor-0-0'),null);
      f.strike(aim);
      assert.equal(b.phase,'blindside');
      assert.equal(b.huntDir,side);
      assert(!f.target(aim.id));
    }
    function cut(hz){
      const hp=b.hp;
      f.beginSwing(b);
      assert.equal(b.hp,hp);
      // Use the production weapon sweep, including the first and last frames.
      for(let t=0;t<210;t+=1000/hz){
        const prior=C.attackDurationMs-t;
        p.attackMs=prior-1000/hz;
        const boxes=window.GRIM_MOTION_ART.sweepBoxes(s,prior);
        f.cut(target=>boxes.some(box=>window.GRIM_CORE.overlaps(box,target)));
      }
    }
    return {s,p,c,b,f,start,cut};
  }
  for(const reason of ['old','stitch','already cut','severed','hit','jump','mount','rush','sliding','late','climbing']){
    const {c,b,f,p,s}=setup();
    if(reason==='old')c.blindside=false;
    if(reason==='stitch')b.stitch=1;
    if(reason==='already cut')b.cuts=1;
    if(reason==='severed')b.severed=true;
    if(reason==='hit')b.hit=true;
    if(reason==='jump')p.grounded=false;
    if(reason==='mount')b.mountAt=0;
    if(reason==='rush')s.graveRush={};
    if(reason==='sliding')p.sliding=true;
    if(reason==='late')b.ms=f.duration(b)-50;
    if(reason==='climbing')b.phase='climb';
    assert.equal(f.target(),null,reason);
    const phase=b.phase;
    f.strike({id:'eye-1'});
    assert.equal(b.phase,phase);
  }
  let checks=0;
  for(const hard of [false,true])for(const width of [344,640,844,1280,1660])
  for(const hz of [30,60,90,120])for(const rate of [1,.42])for(const side of [1,-1])
  for(const molt of [false,true])for(const how of ['front','back','caught','late','short','lit','lethal']){
    const {s,p,b,f,start,cut}=setup(hard,width,side,molt);
    const hp=b.hp=how==='lethal'?1:b.hp;
    start();
    const dt=1000/hz;
    const tick=dir=>{
      s.ui.arenaDirection=dir;
      f.move(dt/1000,rate);
      f.step(dt*rate);
    };
    const initial={...b};
    if(how==='caught'||how==='late'){
      for(let i=0;i<2000&&b.phase==='blindside';i++)tick(how==='caught'?side:0);
      assert.equal(b.huntMiss,how==='caught'?'SPOTTED':'SHE ESCAPED');
    }else if(how==='lit'||how==='short'){
      while(b.ms<(how==='short'?600:hard?1340:1460))tick(0);
      cut(hz);assert.equal(b.huntMiss,how==='short'?'OUT OF REACH':'SPOTTED');
    }else{
      while(b.ms<1760)tick(0);
      const next=width===344?844:344;
      f.resizeArena(b,p,width,next);s.width=next;
      tick(0);assert.equal(b.exposure,0);
      assert(Math.abs(b.huntU-.35)<1e-8);
      const pose=ambushPose(f,b,.5);
      assert(Number.isFinite(pose.x+pose.h+pose.angle+pose.bottom));
      f.resizeArena(b,p,next,width);s.width=width;
      const goal=how==='front'?.66:.95;
      for(let i=0;i<900&&b.huntU<goal&&b.phase==='blindside';i++)tick(side);
      assert.equal(b.phase,'blindside',JSON.stringify(b));
      const n=how==='front'?2:hard?4:3;
      assert.equal(f.blindside.power(b),n);
      const frozen={...b};cut(hz);
      assert.equal(b.facing,how==='front'?side:-side);
      assert.equal(b.huntHit,Math.min(hp,n),JSON.stringify(b));
      assert.equal(frozen.hp,hp);
      assert.equal(p.blindsideDamage,b.huntHit);
    }
    assert.equal(initial.hp,hp);
    assert.equal(b.hp,hp-(p.blindsideDamage||0));
    assert.equal(b.phase,'ambushCut');
    if(b.huntMiss)assert.equal(b.hp,hp);
    f.step(650);
    assert.equal(b.huntDir,undefined);assert.equal(p.hp,3);
    assert.equal(b.phase,!b.hp?'fall':!molt&&b.hp<=b.maxHp/2?'molt':'climb');
    checks++;
  }
  // A marker is a promise. Test both edges at every common arena size,
  // with the real Scythe rig against a left- and right-facing boss.
  let edges=0;
  for(const side of [1,-1])for(const w of [300,344,640,740,844,1080,1280,1440,1800])
  for(const u of [.60,.72,.89,1]){
    const {s,p,b,f,start,cut}=setup(true,w,side);
    start();b.ms=2020;b.huntU=u;p.x=f.world(b,side>0?u:1-u);
    cut(60);
    assert.equal(b.huntHit,u<.8?2:4,JSON.stringify({width:s.width,u,side}));edges++;
  }
  for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++){
    const a=i/10,z=j/10,r=.115;
    let count=0;
    for(let k=0;k<4000;k++)if(Math.abs(a+(z-a)*(k+.5)/4000)<=r)count++;
    assert(Math.abs(exposed(a,z,r)-count/4000)<=.000251);
  }
  console.log('Blindside:',checks,'approaches,',edges,'marker edges and 625 light crossings passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
