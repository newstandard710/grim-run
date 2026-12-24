'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const {altitude}=await import('../assets/campaign/owl-flight.js');
  global.window={GRIM_CONFIG:{pxPerMeter:12}};
  const s={forestRoute:{snares:[]},startX:200,speed:320,elapsed:10,
    terrain:{anchorAt:x=>s.floor+30*Math.sin(x/400)},trailCounter(){}};
  const trail=new ThornTrail(s),owl=trail.owl;
  function go(m){
    s.distance=m;s.player.x=s.startX+m*12;
  }
  function setup(perch){
    s.floor=380;s.campaign={owlFlight:true,study:{}};
    s.player={hp:3,grounded:true,attackCooldownMs:0};
    s.graveRush=null;s.lowProfile=false;s.coins=[];
    go(perch-11);s.player.y=s.terrain.anchorAt(s.player.x);
  }

  for(const [key,cases] of Object.entries({
    campaign:[{owlFlight:false},{guardian:{}}],
    player:[{grounded:false},{hp:0},{holdSlide:true},{onSoulPlatform:'canopy'},{heartCrow:{}},{cast:{}}],
    scene:[{graveRush:{}},{lowProfile:true}]
  }))for(const change of cases){
    setup(417);Object.assign(key==='scene'?s:s[key],change);
    owl.cut(()=>true);assert(!s.player.owl);
  }

  setup(417);go(390);s.campaign.hard=true;
  assert(!owl.cue());
  setup(1041);s.player.thorn={paired:true,action:'evade'};
  assert(!owl.cue());

  let flights=0,feathers=0;
  for(const [perch,rings] of [[417,[426]],[1041,[1051,1066]],[1895,[1905,1920,1935]]]){
    for(const hz of [30,60,90,120])for(const rate of [.4,.48,1])for(const dy of [-180,0,226])
    for(let mask=0;mask<2**rings.length;mask++){
      setup(perch);
      const p=s.player;
      assert.equal(owl.cue().control,'attack');
      owl.cut(()=>false);assert(!p.owl);
      owl.cut(box=>box.x+22===s.startX+perch*12);
      assert.deepEqual(p.owl.rings,rings);
      const first=p.owl,frozen=JSON.stringify(first);
      let hits=0;
      for(const [i,m] of rings.entries()){
        const score=!!(mask&(1<<i));
        const fly=to=>{
          while(s.distance<to){
            go(s.distance+rate*s.speed*owl.speed()/(12*hz));
            owl.ride();
          }
        };
        fly(m-8);
        // A beat at a low ring is a deliberate miss. A missed feather
        // must leave the following one reachable.
        if(score===(i%2===0))owl.flap();
        s.floor+=dy;
        fly(m-2);
        assert(Math.abs(s.terrain.anchorAt(p.x)-p.y-altitude(p.owl,s.distance))<1e-7);
        const saved=JSON.parse(JSON.stringify(p.owl)),at=s.distance;
        fly(m+1);
        hits+=Number(score);
        assert.equal(s.coins.length,hits);
        assert.equal(p.owl.hits,hits);
        assert.equal(owl.speed()>1,score);
        // Restore just before a crossing. The same gate must resolve once.
        p.owl=saved;p.owlGold=hits-Number(score);s.coins.length=p.owlGold;
        go(at);fly(m+1);owl.ride();
        assert.equal(p.owlGold,hits);
        assert.equal(s.coins.length,hits);
      }
      assert.equal(JSON.stringify(first),frozen);
      go(rings.at(-1)+8);owl.ride();
      assert(!p.owl&&p.velocityY>0);
      if(hits)assert.match(trail.result(),new RegExp('Owl Flight · '+hits+' Gold'));
      trail.reset(p);assert(!p.owlGold);
      flights++;feathers+=hits;
    }
  }
  console.log('Owl Flight passed',flights,'routes and',feathers,'feather pickups including Rewind.');
})().catch(e=>{console.error(e);process.exitCode=1;});
