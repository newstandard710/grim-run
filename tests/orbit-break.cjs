'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {StoneGuardian}=await import('../assets/campaign/stone-pursuit.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const fs=require('node:fs'),vm=require('node:vm');
  const html=fs.readFileSync(__dirname+'/../index.html','utf8');
  global.window={};
  for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
    if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
  }
  let clears=0,spikes=0,expired=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'foothills',6,hard);
    const dt=1000/[30,60,90,120][seed%4];
    const width=[320,390,844,1280][seed%4];
    for(const index of [0,4,9,-1])for(const mode of ['left','right','spikes','timeout','last']){
      const boss=index<0,marker=boss?{paired:true,high:seed%2===0}:route.stones[index];
      const hp=boss&&mode==='last'?1+seed%6:8;
      if(!boss)assert.equal((marker.x-200)/12,({0:112,4:1175,9:2860})[index]);
      const p={x:marker.x||200,y:200,hp:3,grounded:false};
      const s={player:p,seed,width,height:390,forestRoute:route,elapsed:0,speed:320,state:'playing',
        tips:[],coins:[{x:marker.x,kind:'low'}],swingSequence:0,coinCount:5,goldCollected:7,
        terrain:{anchorAt:()=>300},puff(){},trailCounter(){}};
      const c=s.campaign={scene:s,hard,orbitBreak:true},f=c.encounter=new StoneGuardian(c);
      if(boss){
        f.enter();
        Object.assign(c.guardian,{phase:'strike',attack:'sweep',follow:'ridge',cast:true,hp});
      }
      const b=c.guardian;
      f.pass.launch(marker,boss);
      const a=p.stone;
      function cut(){
        s.swingSequence++;
        f.orbit.swing();const dir=a.dir;
        f.orbit.swing();assert.equal(a.dir,dir,'one change per press');
      }
      function tick(){
        s.elapsed+=dt/1000;p.x+=s.speed*dt/1000;
        if(boss)f.step(dt);else f.crossing();
      }
      cut();assert.equal(a.phase,'glide');
      a.phase='bounce';f.pass.award(false);
      if(!boss)assert(s.coins[0].taken);
      for(const [field,value] of [['diving',true],['age',481]]){
        a[field]=value;cut();assert.equal(a.phase,'bounce');a[field]=0;
      }
      p.grounded=true;cut();p.grounded=false;
      s.graveRush={};cut();s.graveRush=null;
      assert.equal(a.phase,'bounce');
      a.age=480;cut();
      if(hp===1){
        assert.equal(b.hp,0);assert.equal(a.phase,'bounce');continue;
      }
      const n=boss?Math.min(hp-1,hard?4:3):({0:1,4:2,9:3})[index];
      assert.equal(a.count,n);assert.equal(a.phase,'orbit');
      assert.equal(a.dir,1);
      // Try both orders, a collision after scoring, and reversing on the
      // empty lower arc until the clock expires without touching either pin.
      let last=0,first=true;
      for(let i=0;i<750&&p.stone;i++){
        tick();
        if(!p.stone||mode==='spikes')continue;
        const available=a.age-last>=405;
        if(mode==='timeout'){
          if(available&&a.turn*a.dir>.104){cut();last=a.age;}
          continue;
        }
        if(first&&mode==='right'&&available||available&&f.orbit.cue().control==='attack'&&
          Math.abs(a.turn)>=(mode==='last'?.25:.17)){
          cut();first=false;last=a.age;
        }
      }
      assert(!p.stone);
      let paid=n;
      if(mode==='timeout'){assert.equal(a.age,a.limit);paid=0;expired++;}
      else if(mode==='spikes'){assert(a.turn>=.435);paid=n>1?1:0;spikes++;}
      else clears++;
      assert.equal(a.broken,paid,JSON.stringify({index,mode,seed,a}));
      assert.equal(p.hp,3);
      if(boss){
        assert.deepEqual([b.hp,b.phase,b.follow,p.orbitDamage||0,s.coinCount],[hp-1-paid,'stagger','',paid,5]);
        while(b.phase==='stagger')tick();
        assert.equal(b.phase,b.hp===0?'fall':b.hp<=2?'fracture':'open');
      }else{
        assert.deepEqual([p.orbitGold||0,s.coinCount,s.goldCollected,p.skips],[paid,6+paid,8+paid,1]);
        const gap=route.gaps.find(g=>g.x>marker.x);
        assert(!gap||gap.x-p.x>s.speed*.58,'leave room for the next takeoff');
      }
    }
  }
  console.log('Orbit Break passed',{clears,spikes,expired});
})().catch(error=>{console.error(error);process.exitCode=1;});
