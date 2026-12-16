'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {GhostStag,sprints,split,raceScore,beats,scoreText}=await import('../assets/campaign/ghost-stag.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const vm=require('node:vm'),html=require('node:fs').readFileSync(__dirname+'/../index.html','utf8');
  global.window={};window.window=window;
  for(const [,body] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
    if(body.includes('window.GRIM_CONFIG =')||body.includes('scope.GRIM_CORE ='))vm.runInNewContext(body,window);
  }
  for(const hard of [false,true]){
    for(const [index,leg] of sprints.entries()){
      const deficit=hard?leg.hard:leg.normal;
      for(const fps of [30,60,120])for(const factor of [1,.48,.35]){
        const step=320/12/fps*factor;
        for(const rate of [1,1.2]){
          const a={index,lead:0};
          for(let m=leg.start-.38;m<leg.finish;m+=step*rate)split(a,m,m+step*rate,step,hard);
          const length=leg.finish-leg.start;
          assert(Math.abs(a.lead-(length-(length+deficit)/rate))<1e-7);
        }
      }
      for(let seed=1;seed<=32;seed++){
        const route=forestRoute(seed,0,12,'forest',4,hard,true,true);
        const jump=route.gales[index];
        assert.equal(jump.meters,leg.gale);
        assert(jump.meters-leg.coast>=17);
        assert(leg.bell>leg.start&&leg.finish<route.vendorInterval*(index+1)-28);
        const fork=route.snares.filter(a=>a.fork)[index];
        assert(fork.x-jump.gate>460&&leg.finish*12>fork.gate+145);
      }
      const s={player:{x:0,grounded:true},distance:leg.start,startX:0,campaign:{hard},elapsed:1,
        terrain:{anchorAt:()=>400}};
      const trail={s,observe(){}},stag=new GhostStag(trail);
      const p=s.player;p.race={index,finished:index,total:0,wins:0,lead:0,splits:''};
      const step=m=>{
        const prev=p.x;p.x=m*12;s.distance=m;
        stag.advance(prev,p.x-prev);
      };
      step(leg.bell-8);
      const frozen=JSON.stringify(p);
      stag.cut(()=>false);s.graveRush=true;stag.cut(()=>true);s.graveRush=false;
      p.grounded=false;stag.cut(()=>true);p.grounded=true;
      assert.equal(JSON.stringify(p),frozen,'no hit outside ground contact');
      stag.cut(box=>box.x+box.width/2===leg.bell*12);
      assert(p.race.rang);
      step(leg.bell);stag.cut(()=>true);
      assert.equal(p.race.boost,leg.bell-8);
      assert(stag.speed()>2);
      step(leg.coast);assert.equal(stag.speed(),1);
      step(leg.finish+1);
      const once=JSON.stringify(p.race);
      step(leg.finish+2);assert.equal(JSON.stringify(p.race),once);
      assert.equal(p.race.wins,0);
      s.teleportUsed=true;step(leg.finish+3);
      assert(!p.race);
    }
  }
  assert(!raceScore({finished:2,wins:2,total:52}));
  const score=raceScore({finished:3,wins:2,total:15.75});
  assert.equal(scoreText(score),'2/3 · +15.8 m');
  assert(beats(score));assert(!beats(score,score));
  assert(beats(score,{wins:2,margin:14}));assert(beats(score,{wins:1,margin:30}));
  assert(!beats(score,{wins:3,margin:1}));
  console.log('Ghost Stag passed both tiers, split clocks, approach spacing, contact, one-shot awards, practice and records.');
})().catch(e=>{console.error(e);process.exitCode=1;});
