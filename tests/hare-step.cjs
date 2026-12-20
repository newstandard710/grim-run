'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const sounds=[];
  global.window={GRIM_CONFIG:{pxPerMeter:12,gravity:1550},GRIM_ACTION_AUDIO:{play:k=>sounds.push(k)}};
  const s={campaign:{hareStep:true},forestRoute:{snares:[]},distance:15,elapsed:1,
    terrain:{anchorAt:()=>400},powerManager:{secondJumpVelocity:()=>0}};
  const trail=new ThornTrail(s),step=trail.hare;
  const reset=()=>{
    s.elapsed=1;s.distance=15;sounds.length=0;
    return s.player={x:380,y:400,jumpsUsed:1,grounded:true};
  };
  let trials=0;
  for(const hz of [30,47,60,90,120,144])for(const speed of [300,320])
    for(const rate of [1,.48])for(const m of [15,1245,1693,2155]){
      const p=reset();
      s.distance=m;s.speed=speed;
      const dt=1/hz;
      for(const count of [1,2,3,4]){
        step.land();const saved=p.hareLand;
        s.elapsed+=.12;p.grounded=false;
        trail.jump();
        assert.equal(p.hare.count,count);
        assert.equal(saved.count,count-1);
        const frame=p.hare,copy=structuredClone(frame);
        let ahead=0;
        for(let i=0;i<Math.ceil(.42*hz);i++){
          s.elapsed+=dt;
          ahead+=speed*dt*rate*(trail.speed(dt)-1);
          step.tick();
        }
        const expected=rate*[0,4,7,10,10][count]*12;
        assert(Math.abs(ahead-expected)<1e-6,JSON.stringify({hz,rate,count,ahead,expected}));
        assert.deepEqual(frame,copy);
        assert.equal(trail.speed(dt),1);
        assert.equal(p.hareBest,count);
        trials++;p.grounded=true;
      }
      assert.deepEqual(sounds,['hare-1','hare-2','hare-3','hare-3']);
      assert.match(trail.result(),/Best Hare Step ×4/);
      step.land();s.elapsed+=.121;step.tick();
      assert(!p.hareLand);
      trail.jump();assert(!p.hare);
      trail.reset(p);assert(!p.hareBest);
    }
  for(const m of [33,70,111,1212,1302,1657,1760,2125,2175,2460]){
    const p=reset();s.distance=m;step.land();assert(!p.hareLand);
    assert(!step.cue());
  }
  for(const key of ['airJumpUsed','hovering','holdSlide','onSoulPlatform','vine','thread','sail']){
    const p=reset();p[key]=true;step.land();assert(!p.hareLand);
  }
  for(const cancel of ['rush','boss','slide','late','held','none']){
    const p=reset();
    p.grounded=false;p.bufferJumpMs=41;
    step.release();p.bufferJumpMs=0;
    const saved=structuredClone(p);
    s.elapsed+=cancel==='late'?.042:.04;
    if(cancel==='rush')s.graveRush={};
    if(cancel==='boss')s.campaign.guardian={};
    if(cancel==='slide')p.holdSlide=true;
    if(cancel==='held')p.bufferJumpMs=90;
    const calls=[];
    s.jump=()=>calls.push('down');s.jumpEnd=()=>calls.push('up');
    p.grounded=true;step.land();step.tick();step.tick();
    assert.deepEqual(calls,cancel==='none'?['down','up']:[]);
    assert.equal(saved.hareTap,1.041);
    assert.equal(p.hareTap,undefined);
    delete s.graveRush;delete s.campaign.guardian;
  }
  const p=reset();s.campaign.hareStep=false;
  trail.jump();assert(!p.hare);
  console.log('Hare Step passed',trials,'burst distances, input windows, exclusions, cancellations and history checks.');
})().catch(e=>{console.error(e);process.exitCode=1;});
