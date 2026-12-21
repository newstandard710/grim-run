'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const audio=[];
  global.window={GRIM_ACTION_AUDIO:{play:name=>audio.push(name)}};
  function fight(ms,hard=false,dir=-1,hp=5){
    audio.length=0;
    const b={overhaul:2,phase:'open',standX:1000,ms,dir,anchor:.38,caught:true,countered:true,
      pass:0,armed:-1,cuts:0,flash:0,hp,maxHp:hard?9:7,lastSwing:-1};
    const p={x:1000,y:400,hp:3,grounded:true,focusReady:true,rescues:1};
    const f=Object.create(ForestGuardian.prototype);
    const c=f.campaign={encounter:f,guardian:b,hard,routeVersion:4,manualFocus:true,heartwoodBreak:true,
      thornPendulum:true,mothlight:true,study:{}};
    const s=f.scene={player:p,campaign:c,width:844,height:390,swingSequence:1,elapsed:3,state:'playing',
      terrain:{anchorAt:()=>400},ui:{showForestTime(){}},forestRoute:{snares:[]},puff(){}};
    f.trail=new ThornTrail(s);
    const tick=ms=>{s.elapsed+=ms/1000;f.step(f.trail.worldMs(ms));f.trail.tick(ms);};
    return {b,p,c,s,f,tick};
  }
  let trials=0;
  for(const dir of [-1,1])for(const hard of [false,true])for(const hp of [1,2,5])
    for(const ms of [0,279,280,460,640,641,1119,1120,1300,1480,1481,1710]){
      const {b,p,s,f,tick}=fight(ms,hard,dir,hp);
      const power=ms>=280&&ms<=640?1:ms>=1120&&ms<=1480?2:0;
      assert(f.trail.spend());
      assert(!f.trail.spend());
      assert.equal(p.focusMs,1300);
      assert.equal(b.pendulum?.power||0,power);
      const saved={...b};
      tick(125);s.width=344;s.height=882;
      assert.equal(b.hp,hp);
      tick(124);tick(120);
      assert.equal(b.hp,Math.max(0,hp-power));
      assert.equal(b.phase,hp<=power?'fall':'open');
      assert.equal(b.cuts,0);
      assert.equal(p.echoHits,undefined);
      assert.equal(p.pendulumDamage||0,Math.min(hp,power));
      assert.equal(audio.filter(n=>n==='pendulum-strike').length,+!!power);
      assert.equal(saved.pendulum?.hit,undefined);
      if(power)assert(f.trail.result().includes('Thorn Pendulum · '+Math.min(hp,power)+' damage'));
      f.trail.reset(p);assert(!p.pendulumHits&&!p.pendulumDamage);
      trials++;
    }
  for(const key of ['old','post','root','wound','wind','slide','air','delay','empty','active']){
    const {b,p,c,s,f}=fight(1300);
    if(key==='old')c.thornPendulum=false;
    if(key==='post'){b.armed=0;b.countered=false;}
    if(key==='root'){b.rooted=true;b.countered=false;}
    if(key==='wound')b.cuts=1;
    if(key==='wind')b.phase='wind';
    if(key==='slide')s.lowProfile=true;
    if(key==='air')p.grounded=false;
    if(key==='delay')p.slowMs=300;
    if(key==='empty')p.focusReady=false;
    if(key==='active')p.focusMs=300;
    assert.equal(f.trail.spend(),['old','post','root','wound','wind'].includes(key));
    assert(!b.pendulum,key);
  }
  // A blade can arrive during the drop. Its pulse and any echo remain
  // independent, including the case where the blade got the last hit.
  for(const hp of [1,3,4,5]){
    const {b,p,f,tick}=fight(1300,true,1,hp);
    f.trail.spend();tick(100);f.cut(()=>true);
    const pulse=b.pulseAt;
    tick(130);tick(300);
    assert.equal(b.hp,Math.max(0,hp-4));
    assert.equal(b.cuts,1);
    assert.equal(p.echoHits||0,+(hp>3));
    assert.equal(p.pendulumHits||0,+(hp>1));
    assert.equal(b.pulseAt,pulse);
    if(hp>4){
      tick(700);assert(f.pulse(b)>=0);
      f.transition(b);f.transition(b);
      assert.equal(b.pendulum,undefined);
    }
  }
  console.log('Thorn Pendulum passed',trials,'timings, 10 exclusions, concurrent cuts, echoes and finishes.');
})().catch(e=>{console.error(e);process.exitCode=1;});
