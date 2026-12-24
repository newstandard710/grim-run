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
  let landed=0,missed=0,finishes=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'tundra',5,hard);
    const dt=1000/[30,60,90,120][seed%4];
    function setup(){
      const p={x:200,y:310,grounded:true,hp:3};
      const s={player:p,forestRoute:route,width:844,height:390,elapsed:0,
        ui:{cutting:true},terrain:{anchorAt:()=>310},bullets:[],tips:[],
        coinCount:4,goldCollected:8,puff(){},trailCounter(){}};
      const c=s.campaign={scene:s,hard,frostFlip:true};
      const f=c.encounter=new FrostCrown(c);
      f.prepare=()=>{};
      return {p,s,c,f};
    }
    function run({p,s,c,f},choice,max){
      const b=c.guardian,flip=f.flip,hp=b?.hp;
      c.frostFlip=false;assert.equal(flip.begin(),false);c.frostFlip=true;
      for(const key of ['attackCooldownMs','onSoulPlatform']){
        p[key]=1;assert.equal(flip.begin(),false);p[key]=0;
      }
      p.grounded=false;assert.equal(flip.begin(),false);p.grounded=true;
      s.graveRush={};assert.equal(flip.begin(),false);s.graveRush=null;
      assert(flip.begin());assert.equal(p.flip.max,max);assert(!flip.begin());
      const saved=p.flip;
      let released=false;
      for(let i=0;i<500;i++){
        flip.ride(dt);
        if(b)f.step(dt);else f.crossing(dt);
        if(!released&&choice!=null&&p.flip.turn>=choice){
          s.ui.cutting=false;flip.release();released=true;
        }
        if(p.y>=310)break;
      }
      assert(p.y>=310);assert.equal(p.flip.age,flip.duration);
      assert.equal(saved.age,0);assert.equal(saved.turn,0);
      assert.equal(p.flip.base,saved.base);
      const n=choice==null?0:Math.round(choice);
      assert.equal(p.flip.lock||0,n);assert.equal(s.goldCollected,8);
      if(b){assert.equal(b.hp,hp-1);assert.equal(b.phase,'flip');}
      flip.land();
      assert(!p.flip);assert.equal(p.hp,3);
      if(b){
        const bonus=Math.min(hp-1,n);
        assert.equal(b.hp,hp-1-bonus);
        assert.equal(p.flipDamage,bonus);
        assert.equal(b.phase,!b.hp?'fall':b.paired?'gather':n?'struck':'recover');
        if(!b.hp)finishes++;
      }else{
        assert.equal(p.twinFinishes||0,n?1:0);
        assert.equal(p.flipGold||0,n);
      }
      const gain=b||!n?0:n+saved.base;
      assert.deepEqual([s.coinCount,s.goldCollected],[4+gain,8+gain]);
      n?landed++:missed++;
    }
    for(const marker of route.twins){
      const {index,x}=marker,max=({0:1,4:2,7:3})[index];
      for(const choice of [.4,null,...Array.from({length:max||0},(_,i)=>i+.95)]){
        const game=setup(),{p,f}=game;
        p.x=x+47*12;
        const a=p.twins={index,phase:'dive',shotHigh:seed%2===0,bonusHigh:marker.bonusHigh};
        assert(!f.flip.begin());
        a.phase='return';
        if(!max){assert(!f.flip.begin());break;}
        assert.equal((x-200)/12,[0,hard?126:108,1756,3101][max]);
        for(const key of ['queued','inFlight']){
          a[key]='bolt';assert(!f.flip.begin());delete a[key];
        }
        p.x=x+111*12;assert(!f.flip.begin());p.x=x+47*12;
        run(game,choice,max);
      }
    }
    for(const hp of [1,2,4,7])for(const choice of [.4,null,.95,1.95,2.95]){
      const game=setup(),{c,f}=game;
      f.enter();
      const b=Object.assign(c.guardian,{phase:'return',ms:seed*3,hp,paired:seed%2===0,fractured:hp<=4});
      if(hp===1){assert(!f.flip.begin());continue;}
      const max=hard||b.fractured?3:2;
      if(choice>max)continue;
      run(game,choice,max);
    }
  }
  console.log('Frost Flip across 256 routes',{landed,missed,finishes});
})().catch(error=>{console.error(error);process.exitCode=1;});
