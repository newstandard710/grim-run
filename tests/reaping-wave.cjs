'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const cues=[];
  global.window={GRIM_CONFIG:{pxPerMeter:12},GRIM_ACTION_AUDIO:{play:name=>cues.push(name)}};

  function setup(){
    const c={reapingWave:true,routeVersion:4,gale:true};
    const p={grounded:true,sliding:true,hp:3,x:0,attackCooldownMs:0};
    const s={campaign:c,player:p,width:844,height:390,startX:0,elapsed:0,state:'playing',
      ui:{cutting:true},terrain:{anchorAt:()=>400},swingSequence:1,puff(){},coins:[],obstacles:[]};
    const f=Object.create(ForestGuardian.prototype);
    f.campaign=c;f.scene=s;f.trail=new ThornTrail(s);
    return {s,c,p,f,w:f.trail.wave};
  }
  function road(m){
    const test=setup(),{p,s}=test;
    p.x=m*12-87;
    s.obstacles.push({x:m*12,type:'branch',width:74});
    return test;
  }
  function arena(width,hard,dir,hp,phase){
    const test=setup(),{s,c,p,f}=test;
    c.hard=hard;s.width=width;
    const b=c.guardian={standX:1200,overhaul:2,dir,anchor:dir>0?0:1,phase,
      ms:phase==='hoof'?350:40,pass:1,flash:0,hp,armed:-1,facing:dir};
    p.x=f.world(b,.5);
    return {...test,b};
  }
  for(const reason of ['old','standing','tuck','rush','gone','hit','wrong','late','early','other']){
    const {s,c,p,w}=road(reason==='other'?445:143),o=s.obstacles[0];
    if(reason==='old')c.reapingWave=false;
    if(reason==='standing')p.sliding=false;
    if(reason==='tuck')p.grounded=false;
    if(reason==='rush')s.graveRush={};
    if(reason==='gone')o.destroyed=true;
    if(reason==='hit')o.dealtDamage=true;
    if(reason==='wrong')o.type='bramble';
    if(reason==='late')p.x=o.x+46;
    if(reason==='early')p.x=o.x-175;
    w.begin();assert(!p.reap,reason);
  }
  for(const reason of ['old','rush','jump','charge','land','hurt','passed']){
    const {s,c,p,w,b,f}=arena(844,true,1,9,'burr');
    if(reason==='old')c.reapingWave=false;
    if(reason==='rush')s.graveRush={};
    if(reason==='jump')p.grounded=false;
    if(reason==='charge')b.phase='bound';
    if(reason==='land')b.phase='land';
    if(reason==='hurt')b.hit=true;
    if(reason==='passed')b.ms=f.duration(b)*.95;
    w.begin(f,b);assert(!p.reap,reason);
  }
  assert.deepEqual(cues,[]);
  let roads=0,bosses=0;
  for(const hz of [30,60,120])for(const mode of [1,2,3]){
    for(const [i,m] of [143,916,1576].entries())for(const speed of [140,300,340,425]){
      const {s,p,w}=road(m);
      w.begin();
      const saved=p.reap,copy=structuredClone(saved);
      while(p.x<m*12+620){
        s.ui.cutting=mode!==1&&(mode===2||!p.reap||p.reap.hits<2);
        p.x+=speed/hz;s.elapsed+=1/hz;w.step();
      }
      assert.deepEqual(saved,copy,'live motion must not mutate a Rewind frame');
      assert.equal(p.buds,Math.min(i+1,mode));
      assert.equal(s.coins.length,p.buds);assert(s.coins.every(q=>q.kind==='reap'&&!q.taken));
      assert.equal(new Set(s.coins.map(o=>o.x)).size,p.buds);
      assert(!p.reap);roads++;
    }
    for(const width of [344,844,1280])for(const dir of [-1,1])for(const hard of [false,true])
      for(const phase of ['hoof','burr'])for(const hp of [1,2,3,7]){
        const {s,p,w,f,b}=arena(width,hard,dir,hp,phase);
        const dt=1000/hz;
        w.begin(f,b);assert.equal(b.phase,'reap');assert.equal(b.facing,-dir);
        assert.equal(b.hp,hp,'damage waits for the travelling wave');
        let rotated=false;
        while(b.phase==='reap'){
          if(!rotated&&b.ms>=330){
            const next=width===344?844:344;
            f.resizeArena(b,p,width,next);s.width=next;
            p.reap=JSON.parse(JSON.stringify(p.reap));rotated=true;
          }
          s.ui.cutting=mode!==1&&(mode===2||b.ms<880);
          s.elapsed+=dt/1000;f.step(dt);
          if(b.phase==='reap')w.begin(f,b);
        }
        assert.equal(b.hp,Math.max(0,hp-mode));
        assert.equal(p.waveDamage,Math.min(mode,hp));
        assert.equal(b.phase,b.hp?'wind':'fall');
        assert(!p.reap);assert.equal(p.hp,3);assert.equal(s.coins.length,0);
        bosses++;
      }
  }
  console.log('Reaping Wave passed',{roads,bosses,exclusions:17});
})().catch(e=>{console.error(e);process.exitCode=1;});
