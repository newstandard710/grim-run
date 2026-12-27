'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');

(async()=>{
  const {StoneGuardian}=await import('../assets/campaign/stone-pursuit.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const html=fs.readFileSync(__dirname+'/../index.html','utf8');
  global.window={localStorage:{getItem(){return null;}},document:{getElementById:()=>null}};
  window.window=window;vm.createContext(window);
  for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
    if(script.includes('window.GRIM_CONFIG =')||script.includes('scope.GRIM_CORE =')||script.includes('scope.GRIM_META='))
      vm.runInContext(script,window);
  }
  let success=0,partial=0,skipped=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,240,12,'foothills',6,hard);
    const dt=1000/[30,60,90,120][seed%4];
    for(const index of [1,2,9,-1])for(const mode of ['hold','vent','late','timeout','rush','tap','ordinary','legacy']){
      const boss=index===-1,hp=1+seed%10,marker=boss?{high:hard,paired:true}:route.stones[index];
      const n=boss?Math.min(hp,hard?4:3):({1:1,2:2,9:3})[index];
      if(!boss)assert.equal((marker.x-240)/12,({1:315,2:615,9:2860})[index]);
      const p={x:marker.x||240,y:300,hp:3,grounded:true,holdSlide:true,sliding:true};
      const s={player:p,ui:{cutting:false},seed,width:344,height:882,state:'playing',elapsed:1,speed:320,
        forestRoute:route,runLoadout:{levels:{deathsLeap:0}},terrain:{anchorAt:()=>300},puff(){},trailCounter(){},coins:[],tips:[],
        coinCount:2,goldCollected:5,swingSequence:3,lowProfile:true,clearingOverhead:true};
      const c=s.campaign={scene:s,hard,lodestone:mode!=='legacy'},f=c.encounter=new StoneGuardian(c);
      if(boss){
        f.enter();
        Object.assign(c.guardian,{hp,attack:'sweep',cast:true,phase:'strike',ms:282,follow:'ridge'});
      }
      const b=c.guardian;
      f.pass.launch(marker,boss);
      const a=p.stone;
      if(mode==='legacy')assert(!f.lode.ready());
      else{
        assert(f.lode.ready());
        for(const [name,value] of [['grounded',false],['sliding',false],['attackCooldownMs',10]]){
          const old=p[name];p[name]=value;assert(!f.lode.ready());p[name]=old;
        }
        s.graveRush={};assert(!f.lode.ready());s.graveRush=null;
      }
      a.armed=f.lode.ready()&&mode!=='ordinary';
      s.ui.cutting=mode!=='tap';
      let releaseAt;
      for(let i=0;i<800&&p.stone;i++){
        if(a.phase==='lode'){
          p.sliding=false;p.holdSlide=false;
          if(mode==='timeout')s.ui.cutting=false;
          if(mode==='rush')s.graveRush={};
          if(mode==='vent'||mode==='late'){
            const cue=f.lode.cue();
            if(cue.text.includes('Release Cut')){
              releaseAt??=a.age+(mode==='late'?305:0);
              if(a.age>=releaseAt){s.ui.cutting=false;releaseAt=null;}
            }else if(!s.ui.cutting&&cue.control==='attack')s.ui.cutting=true;
          }
        }
        s.elapsed+=dt/1000;
        p.x+=s.speed*dt/1000;
        if(boss)f.step(dt);else f.crossing();
        assert(p.hp===3&&(!boss||b.hp>=0));
        if(a.phase==='lode'){
          assert(a.spike>=0&&a.spike<=960);
          assert(a.paid<=a.caught&&a.caught-a.paid<=1);
          if(boss&&a.sent!=null&&a.age-a.sent<219.99)assert(a.paid<a.caught,'damage waits for the flying shard');
        }
      }
      assert(!p.stone);
      const skip=['ordinary','legacy','tap'].includes(mode);
      const paid=skip||mode==='timeout'||mode==='rush'?0:mode==='hold'?1:n;
      assert.equal(p.lodeGold||0,boss?0:paid);
      assert.equal(p.lodeDamage||0,boss?paid:0);
      assert.equal(s.coinCount,boss?2:2+paid);
      assert.equal(s.goldCollected,boss?5:5+paid);
      if(boss){
        assert.equal(b.hp,hp-paid);
        assert.equal(b.follow,paid?'':'ridge');
        assert.equal(b.phase,skip?'strike':paid?'stagger':'link');
      }else{
        const next=[...route.gaps,...Array.from(route.encounters.keys(),x=>({x}))]
          .filter(o=>o.x>marker.x).sort((u,v)=>u.x-v.x)[0];
        assert(next.x-p.x>s.speed*.55,'Keep time for the next obstacle');
      }
      if(skip)skipped++;else if(paid===n)success++;else partial++;
    }
  }
  console.log({routes:256,success,partial,skipped});
})().catch(e=>{console.error(e);process.exitCode=1;});
