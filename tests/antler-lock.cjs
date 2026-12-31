'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  const {hartPose}=await import('../assets/campaign/forest-hunt-art.js');
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const audio=[];
  global.window={GRIM_ACTION_AUDIO:{play:name=>audio.push(name)}};
  function battle(width,hard,dir,hp){
    audio.length=0;
    const f=Object.create(ForestGuardian.prototype);
    const b={overhaul:2,phase:'bound',standX:1000,dir,facing:-dir,armed:-1,spent:-1,pass:0,
      ms:0,anchor:dir>0?0:1,flash:0,hp,maxHp:hard?9:7,lastSwing:-1,cuts:0};
    const c=f.campaign={encounter:f,guardian:b,hard,antlerLock:true,routeVersion:4,manualFocus:true,
      thornPendulum:true,scytheBite:true};
    const p={x:1000,y:400,hp:3,grounded:true};
    const s=f.scene={campaign:c,width,height:width<500?882:390,player:p,elapsed:2,state:'playing',
      terrain:{anchorAt:()=>400},swingSequence:1,ui:{cutting:true,arenaDirection:0,showForestTime(){}},
      forestRoute:{snares:[]},puff(){}};
    f.trail=new ThornTrail(s);
    b.ms=f.duration(b)*.42;
    p.x=f.world(b,hartPose(f,b).u)+dir*115;
    return {s,b,f,c,p};
  }

  let runs=0;
  for(const width of [344,390,640,844,1280])for(const hard of [false,true])for(const dir of [-1,1])
    for(const hz of [30,60,90,120])for(const rate of [1,.48])
    for(const style of ['push','always','idle','reverse','finish','last']){
      const hp=style==='finish'?4:style==='last'?1:hard?9:7;
      const {s,b,f,p}=battle(width,hard,dir,hp);
      f.cut(()=>true);
      assert.equal(b.phase,'lock');assert.equal(b.hp,Math.max(1,hp-2));assert(p.focusReady);
      assert(!b.countered);assert.equal(p.chargesBroken,1);
      const initial={...b},held=JSON.stringify(initial),dt=1000/hz*rate;
      const ticks=hard?[[340,1170],[1800,2530],[3160,3840]]:[[340,1300],[2030,2880],[3610,4430]];
      let rotated=false;
      for(let i=0;b.phase==='lock'&&i<12*hz;i++){
        const push=ticks.some(([start,end])=>b.ms>=start+100&&b.ms<end+180);
        s.ui.arenaDirection=style==='reverse'?dir:style==='idle'?0:style==='always'||push?-dir:0;
        const before=p.x;f.move(1/hz);assert.equal(p.x,before);
        if(b.ms>1000&&!rotated){
          const old=s.width;s.width=old<500?844:344;s.height=old<500?390:882;
          f.resizeArena(b,p,old,s.width);rotated=true;
        }
        f.step(dt);
        const bounds=f.bounds(b),pose=hartPose(f,b);
        assert(p.x>=bounds.left&&p.x<=bounds.right&&Number.isFinite(pose.x+pose.y+pose.angle));
        if(b.phase==='lock'){
          assert.equal(b.hp,Math.max(1,hp-2)-b.lock.hits);
          assert((p.x-pose.x)*dir>0);
          s.swingSequence++;f.cut(()=>true);
        }
      }
      const expected={push:3,always:hard?1:2,idle:0,reverse:0,finish:2,last:1}[style];
      assert.equal(p.antlerDamage||0,expected,JSON.stringify({width,dir,hard,hz,rate,style,b}));
      assert.equal(audio.filter(a=>a==='anvil-strike').length,expected);
      assert.equal(JSON.stringify(initial),held,'shared Rewind record was changed');
      assert.equal(b.hp,Math.max(1,hp-2)-expected);assert.equal(b.phase,b.hp?'open':'fall');
      assert(!b.lock&&p.focusReady&&p.hp===3);
      if(b.hp){
        b.ms=460;assert(f.trail.spend());assert(!b.pendulum);
        if(expected)assert(f.trail.result().includes('Antler Lock · '+expected+' damage'));
      }
      f.trail.reset(p);assert(!p.antlerDamage);runs++;
    }
  for(const mode of ['tap','legacy','away','air','low','slide','rush','miss','armed','late']){
    const {s,b,f,c,p}=battle(844,false,-1,7);
    if(mode==='tap')s.ui.cutting=false;
    if(mode==='legacy')delete c.antlerLock;
    if(mode==='air')p.grounded=false;
    if(mode==='away')b.facing=b.dir;
    if(mode==='low')s.lowProfile=true;
    if(mode==='slide')p.holdSlide=true;
    if(mode==='rush')s.graveRush=true;
    if(mode==='armed')b.armed=0;
    if(mode==='late')b.hit=true;
    f.cut(()=>mode!=='miss'&&b.armed<0&&!b.hit&&b.facing!==b.dir&&!s.lowProfile);
    assert(!b.lock&&!p.antlerDamage,mode);
    if(mode==='tap'||mode==='legacy'){
      assert.equal(b.phase,'snag');f.step(480);f.step(460);
      assert(f.trail.spend());assert.equal(b.pendulum.power,1);
    }
  }
  console.log('Antler Lock passed',runs,'contests and 10 exclusions.');
})().catch(e=>{console.error(e);process.exitCode=1;});
