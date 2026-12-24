'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const {drawBloom,strikeMs}=await import('../assets/campaign/bloom-trap.js');
  const {bloomX}=await import('../assets/campaign/barkfall.js');
  const html=require('node:fs').readFileSync(require.resolve('../index.html'),'utf8');
  const core=html.match(/<script>\s*(\/\/ Deterministic, engine-independent [\s\S]+?)<\/script>/)[1];
  const sounds=[];
  global.window={GRIM_ACTION_AUDIO:{play:name=>sounds.push(name)},GRIM_CONFIG:{damageInvulnerabilityMs:1100}};
  require('node:vm').runInNewContext(core,{window});
  const g=new Proxy({},{get:()=> (...args)=>{assert(args.every(Number.isFinite));return g;}});
  let hits=0,misses=0;
  for(const [width,height] of [[344,882],[680,320],[844,390],[1280,720]])
    for(const hard of [false,true])for(const dir of [-1,1])for(const hz of [30,60,90,120])
    for(const rate of [1,.48]){
      const dt=1000*rate/hz, f=Object.create(ForestGuardian.prototype);
      const c=f.campaign={hard,bloomTrap:true,gale:true,routeVersion:4};
      const s=f.scene={campaign:c,width,height,state:'playing',terrain:{anchorAt:()=>400},
        puff(){},takeDamage(n){this.player.hp-=n;},elapsed:0};
      f.trail=new ThornTrail(s);
      f.grove={burr(q){assert(q.radius>0&&Number.isFinite(q.x));}};
      function start(hp=3){
        const maxHp=hard?9:7;
        const b=c.guardian={overhaul:2,standX:1000,phase:'rise',caught:true,hp,maxHp,ms:400,
          dir:-dir,anchor:.4,flash:0,armed:0,pass:0,bark:Array(maxHp-hp).fill(null),barkMs:1200};
        s.player={hp:3,x:f.world(b,.5),y:400,grounded:true,holdSlide:true,attackMs:0,invulMs:0};
        s.lowProfile=true;s.graveRush=null;c.bloomTrap=true;sounds.length=0;
        assert.equal(bloomX(f,b,1),s.player.x);
        return b;
      }
      function until(phase){
        for(let i=0;i<5000/dt&&c.guardian.phase!==phase;i++)f.step(dt);
        assert.equal(c.guardian.phase,phase);
      }
      for(const hp of [1,3])for(const offset of [-28,0,28]){
        const b=start(hp),p=s.player;
        p.x+=offset;
        for(let i=0;i<Math.ceil(240/dt);i++)f.step(dt);
        assert.equal(b.bloomMs,240);
        p.holdSlide=false;
        until('hoof');assert.equal(b.dir,dir);
        if(!offset)p.x+=dir*width*.19; // Walk away after planting.
        until('bloom');assert.equal(p.hp,3);
        assert.equal(b.hp,hp);assert.equal(b.loft,undefined);
        const saved={...b};
        while(b.ms+dt<strikeMs)f.step(dt);
        assert.equal(b.hp,hp);
        const other=width<500?844:344;
        s.width=other;f.resizeArena(b,p,width,other);
        f.step(dt);assert.equal(b.hp,hp-1);
        s.width=width;f.resizeArena(b,p,other,width);
        assert.equal(p.bloomDamage,1);
        assert.deepEqual(sounds.filter(n=>!n.startsWith('guardian-')),['bridge-sprout','burr-catch','root-burst']);
        until(hp===1?'cleared':'wind');
        assert.equal(b.hp,hp-1);assert.equal(p.bloomDamage,1);
        assert.equal(saved.hp,hp);assert.equal(saved.ms,0);
        assert.equal(b.bloomU,undefined);
        f.trail.reset(p);assert.equal(p.bloomDamage,undefined);
        hits++;
      }
      for(const reason of ['old','unripe','early release','off center','left early','jump','rush','cut','late','second','turn']){
        const b=start(),p=s.player;
        if(reason==='old')c.bloomTrap=false;
        if(reason==='unripe')b.bark[1]={at:b.barkMs};
        if(reason==='early release'||reason==='left early'){
          for(let i=0;i<Math.ceil(240/dt)-1;i++)f.step(dt);
          if(reason==='early release')p.holdSlide=false;
          else p.x+=40;
        }
        if(reason==='off center')p.x-=29;
        if(reason==='jump')p.grounded=false;
        if(reason==='rush')s.graveRush={};
        if(reason==='cut')p.attackMs=140;
        if(reason==='turn')b.caught=false;
        if(reason==='late'||reason==='second'){
          b.phase='hoof';b.second=reason==='second';
          b.ms=f.duration(b)-(b.second?400:160);
        }
        for(let i=0;i<Math.ceil(300/dt);i++)f.step(dt);
        assert(!sounds.includes('bridge-sprout'),reason);
        assert(!p.bloomDamage);misses++;
      }
      // The action belongs to the first roll only. Neither a spent roll
      // nor another counter can trigger a trap on the following pass.
      for(const phase of ['wind','return','timeStep','reap','burr']){
        const b=start();b.bloomMs=240;b.phase=phase;b.ms=0;b.hit=true;
        if(phase==='reap')f.trail.wave.step=()=>{};
        if(phase==='timeStep')b.step={roll:1};
        f.step(dt);
        assert.equal(b.bloomMs,undefined,phase);assert(!s.player.bloomDamage);
      }
      const b=start();
      for(const reducedMotion of [false,true]){
        s.reducedMotion=reducedMotion;
        for(const phase of ['rise','hoof','burr','bloom']){
          b.phase=phase;b.bloomU=.32;
          for(const ms of [0,96,258,419,420,610,839]){
            b.ms=ms;b.bloomMs=Math.min(ms,240);
            const saved=JSON.stringify(b);
            drawBloom(f,b,g);
            assert.equal(JSON.stringify(b),saved);
          }
        }
      }
    }
  console.log('Bloom Trap', {hits,misses});
})().catch(e=>{console.error(e);process.exitCode=1;});
