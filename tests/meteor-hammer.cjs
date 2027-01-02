'use strict';
const assert=require('node:assert/strict');
global.window={};

(async()=>{
  const {MeteorHammer,sight}=await import('../assets/campaign/meteor-hammer.js');
  let throws=0,ignored=0,previews=0,shortest=Infinity;
  function setup(stage,hp,hard=false,pass=1){
    const p={x:640,y:290,grounded:true,hp:3,knellWave:{boss:!!hp,left:stage,double:stage!==1}};
    const b=hp?{hp,pass,causeway:1,phase:'plant',handX:730}:null;
    const s={player:p,campaign:{meteorHammer:true,hard,guardian:b},gunUnlocked:true,gunCooldownMs:0,
      forestRoute:{gaps:[{x:1},{x:2},{x:3}]},terrain:{nextOpenGap(){return null;}},
      goldCollected:17,coinCount:9,width:640,height:320,cameraX:435,
      refreshTrailFeedback(){},puff(){},swing(){},trailCounter(){}};
    return {s,p,b,h:new MeteorHammer({scene:s})};
  }
  for(const hp of [0,3]){
    for(const reason of ['old','spent','air','slide','rush','platform','bow','cooldown','wrong',
      ...(hp?['dead','boarded','pass','exit']:['close'])]){
      const {s,p,b,h}=setup(1,hp);
      switch(reason){
        case 'old':s.campaign.meteorHammer=false;break;
        case 'spent':delete p.knellWave;break;
        case 'air':p.grounded=false;break;
        case 'slide':p.holdSlide=true;break;
        case 'rush':s.graveRush={};break;
        case 'platform':p.onSoulPlatform=1;break;
        case 'bow':s.gunUnlocked=false;break;
        case 'cooldown':s.gunCooldownMs=1;break;
        case 'wrong':p.knellWave.boss=!hp;break;
        case 'dead':b.hp=0;break;
        case 'boarded':b.boarded=true;break;
        case 'pass':b.phase='recover';break;
        case 'exit':p.x=b.handX;break;
        case 'close':s.terrain.nextOpenGap=()=>({kind:'gap'});break;
      }
      assert(!h.shoot(),reason);assert(!p.hammer);ignored++;
    }
  }

  const scenarios=[[1,0],[2,0],[3,0]];
  for(const hp of [1,2,3,5])for(const hard of [false,true])for(const pass of [1,2])
    scenarios.push([3,hp,hard,pass]);
  for(const args of scenarios){
    const {h,p}=setup(...args);assert(h.shoot());
    const a=p.hammer,n=a.count;
    // A gold guide must be reachable before the stone expires. In particular
    // a nearly vertical throw cannot promise a late hit on a moving seal.
    let windowMs=0,best=0;
    for(let ms=200;ms<5020;ms++){
      const {hits,power}=sight(a,ms);previews++;
      assert(hits.length<=power&&hits.length<=n);
      windowMs=hits.length===n?windowMs+1:0;
      best=Math.max(best,windowMs);
      for(const hit of hits)assert(hit.dt>0&&hit.dt<=880);
    }
    shortest=Math.min(shortest,best);
    assert(best>=250,'A full throw needs at least a quarter second of gold');

    for(const hz of [30,60,90,120])for(const rate of [1,.5,.25])
    for(const release of [0,360,1060,2780,4500,4790]){
      const {s,p,b,h}=setup(...args),dt=1000*rate/hz;
      assert(h.shoot());assert(!h.shoot());
      const snapshot=p.hammer;
      h.cut();assert.equal(p.hammer,snapshot);
      const step=()=>{h.step(dt);if(b&&p.hammer)assert(Number.isFinite(h.pose().elbow.x));};
      let credits=0;
      if(release){
        while(p.hammer.ms<release)step();
        const plan=sight(p.hammer);
        credits=plan.hits.length;
        if([1060,2780,4500].includes(release))assert.equal(credits,Math.min(n,plan.power));
        if(release===360)assert.equal(credits,0);
        const oldFrame=p.hammer;
        h.cut();assert(!oldFrame.shot);assert.equal(p.hammer.hits.length,credits);
        const fired=p.hammer,saved=JSON.stringify(fired);
        h.cut();assert.equal(p.hammer,fired);
        // Rotate and restore during flight, including after a partial payment.
        s.width=344;s.height=882;s.cameraX=p.x-110;
        for(let i=0;i<Math.floor(250/dt);i++)step();
        assert.equal(JSON.stringify(fired),saved);
        p.hammer=JSON.parse(JSON.stringify(p.hammer));
      }
      for(let i=0;i<6000/dt&&p.hammer;i++)step();
      assert(!p.hammer);assert(!h.shoot());assert.equal(snapshot.ms,0);
      const gold=b?0:credits;
      assert.deepEqual([s.coinCount,s.goldCollected,p.hammerGold||0,p.hp,p.x],[9+gold,17+gold,gold,3,640]);
      if(b)assert.deepEqual([p.hammerDamage||0,b.hp,b.phase],[credits,args[1]-credits,args[1]===credits?'fall':'recover']);
      throws++;
    }
  }
  console.log('Meteor Hammer passed',{throws,ignored,previews,shortest});
})().catch(e=>{console.error(e);process.exitCode=1;});
