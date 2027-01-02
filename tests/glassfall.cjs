'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=name=>fs.readFileSync(__dirname+'/../'+name,'utf8');
global.window={};
const context=vm.createContext({window});
for(const [,js] of read('index.html').matchAll(/<script>([\s\S]*?)<\/script>/g))
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInContext(js,context);
for(const file of ['assets/motion/v0180/animation-data.js','assets/visuals/motion-animations.js'])
  vm.runInContext(read(file),context);

(async()=>{
  const {PrismSentinel}=await import('../assets/campaign/prism-duel.js');
  const {swing,trace}=await import('../assets/campaign/glassfall.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const C=window.GRIM_CONFIG;
  function setup(hard=false,index=1,hp=0,high=false){
    const route=forestRoute(33,200,12,'crystals',7,hard);
    const p={x:1000,y:310,hp:3,grounded:true,attackCooldownMs:0,nextPrism:index||route.prisms.length,
      prismPhase:'open',prismMs:500,prismHigh:high};
    const s={player:p,width:344,height:882,elapsed:0,state:'playing',tips:[],swingSequence:8,
      terrain:{anchorAt:()=>310},forestRoute:route,bullets:[],feetY:310,
      coinCount:3,goldCollected:6,puff(){},refreshTrailFeedback(){},trailCounter(){}};
    const c=s.campaign={scene:s,hard,routeVersion:7,glassTwin:true,glassfall:true};
    const f=c.encounter=new PrismSentinel(c);
    if(hp){
      f.prepare=()=>{};f.enter();
      Object.assign(c.guardian,{phase:'facet',ms:500,hp,high});
    }
    const b=c.guardian,h=b||p;
    Object.assign(h,{glassCount:hard?2:1,glassStart:7});
    if(b)b.chainStart=7;
    function cut(hz){
      for(let t=0;t<210;t+=1000/hz){
        const prior=C.attackDurationMs-t;
        p.attackMs=prior-1000/hz;
        const boxes=window.GRIM_MOTION_ART.sweepBoxes(s,prior);
        f.cut(target=>boxes.some(box=>window.GRIM_CORE.overlaps(box,target)));
      }
    }
    return {s,c,p,b,h,f,cut,tick:ms=>hp?f.step(ms):f.crossing(ms)};
  }

  for(const hp of [0,5])for(const why of ['old','hit','shot','slide','air','parry','spent','rush','old swing','missed']){
    const {p,c,b,h,s,f}=setup(false,1,hp);
    if(why==='old')c.glassfall=false;
    if(why==='hit')delete h.glassCount;
    if(why==='shot')s.bullets.push({kind:'prism',campaignTarget:'prism1'});
    if(why==='slide')p.sliding=true;
    if(why==='air')p.grounded=false;
    if(why==='parry')h.stolenLight=1;
    if(why==='spent')h.hookSpent=true;
    if(why==='rush')s.graveRush={};
    if(why==='old swing')s.swingSequence--;
    f.cut(()=>why!=='missed');
    assert(!p.glassfall,why);
    if(why==='slide')assert.equal(b?.phase??p.prismPhase,'converge');
  }
  assert(!setup(false,3).f.fall.offered());

  // Existing mirror play can start with an empty swing while the plate
  // lifts. The last contact frames of that swing must never grab the chain.
  for(const hard of [false,true])for(const twin of [false,true])for(const hz of [30,60,90,120]){
    const {s,p,b,f,cut}=setup(hard,1,5);
    b.phase='pulse';b.twin=twin;b.ms=0;
    f.transition(b);
    f.step(255);
    assert(!f.fall.offered());
    s.swingSequence++;
    f.step(150);
    assert(f.fall.offered());
    cut(hz);
    assert(!p.glassfall);
    const shot=f.target();
    assert(shot.id.startsWith('prism-mirror-'));
    f.strike(shot);
    assert.equal(b.phase,'turn');
    assert.equal(b.hp,5);
  }
  let routes=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const r=forestRoute(seed,200,12,'crystals',7,hard);
    const markers=[...r.encounters.keys(),...r.prisms.map(m=>m.x),...r.gaps.map(g=>g.x),200+r.end*12];
    for(const i of [0,1,r.prisms.length-1]){
      const x=r.prisms[i].x,next=Math.min(...markers.filter(t=>t>x));
      // Latest standing hit, full clock, final flight and recoil at max speed.
      assert(x+(.32*((hard?2:1)*1390+1500+100+9000*.03))<next);
      routes++;
    }
  }

  // Check velocity continuity and conservation across the arc. Mirroring
  // must reflect the complete throw, including the moving final pane.
  let trajectories=0;
  for(let ms=1;ms<7200;ms+=7){
    const {x,y,vx,vy}=swing(1,ms);
    assert(Math.abs(Math.hypot(x-46,y)-66)<1e-6);
    assert(Math.abs((x-46)*vx+y*vy)<1e-6);
    assert(Math.abs(.5*(vx*vx+vy*vy)-250*(y-swing(1,0).y))<.06);
    for(let n=1;n<=4;n++){
      const aim={ms,n,began:0,side:1,sign:1};
      const a=trace(aim),b=trace({...aim,side:-1,sign:-1});
      assert.deepEqual(a.panes.map(p=>p.hit),b.panes.map(p=>p.hit));
      for(const q of a.panes){
        const t=(q.ms-ms)/1000;
        assert(Math.abs(y+vy*t+125*t*t-q.y)<1e-6);
        assert.equal(q.hit,Math.abs(x+vx*t-q.x)<=q.r);
      }
      trajectories++;
    }
  }
  let attempts=0;
  for(const hard of [false,true])for(const hz of [30,60,90,120])for(const speed of [1,.42])
  for(const hp of [0,1,2,3,4,5,6])for(const high of [false,true])for(const index of [1,2,0])
  for(const mode of ['clear','rehang','partial','wrong','timeout','late']){
    if(hp&&index!==1||!hard&&hp===6||!hp&&high)continue;
    const {s,p,f,b,tick,cut}=setup(hard,index,hp,high);
    const step=ms=>{
      const dt=1000*speed/hz;
      for(let t=0;t<ms-1e-7;t+=dt)tick(Math.min(ms-t,dt));
    };
    cut(hz);
    const n=hp?Math.min(hp,hard?4:3):index||3;
    assert.equal(p.glassfall.n,n);
    const first=p.glassfall,original=JSON.stringify(first);
    assert(!f.target());
    const right=first.sign===1;
    let pay=0;
    if(mode==='timeout'){
      step(7210);assert(!f.fall.press(true));step(450);
    }else{
      if(mode==='rehang'){
        assert(f.fall.press(!right));step(440);assert(f.fall.press(false));
        assert.equal(p.glassfall.side,0);assert(Math.abs(p.glassfall.ms-440)<1e-6);
      }
      if(mode==='late')step(6490);
      assert(f.fall.press(mode==='wrong'?!right:right));
      step(mode==='partial'?517:n>=3&&mode!=='late'?2100:684);
      const predicted=trace(p.glassfall);
      if(mode==='clear'||mode==='rehang')assert.equal(predicted.total,n);
      if(mode==='wrong')assert.equal(predicted.total,0);
      if(mode==='partial'&&n>=2)assert(predicted.total<n);
      assert(f.fall.press(true));
      const locked=p.glassfall;
      assert(!f.fall.press(true));assert(!f.fall.press(false));
      for(const q of predicted.panes){
        step(q.ms-p.glassfall.ms-.05);
        assert.equal(p.glassfall.hits,pay);
        step(.10);pay+=Number(q.hit);
        assert.equal(p.glassfall.hits,pay);
      }
      assert.equal(locked.hits,0);
      assert(!f.fall.press(true));
      step(448);
    }
    assert(!p.glassfall);
    assert.equal(original,JSON.stringify(first));
    assert.deepEqual([p.hp,s.goldCollected,s.coinCount],[3,6+(hp?0:pay),3+(hp?0:pay)]);
    if(hp){
      assert.equal(p.glassfallDamage||0,pay);
      assert.equal(b.hp,hp-pay);
      assert.equal(b.phase,hp===pay?'fall':pay?'struck':'recover');
    }else{
      assert.equal(p.glassfallGold||0,pay);
      assert.equal(p.prismPhase,null);
    }
    attempts++;
  }
  console.log('Glassfall:',routes,'clearances,',trajectories,'mirrored throws,',attempts,'attempts.');
})().catch(e=>{console.error(e);process.exitCode=1;});
