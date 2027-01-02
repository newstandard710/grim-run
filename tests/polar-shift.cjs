'use strict';
const assert=require('node:assert/strict');
global.window={GRIM_CONFIG:{reaperXRatio:.32}};

(async()=>{
  const {FrostCrown}=await import('../assets/campaign/frost-duel.js');
  function setup(hard=false,hp=hard?9:7,fractured=false){
    const p={x:200,y:260,hp:3,grounded:true};
    const s={player:p,elapsed:0,width:640,height:320,tips:[],terrain:{anchorAt:()=>260},
      swing(){f.cast();},puff(){},refreshTrailFeedback(){},trailCounter(){},
      gunUnlocked:true,gunCooldownMs:0,coinCount:17,soulCount:2};
    const c=s.campaign={scene:s,hard,polarShift:true,frostFlip:true};
    const f=c.encounter=new FrostCrown(c);
    f.prepare=()=>{};f.enter();
    const b=c.guardian,q=f.polar;
    Object.assign(b,{phase:'gather',ms:610,hp,fractured});
    const aim=f.target();
    const bolt={kind:'frost',campaignTarget:aim.id};
    return {s,c,p,b,f,q,aim,bolt};
  }

  for(const hard of [false,true]){
    const {s,c,b,p,f,q,bolt,aim}=setup(hard);
    assert(!q.shoot(b));
    s.bullets=[{...bolt,dead:true},{...bolt,campaignTarget:'crown-wisp-1-0'},{...bolt,kind:'free'}];
    assert(!q.shoot(b));
    s.bullets.push(bolt);
    c.polarShift=false;assert(!q.shoot(b));c.polarShift=true;
    s.graveRush={};assert(!q.shoot(b));s.graveRush=null;
    for(const key of ['flip','sliding','holdSlide','onSoulPlatform']){
      p[key]=true;assert(!q.shoot(b));delete p[key];
    }
    p.grounded=false;assert(!q.shoot(b));p.grounded=true;
    f.strike(aim);
    assert(f.flip.available());assert(q.offer(b));
    f.step(512);assert.equal(b.phase,'recover');assert.equal(b.hp,b.maxHp-1);
    const late=setup(hard);
    late.s.bullets=[late.bolt];late.b.ms=late.f.duration(late.b)-10;
    assert(late.q.shoot(late.b));
    late.f.step(10);assert.equal(late.b.phase,'flight');assert(!late.b.polarArmed);
    const last=setup(hard,1);last.f.strike(last.aim);
    assert(!last.q.shoot(last.b));last.f.step(510);assert.equal(last.b.phase,'fall');
  }

  let runs=0,minWindow=Infinity;
  for(const hard of [false,true])for(const fractured of [false,true])
    for(const hz of [30,60,90,120])for(const rate of [1,.45])
      for(const hp of [2,3,4,hard?9:7])for(const mode of ['both','far','early','late','idle','single','pair','stall']){
        const {s,c,p,b,f,q,aim,bolt}=setup(hard,hp,fractured);
        const dt=1000*rate/hz,sign=fractured?-1:1;
        const step=()=>{s.elapsed+=1/hz;f.step(dt);};
        const until=condition=>{
          for(let i=0;i<13000/dt&&!condition();i++)step();
          assert(condition(),JSON.stringify({mode,hard,hz,b}));
        };
        const push=k=>k>0?q.push(b,1):q.shoot(b);
        s.bullets=[bolt];
        if(hz===60)assert(q.shoot(b));
        bolt.dead=true;f.strike(aim);f.step(114);
        assert(q.shoot(b));assert(q.shoot(b));
        if(mode==='stall'){b.paired=true;b.follow=false;}
        until(()=>b.phase==='polar');
        assert.equal(b.hp,hp-1);assert.equal(f.target(),null);assert.equal(b.scrollRate,0);
        const snapshot={...b},json=JSON.stringify(snapshot);
        until(()=>b.ms>=760);
        if(mode!=='pair'&&mode!=='idle'){
          push(sign);push(sign);assert.equal(b.polar.field,sign);
        }
        until(()=>b.polar?.pair||!b.polar);
        const first=Number(!['idle','pair'].includes(mode));
        assert.equal(b.hp,hp-1-first);
        if(b.polar){
          until(()=>b.ms>=850);
          assert.equal(b.polar.shards[0].sign,-sign);
          if(mode!=='idle'){
            push(mode==='far'?sign:-sign);
            if(b.hp>2)assert.equal(q.cue(b)[1],mode==='far'?'Other shard at risk':'Then switch signs');
            const old={...b},saved=JSON.stringify(old);
            until(()=>b.ms>=1040);
            const [near,far]=b.polar.shards;
            assert.equal(near.x>old.polar.shards[0].x,mode!=='far');
            assert.equal(far.x<old.polar.shards[1].x,mode!=='far');
            if(mode==='early')push(sign);
            if(mode==='stall'){
              // Alternate until the field expires. Neither sign may extend it.
              while(b.polar&&b.polar.end==null){
                push(-b.polar.field);
                for(let i=0;i<60/dt&&b.polar&&b.polar.end==null;i++)step();
              }
              assert.equal(b.polar.end,4600);
            }
            assert.equal(JSON.stringify(old),saved);
            b.polar=JSON.parse(JSON.stringify(b.polar));
            if(['both','pair','late'].includes(mode)){
              until(()=>b.polar.shards[0].hit);
              if(b.hp){
                const t=b.polar.shards[1].x/.39;
                minWindow=Math.min(minWindow,t);
                until(()=>!b.polar||b.polar.shards[1].at!=null||b.ms>=b.polar.shards[0].at+(mode==='late'?1800:400));
                if(b.polar)push(sign);
              }
            }
          }
          until(()=>!b.polar);
        }
        const pair={both:hard?3:2,far:hard?2:1,early:hard?2:1,late:1,idle:0,single:1,pair:hard?3:2,stall:0}[mode];
        const n=Math.min(hp-1,first+pair);
        assert.deepEqual([b.hp,p.polarDamage||0,p.hp,s.coinCount,s.soulCount],[hp-1-n,n,3,17,2],
          JSON.stringify({mode,hard,hz,rate,hp,b}));
        assert.equal(b.scrollRate,.46);
        if(!b.hp)assert.equal(b.phase,'fall');
        else if(mode==='stall')assert(b.follow&&b.phase==='gather');
        assert.equal(JSON.stringify(snapshot),json);runs++;
      }
  assert(minWindow>.6);
  console.log('Polar Shift',runs,'volleys. Shortest switch window after a 0.85 s opening:',Math.floor(minWindow*1000),'ms');
})().catch(err=>{console.error(err);process.exitCode=1;});
