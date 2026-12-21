'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');

(async()=>{
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  const {hartPose,chargeBurr}=await import('../assets/campaign/forest-hunt-art.js');
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
  const core=html.match(/<script>\s*(\/\/ Deterministic, engine-independent [\s\S]+?)<\/script>/)[1];
  const heard=[];
  global.window={GRIM_ACTION_AUDIO:{play:name=>heard.push(name)}};
  require('node:vm').runInNewContext(core,{window});
  window.GRIM_CONFIG={damageInvulnerabilityMs:1100};
  let runs=0,blocks=0;
  for(const [width,height] of [[344,882],[390,844],[680,320],[844,390],[1280,720]])
    for(const hard of [false,true])for(const dir of [-1,1])for(const hz of [30,60,90,120])
    for(const rate of [1,.48]){
      const f=Object.create(ForestGuardian.prototype),dt=1/hz;
      const c=f.campaign={hard,burrGuard:true,burrRam:true,routeVersion:4};
      const s=f.scene={campaign:c,width,height,terrain:{anchorAt:()=>400},state:'playing',
        ui:{arenaDirection:-dir},elapsed:0,trailCounter(){},puff(){},takeDamage(n,kind){
          if(!f.trail.guard.block(kind))this.player.hp-=n;
        }};
      f.trail=new ThornTrail(s);
      const init=hp=>{
        const b=c.guardian={overhaul:2,standX:1000,phase:'bound',ms:0,hp,dir,anchor:dir>0?0:1,
          flash:0,facing:-dir,armed:-1,spent:-1,pass:0,cuts:0};
        s.player={x:f.world(b,.5)+dir*(width*.24>220?width/2-220:width*.26),
          hp:3,y:400,guardShell:{at:-1},grounded:true};
        heard.length=0;
        return b;
      };
      for(const hp of [hard?9:7,2]){
        const b=init(hp),p=s.player;
        for(let i=0;i<hz*5&&b.phase==='bound';i++){
          f.move(dt);f.step(dt*rate*1000);
          if(b.phase==='bound')assert(!p.ramDamage&&p.guardShell,JSON.stringify({width,hz,dir,hard,rate,b,p}));
        }
        assert.equal(p.ramDamage,Math.min(hp,3),JSON.stringify({width,hz,dir,hard,rate,b,p}));
        assert.equal(p.hp,3);assert(!p.guardShell);assert.equal(b.hp,hp-p.ramDamage);
        assert.equal(b.phase,b.hp?'snag':'fall');
        assert.equal(heard.filter(n=>n==='burr-ram').length,1);
        const saved=JSON.parse(JSON.stringify(b)),x=p.x;
        f.move(dt);assert.equal(p.x,x);
        const start=hartPose(f,b);
        for(const ms of [0,75,190,370]){
          const pose=hartPose(f,{...saved,ms});
          assert(Number.isFinite(pose.x+pose.y+pose.angle));
          assert((pose.u-start.u)*dir<=1e-8);
        }
        if(b.hp){
          s.ui.arenaDirection=dir;f.move(dt);assert.notEqual(p.x,x);
          s.ui.arenaDirection=-dir;
          f.step(480);assert.equal(b.phase,'open');assert(b.caught);
          for(let i=1;i<=2;i++){s.swingSequence=i;f.cut(()=>true);}
          assert.equal(b.phase,'rise');assert.equal(b.hp,hp-5);
          f.step(760);assert.equal(b.ramDamage,undefined);
        }else{f.step(1100);assert.equal(b.phase,'cleared');}
        f.trail.reset(p);assert.equal(p.ramDamage,undefined);runs++;
      }
      // Isolate the final stride at the real edge of standing contact.
      for(const [distance,damage] of [[.03,1],[.11,2],[.23,3]]){
        const b=init(7),p=s.player;
        b.ms=f.duration(b)*.5;
        const pose=hartPose(f,b),q=chargeBurr(f,pose);
        p.x=q.x+dir*(20+distance*f.span());
        f.move(distance*f.span()/f.moveSpeed());
        f.contact(b,q,true,pose.u);
        assert.equal(p.ramDamage,damage);
        assert.equal(b.hp,7-damage);runs++;
      }
      for(const kind of ['old','stop','turn','cut','jump','trap','no shield','slide','rush','invulnerable']){
        const b=init(7),p=s.player;
        f.move(dt);
        if(kind==='old')c.burrRam=false;
        if(kind==='stop')s.ui.arenaDirection=0;
        if(kind==='turn')s.ui.arenaDirection=dir;
        if(kind==='cut')p.attackMs=135;
        if(kind==='jump')p.grounded=false;
        if(kind==='trap')b.armed=0;
        if(kind==='no shield')delete p.guardShell;
        if(kind==='slide')s.lowProfile=true;
        if(kind==='rush')s.graveRush=true;
        if(kind==='invulnerable')p.invulMs=50;
        f.move(dt);
        const pose=hartPose(f,b),q=chargeBurr(f,pose);
        p.x=q.x;
        f.contact(b,q,true,pose.u);
        assert.equal(b.hp,7);assert(!p.ramDamage);
        assert.equal(p.hp,kind==='no shield'?2:3);
        if(['slide','rush','invulnerable'].includes(kind))assert(p.guardShell);
        else if(kind!=='no shield')assert.equal(p.guardsBroken,1);
        c.burrRam=true;s.lowProfile=false;s.graveRush=false;s.ui.arenaDirection=-dir;blocks++;
      }
    }
  console.log(runs,'Burr Ram hits and',blocks,'ordinary blocks, misses and cancellations passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
