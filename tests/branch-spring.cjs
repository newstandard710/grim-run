'use strict';
const assert=require('node:assert/strict');
(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const sounds=[];
  global.window={GRIM_CONFIG:{pxPerMeter:12},GRIM_CORE:{collisionBox:(x,y,low)=>{
    assert(low);return {x:x-27,width:56};
  }},GRIM_ACTION_AUDIO:{play:key=>sounds.push(key)}};
  const s={speed:300,startX:200,campaign:{},forestRoute:{snares:[]},
    powerManager:{slowEffect:()=>({multiplier:.45})},
    jump(){
      assert(!this.player.spring || !trail.spring.press(),'launch must not queue a second jump');
      assert(this.player.x>=2017,'trailing boot clear');
      this.player.sliding=false;this.player.grounded=false;
    }};
  const trail=new ThornTrail(s),spring=trail.spring;
  const reset=()=>{
    s.campaign={branchSpring:true};s.graveRush=null;s.elapsed=3;sounds.length=0;
    s.obstacles=[{x:1916,width:74,type:'branch'}];
    return s.player={x:1916,y:340,grounded:true,sliding:true,hp:3,onSoulPlatform:false,slowMs:0};
  };
  for(const v of [{grounded:false},{sliding:false},{hp:0},{onSoulPlatform:'moss'},
      {x:1859},{x:2017},{x:1870,slowMs:500}]){
    Object.assign(reset(),v);
    assert(!spring.press(),JSON.stringify(v));
  }
  for(const reason of ['legacy','rush','arena','rock','destroyed','dealtDamage']){
    const p=reset();
    if(reason==='legacy')s.campaign.branchSpring=false;
    else if(reason==='rush')s.graveRush={};
    else if(reason==='arena')s.campaign.guardian={};
    else if(reason==='rock')s.obstacles[0].type='rock';
    else s.obstacles[0][reason]=true;
    assert(!spring.press()&&!p.spring,reason);
  }
  for(const reason of ['rush','arena','destroyed','dealtDamage','fall','death']){
    const p=reset();assert(spring.press());
    if(reason==='rush')s.graveRush={};
    else if(reason==='arena')s.campaign.guardian={};
    else if(reason==='fall')p.grounded=false;
    else if(reason==='death')p.hp=0;
    else s.obstacles[0][reason]=true;
    spring.step();assert(!p.spring&&!p.springs,reason);
  }
  let trials=0;
  for(const hz of [30,60,90,120])for(const speed of [300,320]){
    let last=6;
    for(let x=1860;x<=2016;x++){
      const p=reset();s.speed=speed;p.x=x;
      assert(spring.press(),x);
      const saved=p.spring;
      p.x=2016;assert(spring.press());spring.step();
      assert.equal(p.spring,saved);assert(p.grounded);
      p.x++;spring.step();
      assert.equal(saved.at,undefined,'preserve the Rewind frame');
      assert(p.airTuck&&p.velocityY<0&&p.springs===1);
      assert(p.spring.gain<=last&&p.spring.gain>=2,'early commitments go farther');
      last=p.spring.gain;
      let gain=0;
      for(let i=0;i<hz/2;i++){
        s.elapsed+=1/hz;
        gain+=speed*(trail.speed(1/hz)-1)/hz;
        spring.step();
      }
      assert(Math.abs(gain-12*last)<1e-6);
      assert.deepEqual(sounds,['spring-bend','spring-release']);
      p.grounded=true;spring.step();
      assert(!p.spring&&p.springs===1);
      assert.match(trail.result(),/Branch Springs 1/);
      trail.reset(p);assert(!p.springs);
      trials++;
    }
  }
  console.log('Branch Spring passed',trials,'launches, 13 exclusions and 6 interruptions.');
})().catch(e=>{console.error(e);process.exitCode=1;});
