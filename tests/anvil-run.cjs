'use strict';
const assert=require('node:assert/strict');
global.window={};

(async()=>{
  const {BasaltColossus}=await import('../assets/campaign/basalt-causeway.js');
  let cases=0;
  for(const hard of [false,true])for(const pass of [1,2,3]){
    function setup(enabled=true){
      const p={x:5000,y:300,hp:3,grounded:true,sliding:true,velocityY:0};
      const s={width:844,terrain:{anchorAt:()=>300},player:p,elapsed:0,puff(){},tips:[],goldCollected:17};
      const c=s.campaign={scene:s,hard,slabRide:true,faultLine:true,deathKnell:true,anvilRun:enabled};
      const f=c.encounter=new BasaltColossus(c);f.prepare=()=>{};f.enter();
      const b=c.guardian;b.pass=pass-1;f.mark(b);
      if(b.double)f.mark(b,true);
      p.x=b.right+7;f.plant(b);p.x=b.handX-48;f.step(16);
      assert.equal(b.phase,'bridge');
      p.x=b.handX-14;
      return {s,p,f,c,b};
    }
    for(const reason of ['old','above','air','rush','stand','late']){
      const {s,p,f,b}=setup(reason!=='old');
      if(reason==='above')b.boarded=b.onArm=true;
      if(reason==='air')p.grounded=false;
      if(reason==='rush')s.graveRush={};
      if(reason==='stand')p.sliding=false;
      if(reason==='late')p.x=b.handX+14;
      f.step(16);
      assert.equal(b.phase,'bridge');
      assert.equal(f.armY(b.handX),300-b.palmHeight);
      assert.equal(b.hp,b.maxHp);
    }
    for(const hp of [1,2,3,4,5])for(const first of [false,true])for(const second of [false,true])
    for(const hz of [30,60,120])for(const rate of [1,.75,.65,.55,.45]){
      const {s,p,f,b}=setup();
      const dt=rate*1000/hz;
      b.hp=hp;f.step(dt);
      assert.equal(b.phase,'anvil');
      assert.equal(f.armY(b.elbowX),null);
      assert.equal(f.groundAt(b.elbowX),300);
      assert.equal(f.armLanding(p.x,p.x+4,225,235),null);
      const tick=()=>{
        p.x+=320*b.scrollRate*dt/1000;s.elapsed+=1/hz;f.step(dt);
        assert(Number.isFinite(f.art.pose(b).elbow.y));
      };
      const advance=x=>{
        for(let i=0;i<hz*10&&p.x<x;i++)tick();
        assert(p.x>=x);
      };
      const hit=()=>{
        p.y=275;p.grounded=false;p.velocityY=-221;
        tick();assert.equal(p.y,276);assert(p.velocityY>0);
        p.y=300;p.grounded=true;p.velocityY=0;
      };
      p.sliding=false;
      // Hitting empty stone rebounds. No swing or second impact on the
      // same socket can add damage, including from a restored frame.
      advance(b.handX+23);hit();
      assert.equal(b.hp,hp);
      advance(f.anvil.rivet(b,false)-14);
      assert.equal(f.anvil.cue(b).control,'jump');
      if(first)hit();
      const save=JSON.stringify({b,p});
      s.width=344;
      if(b.phase==='anvil'&&first)hit();
      f.cut(()=>true);
      assert.equal(b.hp,hp-Number(first));
      if(b.phase==='anvil'){
        advance(f.anvil.rivet(b,true)-14);
        assert.equal(f.anvil.cue(b).control,'jump');
        if(second)hit();
        else advance(b.shoulderX+32);
      }
      const damage=Math.min(hp,first&&second?4:Number(first||second));
      assert.deepEqual([b.hp,p.anvilDamage||0,p.hp,s.goldCollected],[hp-damage,damage,3,17]);
      assert.equal(b.phase,hp===damage?'fall':damage?'struck':'recover');
      const snap=JSON.parse(save);
      assert.equal(snap.b.hp,hp-Number(first));
      assert.equal(snap.p.anvilDamage||0,Number(first));
      for(let i=0;i<hz*5&&!['cleared','mark'].includes(b.phase);i++)tick();
      assert.equal(b.phase,hp===damage?'cleared':'mark');
      if(b.hp){assert(!b.anvil);assert.equal(b.pass,pass+1);}
      cases++;
    }
  }
  console.log('Anvil Run passed',cases,'passes and 36 exclusions');
})().catch(e=>{console.error(e);process.exitCode=1;});
