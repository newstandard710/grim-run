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
  function setup(route,hard,index,cycle,seed){
    const p={x:route.prisms[index].x,y:310,grounded:false,hp:3,nextPrism:index,attackCooldownMs:0};
    const s={forestRoute:route,player:p,seed,width:344,height:882,elapsed:0,
      powerManager:{slowEffect:()=>({durationMs:0})},terrain:{anchorAt:()=>310},bullets:[],tips:[],state:'playing',
      coinCount:3,goldCollected:5,puff(){},trailCounter(){},refreshTrailFeedback(){},gunCooldownMs:0};
    const c=s.campaign={scene:s,hard,routeVersion:7,soulHook:true,prismSweep:true,lightRail:true,forkedLight:true,facetGuard:true};
    const f=c.encounter=new PrismSentinel(c);
    if(cycle!=null){
      f.prepare=()=>{};f.enter();f.step(1350);
      c.guardian.cycle=cycle;
    }else f.crossing(200);
    return {s,c,p,f,b:c.guardian};
  }

  let runs=0,lethal=0,patterns=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'crystals',7,hard);
    const markers=[...route.encounters.keys(),...route.prisms.map(m=>m.x),...route.gaps.map(g=>g.x),200+route.end*12];
    for(const [i,prism] of route.prisms.entries()){
      const {p,f,c,s}=setup(route,hard,i,null,seed);
      if(i>1&&i<route.prisms.length-1){
        f.raiseMirror();assert(!p.facets);continue;
      }
      const bolt=f.target();
      s.bullets=[{kind:'prism',campaignTarget:bolt.id}];
      f.raiseMirror();assert(!p.facets);s.bullets=[];
      c.facetGuard=false;f.raiseMirror();assert(!p.facets);c.facetGuard=true;
      for(const flag of ['prismSecond','prismRepeat','holdSlide','airTuck','grounded']){
        p[flag]=true;assert(!f.guard.begin());p[flag]=false;
      }
      s.graveRush={};f.raiseMirror();assert(!p.facets);s.graveRush=null;
      s.gunCooldownMs=50;f.raiseMirror();assert(!p.facets);s.gunCooldownMs=0;
      p.prismMs=641;f.raiseMirror();assert(!p.facets);
      p.prismMs=640;f.raiseMirror();assert(p.facets);
      const code=i===0?[1]:i===1?[2,1]:[1,1,2];
      assert.deepEqual(p.facets.code,code);
      f.strike(bolt);assert.equal(p.prismPhase,'guard');
      // Leave room for even the full original beam sequence after an idle miss.
      let ms=0;
      while(p.facets&&ms<5000){f.crossing(1000/30);ms+=1000/30;}
      assert(!p.facets);assert.equal(p.prismPhase,'warning');assert.equal(p.prismMs,0);
      assert.equal(f.target(),null);assert.equal(s.coinCount,3);
      const next=Math.min(...markers.filter(x=>x>prism.x));
      const time=640+ms*.12+1500+(hard?4:2)*1390+75;
      assert(prism.x+time*.32<next,'No room after '+prism.x);
      runs++;
    }
    const {b,f,p}=setup(route,hard,0,seed%2,seed);
    b.twin=true;f.raiseMirror();assert(!p.facets);b.twin=false;
    b.hp=1;f.raiseMirror();assert.equal(p.facets.code.length,1);
    f.guard.rotate(p.facets.code[0]===1?1:-1);
    f.step(p.facets.interval+450);assert.equal(b.hp,1);
    assert(!f.guard.rotate(1));f.step(300);
    assert.equal(b.hp,0);assert.equal(p.facetDamage,1);
    f.step(210);assert.equal(b.phase,'fall');assert(!p.facets);
    lethal++;
  }

  for(const hard of [false,true]){
    const route=forestRoute(33,200,12,'crystals',7,hard);
    for(const hz of [30,60,90,120])for(const slow of [1,.45])for(const lag of [0,240,760])
    for(const course of [0,1,2,3,4])for(const seed of [32,33]){
      const index=course===2?route.prisms.length-1:course===1?1:0;
      const cycle=course>=3?course-3:null;
      const n=cycle==null?course+1:hard?4:3;
      for(let mask=0;mask<(1<<n);mask++){
        const {f,b,s,p}=setup(route,hard,index,cycle,seed),hp=b?.hp;
        const dt=1000*slow/hz;
        f.raiseMirror();
        const code=p.facets.code;
        assert.equal(code.length,n);
        let acted=-1,expected=0;
        for(let i=0;p.facets&&i<17*hz;i++){
          const a=p.facets,k=a.index;
          if(k!==acted&&a.ms>=lag){
            acted=k;
            const hit=mask&(1<<k);
            if(hit)expected++;
            const delta=(code[k]-a.face+3)%3;
            if(hit&&delta)assert(f.guard.rotate(delta===1?1:-1));
            if(!hit&&!delta)assert(f.guard.rotate(1));
            assert.equal(p.facets.face===code[k],!!hit);
          }
          const old=JSON.stringify(a);
          if(b)f.step(dt);else f.crossing(dt);
          assert.equal(JSON.stringify(a),old);
          if(p.facets&&i%17===0)p.facets=JSON.parse(JSON.stringify(p.facets));
        }
        assert(!p.facets);
        assert.deepEqual([p.facetGold||0,p.facetDamage||0,p.hp,s.coinCount,s.goldCollected],
          [b?0:expected,b?expected:0,3,b?3:3+expected,b?5:5+expected],JSON.stringify({hard,hz,lag,course,mask}));
        if(b)assert.deepEqual([b.hp,b.phase],[hp-expected,expected?'struck':'align']);
        else assert.equal(p.prismPhase,expected?null:'warning');
        patterns++;
      }
    }
  }
  console.log('Facet Guard passed',{runs,lethal,patterns});
})().catch(e=>{console.error(e);process.exitCode=1;});
