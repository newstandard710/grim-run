'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {Broodmother}=await import('../assets/campaign/brood-ambush.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  global.window={GRIM_CONFIG:{pxPerMeter:12,reaperXRatio:.32},GRIM_CORE:{makeRng(seed){
    return {integer(lo,hi){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return lo+Math.floor(seed/4294967296*(hi-lo+1));}};
  }}};
  function setup(hard=false,enabled=true){
    const player={x:870,y:300,grounded:true,sliding:true,spiderX:1000,nextSpider:1,silkMs:900};
    const scene={width:344,height:882,renderCameraY:0,player,terrain:{anchorAt:()=>300},speed:320,
      obstacles:[],state:'playing',elapsed:0,coinCount:0,goldCollected:0,gunUnlocked:true,gunCooldownMs:0,
      trailCounter(){},puff(){},destroyObstacle(o){o.destroyed=true;return true;}};
    const campaign={scene,hard,silkDraw:enabled};
    const fight=new Broodmother(campaign);
    return {fight,campaign,scene,player};
  }
  for(const reason of ['old','standing','air','rush','too early','passed','hit','cut']){
    const {fight,player:p,scene:s}=setup(false,reason!=='old');
    if(reason==='standing')p.sliding=false;
    if(reason==='air')p.grounded=false;
    if(reason==='rush')s.graveRush={};
    if(reason==='too early')p.x=600;
    if(reason==='passed')p.x=1001;
    if(reason==='hit')p.spiderHit=true;
    if(reason==='cut')p.spiderX=null;
    assert.equal(fight.target(),null,reason);
  }
  let smashes=0,wraps=0;
  for(const hard of [false,true])for(const seed of [1,33,101,777]){
    const route=forestRoute(seed,0,12,'caves',3,hard);
    for(const x of route.spiders)for(const hz of [30,60,120])for(const factor of [1,.5]){
      const {fight,player:p,scene:s}=setup(hard);
      p.spiderX=x;p.x=x-(hz===30?18:hz===60?84:166);
      s.obstacles=Array.from(route.encounters,([x,{type}])=>({x,type,y:252}));
      const rock=s.obstacles.find(o=>o.type==='rock'&&o.x>x&&o.x<=x+600);
      const id=fight.target().id;
      p.sliding=false;
      assert(!fight.target());
      const aim=fight.target(id);
      fight.strike(aim);fight.strike(aim);
      assert.equal(p.silkDraws,1);wraps++;
      assert.equal(p.spiderX,null);
      const snapshot={...p};
      for(let i=0;i<hz*5;i++){
        p.x+=s.speed*factor/hz;s.elapsed+=1/hz;fight.silk.step();
        if(p.silkWrap?.burst===s.elapsed)assert.ok(rock.x-p.x>140,'clear before takeoff');
      }
      assert(!p.silkWrap);assert.equal(snapshot.silkWrap.burst,undefined);
      assert.deepEqual(s.obstacles.filter(o=>o.destroyed),rock?[rock]:[]);
      assert.equal(s.goldCollected,Number(!!rock));assert.equal(s.coinCount,s.goldCollected);
      if(rock)smashes++;
    }
  }
  for(const change of ['next','cut','broken']){
    const {fight,player:p,scene:s}=setup();
    s.obstacles=[{type:'rock',x:1400}];
    const aim=fight.target();
    if(change==='cut')p.spiderX=null;
    if(change==='next'){p.spiderX+=1200;p.nextSpider++;}
    fight.strike(aim);
    if(change==='broken')s.obstacles[0].destroyed=true;
    p.x+=500;fight.silk.step();
    assert(!p.silkWrap&&!p.silkSmashes&&!s.coinCount);
  }
  for(const hard of [false,true])for(const second of [false,true])for(const hp of [1,5])
    for(const mode of ['old','standing','draw','stale']){
      const {fight,campaign:c,scene:s,player:p}=setup(hard,mode!=='old');
      const b=c.guardian={silkArena:1,phase:'coil',ms:270,hp,pass:2,second,perch:.16,clutch:.77,standX:p.x,
        landing:.31,flash:0,burstMs:0,podMs:0,side:1,musicStart:0};
      p.sliding=mode!=='standing';
      const locked=fight.target();
      p.sliding=!p.sliding;
      if(mode==='stale'){
        b.pass++;fight.strike(locked);assert.equal(b.phase,'coil');continue;
      }
      s.width=844;s.height=390;
      const aim=fight.target(locked.id);
      assert.equal(aim.id,locked.id);
      fight.strike(aim);fight.strike(aim);
      assert(b.severed);assert.equal(b.landing,mode==='draw'?b.clutch:b.perch);
      fight.step(479);assert.equal(b.hp,hp);
      fight.step(2);
      assert.equal(b.hp,hp-Number(mode==='draw'));
      assert.equal(p.silkCrushes||0,Number(mode==='draw'));
      assert.equal(b.phase,b.hp?'pinned':'fall');
      assert.equal(b.podMs,0);
    }
  console.log('Silk Draw passed',wraps,'wraps,',smashes,'rock hits, old and ordinary shots, locked aims and clutch finishes.');
})().catch(error=>{console.error(error);process.exitCode=1;});
