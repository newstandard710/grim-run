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
    const p={x:route.prisms[index].x,y:310,grounded:true,sliding:true,holdSlide:true,
      hp:3,nextPrism:index,attackCooldownMs:0,invulMs:0};
    const s={forestRoute:route,player:p,width:344,height:882,elapsed:0,
      powerManager:{slowEffect:()=>({durationMs:0})},terrain:{anchorAt:()=>310},bullets:[],tips:[],state:'playing',coinCount:3,goldCollected:5,
      puff(){},trailCounter(){},gunCooldownMs:0};
    const c=s.campaign={scene:s,hard,routeVersion:7,soulHook:true,prismSweep:true,lightRail:true};
    const f=c.encounter=new PrismSentinel(c);
    if(cycle!=null){
      f.prepare=()=>{};f.enter();f.step(1350);
      c.guardian.cycle=cycle;
    }else f.crossing(200);
    return {s,c,p,f,b:c.guardian};
  }

  let runs=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'crystals',7,hard);
    for(const [index,prism] of route.prisms.entries()){
      const {s,p,f,c}=setup(route,hard,index);
      if(index>1&&index!==route.prisms.length-1){
        f.raiseMirror();assert(!p.rail);continue;
      }
      const shot=f.target();
      for(const key of ['grounded','sliding','holdSlide']){
        p[key]=false;f.raiseMirror();assert(!p.rail);p[key]=true;
      }
      s.graveRush={};f.raiseMirror();assert(!p.rail);s.graveRush=null;
      c.lightRail=false;f.raiseMirror();assert(!p.rail);c.lightRail=true;
      p.prismSecond=true;f.raiseMirror();assert(!p.rail);p.prismSecond=false;
      p.prismRepeat=true;f.raiseMirror();assert(!p.rail);p.prismRepeat=false;
      s.bullets=[{kind:'prism',campaignTarget:shot.id}];f.raiseMirror();assert(!p.rail);s.bullets=[];
      p.prismMs=641;f.raiseMirror();assert(!p.rail);
      p.prismMs=640;f.raiseMirror();assert.equal(f.target(),null);
      f.strike(shot);
      // Even the latest, unpowered ride has room to restore the full
      // warning, dodge and hit the open facet before another encounter.
      p.x+=320*.64;
      while(p.rail)f.rail.move(8);
      const next=route.prisms[index+1]?.x??(200+4300*12);
      assert(p.x+320*(hard?3.28:1.89)<next);
      assert.equal(p.prismPhase,'warning');assert.equal(p.prismMs,0);
      assert.equal(f.target(),null);
      assert.deepEqual([p.hp,s.coinCount,s.goldCollected],[3,3,5]);
      runs++;
    }
  }

  let cases=0;
  for(const hard of [false,true]){
    const route=forestRoute(33,200,12,'crystals',7,hard);
    for(const course of [0,1,2,3,4])for(const hz of [30,60,90,120])for(const slow of [.45,1])
    for(const lag of [0,90,160])for(const mask of [0,1,2,3,4,5,6,7]){
      const index=[0,1,route.prisms.length-1,0,0][course];
      const {s,p,f,b}=setup(route,hard,index,course>=3?course-3:null);
      if(b){b.twin=true;f.raiseMirror();assert(!p.rail);b.twin=false;}
      const hp=b?.hp;
      f.raiseMirror();
      const first=p.rail;
      assert.equal(first.course,course);
      let pending=0,prev=true;
      for(let frame=0;p.rail&&frame<16*hz;frame++){
        const r=p.rail;
        const cue=f.rail.cue(),down=cue.control==='slide';
        if(down!==prev){pending=lag;prev=down;}
        if(pending<=0){
          const bit=1<<Math.floor((r.leg+1)/2);
          p.holdSlide=down&&!!(mask&bit);
        }
        pending-=1000/hz;
        const saved=JSON.stringify(r);
        f.rail.move(320*slow/hz);
        assert.equal(JSON.stringify(r),saved,'Movement must not edit older Rewind frames');
        if(p.rail){
          assert(f.rail.floor()>=222&&f.rail.floor()<=310);
          if(frame%31===0)p.rail=JSON.parse(JSON.stringify(p.rail));
          if(b)f.step(1000*slow/hz);else f.crossing(1000*slow/hz);
        }
      }
      assert(!p.rail);
      const n=(mask&1)+(course>0?mask>>1&1:0)+(course>1?mask>>2:0);
      assert.deepEqual([p.railGold||0,p.railDamage||0,p.hp,s.goldCollected,s.coinCount],
        [b?0:n,b?n:0,3,b?5:5+n,b?3:3+n],JSON.stringify({course,hz,lag,slow,mask}));
      if(b)assert.deepEqual([b.hp,b.phase],[hp-n,n?'struck':'align']);
      else assert.equal(p.prismPhase,n?null:'warning');
      cases++;
    }
    // A lethal first crest must skip the remaining panes and slide home.
    const {p,b,f}=setup(route,hard,0,0);
    b.hp=1;f.raiseMirror();
    while(p.rail){
      p.holdSlide=p.rail.leg===0;
      f.rail.move(9);
    }
    assert.deepEqual([b.phase,b.hp,p.railDamage],['fall',0,1]);
  }
  console.log(runs,'late entries and',cases,'rail patterns, frame rates, delays, snapshots and lethal hits passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
