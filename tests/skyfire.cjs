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
  const {sight}=await import('../assets/campaign/skyfire.js');
  function setup(hard,seed,index,cycle=0){
    const route=forestRoute(seed,0,12,'ashlands',3,hard);
    const i=index<0?route.embers.length:index;
    const p={x:route.embers[i-1]??54000,y:260,hp:3,grounded:false,nextEmber:i-1};
    const s={width:344,height:882,player:p,terrain:{anchorAt:()=>300},startX:0,forestRoute:route,
      state:'playing',gunCooldownMs:0,bullets:[],tips:[],coinCount:1,goldCollected:5,
      ui:{setArena(){},runNotice(){}},syncWorldScroll(){},puff(){},trailCounter(){},refreshTrailFeedback(){}};
    const c=s.campaign={scene:s,hard,backdraft:true,coalJuggle:true,frostBolt:true,furnacePin:true,
      wildfire:true,bankShot:true,ashBurrow:true,cinderSkip:true,skyfire:true};
    const f=c.encounter=new CinderKeeper(c);
    if(i)f.crossing(800);
    else{
      f.prepare=()=>{};f.enter();f.step(2510);
      c.guardian.cycle=cycle;c.guardian.ms=f.duration(c.guardian)-520;
    }
    const tick=dt=>{
      f.flySky(dt);
      if(p.y>=300){p.y=300;p.velocityY=0;p.grounded=true;}
      if(i)f.crossing(dt);else f.step(dt);
    };
    return {s,p,c,f,b:c.guardian,tick,route};
  }
  let routes=0,chains=0,bosses=0;
  for(const hard of [false,true]){
    const spots=[1,hard?3:2,-1];
    for(let seed=1;seed<=128;seed++){
      for(const i of spots){
        const {p,f,route}=setup(hard,seed,i);
        const aim=f.target();
        assert.match(aim.id,/^sky-/);
        p.grounded=true;p.y=300;
        assert.equal(f.target(aim.id).id,aim.id);
        f.strike(aim);assert.equal(p.sky.count,spots.indexOf(i)+1);
        const stop=Math.min(...[...route.encounters.keys(),...route.gaps.map(g=>g.x),...route.embers,
          ...[975,1975,2975,3975,route.end].map(m=>m*12)].filter(v=>v>p.x));
        // Late shot, bolt travel, three full drops plus landing and recovery.
        assert((stop-p.x)/window.GRIM_CONFIG.maxSpeed>1.04+6.3*.08+.75);
        routes++;
      }
    }
    for(const i of [0,1]){
      for(const reason of ['old','slide','ground','late','rush','tuck','platform','stale']){
        const {c,s,p,f,b}=setup(hard,33,i);
        if(reason==='old')c.skyfire=false;
        if(reason==='ground'||reason==='slide')p.grounded=true;
        if(reason==='slide')p.sliding=true;
        if(reason==='rush')s.graveRush={};
        if(reason==='late'){if(b)b.ms++;else p.ashMs++;}
        if(reason==='tuck')p.airTuck=true;
        if(reason==='platform')p.onSoulPlatform='platform';
        const aim=f.target();
        if(reason==='stale')aim.id+='-stale';
        else assert(!aim.id.startsWith('sky-'),reason);
        p.grounded=p.sliding=false;f.strike(aim);
        assert(!p.sky);
        if(reason==='slide')assert.equal(b?.phase??p.ashPhase,'skate');
      }
    }
    for(const hz of [30,60,90,120])for(const lag of [60,160,255])
    for(const i of [...spots,0])for(const cycle of i?[0]:[0,1]){
      const n=i?spots.indexOf(i)+1:hard?4:3;
      for(const order of ['highest','lowest'])for(const mode of ['hit','drop','miss','partial','shield']){
        if(mode==='shield'&&n<3)continue;
        const {s,p,f,b,tick}=setup(hard,33,i,cycle);
        const aim=f.target();
        f.strike(aim);const initial=p.sky;
        assert(!f.shootSky());
        const original=structuredClone(initial);
        let wait=0,shot=false,saved;
        for(let frame=0;p.sky&&frame<hz*9;frame++){
          const a=p.sky,dt=1000/hz;
          if(!a.shot&&!a.done&&a.ms>=380){
            const {masks,target}=sight(a);
            const live=masks.filter(m=>!m.guard);
            const desired=mode==='shield'?masks.find(m=>m.guard):order==='highest'?live.at(-1):live[0];
            if(mode==='miss'||mode!=='drop'&&!(mode==='partial'&&a.hits)&&desired===target&&(wait+=dt)>=lag){
              assert(f.shootSky());assert(!f.shootSky());
              saved=p.sky;shot=true;wait=0;
            }
          }
          if(b)assert.equal(b.hp,b.maxHp);
          tick(dt);
        }
        assert(!p.sky);assert.deepEqual(initial,original);
        const hits=mode==='hit'?n:mode==='partial'?1:0;
        if(shot)assert(saved.shot,'Rewind retained the flying bolt');
        if(!b){
          assert.deepEqual([p.skyGold||0,s.coinCount,s.goldCollected,p.ashPhase],[hits,1+hits,5+hits,null]);
          chains++;
        }else{
          assert.deepEqual([p.skyDamage||0,b.hp,b.phase,s.goldCollected],[hits,b.maxHp-hits,hits?'struck':'stoke',5]);
          if(!hits){
            f.step(f.duration(b)+50);p.grounded=false;
            assert(!f.target().id.startsWith('sky-'),'Only one attempt per throw');
          }
          bosses++;
        }
      }
    }
  }
  console.log('Skyfire passed',{routes,chains,bosses});
})().catch(err=>{console.error(err);process.exitCode=1;});
