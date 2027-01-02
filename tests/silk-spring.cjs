'use strict';
const assert=require('node:assert/strict');
global.window={GRIM_CONFIG:{pxPerMeter:12}};

(async()=>{
  const {Broodmother}=await import('../assets/campaign/brood-ambush.js');
  const {ambushPose}=await import('../assets/campaign/brood-ambush-art.js');
  function setup(hard=false,arena=false,hp,molted=false){
    const p={x:1000,y:310,hp:3,grounded:true,nextSpider:1,slidUnderSpider:true};
    const s={width:640,height:320,elapsed:0,player:p,state:'playing',tips:[],bullets:[],
      terrain:{anchorAt:()=>310},textures:{exists:()=>true},forestRoute:{spiders:[900,1800,3000]},
      ui:{setArena(){},runNotice(){},arenaDirection:0},coinCount:4,goldCollected:7,
      puff(){},syncWorldScroll(){},trailCounter(){},refreshTrailFeedback(){}};
    const c=s.campaign={scene:s,hard,silkSpring:true,active:true};
    const f=c.encounter=new Broodmother(c);
    if(arena){
      f.enter();
      Object.assign(c.guardian,{phase:'pinned',ms:450,landing:.48,severed:true,molted,hp});
    }
    return {s,p,c,f,b:c.guardian,w:f.spring};
  }

  const {s,p,c,w}=setup();
  assert(w.offered());
  for(const [o,field,v] of [[s,'graveRush',{}],[s,'gunCooldownMs',1],[p,'attackMs',2],
      [p,'grounded',false],[p,'slidUnderSpider',false],[p,'spiderHit',true],[p,'nextSpider',4],
      [p,'x',935],[p,'x',1117],[s,'bullets',[{campaignTarget:'silk-1'}]],[c,'silkSpring',false],
      ...['flock','silkWrap','sling','slice','wings','silkPair','recall'].map(k=>[p,k,{}])]){
    const old=o[field];o[field]=v;assert(!w.begin(),field);o[field]=old;
  }
  for(const [k,value] of [['drawn',true],['mountAt',0],['severed',false],['phase','coil'],['cuts',1]]){
    const {w,b}=setup(false,true,6);
    assert(w.offered());b[k]=value;assert(!w.begin(),k);
  }

  let sequences=0;
  function run(fps,rate,hard,row,mode,hp,molted=false){
    const arena=row===0;
    const {s,p,b,w,f}=setup(hard,arena,hp,molted);
    if(row){p.nextSpider=row;p.x=s.forestRoute.spiders[row-1]+96;}
    const start=p.x,delta=1000/fps;
    assert(w.begin());assert(!w.begin());
    const line=p.silkSpring.line;
    const expected=arena?((molted?'101':'121')+(hard?'2':'')).slice(0,hp):['1','12','121'][row-1];
    assert.equal(line,expected);
    let timer=0,dives=0;
    const initial=p.silkSpring;
    for(;p.silkSpring&&timer<9700;timer+=delta*rate){
      const a=p.silkSpring,goal=Number(line[a.index]),previous=Number(line[a.index-1]||0);
      if(a.phase==='dip'&&a.ms>=(mode==='late'?520:180)&&!a.pumped&&mode!=='idle'&&
        (goal>previous||mode==='overshoot'||mode==='plunge')){
        w.jump();assert(p.silkSpring.pumped);assert(!a.pumped);
        const primed=p.silkSpring;w.jump();assert.equal(p.silkSpring,primed);
      }
      if(mode==='plunge'&&w.cue()[1]==='attack'){
        w.cut();dives++;assert(p.airTuck);
        const dive=p.silkSpring;w.cut();w.jump();assert.equal(p.silkSpring,dive);
      }
      s.elapsed+=delta/1000;
      w.ride(delta*rate);
      if(b){
        if(b.phase==='silkSpring'){
          f.move(delta/1000,rate);f.step(delta*rate);
          const pose=ambushPose(f,b,b.ms/f.duration(b));
          assert(Number.isFinite(pose.x)&&Number.isFinite(pose.bottom));
        }
        assert(b.hp>=0&&b.hp<=hp);assert.equal(b.hp+(p.springDamage||0),hp);
      }
      if(p.silkSpring)assert(p.y<308.5&&p.y>=172&&Number.isFinite(p.velocityY));
      assert.equal(p.x,start);
    }
    assert(!p.silkSpring);assert(p.y>310);assert.equal(initial.ms,0);
    assert.equal(initial.hits,0);assert.equal(p.hp,3);
    const n=mode==='idle'?0:mode==='overshoot'?2:line.length;
    assert.equal(p.springGold||0,arena?0:n);
    assert.equal(s.coinCount,4+(arena?0:n));assert.equal(s.goldCollected,7+(arena?0:n));
    if(mode==='plunge')assert.equal(dives,1);
    if(b){
      assert.equal(b.hp,hp-n);
      assert.equal(b.phase,!b.hp?'fall':!molted&&b.hp<=b.maxHp/2?'molt':'climb');
    }
    sequences++;
  }
  for(const fps of [30,60,90,120])for(const rate of [1,.45])for(const hard of [false,true]){
    for(const row of [1,2,3])for(const mode of ['idle','clean','late'])run(fps,rate,hard,row,mode);
    for(const mode of ['overshoot','plunge'])run(fps,rate,hard,3,mode);
    for(let hp=1;hp<=(hard?8:6);hp++)for(const molted of [false,true])
      run(fps,rate,hard,0,'clean',hp,molted);
    run(fps,rate,hard,0,'idle',hard?8:6);
  }
  console.log('Silk Spring passed',sequences,'sequences across 30, 60, 90 and 120 Hz.');
})().catch(e=>{console.error(e);process.exitCode=1;});
