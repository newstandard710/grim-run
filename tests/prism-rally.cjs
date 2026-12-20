'use strict';
const assert=require('node:assert/strict');
global.window={GRIM_CONFIG:{reaperXRatio:.32}};
(async()=>{
  const {PrismSentinel}=await import('../assets/campaign/prism-duel.js');
  function setup(hard,hp,twin=false){
    const p={x:200,grounded:true,hp:3,attackCooldownMs:0};
    const s={player:p,state:'playing',width:844,height:390,cameraX:0,elapsed:5,swingSequence:1,feetY:300,
      terrain:{anchorAt:()=>300},puff(){},trailCounter(){}};
    const c=s.campaign={scene:s,hard,routeVersion:7,prismRally:true};
    const f=new PrismSentinel(c);
    c.guardian={phase:'expose',hp,mirrorDuel:1,cycle:0,ms:550,musicStart:0,twin,descended:true};
    return {p,s,c,f};
  }
  let count=0;
  for(const hard of [false,true])for(const twin of [false,true])for(const hz of [30,60,120])
    for(const speed of [.45,1])for(let hp=1;hp<=(hard?6:5);hp++)for(const returns of [0,1,2]){
      const {p,s,c,f}=setup(hard,hp,twin);
      const tick=()=>{s.elapsed+=1/hz;p.x+=160*speed/hz;f.step(1000*speed/hz);};
      const until=check=>{
        for(let i=0;i<5*hz&&!check(c.guardian);i++)tick();
        assert(check(c.guardian),JSON.stringify(c.guardian));
      };
      f.cut(()=>true);
      const start=Math.max(0,hp-(twin?2:1));
      assert.equal(c.guardian.hp,start);
      for(let n=0;n<2&&start>n;n++){
        until(b=>b.phase==='rally'&&b.ms>=710);
        assert.equal(c.guardian.lob,n===1);
        assert.equal(f.target(),null);
        if(returns===n)break;
        // Neither an old swing nor a fresh swing in the wrong lane scores.
        p.grounded=n===0;s.feetY=n?188:300;
        f.cut(()=>true);assert.equal(c.guardian.phase,'rally');
        s.swingSequence++;p.grounded=!p.grounded;
        f.cut(()=>true);assert.equal(c.guardian.phase,'rally');
        p.grounded=!p.grounded;
        f.cut(()=>false);assert.equal(c.guardian.phase,'rally');
        f.cut(box=>box.x>p.x&&Math.abs(box.y+box.height/2-(s.feetY-55))<24);
        assert.equal(c.guardian.phase,'smash');
        until(b=>b.ms>=160);
        [s.width,s.height]=[s.height,s.width];
        c.guardian=JSON.parse(JSON.stringify(c.guardian));
        f.cut(()=>true);assert.equal(c.guardian.hp,start-n,'Damage waits for the return');
        until(b=>b.phase!=='smash');
        assert.equal(c.guardian.hp,start-n-1);
      }
      const damage=Math.min(start,returns);
      until(b=>b.phase===(start===damage?'fall':'align'));
      assert.deepEqual([p.hp,p.rallyDamage||0,c.guardian.hp],[3,damage,start-damage]);
      assert.equal(c.guardian.lob,undefined);
      assert.equal(c.guardian.returnX,undefined);
      if(start>damage)assert.equal(c.guardian.cycle,1);
      count++;
    }
  for(const why of ['old','glass','light','rush','hurt','miss']){
    const {s,c,f}=setup(false,5);
    if(why==='old')delete c.prismRally;
    if(why==='glass')c.guardian.glassCount=1;
    if(why==='light')c.guardian.stolenLight=1;
    if(why==='rush')s.graveRush={};
    if(why==='hurt')c.guardian.hit=true;
    f.cut(()=>why!=='miss');
    f.step(680);
    assert.equal(c.guardian.phase,why==='miss'?'expose':'align',why);
  }
  console.log('Prism Rally',count,'volleys, saves, misses, damage caps and exclusions passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
