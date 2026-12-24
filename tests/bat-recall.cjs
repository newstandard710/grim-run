'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
global.window={};
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
}

(async()=>{
  const {Broodmother}=await import('../assets/campaign/brood-ambush.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const patterns=new Set();
  let trials=0,lethal=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'caves',3,hard);
    for(const row of [0,2,4,'boss'])for(const mode of ['clear','wrong','timeout','partial','last']){
      const boss=row==='boss',dt=1000/[30,60,90,120][seed%4];
      const p={x:1000,grounded:true,hp:3};
      const s={player:p,seed,width:seed%2?344:844,height:390,elapsed:0,state:'playing',tips:[],
        terrain:{anchorAt:()=>310},textures:{exists:()=>true},bullets:[],ui:{arenaDirection:0,setArena(){},runNotice(){}},
        coinCount:5,goldCollected:8,refreshTrailFeedback(){},puff(){},syncWorldScroll(){},trailCounter(){},
        forestRoute:route,speed:row===0?305:425};
      const c=s.campaign={scene:s,hard,batRecall:true};
      const f=c.encounter=new Broodmother(c),r=f.recall;
      f.markRoosts(route,200,12);
      const count=boss?(hard||seed%2?4:3):2+row/2;
      const hp=mode==='last'?1+seed%count:6;
      if(boss){
        f.enter();const b=c.guardian;b.hp=hp;
        assert(!r.offered());b.pass=seed%2;b.phase='stalk';
      }else{
        const [x,{rock}]=[...route.roosts.entries()][row];
        p.x=x-90;f.flock.wake(x);
        assert(!r.offered());
        p.x=rock?rock+170:x+265;p.flock={...p.flock,ms:rock?400:890};
        s.bullets=[{campaignTarget:f.flock.target().id}];
        r.begin();assert(!p.recall);s.bullets=[];
      }
      c.batRecall=false;r.begin();assert(!p.recall);c.batRecall=true;
      p.sliding=true;assert(!r.offered());p.sliding=false;
      assert(r.offered());r.begin();assert(!r.offered());assert(!p.flock);
      const a=p.recall,copy=JSON.stringify(a),b=c.guardian;
      assert.equal(a.code.length,boss?Math.min(hp,count):count);
      if(mode!=='last')patterns.add(a.code);
      r.call(a.code[0]);assert.equal(p.recall.hits,0);
      const tick=()=>{
        if(b)f.step(dt);
        else{p.x+=s.speed*dt*.12/1000;r.step(dt);}
      };
      while(p.recall.age<a.ready)tick();
      const credit=mode==='wrong'||mode==='timeout'?0:mode==='partial'?1:boss?Math.min(hp,count):count;
      for(let i=0;i<credit;i++){
        const saved=p.recall;
        r.call(a.code[i]);assert.equal(saved.hits,i);
        for(let j=0;j<5;j++)tick();
      }
      if(mode==='wrong'||mode==='partial')r.call(a.code[credit]==='C'?'S':'C');
      if(mode!=='timeout')assert(p.recall.done!=null);
      for(let i=0;p.recall&&i<600;i++){
        if(p.recall.done!=null)r.call('C');
        tick();
      }
      assert(!p.recall);assert.equal(JSON.stringify(a),copy);
      assert.deepEqual([p.hp,s.goldCollected,s.coinCount],[3,8+(boss?0:credit),5+(boss?0:credit)]);
      if(boss){
        assert.equal(b.hp,hp-credit);assert.equal(p.recallDamage||0,credit);
        if(!b.hp){assert.equal(b.phase,'fall');lethal++;}
        else if(credit<count){assert.equal(b.phase,'coil');assert(b.ms<dt+1);assert(!r.offered());}
        else assert(['climb','molt'].includes(b.phase));
      }else{
        assert.equal(p.recallGold||0,credit);
        const marker=[...route.roosts.keys()][row];
        const after=route.roosts.get(marker).rock??marker;
        const next=Math.min(...[...route.encounters.keys(),...route.spiders,...route.gaps.map(g=>g.x)].filter(x=>x>after));
        assert(next-p.x>s.speed*.35,'leave room to jump');
      }
      trials++;
    }
  }
  assert.equal(patterns.size,13);
  console.log('Bat Recall',trials,'trials,',patterns.size,'patterns,',lethal,'finishes');
})().catch(e=>{console.error(e);process.exitCode=1;});
