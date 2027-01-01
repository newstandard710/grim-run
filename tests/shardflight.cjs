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
  function setup(route,hard,index,cycle){
    const p={x:route.prisms[index].x,y:310,grounded:true,hp:3,nextPrism:index,attackCooldownMs:0};
    const held={left:new Set(),right:new Set(),jump:new Set(),slide:new Set()};
    const s={forestRoute:route,player:p,width:344,height:882,elapsed:0,ui:{holdSources:held},swingSequence:7,
      powerManager:{slowEffect:()=>({durationMs:0})},terrain:{anchorAt:()=>310},bullets:[],tips:[],state:'playing',
      coinCount:3,goldCollected:5,puff(){},trailCounter(){},refreshTrailFeedback(){},gunCooldownMs:0};
    const c=s.campaign={scene:s,hard,routeVersion:7,soulHook:true,prismSweep:true,starSnare:true,shardflight:true};
    const f=c.encounter=new PrismSentinel(c);
    if(cycle!=null){
      f.prepare=()=>{};f.enter();f.step(1350);c.guardian.cycle=cycle;
    }else f.crossing(200);
    const tick=ms=>c.guardian?f.step(ms):f.crossing(ms);
    const hook=()=>{
      assert(!f.flight.launch());
      const aim=f.target();
      assert.match(aim.id,/^(hook|wick)-/);
      f.strike(aim);tick(200);
    };
    return {f,c,p,s,tick,hook,held,b:c.guardian};
  }

  let routes=0,flights=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'crystals',7,hard);
    const markers=[...route.encounters.keys(),...route.prisms.map(m=>m.x),...route.gaps.map(g=>g.x),200+route.end*12];
    routes++;
    for(const [i,prism] of route.prisms.entries()){
      const {f,p,c,s,tick,hook}=setup(route,hard,i);
      if(i>1&&i<route.prisms.length-1){assert(!f.target());continue;}
      hook();
      c.shardflight=false;assert(!f.flight.launch());c.shardflight=true;
      s.graveRush={};assert(!f.flight.launch());s.graveRush=null;
      s.swingSequence++;assert(!f.flight.launch());s.swingSequence--;
      p.prismMs=1150;assert(!f.flight.launch());p.prismMs--;
      assert(f.flight.launch());assert(!f.flight.launch());
      f.flight.recall();assert.equal(p.shard.closed,undefined);
      tick(p.shard.limit+650);
      assert(!p.shard);assert(p.shardRecovery);
      assert.equal(p.prismPhase,'warning');assert.equal(p.prismMs,350);assert(!f.target());
      assert.equal(s.coinCount,3);
      tick(900);assert(!p.shardRecovery);
      // Last eligible bolt, late second press, idle flight and recovery,
      // then every possible repeat with no player intervention.
      const next=Math.min(...markers.filter(x=>x>prism.x));
      const ms=890+1150+(5200+665+900)*.03+1500+(hard?4:2)*1390-1250+75;
      assert(prism.x+ms*.32<next);
    }
  }
  for(const hard of [false,true]){
    const route=forestRoute(33,200,12,'crystals',7,hard);
    for(const hz of [30,60,90,120])for(const scale of [1,.42])
    for(const cycle of [null,0,1,2])for(const index of [0,1,route.prisms.length-1])
    for(const mode of ['full','recall','timeout','saw','last']){
      if(cycle!=null&&index!==0||cycle==null&&mode==='last')continue;
      const {f,p,s,b,tick,hook,held}=setup(route,hard,index,cycle);
      if(mode==='last')b.hp=1;
      const hp=b?.hp;
      hook();assert(f.flight.launch());
      const a=p.shard,old=JSON.stringify(a);
      if(mode==='saw'&&!a.period)continue;
      flights++;
      const step=(ms,...keys)=>{
        for(const k of keys)held[k].add('input');
        const dt=1000*scale/hz;
        for(let t=0;t<ms-1e-7;t+=dt)tick(Math.min(ms-t,dt));
        for(const k of keys)held[k].clear();
      };
      const across=a.side===1?'right':'left';
      if(mode==='timeout')step(a.limit+1,'left','right');
      else if(mode==='saw'){
        step(a.period/2-885);
        step(990,across);
        assert(p.shard.closed<a.limit);
      }else{
        if(!a.first)step(705,'jump');
        if(mode==='recall'){
          if(a.first)step(630,across);
          f.flight.recall();
        }else{
          if(a.count>1)step(!a.first&&a.count===2?610:1205,across);
          if(a.count===4)step(705,'slide');
        }
      }
      const hits=['saw','timeout'].includes(mode)?0:mode==='recall'?1:a.count;
      assert.equal(p.shard.hits,hits);
      assert.equal(JSON.stringify(a),old);
      assert.equal(s.goldCollected,5);assert.equal(b?.hp,hp);
      const closed=p.shard.closed;
      assert(closed!=null,JSON.stringify({mode,hz,scale,cycle,index,shard:p.shard}));f.flight.recall();assert.equal(p.shard.closed,closed);
      p.shard=JSON.parse(JSON.stringify(p.shard));
      step(335);assert.equal(!!p.shard.paid,!!hits);
      p.shard=JSON.parse(JSON.stringify(p.shard));
      step(305);assert(!p.shard);
      assert.equal(b?hp-b.hp:p.flightGold||0,hits);
      assert.equal(s.coinCount,b?3:3+hits);assert.equal(s.goldCollected,b?5:5+hits);
      assert.equal(p.flightDamage||0,b?hits:0);
      assert.equal(b?b.phase:p.prismPhase,b?hits?b.hp?'struck':'fall':'align':hits?null:'warning');
    }
  }
  console.log('Shardflight passed',{routes,flights});
})().catch(error=>{console.error(error);process.exitCode=1;});
