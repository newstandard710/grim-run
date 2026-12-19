'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
global.window={GRIM_META:{jumpVelocity:()=>-610}};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
}

(async()=>{
  const {StoneGuardian}=await import('../assets/campaign/stone-pursuit.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  let road=0,boss=0,misses=0;
  for(const hard of [false,true])for(const hz of [30,60,120])
  for(const [width,height] of [[344,882],[680,320],[844,390],[1280,720]]){
    const dt=1000/hz;
    function setup(){
      const route=forestRoute(33,200,12,'foothills',6,hard);
      const p={x:200,y:300,hp:3,grounded:true,invulMs:0};
      const s={player:p,width,height,forestRoute:route,speed:320,elapsed:0,state:'playing',
        terrain:{anchorAt:()=>300},coinCount:0,goldCollected:0,coins:[],tips:[],obstacles:[],
        get lowProfile(){return p.sliding;},puff(){},trailCounter(){},takeDamage(){p.hp--;}};
      const c=s.campaign={scene:s,hard,stoneSling:true},f=c.encounter=new StoneGuardian(c);
      const tick=()=>{
        s.elapsed+=dt/1000;p.x+=s.speed*dt/1000;
        if(c.guardian)f.step(dt);else f.crossing();
      };
      return {p,s,c,f,tick};
    }
    for(const delay of [0,100,222])for(const upper of [false,true]){
      const {p,s,c,f,tick}=setup();
      for(const marker of s.forestRoute.stones){
        if(!marker.paired&&upper!==(marker.index===1))continue;
        p.x=marker.x-s.speed*.9;p.nextStone=marker.index;
        const coin={x:marker.x,kind:'low'};s.coins=[coin];tick();
        f.cut(()=>true);assert.equal(p.stone.phase,'glide','distant stone');
        while(f.pass.remaining()>440)tick();
        p.grounded=false;f.cut(()=>true);p.grounded=true;
        p.sliding=true;f.cut(()=>true);p.sliding=false;
        c.stoneSling=false;f.cut(()=>true);c.stoneSling=true;
        s.graveRush={};f.cut(()=>true);s.graveRush=null;
        f.cut(()=>false);
        assert.equal(p.stone.phase,'glide','require a grounded blade hit on the new route');
        f.cut(()=>true);
        assert(coin.taken,'low pickup is an alternative');
        assert.equal(p.stone.phase,'aim');
        const aim=upper?144:51;
        while(p.stone.phase==='aim'&&f.sling.target()!==aim)tick();
        assert.equal(f.sling.cue().control,'attack');
        for(let i=0;i<delay/dt;i++)tick();
        const {y}=f.sling.frame();
        assert(Math.abs(y(aim)-y(f.sling.height()))<=(upper?17:24));
        const before=s.coinCount;
        f.sling.fire();tick();f.sling.fire();
        assert.equal(s.coinCount,before);
        assert.equal(p.stone.hit,aim);
        // Equivalent to restoring the flat stone snapshot mid-flight.
        p.stone=JSON.parse(JSON.stringify(p.stone));
        while(p.stone)tick();
        assert.equal(s.coinCount,before+(upper?2:1));
        assert.equal(s.goldCollected,s.coinCount);assert.equal(p.hp,3);
        road++;
      }
    }
    for(const high of [false,true])for(const hp of [1,2,8])for(const shot of ['fist','heart','wide','drop']){
      const {p,s,c,f,tick}=setup();
      f.enter();
      const b=c.guardian;
      Object.assign(b,{attack:'sweep',cast:true,phase:'wind',hp,follow:'ridge'});
      b.ms=f.duration(b)-145;
      f.pass.launch({paired:true,high},true);
      f.cut(()=>true);
      assert.equal(b.phase,'sling');
      const damage=shot==='heart'?Math.min(hp,3):shot==='fist'?1:0;
      if(shot!=='drop'){
        const aim=shot==='heart'?144:shot==='fist'?51:96;
        while(p.stone.phase==='aim'&&Math.abs(f.sling.height()-aim)>3)tick();
        assert.equal(p.stone.phase,'aim');
        f.sling.fire();
        while(p.stone.phase==='throw'){
          assert.equal(b.hp,hp);
          tick();
        }
      }else while(p.stone.phase==='aim')tick();
      assert.equal(b.hp,hp-damage);
      assert.equal(p.slingDamage||0,damage);
      assert.equal(s.coinCount,0);
      if(damage){
        assert.equal(b.follow,'');
        while(b.phase==='stagger')tick();
        assert.equal(b.phase,hp===damage?'fall':hp-damage<=2?'fracture':'open');
        boss++;
      }else{
        assert.equal(b.phase,'link');
        while(b.phase==='link')tick();
        assert.equal(b.attack,'ridge');
        assert.equal(b.linked,true);
        misses++;
      }
    }
  }
  console.log('Stone Sling',road,'road hits,',boss,'Guardian hits,',misses,'misses and drops with a linked return passed.');
})().catch(err=>{console.error(err);process.exitCode=1;});
