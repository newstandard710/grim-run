'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
global.window={};
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});

(async()=>{
  const {StoneGuardian}=await import('../assets/campaign/stone-pursuit.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  let trials=0,routes=0,turns=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'foothills',6,hard);routes++;
    for(const [index,m] of [[0,112],[3,852],[8,2530]]){
      const marker=route.stones[index];
      assert.equal(marker.x,200+12*m);
      const hazards=[...route.encounters.keys(),...route.gaps.map(g=>g.x)];
      assert(!hazards.some(x=>Math.abs(x-marker.x)<320*.9),'Clear space at the hook and exit');
    }
    for(const index of [0,3,8,-1]){
      const boss=index===-1,hz=[30,60,90,120][seed%4],dt=1000/hz;
      for(const mode of ['clear','drop','partial','timeout','last']){
        const marker=boss?{paired:true,high:seed%2===0}:route.stones[index];
        const p={x:boss?200:marker.x-120,y:300,grounded:true,hp:3};
        const s={player:p,forestRoute:route,elapsed:1,speed:300,swingSequence:0,state:'playing',
          terrain:{anchorAt:()=>300},width:344,height:882,coins:[{kind:'low',x:marker.x}],tips:[],
          coinCount:7,goldCollected:7,refreshTrailFeedback(){},puff(){},trailCounter(){}};
        const c=s.campaign={scene:s,hard,stoneSling:true,shaleTilt:true},f=c.encounter=new StoneGuardian(c);
        if(boss){
          f.enter();
          Object.assign(c.guardian,{attack:'sweep',cast:true,phase:'strike',ms:5,follow:'ridge',
            hp:mode==='last'?1:hard?10:8,pass:marker.high?3:2});
        }
        const b=c.guardian,initial=b?.hp,tilt=f.sling.tilt;
        f.pass.launch(marker,boss);
        assert(!tilt.begin());
        f.cut(()=>true);assert.equal(p.stone.phase,'aim');
        c.shaleTilt=false;assert(!tilt.begin());c.shaleTilt=true;
        if(!boss){
          assert(s.coins[0].taken);
          p.stone.index=1;assert(!tilt.begin());p.stone.index=index;
        }
        assert(tilt.begin());assert(!tilt.begin());
        assert.equal(p.slingCatches,0);assert(!p.slingHits);
        const full=boss?Math.min(initial,hard?5:4):index===0?1:index===3?2:3;
        const delay=[0,80,160,235][Math.floor(seed/4)%4];
        let due=null,paid=0,loss,changed=0,coasted=false;
        for(let frame=0;p.stone&&frame<hz*11;frame++){
          const a=p.stone;
          if(a.end!=null){
            loss=a.loss;
            const locked=a.slope;tilt.reverse();assert.equal(a.slope,locked);
          }else if(mode==='timeout'){
            // Keep it close to the pivot, without ever reaching a socket.
            if(a.age>=420&&a.age>=420+180+changed*360){tilt.reverse();changed++;}
          }else if(mode==='clear'||mode==='last'||mode==='partial'&&index!==0&&changed<1){
            if(tilt.cue().control==='attack'&&due==null)due=a.age+delay;
            if(due!=null&&a.age>=due){
              tilt.reverse();due=null;turns++;changed++;
            }
            if(tilt.advice()==='coast')coasted=true;
          }
          // Match the shallow stone copy used by worldSnapshot, including
          // a restore on the very frame a crystal has paid.
          const old={...a};
          s.elapsed+=dt/1000;
          if(boss)f.step(dt);else f.crossing();
          assert.equal(old.paid,paid);
          paid=a.paid;
          if(p.stone&&frame%19===0)p.stone=JSON.parse(JSON.stringify(a));
          assert.equal(p.hp,3);
          if(boss)assert.equal(b.hp,initial-paid);
          assert.equal(s.coinCount,7+(boss?0:paid));
          assert.equal(s.goldCollected,s.coinCount);
        }
        assert(!p.stone,'Finite return to the trail');
        const label=JSON.stringify({seed,index,hard,mode,hz,delay,paid,loss});
        if(mode==='clear'||mode==='last'||mode==='partial'&&index===3){
          assert.equal(paid,full,label);assert(!loss,label);
          if(index===8)assert(coasted,label);
        }else if(mode==='timeout')assert.equal(loss,'Time up',label);
        else{
          assert.equal(loss,'Over the edge',label);
          if(index===0)assert.equal(paid,0);
          if(index===3)assert.equal(paid,1);
        }
        if(boss)assert.equal(b.phase,paid?'stagger':'link',label);
        assert.deepEqual([p.tiltDamage||0,p.tiltGold||0],[boss?paid:0,boss?0:paid]);
        trials++;
      }
    }
  }
  console.log('Shale Tilt passed',{routes,trials,turns});
})().catch(error=>{console.error(error);process.exitCode=1;});
