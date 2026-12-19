'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
}

(async()=>{
  const {BasaltColossus}=await import('../assets/campaign/basalt-causeway.js');
  const {attackBox,overlaps}=window.GRIM_CORE;
  let finishes=0,misses=0,unchanged=0;
  for(const hard of [false,true])for(const pass of [1,2,3])for(const hz of [30,60,120])
  for(const rate of [1,.75,.65,.55,.45]){
    const dt=rate*1000/hz;
    function setup(enabled=true){
      const p={x:5000,y:300,hp:3,grounded:true};
      const s={width:844,terrain:{anchorAt:()=>300},player:p,elapsed:0,puff(){},tips:[],goldCollected:17};
      const c=s.campaign={scene:s,hard,slabRide:true,faultLine:enabled};
      const f=c.encounter=new BasaltColossus(c);f.prepare=()=>{};f.enter();
      const b=c.guardian;b.pass=pass-1;f.mark(b);
      const contact=t=>overlaps(attackBox(p.x,p.y),t);
      if(b.double){
        assert.equal(b.brace,null);
        p.x=b.left-122;f.cut(contact);p.x=b.left-60;f.step(dt);
        assert.equal(b.phase,'break');p.x=b.right+6;f.step(dt);
        assert.equal(b.slab,1);
      }
      p.x=b.left-120;
      const run=check=>{
        for(let i=0;i<12*hz&&!check();i++){
          p.x+=320*b.scrollRate*dt/1000;
          const y=f.groundAt(p.x);
          assert(Number.isFinite(y)&&Math.abs(y-p.y)<7);
          p.y=y;f.step(dt);
        }
        assert.ok(check(),JSON.stringify({b,p}));
      };
      return {s,p,f,c,b,contact,run};
    }
    for(const goal of ['guard','heart','stand','rise','jump','miss'])for(const hp of [1,2,3,5]){
      const {s,p,f,c,b,contact,run}=setup();
      b.hp=hp;
      f.cut(contact);assert.equal(b.brace,'cut');
      run(()=>b.phase==='ramp');
      assert.equal(f.ride.edge(b.left),null);
      assert.equal(b.sweepX-b.left,hard&&pass===2?168:132);
      run(()=>p.x>=b.sweepX-55);
      if(goal==='guard')f.cut(contact);
      else {
        p.sliding=goal!=='stand';
        p.grounded=goal!=='jump';
        run(()=>p.x>=b.sweepX);
        if(goal==='rise')p.sliding=false;
        run(()=>p.x>=b.sweepX+22);
        p.grounded=true;p.sliding=false;
        assert.equal(b.slipped,goal==='heart'||goal==='miss');
        if(b.slipped){
          run(()=>p.x>=b.sweepX+110);
          if(goal==='heart')f.cut(contact);
          else run(()=>b.phase==='recover');
        }
      }
      const damage=Math.min(hp,goal==='heart'?3:goal==='guard'?1:0);
      f.cut(()=>true); // The tail of the same swing can't score again.
      assert.deepEqual([b.hp,p.faultDamage||0,p.hp,s.goldCollected],[hp-damage,damage,3,17]);
      assert.equal(b.phase,damage?(damage===hp?'fall':'struck'):'recover');
      assert.equal(f.armY(p.x),null);
      assert(Number.isFinite(f.art.pose(b).hand.x));
      run(()=>b.phase==='cleared'||b.phase==='mark');
      assert.equal(b.lift,0);
      if(b.hp){assert.equal(b.pass,pass+1);assert(!b.ramp&&!b.slipped);}
      if(damage)finishes++;else misses++;
    }
    for(const reason of ['old','air','slide','rush','miss','late']){
      const {p,b,f,s,contact}=setup(reason!=='old');
      if(reason==='air')p.grounded=false;
      if(reason==='slide')p.sliding=true;
      if(reason==='rush')s.graveRush={};
      if(reason==='late'){p.x=b.left-61;f.step(dt);}
      f.cut(reason==='miss'?()=>false:contact);
      p.x=b.left-55;f.step(dt);
      assert.equal(b.phase,'break');assert.equal(f.groundAt(b.left),null);
      assert(f.ride.edge(b.left));assert.equal(b.hp,b.maxHp);unchanged++;
    }
  }
  console.log('Fault Line passed',{finishes,misses,unchanged});
})().catch(e=>{console.error(e);process.exitCode=1;});
