'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  const {hartPose}=await import('../assets/campaign/forest-hunt-art.js');
  global.window={GRIM_CONFIG:{damageInvulnerabilityMs:1100},GRIM_CORE:{
    collisionBox:(x,y)=>({x:x-20,y:y-79,width:42,height:79})}};
  function setup(width,hard,dir,slot,mode='blade'){
    const f=Object.create(ForestGuardian.prototype),sounds=[];
    window.GRIM_ACTION_AUDIO={play:k=>sounds.push(k)};
    const b={overhaul:2,phase:'wind',ms:100,standX:1000,anchor:dir<0?1:0,dir,
      facing:-dir,armed:-1,spent:-1,hp:hard?9:7,pass:0,flash:0,cuts:0,lastSwing:-1};
    const p={hp:3,grounded:true,y:400,invulMs:0};
    const c=f.campaign={snareSlam:mode!=='legacy',guardian:b,routeVersion:4,hard};
    const s=f.scene={width,height:width<500?882:390,elapsed:1,campaign:c,player:p,state:'playing',
      ui:{arenaDirection:0},terrain:{anchorAt:()=>400},swingSequence:1,puff(){},takeDamage(){p.hp--;}};
    f.trail={observe(){}};
    const post=f.vinePoint(b,slot).x;
    p.x=post+dir*60;
    if(mode==='bolt')f.strike(f.targets(b).find(q=>q.slot===slot));
    else f.cut(box=>Math.abs(box.x+box.width/2-(dir>0?2*p.x-post:post))<.01);
    assert.equal(b.armed,slot);
    f.startBound(b);
    f.liftVine(b);assert.equal(b.liftAt,undefined,'wait for a catch');
    while(b.phase==='bound')f.step(1000/60);
    assert.equal(b.phase,'snag');
    return {f,b,s,p,sounds,post};
  }
  let total=0;
  for(const width of [344,390,680,844,1280])for(const hard of [false,true])
    for(const dir of [-1,1])for(const slot of [0,1])for(const clock of [.3,.48,1])
      for(const lethal of [false,true])for(const start of [0,240,479]){
        const {f,b,s,p,sounds}=setup(width,hard,dir,slot);
        if(lethal)b.hp=1;
        const before=b.hp;
        b.ms=start;f.liftVine(b);
        p.grounded=false;p.jumpAgeMs=330;p.y=280;s.elapsed+=.33;f.step(330*clock);
        assert(hartPose(f,b).y<350,'the boots lift the trapped Guardian');
        const up={...b};f.pullVine(b);f.pullVine(b);
        assert(!up.plunge&&b.plunge&&p.velocityY>600);
        const next=width<500?844:344;
        s.width=next;f.resizeArena(b,p,width,next);
        const drop=JSON.parse(JSON.stringify({b,p}));
        s.elapsed+=.08;f.step(80*clock);assert.equal(b.hp,before);
        p.grounded=true;p.y=400;s.elapsed+=.06;f.step(60*clock);
        assert.deepEqual([p.hp,b.hp,p.snareSlams,b.phase,b.ms,b.cuts],
          [3,before-1,1,lethal?'fall':'open',0,0]);
        assert.deepEqual(sounds.filter(k=>k.startsWith('snare-')),['snare-lift','snare-pull','snare-slam']);
        if(!lethal){
          s.swingSequence++;f.cut(()=>true);f.cut(()=>true);s.swingSequence++;f.cut(()=>true);
          assert.deepEqual([b.cuts,b.hp,b.phase],[2,before-3,'rise']);
        }
        f.step(f.duration(b));
        assert.equal(b.phase,lethal?'cleared':'hoof');
        assert.equal(p.snareSlams,1);
        assert(drop.b.plunge&&!drop.p.snareSlams);
        total++;
      }
  for(const mode of ['legacy','bolt','behind','far','slide','rush','early','late','low','wings','dash','hover','skip']){
    const {f,b,s,p,post}=setup(844,false,-1,0,mode);
    if(mode==='behind')p.x=post+45;
    if(mode==='far')p.x=post-181;
    if(mode==='slide')p.holdSlide=true;
    if(mode==='rush')s.graveRush={};
    if(mode!=='skip')f.liftVine(b);
    p.grounded=false;p.y=mode==='low'?360:290;
    p.jumpAgeMs=mode==='early'?159:mode==='late'?561:280;
    if(mode==='wings')p.airJumpUsed=true;
    if(mode!=='hover')f.pullVine(b);
    if(mode==='dash'){assert(b.plunge);s.graveRush={};}
    s.elapsed+=.6;f.step(600);
    assert.deepEqual([b.phase,b.hp,b.liftAt,b.plunge,p.snareSlams],
      ['open',6,undefined,undefined,undefined],mode);
  }
  console.log('Snare Slam passed',total,'landings and 13 exclusions or missed inputs.');
})().catch(e=>{console.error(e);process.exitCode=1;});
