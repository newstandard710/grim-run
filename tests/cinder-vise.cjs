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
  const {CinderKeeper}=await import('../assets/campaign/cinder-hearth.js');
  const {keeperPose}=await import('../assets/campaign/cinder-hearth-art.js');
  const {drawVise}=await import('../assets/campaign/cinder-vise.js');
  const C=window.GRIM_CONFIG;
  const ink=new Proxy({},{get:(_,name)=>(...args)=>{
    assert(args.every(Number.isFinite),name+' '+args);return ink;
  }});
  function setup(hard=false,width=844,side=1){
    const p={x:5000,y:300,hp:3,grounded:true,attackMs:0,attackCooldownMs:0};
    const s={width,height:width<400?882:340,player:p,terrain:{anchorAt:()=>300},state:'playing',
      tips:[],bullets:[],swingSequence:3,gunCooldownMs:0,goldCollected:7,feetY:300,
      ui:{arenaDirection:0,setArena(){},runNotice(){}},puff(){},syncWorldScroll(){}};
    const c=s.campaign={scene:s,hard,active:true,coalJuggle:true,frostBolt:true,furnacePin:true,cinderVise:true};
    const f=c.encounter=new CinderKeeper(c);
    f.prepare=()=>{};f.enter();
    const b=c.guardian;
    f.step(1280+1100+250);
    p.x=f.world(b,.5+side*.45);
    const shot=f.target();
    assert.match(shot.id,/^keeper-coal-/);
    f.strike(shot);f.step(1180);
    assert.equal(b.phase,'open');assert(b.quenched&&b.pinReady);
    const draw=()=>drawVise(ink,f,b,keeperPose(f,b));
    const start=()=>{
      const aim=f.target();
      assert.equal(aim.id,'vise-0');
      assert.match(draw(),/VISE/);
      f.strike(shot);assert.equal(b.phase,'open');
      f.strike(aim);
      assert.equal(f.target(aim.id),null);
      assert.equal(b.vise.side,side);
      assert(!b.pinReady);
    };
    function swing(hz,rate=1){
      const hp=b.hp;
      s.swingSequence++;
      p.attackMs=C.attackDurationMs;
      f.faceCoal(b);assert.equal(hp,b.hp);
      const dt=1000/hz;
      for(let t=0;t<205;t+=dt){
        const previous=p.attackMs;
        p.attackMs-=dt;f.move(dt/1000);f.step(dt*rate);
        const boxes=window.GRIM_MOTION_ART.sweepBoxes(s,previous);
        f.cut(target=>boxes.some(box=>window.GRIM_CORE.overlaps(box,target)));
      }
      p.attackMs=0;
    }
    return {p,s,c,f,b,draw,start,swing};
  }
  for(const reason of ['old','rush','air','slide','swing','late','unquenched','wrong bolt','late slide']){
    const {p,s,c,b,f}=setup();
    const aim=f.target();
    if(reason==='old')c.cinderVise=false;
    if(reason==='rush')s.graveRush={};
    if(reason==='air')p.grounded=false;
    if(reason==='slide'||reason==='late slide')p.sliding=true;
    if(reason==='swing')p.attackMs=70;
    if(reason==='late')b.ms=f.duration(b)-80;
    if(reason==='unquenched')b.quenched=false;
    if(reason==='wrong bolt'){
      assert.equal(f.target('vise-1'),null);
      f.strike({...aim,id:'vise-1'});assert.equal(b.phase,'open');
    }else assert.equal(f.target(),null,reason);
    if(reason==='late slide'){
      assert.deepEqual(f.target(aim.id),aim);
      f.strike(aim);assert.equal(b.phase,'vise');
    }else{
      f.cut(()=>true);
      assert.equal(b.hp,5,'ordinary open Cut');
    }
  }
  let attempts=0,edges=0;
  for(const hard of [false,true])for(const width of [300,344,640,844,1080,1600])
  for(const side of [-1,1])for(const hz of [30,60,90,120])for(const rate of [1,.42])
  for(const how of ['quick','return','jam','early','empty','late','wrong side','lethal']){
    const {p,s,b,f,draw,start,swing}=setup(hard,width,side);
    const original=b.hp=how==='jam'?b.maxHp/2:how==='lethal'?1:b.maxHp;
    start();
    const first=b.vise,copy=JSON.stringify(first),dt=1000/hz;
    const tick=dir=>{s.ui.arenaDirection=dir;f.move(dt/1000);f.step(dt*rate);};
    const advance=(to,dir)=>{
      for(let i=0;i<9*hz&&b.phase==='vise'&&b.ms<to;i++)tick(dir);
    };
    assert.match(draw(),/MOVE/);
    const press=how==='quick',miss=['early','empty','late','wrong side'].includes(how);
    advance(1740,how==='empty'?0:-side);
    if(how!=='empty')assert.match(draw(),/CUT FOR/);
    if(press)swing(hz,rate);
    else{
      for(let i=0;i<hz*2&&b.phase==='vise'&&!b.vise.back;i++)tick(0);
      assert.equal(b.hp,original);
      if(how!=='empty'){
        assert(b.vise.back);assert.match(draw(),/MOVE/);
        advance(810,how==='wrong side'?0:-side);
        if(how==='jam'||how==='lethal')assert.match(draw(),/JAMMED/);
        if(how==='early')swing(hz,rate);
        const other=width===344?1600:344;
        f.resizeArena(b,p,width,other);s.width=other;
        advance(f.duration(b)-405,0);
        if(how!=='wrong side')assert.match(draw(),/CUT NOW/);
        if(how==='late')advance(f.duration(b)-200,0);
        if(how!=='early')swing(hz,rate);
        for(let i=0;i<hz*2&&b.phase==='vise';i++)tick(0);
      }
    }
    assert.equal(b.phase,'viseImpact',JSON.stringify({how,hz,width,rate,b}));
    const damage=miss?0:Math.min(original,press?2:hard?4:3);
    f.cut(()=>true);f.strike({id:'vise-0'});
    assert.deepEqual([b.hp,b.hitValue,p.viseDamage||0,p.hp,s.goldCollected],[original-damage,damage,damage,3,7],how);
    assert.equal(JSON.stringify(first),copy,'saved phase must remain independent');
    assert.match(draw(),miss?/MISSED|EMPTY/:/CINDER VISE/);
    f.step(540);assert.equal(b.phase,b.hp?'withdraw':'fall');
    assert(!b.vise);
    if(b.hp){
      f.step(550);assert.equal(b.phase,'stoke');assert.equal(b.cycle,1);
      assert.equal(b.hot,hard?0:-1);
    }
    attempts++;
  }
  // The entire painted pedal promises contact, including a last-frame input.
  for(const hard of [false,true])for(const side of [-1,1])for(const back of [false,true])
  for(const edge of [-24,-23,0,23,24])for(const hz of [30,60,90,120]){
    const {p,b,f,start,swing}=setup(hard,640,side);
    start();p.x=f.world(b,.5)+side*60;
    if(back)f.step(f.duration(b));
    p.x=f.world(b,.5)+b.vise.side*60+edge;
    b.ms=f.duration(b)-225;
    swing(hz);
    assert.equal(p.viseDamage||0,Math.abs(edge)>23?0:back?hard?4:3:2,JSON.stringify({side,edge,hz,back,b}));
    edges++;
  }
  console.log('Cinder Vise passed',attempts,'approaches and',edges,'pedal and blade checks.');
})().catch(e=>{console.error(e);process.exitCode=1;});
