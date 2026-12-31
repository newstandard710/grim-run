'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {StoneGuardian}=await import('../assets/campaign/stone-pursuit.js');
  global.window={GRIM_CONFIG:{pxPerMeter:12,attackDurationMs:260,attackCooldownMs:405},
    GRIM_CORE:{makeRng:()=>({integer:lo=>lo})}};
  let rounds=0,freed=0,hits=0;
  function setup(hard,m,hp){
    const p={grounded:true,onSoulPlatform:false,x:200,y:300};
    const s={player:p,elapsed:0,startX:200,coinCount:0,goldCollected:0,speed:310,
      width:640,height:320,swingSequence:0,tips:[],obstacles:[],terrain:{anchorAt:()=>300},
      swing(){this.swingSequence++;},puff(){},trailCounter(){},refreshTrailFeedback(){},
      destroyObstacle(o){o.destroyed=true;}};
    const c=s.campaign={scene:s,hard,gravebreaker:true,geodeSplit:true};
    const owner=c.encounter=new StoneGuardian(c),g=owner.geode;
    if(hp!=null){
      owner.enter();
      Object.assign(c.guardian,{phase:'stagger',hp});
    }
    const id=hp!=null?'fist':s.startX+12*m;
    g.offer(id);
    const tick=ms=>{s.elapsed+=ms/1000;g.step();};
    return {s,p,c,g,id,owner,tick};
  }
  function strike(run,ms){
    const {s,g,p,tick}=run;
    tick(ms);
    const before=p.geode,copy=JSON.stringify(before);
    g.cut();assert(p.geode.strike);
    const swing=s.swingSequence;
    tick(200);g.cut();assert.equal(s.swingSequence,swing);
    assert.equal(JSON.stringify(before),copy,'Previous Rewind frame intact');
    const flight=JSON.stringify(p.geode);
    p.geode=JSON.parse(flight);
    tick(225);
    return JSON.parse(flight).strike;
  }

  for(const hard of [false,true]){
    for(const m of [482,1138,1700])assert(!setup(hard,m).p.geode);
    assert(!setup(hard,0,0).p.geode);
    for(const cancel of ['jump','skip','rush','timeout']){
      const {p,s,g,tick}=setup(hard,58);
      if(cancel==='jump')p.grounded=false;
      if(cancel==='rush')s.graveRush=true;
      if(cancel==='timeout'){g.lift();g.cut();assert(!p.geode.strike);}
      tick(cancel==='timeout'?3100:cancel==='skip'?901:10);
      assert(!p.geode);assert(!s.coinCount);
    }
    // An inactive feature flag must not retrofit the move onto an old climb.
    for(const enabled of [true,false]){
      const {s,p,c,id,owner}=setup(hard,58);
      delete p.geode;
      c.geodeSplit=enabled;
      s.forestRoute=forestRoute(33,200,12,'foothills',6,hard);
      owner.breaker.mark(s.forestRoute,200,12);
      const rock={x:id,y:270,type:'rock'};
      s.obstacles.push(rock);p.x=id-100;
      p.breaker={id,swing:++s.swingSequence};
      owner.cut(()=>false);assert(!p.geode);
      owner.cut(()=>true);assert.equal(!!p.geode,enabled);
      assert.equal(s.goldCollected,1);
      owner.cut(()=>true);assert.equal(s.goldCollected,1);
    }
    for(let seed=0;seed<128;seed++){
      const route=forestRoute(seed,200,12,'foothills',6,hard);
      for(const [m,n] of [[58,2],[1910,3],[3110,4]]){
        const run=setup(hard,m),{g,p,s,owner,id}=run;
        owner.breaker.mark(route,200,12);
        const rock=route.encounters.get(id);
        assert(rock.seam&&rock.nextX-id>=31*12);
        assert(g.lift());
        const reverse=seed%2,offset=seed%121-60;
        const a=strike(run,960+(reverse?1400:0)+(n===3?(reverse?270:-270):0)+offset);
        assert(a.perfect);
        if(n>2){
          assert.equal(p.geode.paid,n===3?1:0);
          const b=strike(run,960+(reverse?1400:0)+(n===3?(reverse?-180:180):0)+offset);
          assert(b.perfect);
        }
        assert.deepEqual([p.geode,s.goldCollected,s.coinCount,p.geodeGold],[undefined,n,n,n]);
        freed+=n;rounds++;
      }
    }
    for(let hp=1;hp<=10;hp++){
      const run=setup(hard,0,hp),{c,p,g,s}=run;
      g.lift();strike(run,hard?960:1190);
      if(p.geode)strike(run,hard?960:1120);
      const n=Math.min(hp,hard?4:3);
      assert.deepEqual([c.guardian.hp,p.geodeDamage,p.geode,s.goldCollected],[hp-n,n,undefined,0]);
      hits+=n;
    }
    const crack=setup(hard,58);
    crack.g.lift();assert(strike(crack,550).clipped);
    assert(!crack.p.geode&&!crack.s.coinCount);
    const partial=setup(hard,1910);
    partial.g.lift();strike(partial,700);partial.tick(3200);
    assert.deepEqual([partial.p.geode,partial.s.coinCount],[undefined,1]);
    const pair=setup(hard,3110);
    pair.g.lift();strike(pair,960);
    // Clip the upper right gem while separating both gems on the left.
    const side=strike(pair,695);
    assert(side.clipped&&side.freed.length===2);
    assert.equal(pair.s.goldCollected,2);
  }
  console.log({rounds,freed,hits});
})().catch(e=>{console.error(e);process.exitCode=1;});
