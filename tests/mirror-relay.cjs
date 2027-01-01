'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});

(async()=>{
  const {PrismSentinel}=await import('../assets/campaign/prism-duel.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  function setup(route,hard,index,hp,cycle=0){
    const p={x:route.prisms[index].x,y:310,grounded:true,hp:3,nextPrism:index,attackCooldownMs:0};
    const s={forestRoute:route,player:p,width:344,height:882,elapsed:0,swingSequence:7,
      powerManager:{slowEffect:()=>({durationMs:0})},terrain:{anchorAt:()=>310},bullets:[],tips:[],state:'playing',
      coinCount:3,goldCollected:5,puff(){},trailCounter(){},refreshTrailFeedback(){},gunCooldownMs:0};
    const c=s.campaign={scene:s,hard,routeVersion:7,soulHook:true,prismSweep:true,starSnare:true,shardflight:true,mirrorRelay:true};
    const f=c.encounter=new PrismSentinel(c);
    if(hp){
      f.prepare=()=>{};f.enter();f.step(1350);
      Object.assign(c.guardian,{cycle,hp});
    }else f.crossing(200);
    return {s,p,c,f,b:c.guardian,tick:ms=>hp?f.step(ms):f.crossing(ms)};
  }
  let routes=0,attempts=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const r=forestRoute(seed,200,12,'crystals',7,hard);
    const markers=[...r.encounters.keys(),...r.prisms.map(m=>m.x),...r.gaps.map(g=>g.x),200+r.end*12];
    routes++;
    for(const [i,prism] of r.prisms.entries()){
      const {f,c,p,s,tick}=setup(r,hard,i);
      assert(!f.relay.slide());
      if(i>1&&i<r.prisms.length-1){assert(!f.target());continue;}
      const aim=f.target();
      const bolt={kind:'prism',campaignTarget:aim.id};
      s.bullets.push(bolt);
      bolt.launchShard=true;assert(!f.relay.slide());delete bolt.launchShard;
      assert(f.relay.slide()&&bolt.relay);
      assert(f.relay.queueCut()&&bolt.firstTurn);
      bolt.dead=true;assert(!f.relay.slide());assert(!f.relay.queueCut());
      f.strike(aim);
      c.mirrorRelay=false;assert(!f.relay.begin());c.mirrorRelay=true;
      s.graveRush={};assert(!f.relay.slide());s.graveRush=null;
      s.swingSequence++;assert(!f.relay.begin());s.swingSequence--;
      p.prismMs=1150;assert(!f.relay.begin());p.prismMs--;
      assert(f.relay.begin());assert(!f.relay.begin());assert(!f.flight.launch());
      tick(p.relay.limit+420);
      assert(!p.relay&&p.shardRecovery);
      assert.equal(p.prismPhase,'warning');assert.equal(p.prismMs,350);assert(!f.target());
      assert.equal(s.goldCollected,5);
      tick(900);assert(!p.shardRecovery);
      // A late catch, a complete miss, and every unattended beam repeat
      // must fit before the next obstacle, even on a full-speed Hard run.
      const next=Math.min(...markers.filter(x=>x>prism.x));
      const ms=890+1150+(7100+450+900)*.03+1500+(hard?4:2)*1390-1250+75;
      assert(prism.x+ms*.32<next);
      attempts++;
    }
  }
  for(const hard of [false,true]){
    const r=forestRoute(33,200,12,'crystals',7,hard);
    for(const hz of [30,60,90,120])for(const scale of [1,.42])
    for(const hp of [0,1,2,3,4,5,6])for(const cycle of [0,1])
    for(const index of [0,1,r.prisms.length-1])for(const mode of ['clear','miss','partial']){
      if(hp&&index||!hp&&cycle||hp===6&&!hard)continue;
      const {s,p,f,b,tick}=setup(r,hard,index,hp,cycle);
      f.strike(f.target());assert(f.relay.slide());
      const n=hp?Math.min(hp,hard?4:3):index===0?1:index===1?2:4;
      const first=p.relay,old=JSON.stringify(first);
      assert.equal(first.count,n);assert.equal(first.invert,!!cycle);
      function step(ms){
        const dt=1000*scale/hz;
        for(let t=0;t<ms-1e-7;t+=dt)tick(Math.min(ms-t,dt));
      }
      if(mode!=='miss'){
        assert(f.relay.turn(true));
        step(205);
        assert.equal(p.relay.hits,0);
        // Breaking contact loses the charge, and a suspended beam keeps it.
        f.relay.turn(true);f.relay.turn(true);step(230);
        assert.equal(p.relay.hits,0);
        p.relay=JSON.parse(JSON.stringify(p.relay));step(100);
        assert.equal(p.relay.hits,1);
        const snap=p.relay;
        step(130);assert.equal(p.relay.hits,1);
        if(mode==='clear'&&n>1){
          for(const [turn,gem] of [[false,1],[true,3],[false,2]]){
            if(p.relay.closed!=null)break;
            f.relay.turn(turn);
            if(gem>=n)continue;
            for(let k=0;k<180&&!(p.relay.mask&(1<<gem));k++)step(10);
            assert(p.relay.mask&(1<<gem));
          }
        }
        assert.equal(snap.hits,1);
      }
      if(p.relay.closed==null)step(p.relay.limit-p.relay.ms+1);
      assert.equal(JSON.stringify(first),old);
      assert(!f.relay.turn(true));
      p.relay=JSON.parse(JSON.stringify(p.relay));step(425);
      const hits=mode==='miss'?0:mode==='clear'?n:1;
      assert(!p.relay);
      assert.equal(p.relayDamage||0,hp?hits:0);
      assert.equal(p.relayGold||0,hp?0:hits);
      assert.equal(s.coinCount,hp?3:3+hits);assert.equal(s.goldCollected,hp?5:5+hits);
      if(b)assert.equal(b.hp,hp-hits);
      assert.equal(b?b.phase:p.prismPhase,b?hits?b.hp?'struck':'fall':'align':hits?null:'warning');
      attempts++;
    }
    // Start charging the bottom exit while it is covered. Only unshielded
    // time counts, even if a single long frame crosses the changeover.
    const {p,f,tick}=setup(r,hard,r.prisms.length-1);
    f.strike(f.target());f.relay.slide();
    f.relay.turn(true);f.relay.turn(false);f.relay.turn(true);
    tick(p.relay.period+319);assert.equal(p.relay.charge,319);assert(!p.relay.hits);
    tick(1);assert.equal(p.relay.mask,8);
    tick(2500);assert.equal(p.relayGold,1);
  }
  console.log('Mirror Relay passed',{routes,attempts});
})().catch(error=>{console.error(error);process.exitCode=1;});
