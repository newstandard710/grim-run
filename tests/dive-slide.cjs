'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  global.window={GRIM_CONFIG:{pxPerMeter:12},GRIM_CORE:{collisionBox:(x,y,low)=>{
    assert(low);return {x:x-27,width:56};
  }}};
  const make=()=>{
    const p={x:500,y:260,jumpsUsed:1,jumpHeld:true,velocityY:-180,hp:3,bufferJumpMs:120};
    const branch={x:650,width:74,type:'branch'};
    const s={startX:200,player:p,elapsed:2,campaign:{diveSlide:true},speed:300,
      terrain:{groundAt:()=>380,sequences:[]},obstacles:[branch],forestRoute:{snares:[]},
      trailCounter(name){assert.equal(name,'dive-clear');}};
    const trail=new ThornTrail(s);
    return {p,s,branch,trail,d:trail.dive};
  };
  for(const patch of [{hp:0},{grounded:true},{jumpsUsed:0},{jumpsUsed:2},{airJumpUsed:true},
    {hovering:true},{airTuck:true},{holdSlide:true},{vine:{}},{bounce:{}},{thread:{}},
    {spring:{}},{sail:{}},{mossArc:1},{thorn:{vaultAt:1}},{y:374},{x:427}]){
    const {p,d}=make();
    Object.assign(p,patch);
    d.press();assert(!p.dive&&p.jumpHeld&&p.velocityY===-180,JSON.stringify(patch));
  }
  for(const reason of ['old','boss','rush','gap','bank','broken','hit','rock']){
    const {s,p,d,branch}=make();
    if(reason==='old')s.campaign.diveSlide=false;
    if(reason==='boss')s.campaign.guardian={};
    if(reason==='rush')s.graveRush={};
    if(reason==='gap')s.terrain.groundAt=()=>null;
    if(reason==='bank')s.terrain.sequences.push({startX:540,endX:622});
    if(reason==='broken')branch.destroyed=true;
    if(reason==='hit')branch.dealtDamage=true;
    if(reason==='rock')branch.type='rock';
    d.press();assert(!p.dive,reason);
  }
  let trials=0;
  for(const height of [30,80,120,180])for(const hz of [30,60,90,120])
    for(const factor of [1,.65])for(const action of ['exit','hit','break','wing','jump','rush']){
      const {s,p,trail,d,branch}=make();
      p.y=380-height;
      assert.equal(d.cue().control,'slide');
      d.press();
      assert(!p.jumpHeld&&p.airTuck&&!p.bufferJumpMs&&p.velocityY>0);
      const flight=p.dive;
      d.press();assert.equal(p.dive,flight);
      if(action==='hit')branch.dealtDamage=true;
      if(action==='wing')p.airJumpUsed=true;
      d.step();
      if(p.dive){
        p.grounded=true;p.airTuck=false;p.y=380;p.x+=48;
        d.land();assert(p.sliding&&p.dive.at===2);
        assert.equal(flight.at,undefined);
        if(action==='break')branch.destroyed=true;
        if(action==='jump')p.grounded=false;
        if(action==='rush')s.graveRush={};
        d.step();
      }
      let extra=0;
      while(p.dive){
        assert(s.elapsed<4);
        s.elapsed+=1/hz;
        const gain=trail.speed(1/hz)-1;
        p.x+=s.speed*(1+gain)*factor/hz;
        extra+=s.speed*gain*factor/hz;
        d.step();
      }
      if(action==='exit'){
        assert(p.x-27>=branch.x+branch.width);
        assert(Math.abs(extra-factor*48*Math.min(1,height/120))<1e-7);
        assert.equal(p.diveSlides,1);
        assert.match(trail.result(),/Dive Slides 1/);
      }else assert(!p.diveSlides,action);
      trail.reset(p);assert(!p.diveSlides&&!p.dive);
      trials++;
    }
  console.log('Dive Slide passed',trials,'movement, cancellation and reset cases.');
})().catch(e=>{console.error(e);process.exitCode=1;});
