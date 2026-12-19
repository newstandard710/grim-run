'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');

(async()=>{
  const {FrostCrown}=await import('../assets/campaign/frost-duel.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  global.window={GRIM_COMBAT_ART:{muzzle:s=>({x:s.player.x+52,y:s.player.y-(s.lowProfile?36:65)})}};
  for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
    if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
  }
  for(const hard of [false,true])for(const width of [344,844,1366]){
    const route=forestRoute(33,200,12,'tundra',5,hard);
    const p={x:200,y:300,grounded:true,hp:3,invulMs:0};
    const s={player:p,forestRoute:route,width,height:width===344?882:390,elapsed:0,
      terrain:{anchorAt:()=>300},bullets:[],tips:[],coinCount:0,goldCollected:0,gunUnlocked:true,
      gunCooldownMs:0,get feetY(){return p.y;},trailCounter(){},puff(){},takeDamage(){p.hp--;},state:'playing'};
    const c=s.campaign={scene:s,hard,piercingBolt:true,frostwheel:true};
    const f=c.encounter=new FrostCrown(c),aim=f.piercer;
    f.prepare=()=>{};
    const marks=[];
    for(const [i,x] of route.wisps.entries()){
      Object.assign(p,{x,nextWisp:i+1,wispMs:620,y:300});
      s.lowProfile=false;
      if(!aim.lane())continue;
      const m=(x-200)/12;
      marks.push(m);
      if(m>1000)p.wispMs=825;
      const lane=aim.lane();
      assert.equal(aim.sight().ready,lane==='stand');
      if(lane==='jump')p.y-=118;
      if(lane==='slide')s.lowProfile=true;
      const target=f.target(),bolt={campaignTarget:target.id};
      const sight=aim.sight();
      assert(sight.ready&&sight.from.x<sight.x&&sight.x<target.x);
      assert.equal(aim.cue().control,'crossbow');
      s.gunCooldownMs=20;assert(!aim.sight());s.gunCooldownMs=0;
      s.graveRush=true;assert(!aim.sight());s.graveRush=false;
      p.twins={};assert(!aim.sight());delete p.twins;
      c.piercingBolt=false;aim.lock(bolt);assert.equal(bolt.pierceHeight,undefined);
      c.piercingBolt=true;aim.lock(bolt);assert(bolt.pierceHeight);
      const old=JSON.stringify(bolt);
      p.y=300;s.lowProfile=false;
      bolt.ageMs=100;aim.fly(bolt,target);
      assert(bolt.pierced&&!bolt.dead);
      assert.equal(s.goldCollected,marks.length-1);
      assert.equal(JSON.parse(old).pierced,undefined);
      const resumed=JSON.parse(JSON.stringify(bolt));
      resumed.ageMs=200;aim.fly(resumed,target);
      assert(resumed.dead);assert.equal(p.wispMs,null);
      f.strike(target,true);
      assert.deepEqual([p.pierceGold,s.coinCount,s.goldCollected],Array(3).fill(marks.length));
    }
    assert.deepEqual(marks,[45,hard?246:238,hard?376:334,2875,3350]);
    f.enter();const b=c.guardian;
    f.step(1800);assert(!aim.sight(),'No bonus on a reflected cast');
    b.phase='flight';b.ms=0;b.kind='rake';b.paired=true;
    // A hit on the first of two waves costs the piercing opportunity.
    b.volleyHit=true;f.finishCast(b,false);
    assert(b.follow&&b.volleyHit);
    b.phase='open';b.ms=740;assert(!aim.sight());
    f.strike(f.target());assert.equal(b.hp,b.maxHp-2);
    f.nextVolley(b);assert(!b.volleyHit);
    Object.assign(b,{phase:'open',ms:740,hp:1});s.lowProfile=true;
    const heart=f.target(),bolt={campaignTarget:heart.id,ageMs:210};
    aim.lock(bolt);assert(bolt.pierceHeight);
    aim.fly(bolt,heart);f.strike(heart,true);
    assert.deepEqual([b.phase,b.hp,p.pierceDamage,p.pierceGold],['fall',0,1,5]);
  }
  console.log('Piercing Bolt passed both routes, three widths, sight lines, locks, misses, paired waves and last HP.');
})().catch(e=>{console.error(e);process.exitCode=1;});
