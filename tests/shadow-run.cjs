'use strict';
const assert=require('node:assert/strict');
(async()=>{
  const {GhostStag,sprints}=await import('../assets/campaign/ghost-stag.js');
  const {validShadow,playback,total,shadowResult}=await import('../assets/campaign/shadow-run.js');
  global.window={GRIM_CONFIG:{pxPerMeter:12,attackDurationMs:300}};
  let count=0;
  function race(hard,fps,slow,rate,shadow=null,redo=false){
    const p={grounded:true,y:500},s={campaign:{hard,recording:[],shadow},player:p,
      elapsed:0,startX:0,terrain:{anchorAt:()=>500}};
    const run=new GhostStag({s,observe(){}});
    for(const [index,leg] of sprints.entries()){
      let m=leg.start-.37,back;
      const step=320*slow/(12*fps),length=leg.finish-leg.start;
      while(m<leg.finish){
        const start=m;m+=step*(back&&redo?1.9:rate);
        p.x=m*12;s.distance=m;s.elapsed+=1/fps;
        p.attackMs=m>=leg.bell-6&&m<leg.bell?120:0;
        p.grounded=Math.abs(m-leg.gale)>8;
        p.y=p.grounded?500:410;
        s.lowProfile=m>leg.bell+20&&m<leg.bell+25;
        run.advance(start*12,step*12);
        if(redo&&!back&&m>leg.bell-3)back=JSON.stringify({m,p});
        if(back&&m>=leg.finish){
          // Resume mid-flight, abandoning the old (faster) end of the tape.
          const old=JSON.parse(back);Object.assign(p,old.p);m=old.m;
          s.campaign.recording=JSON.parse(JSON.stringify(s.campaign.recording));back=null;redo=false;
        }
      }
      const rec=s.campaign.recording[index];
      assert.equal(rec.gain,Math.round(length*(1-1/rate)*10));
      for(let t=0;t<length;t+=.5){
        const q=playback(rec,t,length);
        assert(Math.abs(q.gain-Math.min(t*(rate-1),rec.gain/10))<=.09);
      }
      assert.equal(playback(rec,length,length).gain,rec.gain/10);
      assert.equal(playback(rec,(leg.gale-leg.start)/rate,length).height,92);
      if(!shadow)assert(Math.abs(p.race.lead-(length-(length+leg[hard?'hard':'normal'])/rate))<1e-6);
    }
    const legs=s.campaign.recording;
    assert(validShadow(legs,sprints));
    assert.equal(total(legs),p.race.banked);
    assert(JSON.stringify(legs).length<2400);
    assert.equal(p.race.finished,3);count++;
    if(shadow){
      const diff=total(legs)-total(shadow);
      assert.equal(Math.round(p.race.total*10),diff);
      assert(shadowResult(p.race).includes(diff===0?'tied':diff>0?'beaten':'ahead'));
      assert.equal(p.race.splits,diff===0?'TTT':diff>0?'WWW':'LLL');
    }
    s.forestPracticeUsed=true;
    run.advance(p.x,0);
    assert(!p.race);
    return legs;
  }
  for(const hard of [false,true]){
    const target=race(hard,60,1,1.2);
    assert(!validShadow(target.slice(1),sprints));
    for(const bad of [null,{}, {...target[0],gain:NaN},{...target[0],tape:'?'}, {...target[0],gain:-1}])
      assert(!validShadow([bad,...target.slice(1)],sprints));
    for(const fps of [30,60,120])for(const slow of [1,.48,.35])for(const rate of [1,1.2,1.4])
      for(const rewind of [false,true])race(hard,fps,slow,rate,target,rewind);
  }
  console.log(count,'three-sprint runs passed: frame rates, both tiers, boosts, slowed time, ties, Rewind and record limits.');
})().catch(err=>{console.error(err);process.exitCode=1;});
