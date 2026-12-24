'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
}

(async()=>{
  const {FrostCrown}=await import('../assets/campaign/frost-duel.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  let trails=0,volleys=0;
  function setup(route,hard,width){
    const p={x:200,y:310,grounded:true,hp:3};
    const s={forestRoute:route,player:p,width,height:width===344?882:390,elapsed:0,
      terrain:{anchorAt:()=>310},bullets:[],tips:[],state:'playing',coinCount:3,goldCollected:5,
      puff(){},trailCounter(){},gunCooldownMs:0};
    const c=s.campaign={scene:s,hard,frostwheel:true,snowball:true},f=c.encounter=new FrostCrown(c);
    f.prepare=()=>{};
    return {s,c,p,f};
  }
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'tundra',5,hard);
    const marks=route.wisps.map(x=>(x-200)/12);
    const width=seed%2?344:844;
    for(const [i,m] of marks.entries()){
      const track=[45,1330,2875].indexOf(m);
      for(const mode of ['shoot','fit','over','miss','last']){
        const {s,c,p,f}=setup(route,hard,width);
        p.nextWisp=i+1;p.wispMs=801;f.cast();assert(!p.snowball);
        p.wispMs=800;
        if(track<0){f.cast();assert(!p.snowball);break;}
        for(const flag of ['graveRush','lowProfile']){
          s[flag]=true;f.cast();assert(!p.snowball);s[flag]=false;
        }
        c.snowball=false;f.cast();assert(!p.snowball);c.snowball=true;
        p.grounded=false;f.cast();assert(!p.snowball);p.grounded=true;
        s.bullets=[{campaignTarget:f.target().id}];f.cast();assert(!p.snowball);s.bullets=[];
        f.cast();assert.equal(p.snowball.track,track);assert.equal(f.target(),null);
        const start=p.snowball,initial=start.size;
        if(mode==='shoot')assert(f.snow.launch());
        else{
          if(track===1){
            f.crossing(919);assert.equal(p.snowball.index,0);
            f.crossing(2);assert.equal(p.snowball.size,3);assert.equal(p.snowball.index,1);
          }
          if(mode==='last')f.crossing(f.snow.remaining()-.01);
          if(mode!=='miss'){
            f.cast();if(track===2)f.cast();
            if(mode==='over')f.cast();
          }
          f.crossing(f.snow.remaining());
        }
        if(mode!=='miss'){
          assert(p.snowball.flying);assert(!f.snow.launch());
          const shot=p.snowball;
          f.cast();f.crossing(309);assert.equal(s.coinCount,3);
          assert.equal(shot.ms,0);
          f.crossing(1);
        }
        const n=mode==='miss'?0:mode==='shoot'?initial:track===0||track===1&&mode==='over'?3:4;
        assert.deepEqual([p.snowball,s.coinCount,s.goldCollected,p.snowGold||0],[undefined,3+n,5+n,n]);
        assert.equal(start.ms,0);assert.equal(start.size,initial);
        trails++;
      }
    }
    const {s,c,p,f}=setup(route,hard,width);
    f.enter();
    const b=c.guardian;
    b.phase='flight';b.ms=f.duration(b)*.48+.01;
    f.cast();assert(!p.snowball);
    b.ms-=.01;b.hit=true;f.cast();assert(!p.snowball);b.hit=false;
    b.cycle=seed%3;b.paired=seed%2===0;b.follow=seed%4===0;
    b.hp=seed%7+1;
    const base={...b};
    for(const mode of ['fit','miss','cash']){
      Object.assign(b,base);delete b.snowSpent;
      delete p.snowDamage;f.cast();
      const a=p.snowball;
      assert.equal(b.phase,'snowball');assert.equal(f.target(),null);
      assert.equal(a.track,[3,1,2][(b.cycle+Number(b.follow))%3]);
      f.strike({id:'stale'});assert.equal(b.hp,base.hp);
      if(mode==='miss'){
        const delay=a.track===1?1980:f.snow.remaining();
        f.step(delay+7);
        assert.equal(b.phase,'gather');assert.equal(b.ms,7);
        f.step(f.duration(b)-7);assert.equal(b.phase,'flight');
        f.cast();assert(!p.snowball);assert.equal(b.hp,base.hp);
      }else{
        if(mode==='cash')f.snow.launch();
        else{
          if(a.track===1)f.step(940);
          f.cast();if(a.track===2)f.cast();
          f.step(f.snow.remaining());
        }
        f.step(178);
        const restore=JSON.stringify({b,p});
        const damage=Math.min(base.hp,mode==='cash'?a.size:4);
        for(const hz of [30,60,90,120]){
          const saved=JSON.parse(restore);
          c.guardian=saved.b;s.player=saved.p;
          for(let j=0;j<hz&&s.player.snowball;j++)f.step(1000/hz);
          assert.equal(s.player.snowball,undefined);
          assert.deepEqual([s.player.snowDamage,c.guardian.hp,s.goldCollected],[damage,base.hp-damage,5]);
          assert.equal(c.guardian.phase,base.hp===damage?'fall':base.paired&&!base.follow?'gather':'struck');
          if(c.guardian.phase==='gather')assert(!c.guardian.snowSpent);
        }
        c.guardian=b;s.player=p;delete p.snowball;
      }
      volleys++;
    }
  }
  // Simulate two fractional frames landing within a rounding error of the
  // first arch. The next frame must advance the shot, never stall at the gate.
  {
    const {c,p,f}=setup(forestRoute(33,200,12,'tundra',5,false),false,844);
    f.enter();Object.assign(c.guardian,{phase:'flight',ms:140});f.cast();
    f.step(1369.9);f.cast();f.step(.0999999999999);
    assert(p.snowball.flying);f.step(311);
    assert.equal(c.guardian.phase,'struck');assert.equal(c.guardian.hp,3);
  }
  console.log('Snowball:',trails,'trail decisions and',volleys,'volleys across 256 routes passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
