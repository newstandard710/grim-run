'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {Gale}=await import('../assets/campaign/gale.js');
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  const fs=require('node:fs'),vm=require('node:vm');
  const world={};world.window=world;
  const html=fs.readFileSync(__dirname+'/../index.html','utf8');
  for(const [,body] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
    if(body.includes('window.GRIM_CONFIG =')||body.includes('scope.GRIM_CORE ='))vm.runInNewContext(body,world);
  }
  global.window=world;

  for(const hard of [false,true])for(let seed=1;seed<=64;seed++){
    const old=forestRoute(seed,400,12,'forest',4,hard,true);
    const route=forestRoute(seed,400,12,'forest',4,hard,true,true);
    assert(!old.gales);
    assert.deepEqual(old.encounters,route.encounters);
    assert.deepEqual(old.snares,route.snares);
    assert.deepEqual(old.gaps,route.gaps);
    assert.deepEqual(route.gales.map(a=>[a.meters,a.gap,(a.gate-400)/12]),
      [[368,hard,hard?394:445],[1170,true,1212],[1960,true,2010],[2318,false,2354]]);
    for(const beat of route.gales){
      assert.equal(route.encounters.get(beat.gate).type,'branch');
      const p={x:beat.x+40,y:190,grounded:false,jumpsUsed:1,jumpAgeMs:315,attackCooldownMs:0};
      const s={player:p,speed:336,campaign:{manualFocus:true},forestRoute:route,elapsed:2,
        terrain:{anchorAt:()=>300},obstacles:[{x:beat.gate,type:'branch'},{x:beat.gate+1,type:'branch'}],
        puff(){},destroyObstacle(o){o.destroyed=true;}};
      let charges=0;
      const gale=new Gale({s,bank(){charges++;},observe(){}});
      gale.advance();assert.equal(p.gale.meters,beat.meters);
      p.grounded=true;gale.cut(()=>true);p.grounded=false;gale.cut(()=>false);
      assert.equal(charges,0);
      gale.cut(()=>true);gale.cut(()=>true);
      assert.equal(charges,1);
      const saved=JSON.stringify(p);
      for(let i=0;i<2;i++){
        s.player=JSON.parse(saved);s.obstacles[0].destroyed=false;
        s.player.x=s.player.gale.impact-1;gale.advance();assert(!s.obstacles[0].destroyed);
        s.player.x+=1;gale.advance();gale.advance();
        assert(s.obstacles[0].destroyed&&!s.obstacles[1].destroyed);
        assert.equal(s.player.gales,1);
      }
      s.player=p;s.graveRush=true;p.x=beat.gate-20;
      s.obstacles[0].destroyed=false;gale.advance();assert(!s.obstacles[0].destroyed);
    }
  }
  const f=Object.create(ForestGuardian.prototype);
  const p={x:1000,jumpsUsed:1,jumpAgeMs:240,attackCooldownMs:0,grounded:false};
  const b={overhaul:2,standX:1000,phase:'burr',dir:-1,ms:320,hp:3,pass:1,anchor:1,flash:0,facing:1};
  f.campaign={guardian:b,gale:false,routeVersion:4};
  f.scene={width:344,height:882,terrain:{anchorAt:()=>400},swingSequence:10,
    campaign:f.campaign,player:p,state:'playing',puff(){}};
  f.trail={observe(){}};
  assert.equal(f.duration(b),1340);
  f.campaign.gale=true;
  const progress=b.ms/f.duration(b);
  f.resizeArena(b,p,344,844);f.scene.width=844;f.scene.height=390;
  assert(Math.abs(b.ms/f.duration(b)-progress)<1e-8);
  b.loft=true;b.hit=true;assert(!f.windSeed(b));
  b.hit=false;p.x=f.world(b,.5);f.cut(()=>false);assert.equal(b.phase,'burr');
  f.cut(()=>true);assert.equal(b.phase,'return');
  const saved=JSON.stringify(b);
  for(let i=0;i<2;i++){
    const copy=f.campaign.guardian=JSON.parse(saved);
    f.step(509);assert.equal(copy.hp,3);
    f.step(1);assert.equal(copy.hp,2);
    f.step(50);assert.equal(copy.hp,2);
    assert.equal(copy.phase,'wind');
  }
  console.log('128 Forest routes, branch isolation, single awards, rush, rotation and thorn returns passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
