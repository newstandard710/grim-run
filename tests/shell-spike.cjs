'use strict';
const assert=require('node:assert/strict');
(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const {targets}=await import('../assets/campaign/shell-spike.js');
  global.window={GRIM_CONFIG:{pxPerMeter:12}};
  const s={forestRoute:{snares:[]},startX:200,speed:320,
    terrain:{anchorAt:x=>s.floor+35*Math.sin(x/403)},trailCounter(){},puff(){}};
  const trail=new ThornTrail(s),spike=trail.spike;
  function setup(m){
    s.floor=390;s.elapsed=10;s.distance=m;s.swingSequence=1;s.coins=[];
    s.graveRush=null;s.lowProfile=false;s.campaign={shellSpike:true,study:{}};
    const x=s.startX+m*12;
    s.player={x,y:s.terrain.anchorAt(x),hp:3,grounded:true,attackCooldownMs:0};
    return s.player;
  }
  for(const [key,cases] of Object.entries({
    campaign:[{shellSpike:false},{guardian:{}}],
    player:[{grounded:false},{hp:0},{holdSlide:true},{onSoulPlatform:'canopy'},
      {heartCrow:{}},{cast:{}},{hare:{}},{hareLand:{}},{lastShell:30}],
    scene:[{graveRush:{}},{lowProfile:true}]
  }))for(const change of cases){
    setup(30);Object.assign(key==='scene'?s:s[key],change);
    assert(!spike.cue());spike.cut(()=>true);assert(!s.player.spike);
  }
  for(const m of [0,70,111,1220,1302,1657,1760,2459]){
    setup(m);assert(!spike.approach());
  }
  let outcomes=0;
  for(const [m,n] of [[30,1],[1255,2],[1717,3]]){
    for(const hz of [30,60,90,120])for(const dy of [-175,0,220])for(const press of [null,.4,.56,.82,1.15,1.22]){
      const p=setup(m);
      assert.equal(spike.cue().control,'attack');
      spike.cut(()=>false);assert(!p.spike);
      spike.cut(q=>q.x+23===p.x+88);
      assert.equal(p.spike.n,n);
      const launched=p.spike,saved=JSON.stringify(launched);
      const advance=to=>{
        while(p.spike&&s.elapsed-10<to-1e-8){
          const step=Math.min(1/hz,10+to-s.elapsed);
          s.elapsed+=step;p.x+=step*s.speed*trail.speed(step);
          s.distance=(p.x-s.startX)/12;
          spike.ride();
        }
      };
      advance(.25);
      assert(s.terrain.anchorAt(p.x)-p.y>70);
      s.floor+=dy;
      // Lingering contact on the first swing cannot spike the beetle.
      spike.cut(()=>true);assert.equal(p.spike,launched);
      const count=press==null||press>1.16?0:press===.82?n:press===.56?Math.min(n,2):1;
      if(press!==null){
        advance(press);s.swingSequence++;spike.begin();
        const lock=p.spike;
        spike.cut(()=>false);assert.equal(p.spike,lock);
        advance(press+.12);
        spike.cut(()=>true);assert.equal(p.spike.fall!=null,!!count);
        const falling=p.spike;
        spike.cut(()=>true);assert.equal(p.spike,falling);
      }
      advance(2);
      assert(!p.spike&&p.velocityY>0&&p.y>=s.terrain.anchorAt(p.x));
      assert.equal(p.shellGold||0,count);assert.equal(s.coins.length,count);
      assert.equal(JSON.stringify(launched),saved);
      assert(s.distance<m+13);
      p.grounded=true;spike.cut(()=>true);assert(!p.spike);
      if(count){
        assert.match(trail.result(),new RegExp('Shell Spike · '+count+' Gold'));
        assert.equal(targets(n,p.shellBurst.press).filter(q=>q.hit).length,count);
        s.elapsed+=.5;trail.tick(16);assert(!p.shellBurst);
      }
      trail.reset(p);assert(!p.shellGold&&!p.lastShell&&!p.spike);
      outcomes++;
    }
  }
  console.log('Shell Spike passed',outcomes,'launches, including early, full, late and missed strikes.');
})().catch(e=>{console.error(e);process.exitCode=1;});
