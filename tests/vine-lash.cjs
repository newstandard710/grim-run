'use strict';
const assert=require('node:assert/strict');
(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const heard=[];
  global.window={GRIM_CONFIG:{pxPerMeter:12},GRIM_ACTION_AUDIO:{play:id=>heard.push(id)}};
  const html=require('node:fs').readFileSync(require.resolve('../index.html'),'utf8');
  const core=html.match(/<script>\s*(\/\/ Deterministic, engine-independent [\s\S]+?)<\/script>/)[1];
  require('node:vm').runInNewContext(core,{window});
  let wins=0,skips=0;
  for(const hard of [false,true]){
    const route=forestRoute(33,200,12,'forest',4,hard,true,true);
    const gate=route.gales.at(-1).gate;
    for(const [row,m] of [257,815,2307].entries()){
      const x=200+m*12;
      const s={startX:200,forestRoute:route,terrain:{anchorAt:()=>400},puff(){},
        destroyObstacle(o){o.destroyed=true;},trailCounter(name){heard.push(name);}};
      const t=new ThornTrail(s);
      function setup(){
        const p={x:x-110,y:280,jumpsUsed:1,jumpAgeMs:350,attackCooldownMs:0,hp:3};
        if(row)p.vine={row,index:row-1,swing:1};
        const branch={type:'branch',x:gate};
        Object.assign(s,{player:p,elapsed:0,coins:[],speed:320,swingSequence:2,graveRush:null,lowProfile:false,
          campaign:{hard,vineSwing:true,vineLash:true},distance:(p.x-200)/12,obstacles:[branch,{type:'branch',x:gate+80}]});
        heard.length=0;
        return p;
      }
      for(const mode of ['legacy','rush','guardian','tuck','feet','cooldown','early','late','whiff','wrong swing','cancel']){
        const p=setup();
        if(mode==='legacy')s.campaign.vineLash=false;
        t.vines.cut(()=>true);
        if(mode==='legacy'){assert(!p.lash);skips++;continue;}
        assert(p.lash);
        s.elapsed=mode==='early'?.3:mode==='late'?.71:.45;
        if(mode==='rush')s.graveRush={};
        if(mode==='guardian')s.campaign.guardian={};
        if(mode==='tuck')s.lowProfile=true;
        if(mode==='feet')p.grounded=true;
        if(mode==='cooldown')p.attackCooldownMs=1;
        s.swingSequence++;
        t.lash.begin();
        if(mode==='wrong swing')s.swingSequence++;
        t.lash.cut(()=>mode!=='whiff');
        if(mode==='cancel'){
          assert(p.lash.hook!=null);
          s.graveRush={};t.lash.step();assert(!p.lash);
        }else assert.equal(p.lash.hook,undefined,mode);
        assert(!p.vineLashes&&!s.obstacles[0].destroyed);
        skips++;
      }
      for(const hz of [30,47,60,90,120,144])for(const tap of [.42,.5,.6,.65])for(const resize of [false,true]){
        const p=setup();t.vines.cut(()=>true);
        const catchFrame=p.vine,offer=p.lash;
        assert.equal(s.coins.length,row+1);
        let cast;
        for(let frame=1;frame<2*hz&&!p.vineLashes;frame++){
          const age=s.elapsed=frame/hz;
          if(age>=tap&&!cast){
            assert.equal(t.lash.cue().control,'attack');
            s.swingSequence++;t.lash.begin();cast=p.lash;
          }
          if(cast&&age-cast.cast>=.12)t.lash.cut(()=>true);
          if(p.vine.released)p.x+=s.speed/hz;
          else{t.vines.move();t.vines.ride();}
          if(resize&&p.vine.pull!=null)s.terrain.anchorAt=()=>610;
          t.lash.step();
        }
        assert.equal(p.vineLashes,1);
        assert.equal(p.x,offer.x);
        assert.equal(s.coins.filter(c=>c.kind==='lash').length,1);
        assert.equal(s.terrain.anchorAt(p.x)-p.y,[15,48,77][row]);
        assert(!catchFrame.pull&&!offer.cast&&!cast.hook);
        assert.deepEqual(heard,['vine-'+(row+1),'lash-snap','lash-hit']);
        const hit=p.lash;
        p.grounded=true;delete p.vine;
        p.x=gate-148;p.gale={gate,missed:true};t.lash.step();
        assert(!s.obstacles[0].destroyed);
        p.x+=10;t.lash.step();t.lash.step();
        assert.equal(!!s.obstacles[0].destroyed,row===2);
        assert.equal(!!p.gale.done,row===2);
        assert(!s.obstacles[1].destroyed&&hit.burst==null);
        assert.equal(heard.filter(id=>id==='lash-break').length,Number(row===2));
        assert.match(t.result(),/Vine Lash · 1 Gold/);
        t.reset(p);assert(!p.lash&&!p.vineLashes);
        s.terrain.anchorAt=()=>400;
        wins++;
      }
    }
  }
  console.log('Vine Lash passed',wins,'pulls and',skips,'exclusions');
})().catch(e=>{console.error(e);process.exitCode=1;});
