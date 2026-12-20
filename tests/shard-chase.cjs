'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');

(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const html=readFileSync(require.resolve('../index.html'),'utf8');
  const core=html.match(/<script>\s*(\/\/ Deterministic, engine-independent [\s\S]+?)<\/script>/)[1];
  global.window={GRIM_CONFIG:{pxPerMeter:12}};
  require('node:vm').runInNewContext(core,{window});
  const lanes=[368,394,581,916,1095,1375,1576,1760,2010,2354];
  let cases=0,excluded=0;
  for(const hard of [false,true]){
    const route=forestRoute(33,200,12,'forest',4,hard,true,true);
    const scene={campaign:{hard,burrGuard:true,shardChase:true},forestRoute:route,
      terrain:{anchorAt:()=>400},startX:200,width:hard?344:844,trailCounter(){},speed:320,
      get lowProfile(){return this.player.sliding;}};
    const t=new ThornTrail(scene);
    const start=m=>{
      const x=200+m*12,type=route.encounters.get(x).type;
      scene.obstacles=[{x,type,width:80,dealtDamage:true}];
      scene.elapsed=0;scene.distance=m-1.5;
      scene.player={guardShell:{at:-4},x:x-18,y:400,grounded:true,hp:3};
      return type;
    };
    for(const [x,{type}] of route.encounters){
      const m=(x-200)/12;
      if(!lanes.includes(m)){
        start(m);assert(t.guard.block(type));assert(!scene.player.shards);excluded++;continue;
      }
      for(const hz of [30,60,90,120])for(const reduce of [false,true])
        for(const outcome of ['both','miss','only first','rush','dead','guardian']){
          scene.reducedMotion=reduce;
          start(m);const p=scene.player;
          assert(t.guard.block(type));assert(!p.guardShell);
          const before=p.shards;
          assert.equal(before.m,m);assert.equal(before.low,m>=1375);
          let caught;
          for(let i=1;i<=hz*2&&p.shards;i++){
            const time=scene.elapsed=i/hz;
            const second=!!p.shards.first;
            const play=outcome!=='miss'&&!(second&&outcome==='only first');
            const low=second?!before.low:before.low;
            p.x+=320/hz;
            p.grounded=low||!play;p.sliding=play&&low;p.jumpsUsed=p.grounded?0:1;
            p.y=p.grounded?400:280;
            if(second&&outcome==='rush')scene.graveRush={};
            if(second&&outcome==='dead')p.hp=0;
            if(second&&outcome==='guardian')scene.campaign.guardian={};
            t.tick(1000/hz);
            if(p.shards?.first&&!caught)caught=time;
          }
          delete scene.campaign.guardian;delete scene.graveRush;
          assert.equal(!!caught,outcome!=='miss');
          assert(!p.shards&&!before.first,'previous frames stay unchanged');
          assert.equal(!!p.guardShell,outcome==='both');
          assert.equal(p.guardsBroken,1);
          if(outcome==='both'){
            assert(p.guardShell.restored);
            assert.equal(p.shardChases,1);
            assert.match(t.result(),/Shields rebuilt 1/);
            assert(!t.guard.block('abyss'));
            p.x=x;assert(t.guard.block(type));
            assert.equal(p.guardsBroken,2);
            assert(!p.shards&&!p.guardShell,'a rebuilt shield cannot split again');
          }
          t.reset(p);assert(!p.shards&&!p.shardChases&&!p.guardShell);cases++;
        }
    }
    for(const kind of ['rolling seed','thorn snare','guardian charge','guardian thorn burr','legacy']){
      const type=start(1375);
      scene.campaign.shardChase=kind!=='legacy';
      assert(t.guard.block(kind==='legacy'?type:kind));assert(!scene.player.shards);excluded++;
    }
  }
  console.log('Shard Chase passed',cases,'chases and',excluded,'exclusions.');
})().catch(e=>{console.error(e);process.exitCode=1;});
