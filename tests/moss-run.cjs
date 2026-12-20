'use strict';
const assert=require('node:assert/strict');
(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  global.window={GRIM_CONFIG:{pxPerMeter:12,gravity:1550}};
  const o={type:'rock',x:1040,y:352,width:54};
  const s={campaign:{mossRun:true,study:{}},state:'playing',obstacles:[o],startX:200,elapsed:2,
    forestRoute:{first:o.x,snares:[]},powerManager:{slowEffect:()=>({multiplier:.45})}};
  const trail=new ThornTrail(s),run=trail.moss;
  const setup=(lead=106,slow=0)=>{
    s.speed=302;
    return s.player={x:o.x-lead,y:400,grounded:true,onSoulPlatform:false,slowMs:slow};
  };
  for(const reason of ['damage','broken','early','late','boss','slide','tuck','rush','vine','sail','branch']){
    const p=setup(reason==='early'?160:reason==='late'?60:106);
    if(reason==='damage')o.dealtDamage=true;
    if(reason==='broken')o.destroyed=true;
    if(reason==='boss')s.campaign.guardian={};
    if(reason==='slide')p.holdSlide=true;
    if(reason==='tuck')p.airTuck=true;
    if(reason==='rush')s.graveRush={};
    if(reason==='vine')p.vine={};
    if(reason==='sail')p.sail={};
    if(reason==='branch')o.type='branch';
    assert(!run.target(),reason);
    delete o.dealtDamage;delete o.destroyed;delete s.graveRush;delete s.campaign.guardian;o.type='rock';
  }
  for(const key of ['jumpAgeMs','hovering','airJumpUsed','sail','graveRush','lowProfile','paused']){
    const p=setup();
    run.takeoff();
    Object.assign(p,{jumpAgeMs:50,jumpsUsed:1,grounded:false,velocityY:-500});
    if(key==='jumpAgeMs')p.jumpAgeMs=121;
    else if(key==='paused')s.state='paused';
    else if(['lowProfile','graveRush'].includes(key))s[key]=true;
    else p[key]=true;
    assert.equal(run.release(),false,key);
    assert.equal(p.velocityY,-500);
    s.state='playing';delete s.graveRush;delete s.lowProfile;
  }

  // Sweep every lit launch on flat ground and both grades, including a
  // slowdown that ends between takeoff and impact. No side collision is waived.
  let trials=0,failed=0,first;
  for(const hz of [30,60,90,120])for(const slow of [0,120,275,1550])for(const grade of [-10,0,10])
    for(const launch of [610,700])for(let lead=35;lead<166;lead+=2)
      for(let held=0;held<=.12*hz;held+=2){
        const p=setup(lead,slow);
        if(!run.target())continue;
        trials++;
        const start=p.x;
        Object.assign(p,{grounded:false,y:399+grade,velocityY:-launch,jumpAgeMs:0,jumpsUsed:1});
        run.takeoff();
        const dt=1/hz;
        function step(){
          p.x+=s.speed*dt*(p.slowMs>0?.45:1);
          p.slowMs=Math.max(0,p.slowMs-1000*dt);
          p.jumpAgeMs+=1000*dt;
          p.y+=dt*p.velocityY;p.velocityY+=1550*dt;
        }
        for(let n=0;n<held;n++)step();
        const v=p.velocityY;
        assert(run.release());
        assert(p.velocityY>=v);
        const ledge=run.platform();
        let success=false;
        for(let n=0;n<hz;n++){
          const last=p.y;
          step();
          if(p.x+14>=ledge.x&&p.x-14<=ledge.x+ledge.width&&last<=o.y+2&&p.y>=o.y&&p.velocityY>=0){
            success=true;break;
          }
          if(p.x+22>o.x&&p.y>o.y)break;
        }
        if(!success){failed++;first??={hz,slow,grade,launch,lead,held,x:p.x-o.x,y:p.y-o.y,start};}
      }
  assert.equal(failed,0,JSON.stringify({failed,trials,first}));
  const p=setup();
  p.mossArc=o.x;
  const snap=structuredClone(p);
  const old=run.platform();o.y+=80;
  assert.equal(run.platform().y,old.y+80,'follow the rock after a resize');
  p.onSoulPlatform='moss';run.land();
  assert.equal(trail.speed(),1.65);
  assert.equal(p.mossRuns,1);
  assert.match(trail.result(),/Moss Runs 1/);
  assert.equal(s.campaign.study.choices[0].at,70);
  p.onSoulPlatform=false;run.tick();
  assert.equal(trail.speed(),1);
  assert.equal(p.mossArc,undefined);
  assert.equal(snap.mossArc,o.x);
  trail.reset(p);
  assert(!p.mossRuns&&!p.mossHit);
  console.log(trials,'Moss Run trajectories, exclusions, rotation and reset passed');
})().catch(e=>{console.error(e);process.exitCode=1});
