'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  const {hartPose}=await import('../assets/campaign/forest-hunt-art.js');
  const {Mothlight}=await import('../assets/campaign/mothlight.js');
  global.window={GRIM_CONFIG:{damageInvulnerabilityMs:1100}};
  function setup(width,hard,dir){
    const f=Object.create(ForestGuardian.prototype),sounds=[];
    window.GRIM_ACTION_AUDIO={play:key=>sounds.push(key)};
    const b={overhaul:2,phase:'wind',ms:320,standX:1000,anchor:dir<0?1:0,dir,
      facing:-dir,armed:-1,spent:-1,hp:hard?9:7,pass:1,flash:0,cuts:0,lastSwing:-1};
    const p={hp:3,grounded:false,jumpsUsed:1,y:280,invulMs:0,rescues:1};
    const c=f.campaign={mothLure:true,mothlight:true,guardian:b,routeVersion:4,hard};
    const s=f.scene={width,height:width<500?882:390,elapsed:1,campaign:c,player:p,state:'playing',
      ui:{arenaDirection:0},terrain:{anchorAt:()=>400},swingSequence:1,puff(){},
      takeDamage(n,kind){assert.equal(kind,'guardian dive');p.hp-=n;}};
    p.x=f.world(b,.5);
    f.trail={s,observe(){}};
    const moths=f.trail.moths=new Mothlight(f.trail);
    return {f,b,s,p,c,moths,sounds};
  }
  let trials=0;
  for(const width of [344,390,844,1280])for(const hard of [false,true])for(const dir of [-1,1])
    for(const fps of [30,60,90,120])for(const rate of [.3,1])for(const dx of [-68,-51,0,51,68])
      for(const hp of [1,2,7]){
        const {f,b,s,p,moths,sounds}=setup(width,hard,dir);
        b.hp=hp;
        const start=hartPose(f,b);
        f.beginSwing(b);
        assert.equal(b.phase,'lure');
        assert.equal(hartPose(f,b).frame,start.frame);
        assert.equal(moths.available(b),0);
        const step=()=>{s.elapsed+=1/fps;f.step(1000*rate/fps);};
        while(b.ms<f.duration(b)*.41)step();
        assert.equal(b.hp,hp);
        const snapshot=JSON.parse(JSON.stringify({b,p}));
        p.x+=dx;p.grounded=true;p.y=400;
        const next=width<500?844:344;
        s.width=next;f.resizeArena(b,p,width,next);
        const clear=Math.abs(dx)>=52;
        assert.equal(moths.clearOfDive(f,b),clear);
        s.swingSequence++;f.beginSwing(b);f.cut(()=>true);
        assert.equal(p.lures,1);
        while(b.phase==='lure')step();
        const after=clear?Math.max(0,hp-2):hp;
        assert.deepEqual([b.hp,p.hp,b.phase,b.caught,p.lureHits||0,b.cuts],
          [after,clear?3:2,after?'open':'fall',clear,Number(clear),0]);
        assert.equal(sounds.filter(x=>x==='moth-crash').length,1);
        assert.equal(snapshot.b.phase,'lure');assert.equal(snapshot.p.lureHits,undefined);
        if(after){
          s.swingSequence++;f.cut(()=>true);f.cut(()=>true);
          assert.equal(b.hp,after-1);assert(!b.echoMs);
          if(b.hp)assert.equal(b.phase,clear?'open':'rise');
          if(b.phase==='open'){
            s.swingSequence++;f.cut(()=>true);
            assert.equal(b.hp,after-2);assert.equal(b.phase,'rise');
          }
        }else{step();assert.equal(b.hp,0);}
        trials++;
      }
  for(const mode of ['legacy','nothing','spent','echo','low','late','vine','charge','feet','dash','dead']){
    const {f,b,s,p,c}=setup(844,false,-1);
    if(mode==='legacy')c.mothLure=false;
    if(mode==='nothing')delete p.rescues;
    if(mode==='spent')p.echoHits=1;
    if(mode==='echo')b.echoMs=65;
    if(mode==='low')p.y=336;
    if(mode==='late')b.ms=f.duration(b)*.81;
    if(mode==='vine')b.armed=0;
    if(mode==='charge')b.phase='bound';
    if(mode==='feet')p.grounded=true;
    if(mode==='dash')s.graveRush={};
    if(mode==='dead')p.hp=0;
    f.beginSwing(b);assert.equal(p.lures,undefined,mode);
  }
  const {f,b,s,p,moths}=setup(844,false,-1);
  p.rescues=2;f.beginSwing(b);p.x+=70;f.step(f.duration(b));
  s.swingSequence++;f.cut(()=>true);assert(b.echoMs>0);
  assert.equal(moths.available(b),0);f.step(200);
  assert.deepEqual([b.hp,p.echoHits,p.lures],[3,1,1]);
  s.swingSequence++;f.cut(()=>true);assert(!b.echoMs);
  console.log('Moth Lure passed',trials,'dives, 11 exclusions and a two-moth echo.');
})().catch(e=>{console.error(e);process.exitCode=1;});
