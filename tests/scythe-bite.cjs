'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ScytheBite}=await import('../assets/campaign/scythe-bite.js');
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const sounds=[];
  global.window={GRIM_ACTION_AUDIO:{play:name=>sounds.push(name)}};
  const p={x:910,y:400,grounded:true};
  const s={player:p,swingSequence:0,elapsed:0,terrain:{anchorAt:()=>400},campaign:{},puff(){}};
  const bite=new ScytheBite(s);
  const pt={x:1000,y:323};
  bite.hit(pt);assert(!p.bite);
  s.campaign.scytheBite=true;s.graveRush={};bite.hit(pt);assert(!p.bite);
  delete s.graveRush;
  assert.equal(bite.step(16),16);
  const f=Object.create(ForestGuardian.prototype);
  Object.assign(f,{trail:new ThornTrail(s),scene:s,campaign:s.campaign});
  s.campaign.encounter=f;
  let checks=0;
  const close=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' != '+b);
  for(const hz of [30,47,60,90,120,144])for(const dir of [-1,1])for(const low of [false,true])
    for(const damage of [0,1,2,3])for(const finish of damage?[false,true]:[false]){
      s.width=844;s.swingSequence++;s.lowProfile=low;
      const b=s.campaign.guardian=damage?{hp:finish?0:3,facing:dir,standX:1000}:null;
      const x=b?f.world(b,.38):1000;
      sounds.length=0;
      bite.hit({x,y:323},damage);
      const snapshot=p.bite,copy=structuredClone(snapshot);
      const hold=(finish?6:2+damage)*1000/60;
      close(snapshot.remaining,hold);
      assert.deepEqual(sounds,[finish?'bite-finish':damage?'bite-heart':'bite-wood']);
      let applied=0,frames=0;
      while(!applied){
        assert(++frames<30);
        applied=bite.step(1000/hz);
        bite.hit(pt,damage);
        assert.equal(sounds.length,1);
      }
      close(frames*1000/hz-applied,hold);
      assert.deepEqual(snapshot,copy);
      // Reopen on a different screen. A steady mark has one notch per HP.
      p.bite=JSON.parse(JSON.stringify(snapshot));s.width=344;
      const marks=[];
      s.reducedMotion=true;s.reducedFlashes=true;
      bite.ink={fillStyle(){return this;},fillTriangle(...args){marks.push(args);}};
      bite.draw();
      assert.equal(marks.length,6*Math.max(1,damage));
      const origin=b?f.world(b,.38):1000;
      const [tipX,tipY,x1,y1,x2,y2]=marks[1];
      assert.equal(Math.sign(tipX-(x1+x2)/2),b?dir:1);
      assert.equal(Math.abs(tipY-(y1+y2)/2)<10,low);
      const avg=key=>marks.reduce((v,m)=>v+(m[key]+m[key+2])/2,0)/marks.length;
      close(avg(2),origin);close(avg(3),323);
      bite.step(hold);s.elapsed+=.34;bite.step(16);
      assert(!p.bite);checks++;
    }
  // Only a successful swing earns a stop. The final hit can spend less
  // than the nominal damage of the same follow-up at full health.
  s.campaign.heartwoodBreak=true;
  for(const hp of [1,2,5]){
    const b=s.campaign.guardian={overhaul:2,phase:'open',anchor:.5,dir:-1,ms:640,standX:1000,
      hp,facing:1,caught:true,cuts:1,pulseAt:60,breakSwing:++s.swingSequence,flash:0};
    s.lowProfile=false;
    f.cut(()=>false);assert(!p.bite);assert.equal(b.hp,hp);
    f.cut(()=>true);f.cut(()=>true);
    assert.equal(b.hp,Math.max(0,hp-2));
    assert.equal(p.bite.damage,Math.min(hp,2));
    assert.equal(p.bite.finish,hp<=2);
    if(hp<=2){
      assert.equal(b.phase,'fall');
      assert.equal(f.duration(structuredClone(b))+p.bite.remaining,1100);
      assert.equal(f.duration({phase:'fall'}),1100);
    }
    f.trail.reset(p);assert(!p.bite);
  }
  console.log('Scythe Bite passed',checks,'clock and drawing cases, exclusions, misses and lethal hits.');
})().catch(e=>{console.error(e);process.exitCode=1;});
