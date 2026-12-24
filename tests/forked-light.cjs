'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});

(async()=>{
  const {PrismSentinel}=await import('../assets/campaign/prism-duel.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  function setup(route,hard,index,cycle){
    const p={x:route.prisms[index].x,y:310,grounded:true,sliding:false,holdSlide:false,
      hp:3,nextPrism:index,attackCooldownMs:0,invulMs:0};
    const s={forestRoute:route,player:p,width:344,height:882,elapsed:0,
      powerManager:{slowEffect:()=>({durationMs:0})},terrain:{anchorAt:()=>310},bullets:[],tips:[],state:'playing',coinCount:3,goldCollected:5,
      puff(){},trailCounter(){},refreshTrailFeedback(){},gunCooldownMs:0};
    const c=s.campaign={scene:s,hard,routeVersion:7,soulHook:true,prismSweep:true,lightRail:true,forkedLight:true};
    const f=c.encounter=new PrismSentinel(c);
    if(cycle!=null){
      f.prepare=()=>{};f.enter();f.step(1350);
      c.guardian.cycle=cycle;
    }else f.crossing(200);
    return {s,c,p,f,b:c.guardian};
  }

  let runs=0,lethal=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'crystals',7,hard);
    const markers=[...route.encounters.keys(),...route.prisms.map(m=>m.x),...route.gaps.map(g=>g.x),200+route.end*12];
    for(const [i,prism] of route.prisms.entries()){
      const {p,f,c,s}=setup(route,hard,i);
      if(i>1&&i<route.prisms.length-1){
        f.raiseMirror();assert(!p.fork);continue;
      }
      const bolt=f.target();
      s.bullets=[{kind:'prism',campaignTarget:bolt.id}];
      f.raiseMirror();assert(!p.fork);s.bullets=[];
      c.forkedLight=false;f.raiseMirror();assert(!p.fork);c.forkedLight=true;
      p.prismSecond=true;f.raiseMirror();assert(!p.fork);p.prismSecond=false;
      p.prismRepeat=true;f.raiseMirror();assert(!p.fork);p.prismRepeat=false;
      p.grounded=false;f.raiseMirror();assert(!p.fork);p.grounded=true;
      s.graveRush={};f.raiseMirror();assert(!p.fork);s.graveRush=null;
      s.gunCooldownMs=50;f.raiseMirror();assert(!p.fork);s.gunCooldownMs=0;
      p.prismMs=641;f.raiseMirror();assert(!p.fork);
      p.prismMs=640;f.raiseMirror();assert(p.fork);
      // Even with both shots delayed and a full repeat, a missed fork
      // leaves the last beam behind before another road encounter.
      const next=Math.min(...markers.filter(x=>x>prism.x));
      const duration=(i?2:1)*p.fork.span+290;
      const time=640+duration*.19+1500+(hard?4:2)*1390+75;
      assert(prism.x+time*.32<next,'No room after '+prism.x);
      f.strike(bolt);assert.equal(p.prismPhase,'fork');
      if(i){
        f.crossing(.45*p.fork.span);f.fork.shoot();f.crossing(.55*p.fork.span);
        assert(p.fork.second);
      }
      f.fork.shoot();f.crossing(p.fork.span+1);
      assert.equal(p.fork.hits,i===1?1:0);
      f.crossing(300);assert(!p.fork);
      assert.equal(p.prismPhase,i===1?null:'warning');
      assert.equal(f.target(),null);assert.equal(s.coinCount,i===1?4:3);
      runs++;
    }
    const {b,f,p}=setup(route,hard,0,seed%2);
    b.twin=true;f.raiseMirror();assert(!p.fork);b.twin=false;
    b.hp=1;f.raiseMirror();const span=p.fork.span;
    f.step(.45*span);f.fork.shoot();f.step(.55*span+1);
    assert.equal(b.hp,0);assert.equal(p.forkDamage,1);
    f.step(300);assert.equal(b.phase,'fall');assert(!p.fork);
    lethal++;
  }

  let patterns=0;
  for(const hard of [false,true]){
    const route=forestRoute(33,200,12,'crystals',7,hard);
    for(const hz of [30,60,90,120])for(const slow of [1,.45])for(const lag of [0,90,220])
    for(const course of [0,1,2,3,4])for(const mode of ['early','late','skip','keep','risk','full']){
      const index=course===2?route.prisms.length-1:course===1?1:0;
      const {p,f,b,s}=setup(route,hard,index,course>=3?course-3:null);
      const count=b?hard?4:3:course+2,hp=b?.hp;
      f.raiseMirror();
      assert.equal(p.fork.count,count);
      const dt=1000*slow/hz;
      let ready;
      for(let i=0;p.fork&&i<12*hz;i++){
        const a=p.fork;
        if(a.at==null&&a.hits==null){
          const when=a.second?(mode==='keep'?'skip':mode==='risk'?'early':'full'):mode;
          if(f.fork.cue().control==='crossbow')ready??=a.ms;
          if(when==='early'||(when==='late'?a.ms>=a.span*.9:when!=='skip'&&a.ms>=ready+lag)){
            assert(f.fork.shoot());assert(!f.fork.shoot());ready=undefined;
          }
        }
        const old=JSON.stringify(a);
        if(b)f.step(dt);else f.crossing(dt);
        assert.equal(JSON.stringify(a),old);
        if(p.fork&&i%11===0)p.fork=JSON.parse(JSON.stringify(p.fork));
      }
      assert(!p.fork);
      const n=mode==='full'?count:mode==='keep'?2:mode==='risk'?count===2?2:4-count:0;
      assert.deepEqual([p.forkGold||0,p.forkDamage||0,p.hp,s.coinCount,s.goldCollected],
        [b?0:n,b?n:0,3,b?3:3+n,b?5:5+n],JSON.stringify({hard,hz,slow,lag,course,mode}));
      if(b)assert.deepEqual([b.hp,b.phase],[hp-n,n?'struck':'align']);
      else assert.equal(p.prismPhase,n?null:'warning');
      patterns++;
    }
  }
  console.log('Forked Light passed',{runs,lethal,patterns});
})().catch(e=>{console.error(e);process.exitCode=1;});
