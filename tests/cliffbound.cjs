'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {StoneGuardian}=await import('../assets/campaign/stone-pursuit.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const fs=require('node:fs'),vm=require('node:vm');
  const html=fs.readFileSync(__dirname+'/../index.html','utf8');
  global.window={localStorage:{getItem(){return null;}},document:{getElementById:()=>null}};
  window.window=window;vm.createContext(window);
  for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
    if(script.includes('window.GRIM_CONFIG =')||script.includes('scope.GRIM_CORE =')||script.includes('scope.GRIM_META='))
      vm.runInContext(script,window);
  }
  const cases={clean:0,missed:0,skipped:0};
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,240,12,'foothills',6,hard);
    const dt=1000/[30,60,90,120][seed%4];
    for(const [index,m,count] of [[0,112,1],[5,1510,2],[10,3220,3],[-1,null,hard?4:3]]){
      const boss=index===-1;
      const marker=boss?{high:hard&&seed%3!==0,paired:true}:route.stones[index];
      if(!boss)assert.equal((marker.x-240)/12,m);
      for(const mode of ['first','late','high','low','slip','partial','dive','expired']){
        const p={x:marker.x||240,y:186,hp:3,grounded:false};
        const s={player:p,forestRoute:route,elapsed:2,terrain:{anchorAt:()=>300},
          state:'playing',coins:[],tips:[],coinCount:2,goldCollected:5,puff(){},trailCounter(){}};
        const c=s.campaign={scene:s,hard,cliffbound:true},f=c.encounter=new StoneGuardian(c);
        if(boss){
          f.enter();
          Object.assign(c.guardian,{hp:2+seed%(hard?9:7),attack:'sweep',cast:true,phase:'strike',follow:'ridge'});
        }
        const b=c.guardian;
        f.pass.launch(marker,boss);
        const a=p.stone;
        assert(!f.cliff.jump(),'A Jump before rim contact stays ordinary');
        Object.assign(a,{phase:'bounce',start:s.elapsed,age:0});
        f.pass.award(false);
        const hp=b?.hp,n=boss?Math.min(hp,count):count,base=p.x;
        if(!boss){
          a.index=3;assert(!f.cliff.jump(),'Only marked rebounds');a.index=index;
          const next=[...route.gaps,...Array.from(route.encounters.keys(),x=>({x}))]
            .filter(o=>o.x>marker.x).sort((u,v)=>u.x-v.x)[0];
          assert(next.x-marker.x>320*.5+132+320*.6,'Entire flight and landing have clearance');
        }
        for(const key of ['holdSlide','airJumpUsed','hovering','grounded','attackMs']){
          p[key]=true;assert(!f.cliff.jump());p[key]=false;
        }
        s.graveRush={};assert(!f.cliff.jump());s.graveRush=null;
        if(mode==='expired'||mode==='dive'){
          if(mode==='expired')a.age=481;
          else a.diving=true;
          assert(!f.cliff.jump());
          assert.equal(a.phase,'bounce');cases.skipped++;continue;
        }
        a.age=mode==='late'?480:seed%400;
        assert(f.cliff.jump());
        assert.equal(a.count,n);
        const tick=()=>{
          s.elapsed+=dt/1000;
          if(boss)f.step(dt);else f.crossing();
          assert(p.x>=base&&p.x<=base+132&&p.y<300);
        };
        const wait=until=>{
          for(let k=0;k<300;k++){if(until())return;tick();}
          throw Error('Missing cue '+JSON.stringify([index,mode,a]));
        };
        for(let i=0;i<n;i++){
          wait(()=>a.mode==='grip');
          if(mode==='slip')break;
          if(mode==='low')wait(()=>a.age>=1750);
          else if(mode!=='high'&&!(mode==='partial'&&i===n-1)){
            wait(()=>f.cliff.cue().control==='jump');
            if(mode==='late')for(let j=0;j<245/dt;j++)tick();
          }
          assert(f.cliff.jump());tick();
          const pressed=a.launch;
          f.cliff.jump();assert.equal(a.launch,pressed,'Repeated taps cannot steer a kick in flight');
          wait(()=>a.age>=275);
          assert.equal(a.paid,i,'No payout at takeoff');
          if(mode==='low'||mode==='high'||mode==='partial'&&i===n-1)break;
          wait(()=>a.hit===true);
          assert.equal(a.paid,boss?i:i+1);
          if(boss)assert.equal(b.hp,hp-i,'Wait for shard contact');
        }
        wait(()=>!p.stone);
        const paid=mode==='first'||mode==='late'?n:mode==='partial'?n-1:0;
        cases[paid===n?'clean':'missed']++;
        assert.equal(a.paid,paid);
        assert.deepEqual([p.hp,p.x,p.cliffGold||0,p.cliffDamage||0],[3,base,boss?0:paid,boss?paid:0]);
        assert.equal(s.coinCount,boss?2:3+paid);
        assert.equal(s.goldCollected,boss?5:6+paid);
        if(boss)assert.deepEqual([b.hp,b.phase,b.follow],[hp-paid,'stagger','']);
      }
    }
  }
  console.log('Cliffbound passed', {routes:256,...cases});
})().catch(e=>{console.error(e);process.exitCode=1;});
