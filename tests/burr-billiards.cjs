'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
global.window={};
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
  if(/window\.GRIM_CONFIG =|scope\.GRIM_CORE =|scope\.GRIM_TERRAIN=/.test(js))vm.runInNewContext(js,{window});

(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {forecast}=await import('../assets/campaign/burr-billiards.js');
  const score=(...args)=>forecast(...args).filter(Number.isFinite).length;
  assert.equal(score(0,0,0),1);
  assert.equal(score(1,2,0),2);
  assert.equal(score(1,-3,0),2);
  assert.equal(score(2,-2,0),2);
  assert.equal(score(2,-2,1450),3);
  assert.equal(score(2,3,1000),3);
  // Compare the analytical sweep, including reversals, with sub-ms sampling
  // of the two trajectories. At a tangency allow the distance of one sample.
  let sweeps=0;
  for(let aim=-3;aim<=3;aim++)for(let ms=0;ms<3200;ms+=17){
    const y=-aim*.30,x=Math.sqrt(1-y*y),start=90-26*x;
    let min=Infinity;
    for(let t=110+start/.34;t<1050;t+=.25){
      const dy=28-66*(1-Math.abs((ms+t)%3200-1600)/1600),d=.34*(t-110)-start;
      min=Math.min(min,Math.hypot(start+d*y*y-136,26*y+d*y*x-dy),Math.hypot(90+d*x*x-136,-d*x*y-dy));
    }
    if(Math.abs(min-20)>.1)assert.equal(Number.isFinite(forecast(2,aim,ms)[2]),min<20);
    sweeps++;
  }
  let shots=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'forest',4,hard,true,true);
    const terrain=window.GRIM_TERRAIN.makeTerrain(seed,320,200,12,route);
    const hz=[30,60,90,120][seed%4],dt=1000/hz;
    for(const [row,m] of [294,853,1657].entries()){
      const knot=route.snares.find(k=>k.meters===m);
      assert(knot.paired&&!knot.fork);
      for(const [aim,delay,expected] of [[0,0,[1,0,1][row]],[2,0,[0,2,0][row]],
        [-2,0,[0,0,2][row]],[-2,1450,[0,0,3][row]],[3,1000,[0,0,3][row]],[-3,0,[0,2,0][row]],[0,6500,0]]){
        const p={x:knot.x+96,grounded:true,hp:3,focusReady:true,
          thorn:{...knot,action:'cut',standingHit:true,burr:'broken',breakAt:0}};
        p.y=terrain.groundAt(p.x);assert(p.y!=null);
        const s={campaign:{hard,burrBilliards:true},elapsed:.24,player:p,coins:[],width:344,height:882,
          forestRoute:route,terrain,cameraY:0,swing(){this.swings=(this.swings||0)+1;},refreshTrailFeedback(){},
          puff(){},trailCounter(){}};
        const trail=new ThornTrail(s),b=trail.billiards;
        s.campaign.burrBilliards=false;assert(!b.catch());s.campaign.burrBilliards=true;
        for(const flag of ['braiding','tied','vaultAt']){
          p.thorn[flag]=1;assert(!b.catch());delete p.thorn[flag];
        }
        assert(b.catch());assert(!b.catch());assert(!trail.available());assert.equal(trail.speed(),0);
        const held=p.billiards;
        for(let j=0;j<Math.abs(aim);j++)b.aim(Math.sign(aim));
        assert.equal(held.aim,0);
        for(let j=0;j<Math.round(delay/dt)&&p.billiards;j++)b.tick(dt);
        if(p.billiards){
          assert.equal(+b.cue()[0].startsWith('Cut to strike'),+(expected===row+1));
          b.strike();b.aim(1);b.strike();assert.equal(s.swings,1);
          assert.equal(p.billiards.aim,aim);
        }
        for(let i=0;p.billiards&&i<2*hz;i++){
          const old=p.billiards,stamp=JSON.stringify(old);
          if(i===Math.floor(.56*hz)){
            p.billiards=JSON.parse(stamp);s.width=844;s.height=390;
          }
          b.tick(dt);
          assert.equal(JSON.stringify(old),stamp);
        }
        assert(!p.billiards&&!b.catch());assert.equal(trail.speed(),1);
        assert.equal(p.billiardsGold||0,expected);assert.equal(s.coins.length,expected);
        assert.equal(p.hp,3);assert(trail.available());
        trail.reset(p);assert(!p.billiardsGold);
        shots++;
      }
    }
  }
  console.log('Burr Billiards',{shots,sweeps});
})().catch(e=>{console.error(e);process.exitCode=1;});
