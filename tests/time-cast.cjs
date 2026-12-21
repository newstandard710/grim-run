'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  global.window={GRIM_CONFIG:{pxPerMeter:12}};
  const make=(m=212,lead=252)=>{
    const x=200+12*m,ob={type:'bramble',x,width:60};
    const p={x:x-lead,y:320,hp:3,grounded:true,attackMs:260,focusMs:740};
    const s={player:p,get lowProfile(){return !!p.sliding;},obstacles:[ob],startX:200,elapsed:1,swingSequence:1,
      cutLessons:[200+212*12],campaign:{timeCast:true,study:{}},
      forestRoute:{snares:[]},terrain:{anchorAt:()=>320},powerManager:{attackBonus:()=>0},
      cutObstacle(o,box,edge){
        assert.equal(o,ob);assert(!ob.destroyed);assert.equal(box,ob);
        assert.equal(edge.y+edge.height/2,244);ob.destroyed=true;
      },puff(){},trailCounter(sound){assert.equal(sound,'cast-catch');}};
    const trail=new ThornTrail(s);
    return {s,p,ob,trail,cast:trail.cast};
  };
  for(const m of [635,1760,900])assert(!make(m).cast.tree());
  for(const patch of [{hp:0},{grounded:false},{onSoulPlatform:'moss'},{holdSlide:true},
    {attackCooldownMs:1},{split:{}},{focusMs:0}]){
    const {p,cast}=make();Object.assign(p,patch);cast.begin();assert(!p.cast);
  }
  for(const reason of ['old','near','far','rush','guardian','low','hit','broken','rock','reach']){
    const {s,p,ob,cast}=make();
    if(reason==='old')s.campaign.timeCast=false;
    if(reason==='near')p.x=ob.x-189;
    if(reason==='far')p.x=ob.x-351;
    if(reason==='rush')s.graveRush={};
    if(reason==='guardian')s.campaign.guardian={};
    if(reason==='low')p.sliding=true;
    if(reason==='hit')ob.dealtDamage=true;
    if(reason==='broken')ob.destroyed=true;
    if(reason==='rock')ob.type='rock';
    if(reason==='reach')s.powerManager.attackBonus=()=>.65;
    cast.begin();assert(!p.cast,reason);
  }
  for(const reason of ['miss','rush','cleared','guardian','damage','old']){
    const {s,p,ob,cast}=make();
    cast.begin();cast.cut(()=>reason!=='miss');
    if(reason==='rush')s.graveRush={};
    if(reason==='cleared')ob.destroyed=true;
    if(reason==='guardian')s.campaign.guardian={};
    if(reason==='damage')ob.dealtDamage=true;
    if(reason==='old')s.campaign.timeCast=false;
    p.attackMs=0;s.elapsed+=.6;cast.step();
    assert(!p.cast&&!p.castTrees&&!p.focusReady);
  }
  let cases=0;
  for(const m of [212,1095,2125])for(const hz of [30,60,90,120])
    for(const lead of [190,252,350])for(const rate of [.48,1])
      for(const kind of ['early','late','wrong','miss','catch']){
        const {s,p,ob,cast,trail}=make(m,lead);
        cast.begin();const start=p.cast;
        cast.cut(()=>true);const out=p.cast;
        assert(out.sent&&!start.sent);
        while(!ob.destroyed){
          s.elapsed+=1/hz;p.x+=320*rate/hz;
          assert(s.elapsed<1.6);cast.step();
        }
        const back=p.cast;
        assert(back.hit&&!out.hit&&p.castTrees===1&&!p.focusReady);
        s.elapsed+=kind==='early'?.27:kind==='late'?.66:.4;
        s.swingSequence++;
        p.sliding=m===1095;
        if(m===2125){p.grounded=false;p.y-=110;}
        if(kind==='wrong'){p.grounded=true;p.sliding=m===212;}
        cast.begin();cast.cut(()=>kind!=='miss');
        assert.equal(!!p.focusReady,kind==='catch');
        assert.equal(!!p.castCatches,kind==='catch');
        assert(!back.catchSwing);
        if(p.cast){s.elapsed+=1;cast.step();}
        assert.equal(p.cast,undefined);
        trail.reset(p);assert(!p.castTrees&&!p.castCatches&&!p.focusReady);
        cases++;
      }
  console.log(cases,'Time Cast returns, misses and resets passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
