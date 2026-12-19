'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))
    vm.runInNewContext(js,{window});
}

(async()=>{
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {CinderKeeper}=await import('../assets/campaign/cinder-hearth.js');
  const {track,marked}=await import('../assets/campaign/frost-bolt.js');
  function setup(hard,width=844,seed=33){
    const p={x:5000,y:300,hp:3,grounded:true,sliding:true,invulMs:0};
    const s={width,height:390,startX:p.x,player:p,terrain:{anchorAt:()=>300},
      forestRoute:forestRoute(seed,p.x,12,'ashlands',3,hard),state:'playing',
      bullets:[],tips:[],coinCount:0,goldCollected:0,get feetY(){return p.y;},
      ui:{setArena(){},runNotice(){}},syncWorldScroll(){},puff(){},trailCounter(){}};
    const c=s.campaign={scene:s,hard,backdraft:true,coalJuggle:true,frostBolt:true};
    const f=new CinderKeeper(c);
    f.prepare=()=>{};
    const road=(i,ms=260)=>{
      p.nextEmber=i;p.x=s.forestRoute.embers[i];
      f.crossing(ms);return f.target();
    };
    return {p,s,c,f,road};
  }
  let routes=0,roads=0,duels=0;
  for(const hard of [false,true]){
    for(let seed=1;seed<=128;seed++){
      const {s,p,f,road}=setup(hard,844,seed),r=s.forestRoute,at=[];
      for(const [i,x] of r.embers.entries()){
        p.ashPhase=null;road(i);
        if(!marked(f,null))continue;
        at.push((x-s.startX)/12);
        const next=Math.min(...[...r.encounters.keys(),...r.gaps.map(g=>g.x),...r.embers,
          ...[975,1975,2975,3975,r.end].map(m=>s.startX+m*12)].filter(v=>v>x));
        assert((next-x)/window.GRIM_CORE.runSpeed((next-s.startX)/12)>3.3);
      }
      assert.deepEqual(at,hard?[52,240,4312]:[52,168,4355]);routes++;
    }
    for(const why of ['standing','air','legacy','rush','unmarked','late']){
      const {s,p,c,f,road}=setup(hard);
      if(why==='standing')p.sliding=false;
      if(why==='air')p.grounded=false;
      if(why==='legacy')c.frostBolt=false;
      if(why==='rush')s.graveRush={};
      const shot=road(why==='unmarked'?3:0,why==='late'?801:250);
      assert.match(shot.id,/^wraith-/);
      p.sliding=true;
      f.strike(shot);assert.equal(p.ashPhase,null);
    }
    {
      const {s,p,c,f}=setup(hard,1600);f.enter();
      const b=c.guardian;b.phase='carry';b.ms=f.duration(b)-520;
      const shot=f.target();assert.match(shot.id,/^ice-keeper-/);
      f.step(100);assert.equal(f.target().id,'keeper-coal-0');
      assert.equal(f.target(shot.id).id,shot.id);
      p.sliding=false;f.strike(f.target(shot.id));
      assert.equal(b.phase,'skate');
      assert.equal(s.goldCollected,0);
    }
    for(const hz of [30,60,120])for(const rate of [1,.45])for(const width of [320,344,844,1600]){
      const dt=1000*rate/hz;
      for(const which of [0,1,2])for(const clears of [0,1,2]){
        const {s,p,f,road}=setup(hard,width);
        const i=[0,hard?2:1,s.forestRoute.embers.length-1][which];
        const shot=road(i,800);assert.match(shot.id,/^ice-wraith-/);
        p.sliding=false;f.crossing(120);
        const target=f.target(shot.id);
        assert.equal(target.id,shot.id);f.strike(target);
        assert.equal(f.target(),null);
        for(let step=0;step<6*hz&&p.ashPhase;step++){
          p.grounded=p.icePass>=clears;p.y=p.grounded?300:270;
          f.crossing(dt);f.strike(shot);
        }
        const expected=Math.min(which?2:1,clears);
        assert.deepEqual([p.ashPhase,p.icePass,p.hp,s.goldCollected,s.coinCount,p.iceGold||0],
          [null,undefined,3,expected,expected,expected]);
        roads++;
      }
      for(const u of [0,.25,.5,.88,1])for(const clears of [0,1,2])for(const hp of [1,2,6]){
        const {s,p,c,f}=setup(hard,width);f.enter();
        const b=c.guardian;
        Object.assign(b,{phase:'carry',ms:250,hp,via:1});
        p.x=f.world(b,u);
        const shot=f.target();
        assert.match(shot.id,/^ice-keeper-/);
        p.sliding=false;f.strike(shot);
        let rotated=false;
        for(let step=0;step<10*hz&&b.phase==='skate';step++){
          if(!rotated&&b.ms>=1150){
            const eta=track(f,b).eta;
            s.width=width===344?844:344;f.resizeArena(b,p,width,s.width);
            assert(Math.abs(track(f,b).eta-eta)<1e-6);rotated=true;
          }
          p.grounded=b.icePass>=clears;p.y=p.grounded?300:270;
          f.step(dt);f.cut(()=>true);f.strike(shot);
          assert.equal(b.hp,hp);
        }
        assert.equal(b.phase,clears?'ricochet':'surface');
        f.step(350);
        const damage=Math.min(hp,[0,1,3][clears]);
        assert.deepEqual([p.hp,b.hp,p.iceDamage||0,s.goldCollected],[3,hp-damage,damage,0]);
        f.step(200);
        assert.equal(b.hp,hp-damage);
        if(!clears)assert.equal(b.phase,'open');
        duels++;
      }
    }
  }
  console.log('Frost Bolt passed',{routes,roads,duels});
})().catch(e=>{console.error(e);process.exitCode=1;});
