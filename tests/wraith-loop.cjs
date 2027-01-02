'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
global.window={};
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
  if(/window\.GRIM_CONFIG =|scope\.GRIM_CORE =|scope\.GRIM_TERRAIN=/.test(js))vm.runInNewContext(js,{window});

(async()=>{
  const {WraithLoop}=await import('../assets/campaign/wraith-loop.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {GRIM_CONFIG:C,GRIM_CORE:core}=window;
  let flights=0,shortest=Infinity;
  for(const hard of [false,true])for(let seed=1;seed<=32;seed++){
    const route=forestRoute(seed,200,12,'forest',4,hard,true,true);
    const terrain=window.GRIM_TERRAIN.makeTerrain(seed,320,200,12,route);
    for(const hz of [30,60,90,120])for(const [m,hold,cut,expected] of [
      [154,250,null,1],[154,0,null,0],[456,0,null,2],[456,80,null,2],[456,250,null,0],
      [1395,250,340,2],[1395,250,500,3],[1395,250,null,0],[1416,250,610,3]
    ]){
      const rear={m,low:m===456,double:m>1000};
      const x=200+(m+(rear.double?31:16)+seed%7)*12;
      const p={x,y:terrain.groundAt(x),hp:3,grounded:true,slowMs:seed%2?500:0};
      const s={terrain,player:p,speed:core.runSpeed(Math.min(m,800)),campaign:{},elapsed:0,
        coins:[],trailCounter(){},powerManager:{slowEffect:()=>({multiplier:.45})}};
      const loop=new WraithLoop({s,observe(){}});
      loop.offer(rear);assert(!p.wraithLoop);
      s.campaign.wraithLoop=true;
      loop.offer(rear);
      if(rear.double){
        assert(!p.wraithLoop,'rear hit alone cannot open a double');
        loop.offer({m,hit:m+15});
      }
      const offered=p.wraithLoop;
      s.elapsed=1.51;loop.tick();assert(!p.wraithLoop);
      p.wraithLoop=offered;s.elapsed=1.1;
      p.grounded=false;p.y--;loop.jump();
      if(m===154)s.coins.push({kind:'free',x:x+76,baseY:terrain.anchorAt(x+76),offset:-43,taken:false});
      let age=0,vy=C.jumpVelocity,focus=0,prior;
      for(let i=0;i<2*hz;i++){
        const a=p.wraithLoop;
        if(a?.paid!=null)break;
        const dt=1/hz;
        if(a?.focus)focus+=dt/.42;
        if(cut!=null&&age>=cut&&a.closed==null){
          loop.cut();
          const saved=p.wraithLoop;loop.cut();assert.equal(p.wraithLoop,saved);
        }
        if(age>=hold)vy=core.cutJumpVelocity(vy,age,false,C.jumpCutVelocity,C.jumpCutWindowMs);
        age+=dt*1000;s.elapsed+=dt;
        p.x+=s.speed*loop.speed()*dt*(p.slowMs>0?.45:1);
        p.slowMs=Math.max(0,p.slowMs-dt*1000);
        p.y+=vy*dt;vy+=C.gravity*dt;
        if(p.y>=terrain.groundAt(p.x)){p.grounded=true;p.y=terrain.groundAt(p.x);}
        if(!prior&&age>=180)prior=[a,JSON.stringify(a)];
        loop.tick();
      }
      assert.equal(p.wraithLoop.paid,expected,JSON.stringify({m,hold,cut,seed,hz,age}));
      assert.equal(JSON.stringify(prior[0]),prior[1],'airborne snapshot was changed');
      assert(!offered.path);
      const closed=p.wraithLoop;
      for(let i=0;i<5;i++){s.elapsed+=.04;loop.tick();}
      assert.equal(s.coins.filter(c=>c.kind==='loop').length,expected);
      assert.equal(p.loopGold||0,expected);
      if(expected&&m===154)assert.equal(s.coins[0].x,p.x);
      if(rear.double&&cut==null)shortest=Math.min(shortest,focus);
      assert.equal(closed.paid,expected);
      s.elapsed+=.4;loop.tick();assert(!p.wraithLoop);
      for(const interrupt of [{graveRush:true},{campaign:{guardian:{}}},{player:{wraithLoop:offered,hp:0}}]){
        const scene={...s,player:{...p,wraithLoop:offered},...interrupt};
        new WraithLoop({s:scene}).tick();
        assert(!scene.player.wraithLoop);
      }
      flights++;
    }
  }
  assert(shortest>.48);
  console.log('Wraith Loop',{flights,shortestCutWindowMs:Math.round(shortest*1000)});
})().catch(error=>{console.error(error);process.exitCode=1;});
