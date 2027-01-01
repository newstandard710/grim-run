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
  let routes=0,rides=0,locks=0,coasts=0,clearance=Infinity;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'foothills',6,hard);routes++;
    const obstacles=[...route.encounters.keys(),...route.gaps.map(g=>g.x)];
    const hz=[30,60,90,120][seed%4],speed=[.25,.5,1,1][Math.floor(seed/4)%4];
    const dt=speed*1000/hz;
    const delay=[0,65,140,220][Math.floor(seed/16)%4];
    for(const [index,m,path] of [[1,315,'1'],[4,1175,'21'],[10,3220,'121'],[-1,3700,hard?'21212':'1212']]){
      const boss=index===-1;
      for(const mode of ['clean','idle','early','partial','late','natural','oneHP']){
        const marker=boss?{paired:true,high:seed%2===0}:route.stones[index];
        if(!boss)assert.equal((marker.x-200)/12,m);
        const p={x:boss?200:marker.x-120,y:300,grounded:true,hp:3};
        const s={player:p,forestRoute:route,elapsed:1,speed:320,swingSequence:0,state:'playing',
          terrain:{anchorAt:()=>300},width:344,height:882,coins:[{kind:'low',x:marker.x}],tips:[],
          coinCount:7,goldCollected:7,refreshTrailFeedback(){},puff(){},trailCounter(){},swing(){s.swingSequence++;}};
        const c=s.campaign={scene:s,hard,stoneSling:true,shaleTilt:true,millstone:true};
        const f=c.encounter=new StoneGuardian(c),mill=f.sling.mill;
        if(boss){
          f.enter();
          Object.assign(c.guardian,{attack:'sweep',cast:true,phase:'strike',ms:5,follow:'ridge',
            hp:mode==='oneHP'?1:hard?10:8,pass:marker.high?3:2});
        }
        const b=c.guardian,initial=b?.hp;
        f.pass.launch(marker,boss);
        assert(!mill.jump());
        f.cut(()=>true);assert.equal(p.stone.phase,'aim');
        c.millstone=false;assert(!mill.jump());c.millstone=true;
        s.graveRush={};assert(!mill.jump());delete s.graveRush;
        s.lowProfile=true;assert(!mill.jump());s.lowProfile=false;
        if(!boss){
          assert(s.coins[0].taken);
          p.stone.index=0;assert(!mill.jump());p.stone.index=index;
          p.x=marker.x+231;assert(!mill.jump());p.x=marker.x+230;
        }
        assert(mill.jump());assert.equal(p.stone.path,path);assert.equal(p.slingCatches,0);
        const origin=p.x;
        let loss,paid=0,press=null;
        for(let i=0;p.stone&&i<15000/dt;i++){
          const a=p.stone,pair=path[paid]==='2';
          if(a.stage==='exit'){
            loss=a.loss;assert(mill.jump());mill.brake();
          }else if(a.stage==='roll'&&mode!=='idle'&&!(mode==='partial'&&paid)){
            if(a.hop==null){
              // An earlier leap can land naturally, even over one tooth.
              if(mode==='natural'&&!pair&&a.age>=400||mode==='late'&&a.rim>=-45||
                mode!=='late'&&(mode!=='natural'||pair)&&a.rim>=-565+delay){
                assert(mill.jump());assert.equal(a.hop,a.age);
                const hop=a.hop;mill.jump();assert.equal(a.hop,hop);
                if(pair||mode==='natural')coasts++;
              }
            }else if(!a.pinned){
              if(mill.cue().control==='attack'&&press==null)press=a.age+delay;
              if(mode==='early'||press!=null&&a.age>=press){
                mill.brake();press=null;locks++;
                const seq=s.swingSequence;mill.brake();assert.equal(s.swingSequence,seq);
              }
            }
          }
          // Rewind takes a shallow stone copy. Restoring a rolling or
          // pinned rim must not shift the contact or repeat a paid seam.
          const previous={...a},beforeX=p.x;
          s.elapsed+=dt/1000;mill.move();
          if(a.pinned)assert.equal(p.x,beforeX);
          assert(Math.abs((p.x-origin)-a.angle*38)<1e-6);
          if(boss)f.step(dt);else f.crossing();
          assert.equal(previous.paid,paid);
          paid=a.paid;
          if(p.stone&&i%41===0)p.stone=JSON.parse(JSON.stringify(a));
          assert.equal(p.hp,3);assert(p.y<=300);
          if(boss)assert.equal(b.hp,initial-paid);
          assert.equal(s.coinCount,7+(boss?0:paid));assert.equal(s.coinCount,s.goldCollected);
        }
        const full=Math.min(initial??Infinity,path.length);
        const want=['idle','early','late'].includes(mode)?0:mode==='partial'?1:full;
        const label=JSON.stringify({hard,index,seed,hz,speed,mode,loss,paid,want});
        assert.equal(paid,want,label);assert(!p.stone,label);
        assert(p.grounded&&p.y===300&&p.velocityY===0,label);
        if(!want)assert.equal(loss,mode==='early'?'Locked too soon':'Clipped a tooth',label);
        if(want===full)assert.equal(loss,'',label);
        assert.deepEqual([p.millDamage||0,p.millGold||0],[boss?paid:0,boss?0:paid]);
        if(boss){
          assert.equal(b.phase,paid?'stagger':'link');
          assert.equal(b.follow,paid?'':'ridge');
        }else{
          const next=Math.min(...obstacles.filter(x=>x>marker.x));
          clearance=Math.min(clearance,(next-p.x)/320);
          assert(clearance>.8,'Room for the next hazard after a last-frame mount');
        }
        rides++;
      }
    }
  }
  console.log('Millstone passed',{routes,rides,locks,coasts,clearance});
})().catch(error=>{console.error(error);process.exitCode=1;});
