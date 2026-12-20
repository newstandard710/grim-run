'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  global.window={GRIM_CONFIG:{pxPerMeter:12}};
  const at=m=>200+12*m;
  function flight(m,height=119,grade=0){
    const x=at(m)-75;
    const p={x,y:400-height,jumpsUsed:1,velocityY:0,attackCooldownMs:0};
    const s={player:p,startX:200,distance:m-6.25,terrain:{anchorAt:q=>400+grade*(q-x)},
      elapsed:0,speed:340,ui:{cutting:true},campaign:{leafSail:true,sailFlare:true,study:{}},
      forestRoute:{snares:[]},coins:[],puff(){}};
    const trail=new ThornTrail(s),sail=trail.sail;
    sail.cut(()=>true);
    assert(p.sail&&!sail.flare(),'Cut held on the open sail');
    return {s,p,trail,sail};
  }
  for(const reason of ['legacy','boss','rush','ground','hover','wing','passed','late','safe']){
    const {s,p,sail}=flight(70);
    if(reason==='late')p.x=at(86);
    if(reason==='safe')p.x=at(80);
    sail.fold();
    if(reason==='legacy')delete s.campaign.sailFlare;
    if(reason==='boss')s.campaign.guardian={};
    if(reason==='rush')s.graveRush={};
    if(reason==='ground')p.grounded=true;
    if(reason==='hover')p.hovering=true;
    if(reason==='wing')p.airJumpUsed=true;
    if(reason==='passed')p.x=p.sail.to;
    assert(!sail.flare()&&!sail.nextBed(),reason);
  }

  let count=0;
  // Fold early, before the lip, on the single, and between the last two beds.
  for(const [m,fold,goal,prize] of [[70,null,87.5,1],[70,75.9,87.5,1],[683,null,704.5,1],
    [683,693.4,704.5,1],[1523,null,1539,1],[1523,1532,1554,2],[1523,1543.2,1554,2]])
    for(const hz of [30,60,90,120])for(const slow of [0,.25,2])for(const grade of [-.22,0,.22])
      for(const height of [62,119,168])for(const portion of [0,.3,.7,.99]){
        const {s,p,sail,trail}=flight(m,height,grade);
        if(fold){p.x=at(fold);sail.ride();}
        s.ui.cutting=false;
        sail.fold();
        const descent=p.sail,prior=structuredClone(descent);
        p.x+=(descent.to-p.x)*portion;
        sail.ride();
        const y=p.y;
        assert.equal(sail.cue().control,'attack');
        s.ui.cutting=true;
        assert(sail.flare());
        const arc=p.sail;
        assert.equal(arc.to,at(goal));
        assert.deepEqual(descent,prior,'rewind must keep the first landing');
        assert(!sail.flare());
        sail.fold();
        assert.equal(p.sail,arc);
        sail.ride();
        assert(Math.abs(p.y-y)<1e-6&&p.velocityY<0,'continuous takeoff');
        const ground=s.terrain.anchorAt;
        p.sail=JSON.parse(JSON.stringify(arc));
        s.terrain.anchorAt=x=>ground(x)+140;
        p.y+=140;
        while(p.x<arc.to){
          p.x+=s.speed*(s.elapsed<slow ? .45 : 1)/hz;
          s.elapsed+=1/hz;
          sail.ride();
          assert(s.elapsed<3);
          const above=s.terrain.anchorAt(p.x)-p.y;
          if(m===70&&p.x>=at(70)-22&&p.x<=at(70)+81)assert(above>48,'rock face');
          if(p.x<arc.to)assert(above>0);
          else assert(Math.abs(above)<1e-6&&p.velocityY>0);
        }
        assert.equal(s.coins.length,0);
        sail.land();
        assert.equal(s.coins.length,prize);
        assert.equal(p.sailGold,prize);
        assert.match(trail.result(),/Sail Flares 1/);
        assert(!sail.flare());
        trail.reset(p);
        assert(!p.sailFlares&&!p.sailGold&&!p.sailHit);
        count++;
      }
  console.log('Sail Flare passed',count,'arcs, nine exclusions, saved flights and reset.');
})().catch(e=>{console.error(e);process.exitCode=1;});
