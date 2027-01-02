'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
global.window={};
const context=vm.createContext({window});
for(const [,js] of fs.readFileSync(__dirname+'/../index.html','utf8').matchAll(/<script>([\s\S]*?)<\/script>/g))
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInContext(js,context);

(async()=>{
  const {PrismSentinel}=await import('../assets/campaign/prism-duel.js');
  const {height,contact,forecast}=await import('../assets/campaign/chain-reaction.js');
  const {forestRoute}=await import('../assets/campaign/route.js');

  function setup(hard,index,hp,high=false){
    const p={x:200,y:320,hp:3,grounded:true,prismPhase:'open',prismMs:370,prismHigh:high,nextPrism:index};
    const s={player:p,coinCount:7,goldCollected:8,bullets:[],terrain:{anchorAt:()=>320},elapsed:0,
      tips:[],state:'playing',width:640,height:320,forestRoute:{prisms:Array(7)},puff(){},swing(){},
      refreshTrailFeedback(){},trailCounter(){}};
    const c=s.campaign={scene:s,hard,chainReaction:true,routeVersion:7,glassTwin:true};
    const f=c.encounter=new PrismSentinel(c);
    if(hp){
      f.prepare=()=>{};f.enter();
      Object.assign(c.guardian,{phase:'facet',ms:450,hp,high});
    }
    const b=c.guardian,h=b||p;
    h.glassCount=1;
    return {s,p,b,c,f,h,r:f.reaction,step:ms=>b?f.step(ms):f.crossing(ms)};
  }

  for(const hp of [0,5]){
    for(const skip of ['old','contact','parry','hook','rush','closed','spent','miss']){
      const {s,p,c,f,h,b,r}=setup(false,1,hp);
      const aim=f.target();
      if(skip==='old')c.chainReaction=false;
      if(skip==='contact')delete h.glassCount;
      if(skip==='parry')h.stolenLight=1;
      if(skip==='hook')h.hookSpent=true;
      if(skip==='rush')s.graveRush={};
      if(skip==='closed'){if(b)b.phase='align';else p.prismPhase='warning';}
      if(skip==='spent'){if(b)b.hit=true;else p.prismRepeat=true;}
      if(skip==='miss')aim.id='stale';
      f.strike(aim);
      assert(!r.ready()&&!r.shoot()&&!p.reaction,skip);
    }
    const {s,f,r,p,b,step}=setup(false,1,hp);
    const bolt={kind:'prism',campaignTarget:'wrong'};
    s.bullets=[bolt];assert(!r.shoot());
    const aim=f.target();bolt.campaignTarget=aim.id;
    assert(r.shoot()&&bolt.ignite&&!p.reaction);
    // Losing the mirror before impact also loses the queued second tap.
    if(b)b.phase='align';else p.prismPhase='warning';
    f.strike(aim);assert(!r.shoot());
    if(b)b.phase='facet';else p.prismPhase='open';
    f.strike(aim);
    step(790);assert(r.offered());step(11);assert(!r.ready()&&!r.shoot());
  }
  assert(!setup(false,3,0).r.eligible());

  let clearances=0;
  for(let seed=1;seed<=128;seed++)for(const hard of [false,true]){
    const r=forestRoute(seed,200,12,'crystals',7,hard);
    const markers=[...r.encounters.keys(),...r.prisms.map(m=>m.x),...r.gaps.map(g=>g.x),200+r.end*12];
    for(const i of [0,1,r.prisms.length-1]){
      // Slow the trail only after the second press. Allow a shot at the
      // end of the open window, full spark, aim, hold and closing impact.
      const x=r.prisms[i].x,next=Math.min(...markers.filter(t=>t>x));
      assert(x+.32*((hard?2:1)*1390+1500+800+12000*.03)<next);
      clearances++;
    }
  }

  // Compare crossings to the moving centre, then verify every launch
  // window in the long chain can bridge the gap with a single stored hit.
  let launches=0;
  for(const period of [3200,2800])for(let ms=0;ms<period;ms+=5){
    const a={ms,count:4,hits:0,y:0,stage:'aim',side:1,split:3,period};
    const path=forecast(a);
    assert.deepEqual(forecast({...a,side:-1}).map(q=>q.ms),path.map(q=>q.ms));
    if(!path.length){
      assert(Math.hypot(52,height(a,1,ms+360))>60);continue;
    }
    assert.equal(path.length,2);
    const hit=contact(a,1,0,ms);
    assert(Math.abs(Math.hypot(52,hit.y)-(hit.ms-ms)/6)<.003);
    const held={...a,hits:2,stage:'held',y:path[1].y};
    let window=0;
    for(let delay=0;delay<3400;delay+=20){
      held.ms=path[1].ms+delay;
      if(forecast(held).length===2)window+=20;
    }
    assert(window>=500);launches++;
  }

  let trials=0;
  for(const hard of [false,true])for(const hz of [30,60,90,120])for(const speed of [1,.42])
  for(const high of [true,false])for(const hp of [0,1,2,3,4,5,6])for(const index of hp?[1]:[1,2,7])
  for(const mode of ['clear','buffer','pass','miss','timeout','hold timeout','long frame','late']){
    if(!hard&&hp===6)continue;
    const {s,p,b,f,r,step}=setup(hard,index,hp,high);
    const tick=ms=>{
      const frame=1000*speed/hz;
      for(let t=0;t<ms-1e-7;t+=frame)step(Math.min(frame,ms-t));
    };
    const n=hp?Math.min(hp,hard?4:3):Math.min(3,index);
    f.strike(f.target());tick(200);assert(r.shoot());
    const first=p.reaction,copy=JSON.stringify(first);
    assert(!r.shoot()&&!f.target());assert.equal(first.count,n);
    const delay=hard?600:700;
    let paid=0;
    if(mode==='timeout')tick(5600);
    else{
      tick(mode==='miss'?80:mode==='late'&&hp===2?(hard?790:925):delay);
      const path=forecast(p.reaction);
      paid=path.length;
      assert(r.cut()&&!r.cut());
      if(mode==='long frame')step(4500);
      else if(!paid){assert(!r.shoot());tick(870);}
      else{
        const last=path.at(-1);
        if(mode==='buffer'&&paid<n){
          tick(last.ms-p.reaction.ms-200);
          assert(r.shoot()&&!r.shoot());
        }
        tick(last.ms-p.reaction.ms-.1);assert.equal(p.reaction.hits,paid-1);
        tick(.2);assert.equal(p.reaction.hits,paid);
        if(paid<n&&mode!=='pass'){
          if(mode!=='buffer')assert(r.shoot());
          assert(!r.shoot());
          const held=p.reaction,prior=JSON.stringify(held);
          assert.equal(held.stage,'held');
          if(mode==='hold timeout'){
            paid+=forecast({...held,ms:held.end}).length;
            tick(3400);
          }else{
            tick(hard?1400:1520);
            assert.equal(forecast(p.reaction).length,n-paid);
            assert(r.cut());assert(!r.shoot());paid=n;
          }
          assert.equal(JSON.stringify(held),prior);
        }
        tick(2600);
      }
    }
    assert(!p.reaction);
    if(['clear','buffer','late'].includes(mode))assert.equal(paid,n);
    if(mode==='pass'&&n>=3)assert.equal(paid,2);
    if(mode==='timeout'||mode==='miss')assert.equal(paid,0);
    assert.equal(JSON.stringify(first),copy);
    assert.deepEqual([p.hp,s.coinCount,s.goldCollected],[3,7+(b?0:paid),8+(b?0:paid)]);
    if(b){
      assert.equal(b.hp,hp-paid);assert.equal(p.reactionDamage||0,paid);
      assert(!p.reactionGold);
    }else{
      assert.equal(p.reactionGold||0,paid);assert(!p.reactionDamage);assert.equal(p.prismPhase,null);
    }
    trials++;
  }
  console.log('Chain Reaction',clearances,'route clearances,',launches,'recoverable launches,',trials,'road and boss attempts');
})().catch(e=>{console.error(e);process.exitCode=1;});
