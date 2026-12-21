'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const notes=[],sounds=[];
  global.window={GRIM_CONFIG:{pxPerMeter:12,gravity:1550},GRIM_ACTION_AUDIO:{play:name=>sounds.push(name)}};
  const s={forestRoute:{first:1040,snares:[]},startX:200,elapsed:10,
    refreshTrailFeedback(){},trailCounter(name){sounds.push(name);},
    hitObstacle(o){assert(!o.dealtDamage);o.dealtDamage=true;this.player.hp--;},
    powerManager:{slowEffect:()=>({multiplier:.4})}};
  const trail=new ThornTrail(s),wall=trail.wall;
  function setup(m=70){
    const x=s.startX+12*m;
    s.obstacles=[{type:'rock',x,y:352,width:54,height:48}];
    s.campaign={wallKick:true,study:{choices:notes}};
    s.player={x:x-19,y:385,hp:3,jumpHeld:true,jumpsUsed:1,velocityY:-490,jumpAgeMs:50};
    s.godMode=s.lowProfile=false;s.graveRush=null;s.elapsed=10;
    sounds.length=notes.length=0;
    return s.obstacles[0];
  }
  let skips=0,kicks=0,slips=0;
  for(const [scope,overrides] of Object.entries({
    campaign:[{wallKick:false},{guardian:{}}],
    player:[{grounded:true},{x:1040},{y:352},{hp:0},{invulMs:1},{jumpHeld:false},
      {jumpsUsed:2},{velocityY:1},{jumpAgeMs:140},{holdSlide:true},{hovering:true},
      {airJumpUsed:true},{mossArc:1040},{sail:{}},{vine:{}},{bounce:{}},{thread:{}},
      {spring:{}},{dive:{}},{wall:{}},{kick:{}}],
    obstacle:[{type:'branch'},{destroyed:true},{dealtDamage:true}],
    scene:[{godMode:true},{graveRush:{}},{lowProfile:true}]
  }))for(const change of overrides){
    const o=setup();
    Object.assign(({scene:s,obstacle:o,player:s.player,campaign:s.campaign})[scope],change);
    assert(!wall.plant(o));assert.deepEqual(sounds,[]);skips++;
  }
  for(const m of [70,368,977,1375,1830,2318])for(const hz of [30,60,90,120]){
    const ms=1000/hz;
    for(const depth of [1,20,43])for(const dy of [0,-120,260])for(const beat of [0,.18,.5,.95]){
      const o=setup(m),p=s.player;
      p.y=o.y+depth;
      assert(wall.plant(o));assert(!wall.plant(o));
      const saved=p.wall;
      assert.equal(saved.total,m===70?700:550);
      for(let i=0;i<Math.floor(beat*saved.total/ms);i++)assert.equal(wall.brace(ms),0);
      assert.equal(saved.left,saved.total);
      o.y+=dy;p.y+=dy;
      assert.equal(wall.brace(0),0);
      const high=beat===.5;
      assert.equal(wall.cue().text.includes('high'),high);
      wall.release();
      assert(!p.wall&&!p.jumpHeld&&p.kick.high===high);
      assert.equal(notes.at(-1).at,m);
      assert.equal(p.wallKicks,1);
      assert.deepEqual(sounds,beat>=.5?['wall-plant','wall-ready','wall-kick']:['wall-plant','wall-kick']);
      assert(Math.abs(p.y-o.y-p.velocityY**2/3100+(high?84:38))<1e-6);
      assert.equal(wall.speed(),0);
      p.y=o.y-1;p.slowMs=600;
      assert.equal(wall.speed(),2.5);
      p.x=o.x+91;wall.tick();
      assert(!p.kick);
      assert.match(trail.result(),/Wall Kicks 1/);
      trail.reset(p);
      assert(!p.wallKicks&&!p.wall&&!p.kick);
      kicks++;
    }
    const o=setup(m),p=s.player;
    assert(wall.plant(o));
    const duration=p.wall.total;
    let used=0;
    while(p.wall)used+=ms-wall.brace(ms);
    assert(Math.abs(used-duration)<1e-6);
    assert(o.dealtDamage&&p.hp===2&&!p.wallKicks&&!p.kick);
    assert.equal(notes.at(-1).action,'Boot slipped');slips++;
    const removed=setup(m);
    assert(wall.plant(removed));
    removed.destroyed=true;
    assert.equal(wall.brace(ms),ms);
    assert(!s.player.wall&&s.player.hp===3);
  }
  console.log('Wall Kick', {kicks,slips,skips});
})().catch(e=>{console.error(e);process.exitCode=1;});
