'use strict';
const assert=require('node:assert/strict');
global.window={GRIM_CONFIG:{reaperXRatio:.3}};
(async()=>{
  const {Broodmother}=await import('../assets/campaign/brood-ambush.js');
  const {ambushPose}=await import('../assets/campaign/brood-ambush-art.js');
  function setup(hard=false,width=640,side=1){
    const p={x:1000,y:300,hp:3,grounded:false};
    const holds={left:new Set(),right:new Set(),jump:new Set(),slide:new Set()};
    const s={player:p,width,height:width===344?882:320,elapsed:0,state:'playing',tips:[],swingSequence:4,
      terrain:{anchorAt:()=>300},textures:{exists:()=>true},ui:{holdSources:holds,setArena(){},runNotice(){}},
      puff(){},syncWorldScroll(){},swing(){this.swingSequence++;f.beginSwing(c.guardian);}};
    const c=s.campaign={scene:s,hard,active:true,silkSpool:true,crossStitch:true};
    const f=c.encounter=new Broodmother(c);
    f.enter();
    const b=c.guardian;
    p.x=f.world(b,side===1?.34:.66);
    f.step(2600);
    assert.equal(b.phase,'coil');
    function aim(i){
      for(const v of Object.values(holds))v.clear();
      if(i==null)return;
      const a=i*Math.PI/4;
      for(const [key,value] of Object.entries({left:-Math.cos(a),right:Math.cos(a),jump:-Math.sin(a),slide:Math.sin(a)}))
        if(value>.4)holds[key].add(1);
    }
    function hook(){
      aim(-2);f.beginSwing(b);f.cut(()=>true);assert.equal(b.phase,'spool');
    }
    return {s,p,c,b,f,hook,aim};
  }
  let fights=0,misses=0;
  for(const hard of [false,true])for(const width of [344,640,844,1080,1540])
  for(const hz of [30,60,90,120])for(const scale of [1,.42])for(const side of [-1,1])
  for(const stride of [1,2])for(const sign of [-1,1])for(const kind of ['full','early','last']){
    const {s,p,b,f,aim,hook}=setup(hard,width,side);
    const dt=1000*scale/hz,max=hard?4:3,n=kind==='early'?1:max;
    const hp=b.hp=kind==='last'?1:b.hp;
    hook();assert.equal(b.facing,side);
    const x=p.x;
    s.ui.arenaDirection=1;f.move(.5);assert.equal(p.x,x);
    const hold=()=>{for(let ms=0;ms<80;ms+=dt)f.step(dt);};
    const snapshot={...b};
    for(let i=stride;i<=n*4;i+=stride){
      aim(-2+i*sign);hold();
      assert.equal(b.bands,Math.floor(i/4));
      if(i===4){
        const next=width===344?844:344;
        f.resizeArena(b,p,width,next);s.width=next;
        const pose=ambushPose(f,b,.5);
        assert(Number.isFinite(pose.x+pose.bottom+pose.h+pose.angle));
        aim(null);hold();assert.equal(b.bands,1);
      }
    }
    assert.equal(snapshot.bands,0);
    assert.equal(b.hp,hp);
    f.spool.pull(b);f.spool.pull(b);
    assert.equal(b.phase,'spoolDrop');
    f.step(299);assert.equal(b.hp,hp);
    const suspended={...b};
    f.step(dt);assert.equal(b.hp,Math.max(0,hp-n));
    assert.equal(suspended.hp,hp);
    f.step(110);assert.equal(p.spoolDamage,Math.min(hp,n));
    f.step(400);assert.equal(b.phase,hp<=n?'fall':hp-n<=b.maxHp/2?'molt':'climb');
    assert.equal(p.hp,3);assert.equal(p.spoolDamage,Math.min(hp,n));
    fights++;
  }
  for(const hard of [false,true])for(const mode of ['neutral','opposite','reverse','timeout']){
    const {p,b,f,hook,aim}=setup(hard);
    hook();
    for(const i of ({neutral:[null,null],opposite:[2,-2,2,-2],reverse:[0,2,0,-2],timeout:[0,2]})[mode]){
      aim(i);f.step(150);
    }
    assert.equal(b.bands,mode==='timeout'?1:0);
    if(!b.bands)f.spool.pull(b);
    assert.equal(b.phase,'spool');
    f.step(f.duration(b)-b.ms+1);
    assert.equal(b.phase,'coil');assert.equal(b.ms,1);
    assert(!p.spoolDamage&&!f.spool.offered(b));
    assert.equal(b.hp,b.maxHp);
    misses++;
  }
  for(const mode of ['old','floor','sliding','rush','away','bolt','stitch','late','blade miss']){
    const {s,p,b,c,f}=setup();
    if(mode==='old')c.silkSpool=false;
    if(mode==='floor')p.grounded=true;
    if(mode==='sliding')p.holdSlide=true;
    if(mode==='rush')s.graveRush={};
    if(mode==='away')p.x=f.world(b,.89);
    if(mode==='bolt')s.bullets.push({campaignTarget:'brood-anchor-0-0'});
    if(mode==='stitch')b.stitch=1;
    if(mode==='late')b.phase='dive';
    f.beginSwing(b);f.cut(()=>mode!=='blade miss');
    assert.notEqual(b.phase,'spool',mode);
    if(mode==='floor')assert.equal(b.stitch,0);
    misses++;
  }
  console.log('Silk Spool',fights,'slams and',misses,'misses or alternate controls');
})().catch(e=>{console.error(e);process.exitCode=1;});
