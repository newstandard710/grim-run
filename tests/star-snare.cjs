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
    const c=s.campaign={scene:s,hard,routeVersion:7,soulHook:true,prismSweep:true,lightRail:true,forkedLight:true,facetGuard:true,starSnare:true};
    const f=c.encounter=new PrismSentinel(c);
    if(cycle!=null){
      f.prepare=()=>{};f.enter();f.step(1350);
      c.guardian.cycle=cycle;
    }else f.crossing(200);
    return {s,c,p,f,b:c.guardian};
  }
  const {net}=await import('../assets/campaign/star-snare.js');
  let routes=0,flights=0,bosses=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'crystals',7,hard);
    const markers=[...route.encounters.keys(),...route.prisms.map(m=>m.x),...route.gaps.map(g=>g.x),200+route.end*12];
    routes++;
    for(const [i,prism] of route.prisms.entries()){
      const {p,f,c,s}=setup(route,hard,i,null,seed);
      if(i>1&&i<route.prisms.length-1){assert.equal(f.target(),null);continue;}
      c.starSnare=false;
      const hook=f.target();
      assert.equal(hook.id,'hook-'+(i+1));
      c.starSnare=true;
      assert.equal(f.target(hook.id).id,hook.id);
      p.airTuck=true;assert.equal(f.target().id,hook.id);p.airTuck=false;
      p.holdSlide=true;assert.equal(f.target().id,hook.id);
      p.grounded=p.sliding=true;assert.equal(f.target().id,'sweep-'+hook.id);
      p.sliding=p.holdSlide=p.grounded=false;
      for(const key of ['prismRepeat','prismSecond','hookSpent']){
        p[key]=true;assert.equal(f.target(),null);p[key]=false;
      }
      s.graveRush={};assert.equal(f.target(),null);s.graveRush=null;
      p.prismMs=641;assert.equal(f.target(),null);
      p.prismMs=640;
      const bolt=f.target();
      assert.equal(bolt.id,'star-'+hook.id);
      s.bullets=[{kind:'prism',campaignTarget:bolt.id}];
      f.raiseMirror();assert(!p.facets);
      p.grounded=true;p.prismMs=890;
      assert.equal(f.target(bolt.id).id,bolt.id);
      f.strike(bolt);
      assert.equal(p.prismPhase,'snare');
      const limit=p.snare.limit;
      f.crossing(limit+651);
      assert(!p.snare);assert.equal(p.prismPhase,'warning');assert.equal(p.prismMs,0);
      assert.equal(f.target(),null);assert.equal(s.coinCount,3);
      f.strike(bolt);assert(!p.snare);
      // Even the last legal bolt, an idle ring and all repeated beams fit.
      const next=Math.min(...markers.filter(x=>x>prism.x));
      const ms=890+(limit+685)*.03+1500+(hard?4:2)*1390+75;
      assert(prism.x+ms*.32<next,JSON.stringify({hard,i,prism,next,ms}));
    }

    for(const course of [0,1,2,3,4])for(const mode of ['full','undo','timeout','miss']){
      const i=course===2?route.prisms.length-1:course===1?1:0;
      const {s,p,c,f,b}=setup(route,hard,i,course>=3?course-3:null,seed);
      if(b){
        bosses++;b.twin=true;assert.equal(f.target(),null);b.twin=false;
        if(course===4)b.hp=1+(seed%3);
      }
      const hp=b?.hp,n=b?Math.min(hp,hard?4:3):course+1;
      const tick=dt=>b?f.step(dt):f.crossing(dt);
      const bolt=f.target();f.strike(bolt);
      assert.equal(p.snare.count,n);assert(!f.star.undo());
      f.star.pin();assert.equal(p.snare.pins.length,0);
      if(mode==='timeout')tick(p.snare.limit);
      else for(let k=0;k<Math.min(n,3);k++){
        const frame=p.snare,old=JSON.stringify(frame);
        if(mode==='undo'&&k+1<Math.min(n,3)){
          tick(230);f.star.pin();assert(f.star.undo());
          assert.equal(p.snare.pins.length,k);
        }
        const a=p.snare,deg=a.sign*(k?-10:mode==='miss'?-43:10);
        tick(180+(deg+50)*a.period/100);
        const preview=net(p.snare);
        f.star.pin();
        assert.equal(JSON.stringify(frame),old);
        assert.equal(p.snare.pins.length,k+1);
        if(p.snare.closed!=null){
          assert.equal(preview.hits,p.snare.hits);
          if(n>=3&&mode==='miss')assert(preview.blocked);
        }
        p.snare=JSON.parse(JSON.stringify(p.snare));
      }
      const hits=mode==='timeout'?0:mode==='miss'?(n===2&&p.snare.sign===-1?1:0):n;
      assert.equal(p.snare.hits,hits);
      assert(!f.star.undo());tick(339);
      assert.equal(s.coinCount,3);assert.equal(b?.hp,hp);
      tick(1);f.star.pin();f.strike(bolt);tick(310);
      assert(!p.snare);
      assert.deepEqual([s.coinCount,s.goldCollected,p.snareGold||0,p.snareDamage||0,p.hp],
        b?[3,5,0,hits,3]:[3+hits,5+hits,hits,0,3]);
      if(b)assert.deepEqual([b.hp,b.phase],[hp-hits,hits===hp?'fall':hits?'struck':'align']);
      else assert.equal(p.prismPhase,hits?null:'warning');
      flights++;
    }
  }
  console.log('Star Snare passed',{routes,flights,bosses});
})().catch(e=>{console.error(e);process.exitCode=1;});
