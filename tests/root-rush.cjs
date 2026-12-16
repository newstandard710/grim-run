'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const world=global.window={};world.window=world;
  const html=fs.readFileSync(__dirname+'/../index.html','utf8');
  for(const [,body] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
    if(body.includes('window.GRIM_CONFIG =')||body.includes('scope.GRIM_CORE ='))vm.runInNewContext(body,world);
  }
  const core=world.GRIM_CORE;
  const s={width:844,height:390,elapsed:2,terrain:{anchorAt:()=>400},state:'playing',
    speed:310,ui:{showForestTime(){},arenaDirection:0},puff(){},campaign:{manualFocus:true,rootRush:true,routeVersion:4}};
  const trail=new ThornTrail(s);
  const hits=box=>core.overlaps(core.attackBox(s.player.x,s.player.y,0,s.player.sliding),box);
  for(const hard of [false,true]){
    const r=forestRoute(33,0,12,'forest',4,hard,true,true);
    for(const knot of r.snares){
      const a={...knot};
      const p=s.player={x:a.x-86,y:400,grounded:true,sliding:true,thorn:a,attackCooldownMs:0};
      s.lowProfile=true;s.coins=[];s.swingSequence=1;
      s.campaign.rootRush=false;trail.cut(hits);assert(!a.action);
      s.campaign.rootRush=true;
      s.graveRush=true;trail.cut(hits);s.graveRush=false;
      p.grounded=false;trail.cut(hits);p.grounded=true;
      trail.cut(()=>false);assert(!a.action);assert.equal(s.coins.length,0);
      trail.cut(hits);assert.equal(a.action,'rush');assert.equal(p.rootDashes,1);
      assert.equal(s.coins.length,1);assert(!a.path&&!p.focusReady);
      p.x+=60;s.elapsed+=.4;
      assert(trail.speed()>1);
      trail.cut(hits);assert(!p.rootChains);
      s.swingSequence++;trail.cut(hits);trail.cut(hits);
      assert.equal(!!p.rootChains,a.paired);
      assert.equal(!!p.focusReady,a.paired);
      assert.equal(s.coins.length,1);
      p.x=a.x+360;assert.equal(trail.speed(),1);
    }
  }

  // Each direction, full and interrupted combos, a knockout on either
  // contact and a turn of the phone during the follow-up.
  const fight=Object.create(ForestGuardian.prototype);
  Object.assign(fight,{trail,scene:s,campaign:s.campaign});s.campaign.encounter=fight;
  for(const hard of [false,true])for(const dir of [-1,1])for(const width of [344,680,844,1280])
    for(const hp of [1,3,7])for(const skip of [false,true]){
      s.width=width;s.campaign.hard=hard;s.swingSequence=1;
      const b=s.campaign.guardian={overhaul:2,phase:'bound',dir,facing:-dir,standX:1000,
        hit:false,armed:-1,hp,maxHp:7,flash:0,lastSwing:-1,ms:fight.chargeDuration()*.5};
      const p=s.player={x:fight.world(b,.5)+dir*90,y:400,grounded:true,sliding:true,attackCooldownMs:0};
      b.armed=0;assert(!fight.rootTarget(b));b.armed=-1;
      b.hit=true;assert(!fight.rootTarget(b));b.hit=false;
      s.campaign.rootRush=false;assert(!fight.rootTarget(b));s.campaign.rootRush=true;
      assert(fight.rootReady(b,fight.rootTarget(b)));
      fight.cut(()=>false);assert.equal(b.hp,hp);
      fight.cut(hits);fight.cut(hits);assert.equal(b.hp,hp-1);
      assert.equal(p.rootCounters,1);
      if(hp===1){assert.equal(b.phase,'fall');continue;}
      assert.equal(b.phase,'snag');
      const nextWidth=width===344?844:344;
      fight.resizeArena(b,p,width,nextWidth);s.width=nextWidth;
      Object.assign(b,JSON.parse(JSON.stringify(b)));
      if(skip){
        fight.step(fight.duration(b));assert.equal(b.phase,'open');
        assert(!b.caught&&!b.rooted&&!p.focusReady);continue;
      }
      fight.step(460);fight.move(.016);
      const seed=fight.rootSeed(b);
      assert(seed.x>=fight.bounds(b).left&&seed.x<=fight.bounds(b).right);
      fight.cut(hits);assert.equal(b.hp,hp-1);
      s.swingSequence++;fight.cut(hits);fight.cut(hits);
      assert.equal(b.hp,hp-3);assert.equal(p.rootFinishes,1);assert(p.focusReady);
      if(hp===3)assert.equal(b.phase,'fall');
      else{
        fight.step(431);assert.equal(b.phase,'open');assert(b.caught&&!b.rooted);
      }
    }
  console.log('Root Rush passed all knots, both directions, isolated rewards, misses, rotation, single strikes and both finishes.');
})().catch(e=>{console.error(e);process.exitCode=1;});
