'use strict';
const assert=require('node:assert/strict');
global.window={GRIM_CONFIG:{reaperXRatio:.32}};

(async()=>{
  const {CinderKeeper}=await import('../assets/campaign/cinder-hearth.js');
  const {keeperPose,corePoint}=await import('../assets/campaign/cinder-hearth-art.js');
  function setup(hard,width,side,mode='normal'){
    const p={x:5000,y:300,hp:3,grounded:true,invulMs:0};
    const s={width,height:390,player:p,terrain:{anchorAt:()=>300},state:'playing',tips:[],bullets:[],
      ui:{arenaDirection:0,setArena(){},runNotice(){}},puff(){},syncWorldScroll(){}};
    const c={scene:s,hard,backdraft:true,coalJuggle:true,frostBolt:true,furnacePin:mode!=='old'};
    const f=new CinderKeeper(c);
    f.prepare=()=>{};f.enter();
    const b=c.guardian;
    Object.assign(b,{phase:'carry',source:side,destination:2-side,ms:f.duration({...b,phase:'carry'})*.2});
    if(mode==='ice')p.sliding=true;
    if(mode==='blast'){b.phase='blast';b.blastHit=true;}
    else f.strike(f.target());
    if(mode==='ice')return {s,c,f,p,b};
    f.step(f.duration(b)-b.ms+10);
    assert.equal(b.phase,'open');
    return {s,c,f,p,b};
  }
  let trials=0;
  for(const hard of [false,true])for(const hz of [30,60,120])for(const rate of [1,.45])
  for(const width of [320,344,680,844,1600])for(const side of [0,2])for(const dir of [-1,1])
  for(const hp of [1,2,3,hard?8:6])for(const finish of ['miss','shot','last']){
    const {s,c,f,p}=setup(hard,width,side);
    let b=c.guardian;
    b.hp=hp;p.sliding=p.holdSlide=true;
    const origin=corePoint(f,b);
    p.x=origin.x-dir*51;
    const expected=dir===(side===0?1:-1)?4:2;
    s.ui.arenaDirection=dir;
    const tick=()=>{f.move(1/hz);f.step(1000*rate/hz);};
    const until=phase=>{
      for(let i=0;i<5*hz&&b.phase!==phase;i++)tick();
      assert.equal(b.phase,phase,JSON.stringify({hard,hz,rate,width,dir,b}));
    };
    until('skid');s.ui.arenaDirection=0;
    assert.equal(b.pinPower,expected);
    assert.equal(f.target(),null);
    f.cut(()=>true);
    f.step(295);
    const at=f.fraction(b,keeperPose(f,b).x);
    b=c.guardian=JSON.parse(JSON.stringify(b));
    s.width=width===344?1600:344;f.resizeArena(b,p,width,s.width);
    assert(Math.abs(f.fraction(b,keeperPose(f,b).x)-at)<1e-8);
    until('pin');
    const aim=f.target();
    assert.equal(keeperPose(f,b).x,aim.x);
    assert.equal(aim.x,f.hearth(b,dir>0?2:0));
    f.strike({...aim,id:'keeper-coal-0'});
    if(finish==='last'){
      s.bullets.push({campaignTarget:aim.id});
      until('pinFlight');
      assert.equal(f.target(),null);
      assert.deepEqual(f.target(aim.id),aim);
      f.step(475);
    }
    assert.equal(b.hp,hp);
    if(finish!=='miss')f.strike(aim);
    const damage=Math.min(hp,finish==='miss'?1:expected);
    until(hp===damage?'fall':'struck');
    f.strike(aim);f.cut(()=>true);
    assert.deepEqual([b.hp,p.pinDamage,p.hp,b.pinned],[hp-damage,damage,3,finish!=='miss']);
    const end=b.destination;
    if(b.hp){
      until('stoke');
      assert.equal(b.hot,hard?end:-1);
      assert.equal(new Set([end,b.source,b.destination]).size,3);
      assert(!Object.keys(b).some(k=>k.startsWith('pin')));
    }
    trials++;
  }
  for(const mode of ['old','ice','blast','air','run','duck','rush','away','released']){
    const {f,b,s,p}=setup(false,844,2,mode);
    if(mode==='ice'){assert.equal(b.phase,'skate');assert(!b.pinReady);continue;}
    p.x=corePoint(f,b).x-20;
    p.sliding=mode!=='run';p.holdSlide=mode!=='released';
    p.grounded=mode!=='air';
    if(mode==='rush')s.graveRush={};
    s.ui.arenaDirection=mode==='duck'?0:mode==='away'?-1:1;
    f.move(.016);
    assert.equal(b.phase,'open',mode);
    f.cut(()=>true);
    assert.deepEqual([b.hp,b.phase,p.pinDamage],[5,'struck',undefined]);
  }
  console.log('Furnace Pin',trials,'kicks, saves, rotations, caps and follow-up throws passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
