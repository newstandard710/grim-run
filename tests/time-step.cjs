'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const {stepWindow,passingThorn}=await import('../assets/campaign/time-step.js');
  const html=require('node:fs').readFileSync(require.resolve('../index.html'),'utf8');
  const core=html.match(/<script>\s*(\/\/ Deterministic, engine-independent [\s\S]+?)<\/script>/)[1];
  const heard=[];
  global.window={GRIM_ACTION_AUDIO:{play:name=>heard.push(name)}};
  require('node:vm').runInNewContext(core,{window});
  window.GRIM_CONFIG={damageInvulnerabilityMs:1100};
  let hits=0,misses=0;
  for(const [width,height] of [[344,882],[390,844],[680,320],[844,390],[1280,720]])
    for(const hard of [false,true])for(const dir of [-1,1])for(const hz of [30,60,90,120])
    for(const second of hard?[false,true]:[false]){
      const f=Object.create(ForestGuardian.prototype),dt=1000/hz;
      const c=f.campaign={hard,encounter:f,timeStep:true,manualFocus:true,scytheBite:true,gale:true,routeVersion:4};
      const s=f.scene={campaign:c,width,height,terrain:{anchorAt:()=>410},state:'playing',swingSequence:8,
        ui:{arenaDirection:0,showForestTime(state){this.clock=state;}},elapsed:0,puff(){},takeDamage(n){s.player.hp-=n;}};
      f.trail=new ThornTrail(s);
      const init=hp=>{
        const b=c.guardian={overhaul:2,standX:1000,phase:'burr',ms:0,hp,maxHp:hard?9:7,second,
          dir,anchor:dir>0?0:1,flash:0,facing:dir,armed:-1,spent:-1,pass:1,cuts:0,lastSwing:-1};
        const bounds=f.bounds(b);
        s.player={x:dir>0?bounds.right:bounds.left,hp:3,y:410,grounded:true,focusReady:true,attackMs:0};
        s.graveRush=null;s.lowProfile=false;c.timeStep=true;heard.length=0;
        for(let i=0;i<hz*2;i++){
          const q=stepWindow(f,b);
          if(q&&q.lead<490)break;
          f.step(dt);
        }
        assert(f.trail.spend());assert(!f.trail.spend(),'early repeat');
        for(let i=0;i<hz&&!stepWindow(f,b)?.ready;i++){
          f.trail.tick(dt);f.step(dt*.48);
        }
        f.trail.syncButton();assert.equal(s.ui.clock,'step',JSON.stringify({width,hard,dir,hz,second,b}));
        return b;
      };
      for(const hp of [1,2,4]){
        const b=init(hp),p=s.player,from=p.x,q=f.rollingThorn(b);
        assert(f.trail.spend());assert(!f.trail.spend());
        assert.equal(s.ui.clock,'empty');assert.equal(p.focusUses,1);
        assert.equal(p.invulMs,undefined);assert.equal(p.focusMs,0);
        assert((from-q.x)*dir>0&&(q.x-p.x)*dir>0);
        assert(Math.abs(passingThorn(f,b).x-q.x)<.01);
        assert.equal(b.hp,hp);assert.equal(b.facing,-dir);
        const before=b.step;
        f.cut(()=>false);assert.equal(b.hp,hp);
        f.strike(f.target());assert.equal(b.hp,hp);
        const rotated=width<500?844:344;
        s.width=rotated;f.resizeArena(b,p,width,rotated);
        f.step(dt);assert.equal(p.hp,3);
        assert(Math.abs(p.x-f.heart(b).x)<92);
        s.width=width;f.resizeArena(b,p,rotated,width);
        f.cut(box=>window.GRIM_CORE.overlaps(window.GRIM_CORE.attackBox(p.x,p.y),box));
        assert.equal(b.hp,Math.max(0,hp-2));assert.equal(p.stepDamage,Math.min(hp,2));
        assert(!before.damage,'Rewind record mutated');
        s.swingSequence++;f.cut(()=>true);assert.equal(p.stepDamage,Math.min(hp,2));
        assert.equal(heard.filter(x=>x==='step-strike').length,1);
        f.step(1100);assert.equal(b.phase,hp>2?'wind':'cleared');
        f.trail.reset(p);assert(!p.stepDamage&&!p.timeSteps);hits++;
      }
      for(const reason of ['old','spent','slide','jump','rush','trap','attack','hit','late','close','miss']){
        const b=init(4),p=s.player;
        if(reason==='old')c.timeStep=false;
        if(reason==='spent')p.focusMs=0;
        if(reason==='slide')s.lowProfile=true;
        if(reason==='jump')p.grounded=false;
        if(reason==='rush')s.graveRush={};
        if(reason==='trap')b.armed=1;
        if(reason==='attack')p.attackCooldownMs=20;
        if(reason==='hit')b.hit=true;
        if(reason==='late')p.x=f.rollingThorn(b).x;
        if(reason==='close'){b.ms=0;p.x=f.world(b,b.anchor)+dir*105;}
        if(reason==='miss'){
          assert(f.trail.spend());f.step(921);
          assert.equal(b.phase,hard&&!second?'hoof':'wind');assert(!b.step);
        }else assert(!f.trail.spend(),reason);
        assert.equal(b.hp,4);assert(!p.stepDamage);misses++;
      }
    }
  console.log(hits,'Time Step hits and rotations,',misses,'misses and exclusions passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
