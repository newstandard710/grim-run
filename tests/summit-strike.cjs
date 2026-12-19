'use strict';
const assert=require('node:assert/strict');
global.window={GRIM_CONFIG:{jumpCutWindowMs:190}};

(async()=>{
  const {StoneGuardian}=await import('../assets/campaign/stone-pursuit.js');
  function setup(hard,hp=8){
    const p={x:200,y:179,grounded:false,velocityY:140,hp:3,invulMs:0};
    const s={player:p,width:844,height:390,elapsed:5,swingSequence:4,tips:[],state:'playing',
      terrain:{anchorAt:()=>300},puff(){},refreshTrailFeedback(){},trailCounter(){}};
    const c=s.campaign={scene:s,hard,summitStrike:true};
    const f=c.encounter=new StoneGuardian(c);
    // Browser tests exercise Phaser's polygon collision at the same crossing.
    f.contact=()=>assert(f.summit.height()>42,'Boots still clear the highest ridge point');
    f.enter();
    Object.assign(c.guardian,{phase:'strike',ms:490,hp});
    return {p,s,c,f,b:c.guardian};
  }
  let count=0;
  for(const hard of [false,true])for(const hz of [30,60,120])for(const rate of [.45,1])
    for(const hp of [1,2,3,4,5,6,hard?10:8])for(const mode of ['chest','crown','miss','late']){
      const {s,c,f,p}=setup(hard,hp);
      const frame=()=>{
        s.elapsed+=1/hz;p.x+=310*rate/hz;
        p.y+=p.velocityY/hz;p.velocityY+=1550/hz;
        if(p.y>=300){p.y=300;p.velocityY=0;p.grounded=true;}
        f.step(1000*rate/hz);
      };
      const until=check=>{
        for(let i=0;i<2*hz&&!check();i++)frame();
        assert(check(),JSON.stringify({mode,hz,rate,hp,b:c.guardian,p}));
      };
      assert(f.summit.jump(c.guardian));
      const before={...c.guardian};
      assert(f.summit.jump(c.guardian));
      assert.deepEqual(c.guardian,before,'Repeated input cannot add momentum');
      until(()=>c.guardian.tier===1&&c.guardian.ms>=280);
      assert(before.stepQueued);
      if(mode==='late'){
        until(()=>p.y>188&&p.velocityY>0);
        assert(!f.summit.jump(c.guardian));
      }
      if(mode==='crown'){
        assert(f.summit.jump(c.guardian));
        s.width=344;s.height=882;
        c.guardian=JSON.parse(JSON.stringify(c.guardian));
        until(()=>c.guardian.tier===2&&c.guardian.ms>=250);
      }
      const b=c.guardian;
      assert.equal(b.hp,hp);
      f.cut(()=>true);
      assert.equal(b.hp,hp,'Old swing cannot claim the new seal');
      s.swingSequence++;
      f.cut(()=>false);
      assert.equal(b.hp,hp,'A swing that missed does no damage');
      const damage=Math.min(hp,mode==='crown'?4:mode==='chest'?2:0);
      if(damage){
        f.cut(box=>Math.abs((box.y+box.height/2)-(p.y-55))<30&&box.x>p.x);
        f.cut(()=>true);
      }else until(()=>p.grounded);
      assert.deepEqual([p.summitDamage||0,b.hp,p.hp,b.phase],
        [damage,hp-damage,3,hp===damage?'fall':hp-damage<=2?'fracture':'recover']);
      assert(!b.stepQueued&&!b.tier);
      count++;
    }
  for(const state of [{follow:'sweep'},{hit:true},{cast:true,attack:'sweep'},{phase:'stagger'},
    {phase:'open',ms:110,cuts:1},{phase:'fall'},{ridgeVersion:1},{phase:'wind'}]){
    const {b,f}=setup(true);
    assert(!f.summit.jump(Object.assign(b,state)));
  }
  for(const state of [{grounded:true},{hovering:true},{stone:{}},{airTuck:true},{attackMs:80}]){
    const {b,f,p}=setup(false);Object.assign(p,state);
    assert(!f.summit.jump(b));
  }
  const {b,f,s}=setup(false);
  assert(f.summit.jump(b));b.hit=true;f.step(16);
  assert(!b.stepQueued);
  b.hit=false;s.graveRush={};
  assert(!f.summit.jump(b));
  console.log('Summit Strike',count,'climbs, damage bounds, missed steps, rotation and excluded inputs passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
