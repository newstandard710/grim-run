'use strict';
const assert=require('node:assert/strict');
global.window={GRIM_CONFIG:{reaperXRatio:.34}};

(async()=>{
  const {Broodmother}=await import('../assets/campaign/brood-ambush.js');
  const {aimAt,lane}=await import('../assets/campaign/fang-shot.js');
  const {ambushPose}=await import('../assets/campaign/brood-ambush-art.js');
  function pin(u,hard,width,enabled=true){
    const p={x:4000,y:320,grounded:true,hp:3};
    const s={width,height:width===344?882:390,player:p,elapsed:0,state:'playing',swingSequence:1,
      terrain:{anchorAt:()=>320},tips:[],ui:{arenaDirection:0,setArena(){},runNotice(){}},syncWorldScroll(){},puff(){}};
    const c={scene:s,hard,silkDraw:true,crossStitch:true,broodRider:true,fangShot:enabled};
    const f=new Broodmother(c);
    f.prepare=()=>{};f.enter();
    const b=c.guardian;
    Object.assign(b,{phase:'pinned',ms:250,landing:u,severed:true});
    return {p,s,f,b,c};
  }
  for(const enabled of [true,false])for(const long of [true,false]){
    const {b,s,f}=pin(.4,false,844,enabled);
    b.severed=long;
    f.cut(()=>false);assert.equal(b.fang,undefined);
    f.cut(()=>true);f.cut(()=>true);
    assert.equal(b.fang,enabled&&long?.9:undefined);
    assert.equal(b.hp,5);
    if(long){
      s.swingSequence++;f.cut(()=>true);
      assert.equal(b.hp,4);assert.equal(b.fang,undefined);
    }
    assert.equal(b.phase,'climb');
  }
  const probe={fang:.9};
  for(const [t,power] of [[419,0],[420,2],[1890,2],[1891,0],[2169,0],[2170,3],[3160,3],[3161,0]]){
    const center=lane(probe,t+230);
    assert.equal(aimAt(probe,t,center).power,power);
    assert.equal(aimAt(probe,t,center).hit,!!power);
    assert.equal(aimAt(probe,t,center+.1).hit,false);
  }
  let trials=0;
  for(const hard of [false,true])for(const width of [344,844,1600])
    for(const u of [.06,.49,.52,.94])for(const hz of [30,60,90,120])for(const slow of [1,.5])
      for(const mode of ['out','back','early','wide','timeout','lethal']){
        const {b,s,p,f,c}=pin(u,hard,width),dt=slow*1000/hz;
        f.cut(()=>true);
        const fang=b.fang;
        assert.equal(fang,u<.5?.9:.1);
        p.holdSlide=true;f.step(285);
        assert.equal(b.phase,'pinned');
        p.x=f.world(b,fang);p.grounded=false;f.step(dt);
        assert.equal(b.phase,'pinned');
        p.grounded=true;p.holdSlide=false;f.step(dt);
        assert.equal(b.phase,'pinned');
        p.holdSlide=true;f.step(dt);p.holdSlide=false;
        assert.equal(b.phase,'fangAim');
        if(mode==='lethal')b.hp=1;
        const hp=b.hp;
        if(mode!=='timeout'){
          const ms=mode==='early'?100:mode==='back'?2520:1350;
          while(b.ms<ms)f.step(dt);
          p.x=f.world(b,mode==='wide'?fang:.5);
          assert(f.fang.fire(b));
          assert(!f.fang.fire(b));
          const saved=JSON.parse(JSON.stringify(b));
          p.x=f.world(b,mode==='wide'?.5:fang);
          f.resizeArena(b,p,width,s.height);
          s.width=s.height;
          assert.deepEqual(b,saved);
          // The projectile cannot follow the shooter or a later aim point.
          f.step(100);assert.equal(b.hp,hp);
          const pose=ambushPose(f,b,0);
          if(mode!=='early')assert(Math.abs(pose.x-f.world(b,lane(b,b.ms)))<1e-6);
          c.guardian=JSON.parse(JSON.stringify(b));
        }
        for(let i=0;i<hz*8&&c.guardian.phase==='fangAim';i++)f.step(dt);
        const after=c.guardian,damage=mode==='out'?2:mode==='back'?3:mode==='lethal'?1:0;
        assert.equal(after.phase,'fangFall');
        assert.deepEqual([after.hp,p.hp,p.fangHits||0,p.fangDamage||0],[hp-damage,3,Number(damage>0),damage]);
        s.swingSequence++;f.cut(()=>true);
        f.step(580);
        assert.equal(after.hp,hp-damage);
        if(mode==='lethal'){
          assert.equal(after.phase,'fall');
          f.step(1100);assert.equal(after.phase,'cleared');
        }else{
          assert(['climb','molt'].includes(after.phase));
          assert.equal(after.fang,undefined);
          assert.equal(after.shotLane,undefined);
          f.step(f.duration(after)-after.ms+10);assert.equal(after.phase,'stalk');
        }
        trials++;
      }
  console.log(trials,'Fang Shot trials passed, including both passes, misses, saves, rotation and lethal shots.');
})().catch(e=>{console.error(e);process.exitCode=1;});
