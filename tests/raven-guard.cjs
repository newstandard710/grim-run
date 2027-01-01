'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});

(async()=>{
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {CinderKeeper}=await import('../assets/campaign/cinder-hearth.js');
  const {drawRavens}=await import('../assets/campaign/raven-guard.js');
  // An invalid angle can make a bird invisible while the counter still scores.
  const graphics=new Proxy({},{get:(_,key)=>(...args)=>{
    assert(args.every(Number.isFinite),'Non-finite '+key+' '+args);
    return graphics;
  }});
  function setup(hard,seed,index,cycle=0){
    const route=forestRoute(seed,0,12,'ashlands',3,hard);
    const i=index<0?route.embers.length:index;
    const p={x:route.embers[i-1]??54000,y:300,hp:3,grounded:true,nextEmber:i-1};
    const s={width:344,height:882,player:p,terrain:{anchorAt:()=>300},startX:0,forestRoute:route,
      state:'playing',elapsed:0,gunCooldownMs:0,bullets:[],tips:[],coinCount:1,goldCollected:5,
      renderCameraY:0,cameraX:p.x-110,ui:{arenaDirection:0,holdSources:{jump:new Set()},setArena(){},runNotice(){}},
      syncWorldScroll(){},puff(){},trailCounter(){},refreshTrailFeedback(){}};
    const c=s.campaign={scene:s,hard,backdraft:true,coalJuggle:true,frostBolt:true,furnacePin:true,
      wildfire:true,bankShot:true,ashBurrow:true,cinderSkip:true,skyfire:true,ravenGuard:true};
    const f=c.encounter=new CinderKeeper(c);
    if(i)f.crossing(800);
    else{
      f.prepare=()=>{};f.enter();f.step(2510);
      c.guardian.cycle=cycle;c.guardian.ms=f.duration(c.guardian)-520;
    }
    const b=c.guardian,guard=f.ravens;
    const tick=dt=>{s.elapsed+=dt/1000;if(b)f.step(dt);else f.crossing(dt);};
    const shot=()=>{
      const aim=f.target(),bolt={kind:'ember',campaignTarget:aim.id};
      s.bullets=[bolt];guard.lock(bolt);
      return ()=>{bolt.dead=true;f.strike(aim);if(bolt.callRavens)guard.quench(bolt);};
    };
    return {s,p,b,f,route,tick,guard,shot};
  }

  let routes=0,fights=0;
  for(const hard of [false,true]){
    const marks=[1,hard?3:2,-1];
    for(let seed=1;seed<=128;seed++)for(const i of marks){
      const {p,route,guard,shot,tick}=setup(hard,seed,i);
      const land=shot();tick(220);land();tick(740);
      assert(guard.cut());assert.equal(p.ravens.count,marks.indexOf(i)+1);
      const stop=Math.min(...[...route.encounters.keys(),...route.gaps.map(g=>g.x),...route.embers,
        ...[975,1975,2975,3975,route.end].map(m=>m*12)].filter(v=>v>p.x));
      // Latest shot, bolt travel, latest call, three full misses and recovery.
      assert((stop-p.x)/window.GRIM_CONFIG.maxSpeed>.8+.24+.75+6*.025+.65);
      routes++;
    }
    for(const i of [0,1]){
      for(const why of ['sky','slide','rush','late','expired','lost','platform']){
        const {s,p,b,guard,shot,tick}=setup(hard,33,i);
        if(why==='sky')p.grounded=false;
        if(why==='slide')p.sliding=true;
        if(why==='rush')s.graveRush={};
        if(why==='late')tick(1);
        if(why==='platform')p.onSoulPlatform=true;
        const land=shot();
        if(why==='expired'){land();tick(760);}
        else if(why==='lost')s.bullets[0].kind='free';
        p.grounded=true;p.sliding=false;s.graveRush=null;delete p.onSoulPlatform;
        assert.equal(guard.cut(),false,why);
        assert(!p.ravens&&!s.bullets[0].callQueued);
        if(b&&why==='expired')assert.equal(b.phase,'open');
      }
    }
    for(const index of [...marks,0])for(const hz of [30,60,90,120])
    for(const lag of [60,200,385])for(const mode of ['win','early','wrong','partial','timeout','lethal']){
      const {s,p,f,b,guard,shot,tick}=setup(hard,33,index,hz===90?1:0);
      if(b&&mode==='lethal')b.hp=1;
      const hp=b?.hp,land=shot();
      if(hz===30){assert(guard.cut());land();}
      else{land();assert(guard.cut());}
      const count=p.ravens.count,dt=1000/hz;
      let hits=0;
      for(let j=0;j<count;j++){
        const prev=p.ravens;
        assert.equal(prev.index,j);
        drawRavens(graphics,f,b);
        const dir=prev.pattern[j];
        if(mode!=='timeout'){
          const good=mode==='win'||mode==='lethal'||mode==='partial'&&j>0;
          const point=good||mode==='early'?dir:dir===1?-1:1;
          s.ui.arenaDirection=point;s.ui.holdSources.jump.clear();
          if(point===0)s.ui.holdSources.jump.add('held');
          for(let k=0;k<hz*2&&!guard.cue().control&&!(mode==='early'&&p.ravens.ms>=200);k++)tick(dt);
          for(let t=0;t<lag;t+=dt)tick(dt);
          assert(guard.cut());const slash=p.ravens;
          guard.cut();assert.equal(p.ravens,slash);
          assert.equal(slash.hit,good);
          drawRavens(graphics,f,b);
          if(good)hits++;
          tick(309);assert(!p.ravens.paid);
          assert.equal(s.goldCollected,b?5:5+hits-Number(good));
          if(b)assert.equal(b.hp,hp-hits+Number(good));
          tick(2);const paid=p.ravens;
          assert(paid.paid&&!slash.paid);
          assert.equal(paid.hits,hits);
        }
        for(let k=0;k<hz*3&&p.ravens?.index===j;k++)tick(dt);
        assert.equal(prev.at,undefined);
      }
      assert(!p.ravens);assert.equal(p.hp,3);
      assert.deepEqual([s.coinCount,s.goldCollected,p.ravenGold||0],b?[1,5,0]:[1+hits,5+hits,hits]);
      if(b){
        assert.equal(p.ravenDamage||0,hits);assert.equal(b.hp,hp-hits);
        assert.equal(b.phase,!b.hp?'fall':hits?'struck':'stoke');
      }else assert.equal(p.ashPhase,null);
      fights++;
    }
  }
  console.log('Raven Guard passed',{routes,fights});
})().catch(e=>{console.error(e);process.exitCode=1;});
