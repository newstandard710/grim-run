'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
}

(async()=>{
  const {CinderKeeper}=await import('../assets/campaign/cinder-hearth.js');
  const {attackBox,overlaps}=window.GRIM_CORE;
  let combos=0,drops=0,alternates=0;
  for(const hard of [false,true])for(const hz of [30,60,120])for(const rate of [1,.45])
  for(const width of [320,344,680,844,1600])for(const side of [0,2]){
    function setup(){
      const p={x:5000,y:300,hp:3,invulMs:0,grounded:true};
      const s={width,height:width<600?882:390,terrain:{anchorAt:()=>300},feetY:300,player:p,state:'playing',
        tips:[],ui:{setArena(){},runNotice(){},arenaDirection:0},swingSequence:0,puff(){},syncWorldScroll(){},
        takeDamage(n){p.hp-=n;},blockFireHit:()=>false};
      const c={scene:s,hard,backdraft:true,coalJuggle:true},f=new CinderKeeper(c);
      f.prepare=()=>{};f.enter();
      const b=c.guardian;
      Object.assign(b,{source:2-side,destination:side,phase:'carry'});
      b.ms=f.duration(b)*.38;
      const coal=f.coal(b);
      b.facing=side===2?-1:1;
      p.x=coal.x-b.facing*63;
      const hit=box=>overlaps(attackBox(p.x,p.y),box);
      const cut=(hits=hit)=>{s.swingSequence++;f.cut(hits);};
      const until=(test,walk=false)=>{
        for(let i=0;i<6*hz&&!test();i++){
          const dx=f.stance(b)-p.x;
          s.ui.arenaDirection=walk&&Math.abs(dx)>8?Math.sign(dx):0;
          f.move(1/hz);f.step(rate*1000/hz);
        }
        assert.ok(test(),JSON.stringify({b,width,hz,rate,side}));
      };
      const chase=()=>{
        until(()=>b.ms>=f.duration(b)*.78,true);
        assert.equal(f.nearGrate(b),true);
        b.facing=b.destination===2?1:-1;
        f.cut(()=>true); // A stale active frame cannot supply a second bat.
        assert(b.ms>0);
        cut();
      };
      return {p,s,b,c,f,cut,chase,until};
    }
    for(const hp of [1,2,3,hard?8:6]){
      const {f,p,s,b,cut,chase,until}=setup();
      b.hp=hp;
      const old=f.target();
      cut();assert.equal(b.bats,1);
      f.strike(old);assert.equal(b.phase,'juggle');assert.equal(f.target(),null);
      assert.equal(b.hp,hp);
      const first=b.destination;
      chase();assert.equal(b.bats,2);assert.equal(b.destination,2-first);
      chase();assert.equal(b.phase,'spike');assert.equal(b.hp,hp);
      const snap={...b},at=f.fraction(b,f.flight(b).x),w=s.width;
      s.width=w===344?844:344;f.resizeArena(b,p,w,s.width);
      assert(Math.abs(f.fraction(b,f.flight(b).x)-at)<.0001);
      assert.deepEqual(b,snap);
      until(()=>b.phase!=='spike');
      assert.deepEqual([b.phase,p.hp,b.hp,p.juggleDamage],[hp<=3?'fall':'struck',3,Math.max(0,hp-3),Math.min(hp,3)]);
      cut(()=>true);assert.equal(p.juggleDamage,Math.min(hp,3));
      if(hp>3){
        const last=b.destination;
        until(()=>b.phase==='stoke');
        assert.equal(new Set([last,b.source,b.destination]).size,3);
        assert.equal(b.hot,hard?last:-1);
        assert.equal(b.bats,undefined);
      }
      combos++;
    }
    for(const n of [1,2]){
      const {b,p,f,cut,chase,until}=setup();
      cut();if(n===2)chase();
      const hp=b.hp;
      p.x=f.hearth(b,b.destination);
      until(()=>b.phase!=='juggle');
      if(n===1){
        assert.equal(b.phase,'blast');assert.equal(b.hp,hp);
        until(()=>b.phase==='open');
        assert.equal(p.hp,2);assert.equal(p.juggleDamage,undefined);
      }else{
        assert.deepEqual([b.phase,b.hp,p.hp,p.juggleDamage],['struck',hp-1,3,1]);
      }
      drops++;
    }
    for(const why of ['old','early','late','miss','rush','bolt','latch','rise','center']){
      const {b,c,s,f,p,cut,until}=setup();
      if(why==='old')c.coalJuggle=false;
      if(why==='early')b.ms=0;
      if(why==='late')b.ms=f.duration(b)*.9;
      if(why==='rush')s.graveRush={};
      if(why==='bolt')f.strike(f.target());
      if(why==='latch')until(()=>b.phase==='latch');
      if(why==='rise'||why==='center'){
        cut();p.x=why==='rise'?f.stance(b):f.world(b,.5);
        if(why==='center')until(()=>b.ms>=f.duration(b)*.78);
      }
      cut(()=>why!=='miss');
      const expected=why==='bolt'?'surface':why==='latch'?'struck':why==='rise'||why==='center'?'juggle':'carry';
      assert.deepEqual([b.phase,b.hp,b.bats],[expected,b.maxHp-(why==='latch'?2:0),expected==='juggle'?1:undefined],why);
      alternates++;
    }
  }
  console.log('Coal Juggle passed',{combos,drops,alternates});
})().catch(e=>{console.error(e);process.exitCode=1;});
