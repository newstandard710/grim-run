'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
}

(async()=>{
  const {FrostCrown}=await import('../assets/campaign/frost-duel.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  function setup(hard,width){
    const route=forestRoute(33,200,12,'tundra',5,hard);
    const p={x:200,y:310,hp:3,grounded:true,invulMs:0};
    const s={player:p,width,height:width===344?882:390,forestRoute:route,elapsed:0,
      terrain:{anchorAt:()=>310},coinCount:0,goldCollected:0,bullets:[],tips:[],gunCooldownMs:0,
      state:'playing',get feetY(){return p.y;},get lowProfile(){return p.sliding;},
      powerManager:{level:()=>0,slowEffect:()=>({durationMs:0})},holdingUnderOverhang:()=>false,
      puff(){},trailCounter(){},takeDamage(){p.hp--;}};
    const c=s.campaign={scene:s,hard,frostwheel:true},f=c.encounter=new FrostCrown(c);
    f.prepare=()=>{};
    return {f,s,c,p};
  }
  let pairs=0,hits=0;
  for(const hard of [false,true])for(const width of [344,680,844,1280])for(const hz of [30,60,120]){
    const dt=1000/hz;
    for(const delay of [80,375,680]){
      const {f,s,p,c}=setup(hard,width);
      for(const [i,marker] of s.forestRoute.twins.entries()){
        p.x=marker.x;
        f.twins.step(dt);
        const high=marker.bonusHigh;
        p.grounded=!high;
        f.cast();
        assert.equal(f.target(),null);
        assert.equal(f.twins.cue().control,high?'slide':'jump');
        f.steer(!high);assert(!p.twins.bent);
        while(p.twins.ms<delay)f.twins.step(dt);
        f.steer(high);f.cast();f.steer(high);
        // A stale Crossbow bolt cannot redirect the blade or pay the pair.
        f.strike({id:'twins-'+i+'-low',high:false});
        while(p.twins.phase==='wheel')f.twins.step(dt);
        assert.equal(p.twins.phase,'won');
        f.twins.step(520);
        assert.deepEqual([s.coinCount,s.goldCollected,p.wheelPairs,p.twinFinishes],[2*i+2,2*i+2,i+1,i+1]);
        pairs++;
      }
      f.enter();
      const b=c.guardian;
      for(let n=0;n<3;n++){
        while(b.phase!=='gather'||b.ms<550)f.step(dt);
        const high=b.kind==='halo';
        p.grounded=high;f.cast();assert.equal(b.phase,'gather','wrong lane');
        p.grounded=!high;
        const bolt={campaignTarget:f.target().id};
        s.bullets.push(bolt);f.cast();assert.equal(b.phase,'gather','a launched bolt owns its hit');
        s.bullets.pop();f.cast();
        assert.equal(b.phase,'wheel');
        while(b.ms<delay)f.step(dt);
        f.steer(high);f.steer(high);
        assert.equal(f.target(),null);
        while(b.phase==='wheel')f.step(dt);
        assert.equal(b.hp,Math.max(0,b.maxHp-3*(n+1)));
        if(n===1&&hard)assert(b.follow&&b.phase==='gather','second wisp still casts');
        hits++;
      }
      assert.deepEqual([b.phase,p.wheelDamage,p.hp],['fall',b.maxHp,3]);
    }
    for(const high of [false,true]){
      const {s,f,p,c}=setup(hard,width);
      p.x=s.forestRoute.twins[0].x;f.twins.step(dt);
      p.grounded=!high;
      const aim=f.target();
      f.twins.onShot(aim);f.cast();assert.equal(p.twins.phase,'choose');
      delete p.twins.inFlight;
      f.cast();f.twins.step(740);f.steer(high);f.twins.step(255);
      assert.equal(p.twins.phase,'dive');assert.equal(p.twins.high,!high);
      assert.equal(s.coinCount,0);
      assert.equal(p.wheelPairs,undefined);
      assert.equal(f.target(),null,'Cannot shoot the diving survivor');
      f.enter();f.step(1700);p.grounded=true;f.cast();f.step(1000);
      assert.deepEqual([c.guardian.phase,c.guardian.hp,p.wheelDamage],['recover',hard?9:7,undefined]);
    }
  }
  console.log('Frostwheel:',pairs,'pairs,',hits,'heart hits, missed returns, shot priority and recovery passed.');
})().catch(err=>{console.error(err);process.exitCode=1;});
