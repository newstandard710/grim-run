'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});

(async()=>{
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {CinderKeeper}=await import('../assets/campaign/cinder-hearth.js');
  const {drawLine,lineTargets}=await import('../assets/campaign/fireline.js');
  const {jumpVelocity,gravity,maxSpeed}=window.GRIM_CONFIG;
  const g=new Proxy({},{get:(_,name)=>(...args)=>{
    assert(args.every(Number.isFinite),name+' '+args);return g;
  }});
  function setup(hard,seed,index,reverse=false){
    const route=forestRoute(seed,0,12,'ashlands',3,hard);
    const i=index<0?route.embers.length:index;
    const p={x:route.embers[i-1]??54000,y:300,hp:3,grounded:true,nextEmber:i-1};
    const s={width:344,height:882,player:p,terrain:{anchorAt:()=>300},startX:0,forestRoute:route,
      state:'playing',gunCooldownMs:0,bullets:[],tips:[],coinCount:1,goldCollected:5,
      get feetY(){return p.y;},cameraX:p.x-110,ui:{cutting:false,setArena(){},runNotice(){}},
      syncWorldScroll(){},puff(){},trailCounter(){}};
    const c=s.campaign={scene:s,hard,backdraft:true,coalJuggle:true,frostBolt:true,furnacePin:true,
      wildfire:true,bankShot:true,ashBurrow:true,cinderSkip:true,skyfire:true,ravenGuard:true,fireline:true};
    const f=c.encounter=new CinderKeeper(c);
    if(i)f.crossing(800);
    else{
      f.prepare=()=>{};f.enter();f.step(2380+f.duration({phase:'carry',via:-1})+100);
      const b=c.guardian;
      assert.equal(b.phase,'latch');
      if(reverse){b.cycle=1;p.x=f.world(b,.9);}
    }
    p.grounded=false;p.y-=28;
    return {s,p,c,f,b:c.guardian,step:dt=>i?f.crossing(dt):f.step(dt),route};
  }

  let attempts=0,routes=0;
  for(const hard of [false,true]){
    const marks=[1,hard?3:2,-1];
    {
      const {p,f,b}=setup(hard,33,0);
      p.grounded=true;p.attackCooldownMs=0;
      p.x=f.hearth(b,b.destination);
      assert.equal(f.wildfireCue().control,'jump');
      p.x-=58;
      assert.equal(f.wildfireCue().control,'slide');
      p.sliding=true;
      assert.equal(f.wildfireCue().text,'Cut · Wildfire');
      p.sliding=false;p.grounded=false;
      assert.equal(f.wildfireCue().text,'Cut · Fireline');
      b.hot=1;p.x=f.hearth(b,1);p.grounded=true;
      assert.equal(f.wildfireCue(),undefined);
    }
    for(let seed=1;seed<=128;seed++)for(const i of marks){
      const {p,route,f}=setup(hard,seed,i);
      f.line.cast();assert(p.fireline);
      const stop=Math.min(...[...route.encounters.keys(),...route.gaps.map(g=>g.x),...route.embers,
        ...[975,1975,2975,3975,route.end].map(m=>m*12)].filter(v=>v>p.x));
      // Last possible catch, two full fuses with misses, late jump and landing.
      assert((stop-p.x)/maxSpeed>.8+.12*7.2+1.35);
      routes++;
    }
    for(const why of ['old','slide','rush','ground','platform','bolt','late','plain','hot','retry']){
      const {s,p,c,f,b,step}=setup(hard,33,why==='hot'||why==='retry'?0:why==='plain'?4:1);
      if(why==='old')c.fireline=false;
      if(why==='slide')p.airTuck=true;
      if(why==='rush')s.graveRush={};
      if(why==='ground')p.grounded=true;
      if(why==='platform')p.onSoulPlatform='soul';
      if(why==='bolt')s.bullets.push({kind:'ember',campaignTarget:'sky-wraith-1'});
      if(why==='late')step(1);
      if(why==='hot'){b.hot=1;p.x=f.hearth(b,1);}
      if(why==='retry')b.lineTried=true;
      f.line.cast();assert(!p.fireline,why);
    }
    // A single aligned heart never burns its partner. Crossing the whole
    // pair in less than 90 ms also leaves it available for another jump.
    {
      const {s,p,f,step}=setup(hard,33,marks[1]);
      f.line.cast();p.y=300;step(1020);
      p.y=192;step(89);assert.equal(p.fireline.contact,89);
      p.y=300;step(1);assert.equal(p.fireline.contact,0);
      p.y=192;s.ui.cutting=true;step(460);
      assert.equal(lineTargets(s,p.fireline).hearts.filter(h=>h.lit).length,0);
      p.y=192;s.ui.cutting=false;step(340);assert.equal(p.lineGold,2);
      step(450);assert.equal(p.lineGold,2);
    }
    for(const index of [...marks,0])for(const hz of [30,60,90,120])for(const lag of [70,170,290])
    for(const reverse of [false,true])for(const mode of ['win','miss','first','second','finish']){
      const {p,s,f,b,step}=setup(hard,33,index,reverse);
      if(mode==='finish'&&b)b.hp=1;
      const hp=b?.hp,dt=1000/hz;
      f.line.cast();
      let hits=0,wave=-1;
      for(let t=0;p.fireline&&t<8*hz;t++){
        const a=p.fireline,form=a.waves[a.wave];
        if(a.wave!==wave){
          drawLine(g,f);wave=a.wave;
          s.width=882;s.height=344;s.cameraX=p.x-300;drawLine(g,f);
        }
        const want=mode==='win'||mode==='finish'||mode===(wave?'second':'first');
        const rise=form==='near'||form==='both'||form==='pivot';
        const high=form==='far'||form==='one'||form==='both'||form==='pivot'&&reverse;
        s.ui.cutting=want&&high&&a.ms>=lag;
        const jump=(a.ms-(wave?275:850)-lag)/1000;
        const h=want&&rise&&jump>0?Math.max(0,-jumpVelocity*jump-gravity*jump*jump/2):0;
        p.y=300-h;p.grounded=h===0;
        const prev={...a};
        step(dt);
        assert.deepEqual(a,prev,'Rewind must not mutate the previous line');
        if(a.at==null&&p.fireline?.at!=null){
          assert.equal(p.fireline.won,want,[index,hz,lag,form,reverse,mode]);
          if(want)hits+=Math.min(hp?hp-hits:2,form==='one'?1:2);
          drawLine(g,f);
        }
      }
      assert(!p.fireline);assert.equal(p.hp,3);
      if(b){
        assert.deepEqual([b.hp,p.lineDamage||0,s.coinCount,s.goldCollected],[hp-hits,hits,1,5]);
        assert.equal(b.phase,b.hp===0?'fall':hits?'struck':'stoke');
        if(!hits){step(f.duration(b));assert.equal(b.phase,'carry');}
      }else{
        assert.equal(p.ashPhase,null);
        assert.deepEqual([p.lineGold||0,s.coinCount,s.goldCollected],[hits,1+hits,5+hits]);
      }
      attempts++;
    }
  }
  console.log('Fireline passed',routes,'marked approaches and',attempts,'flights and furnace counters.');
})().catch(e=>{console.error(e);process.exitCode=1;});
