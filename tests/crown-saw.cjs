'use strict';
const assert=require('node:assert/strict');
global.window={GRIM_CONFIG:{reaperXRatio:.24}};

(async()=>{
  const {FrostCrown}=await import('../assets/campaign/frost-duel.js');
  function setup(hard,width,hp){
    const player={x:210,hp:3,grounded:true};
    const sounds=[];
    const s={player,width,height:width<400?882:390,elapsed:0,terrain:{anchorAt:()=>300},
      ui:{cutting:true},bullets:[],tips:[],trailCounter(name){sounds.push(name);},
      puff(x,y){assert(Number.isFinite(x)&&Number.isFinite(y));}};
    const c=s.campaign={scene:s,hard,piercingBolt:true,frostwheel:true,crownSaw:true};
    const f=c.encounter=new FrostCrown(c);
    f.prepare=()=>{};f.enter();
    const b=c.guardian;
    Object.assign(b,{phase:'open',hp,ms:190});
    return {s,c,f,b,player,sounds};
  }

  let trials=0;
  for(const hard of [false,true])for(const width of [344,680,844,1280])
    for(const hz of [30,60,120])for(const factor of [1,.48])
      for(const hp of [1,2,3,4,5,hard?9:7])for(const mode of ['tap','jam','gold','late']){
        const {s,f,b,c,player,sounds}=setup(hard,width,hp);
        const step=1000/hz*factor,aim=f.target();
        f.cast();assert.equal(b.phase,'saw');
        assert.equal(f.target(),null);
        let rotated=false;
        for(let i=0;i<hz*8&&c.guardian.phase==='saw';i++){
          const a=c.guardian;
          if(a.ms<240)assert.equal(a.hp,hp);
          if(mode==='tap')s.ui.cutting=false;
          if(mode==='late')s.ui.cutting=a.ms>680&&a.ms<1360;
          if(mode==='gold'){
            if(a.rpm>=660)s.ui.cutting=false;
            if(a.rpm<=380)s.ui.cutting=true;
          }
          // A stale projectile or second Cut must not spend the opening twice.
          f.strike(aim);f.strike(aim,true);f.cast();
          if(!rotated&&a.ms>=575){
            s.width=width===344?882:344;s.height=s.width===344?882:344;
            c.guardian=JSON.parse(JSON.stringify(a));rotated=true;
          }
          f.step(step);
        }
        const expected=Math.min(hp,{tap:1,jam:2,gold:5,late:2}[mode]);
        assert.deepEqual([player.hp,player.sawDamage,c.guardian.hp,c.guardian.phase],
          [3,expected,hp-expected,hp===expected?'fall':'struck'],JSON.stringify({mode,hp,hz,factor,b:c.guardian}));
        assert.deepEqual(sounds,[mode==='jam'&&hp>2?'saw-jam':'saw-out']);
        trials++;
      }
  for(const hard of [false,true]){
    const {f,s,c,b}=setup(hard,844,7);
    c.crownSaw=false;f.cast();assert.equal(b.phase,'open');
    c.crownSaw=true;s.graveRush={};f.cast();assert.equal(b.phase,'open');
    s.graveRush=null;
    const aim=f.target();s.bullets.push({campaignTarget:aim.id});
    f.cast();assert.equal(b.phase,'open');
    f.strike(aim,true);assert.equal(b.hp,3);assert.equal(b.phase,'struck');
    for(const phase of ['struck','fracture','arrival','flight','return','recover','fall']){
      b.phase=phase;f.cast();assert.equal(b.phase,phase);
    }
    b.phase='open';b.wispDuel=0;f.cast();assert.equal(b.phase,'open');
  }
  console.log('Crown Saw:',trials,'timing and damage cases, suspended rules, phases and bolt priority passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
