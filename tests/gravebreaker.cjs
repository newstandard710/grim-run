'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {StoneGuardian}=await import('../assets/campaign/stone-pursuit.js');
  global.window={GRIM_CONFIG:{attackDurationMs:260,attackCooldownMs:405},
    GRIM_CORE:{makeRng:()=>({integer:lo=>lo})}};
  for(const hard of [false,true]){
    function setup(){
      const route=forestRoute(33,200,12,'foothills',6,hard);
      const rock={type:'rock',x:200+58*12,y:252};
      const p={x:rock.x-300,y:300,grounded:true,onSoulPlatform:false};
      const s={player:p,forestRoute:route,obstacles:[rock],width:844,height:390,speed:320,
        swingSequence:0,elapsed:0,coinCount:0,goldCollected:0,terrain:{anchorAt:()=>300},
        tips:[],swing(){this.swingSequence++;p.attackMs=260;},puff(){},trailCounter(){},
        destroyObstacle(o){o.destroyed=true;},refreshTrailFeedback(){},ui:{cutting:true}};
      const c=s.campaign={scene:s,hard,gravebreaker:true};
      const f=c.encounter=new StoneGuardian(c),g=f.breaker;
      g.mark(route,200,12);
      return {s,c,f,g,p,rock};
    }
    const {s,c,f,g,p,rock}=setup();
    const rocks=[...s.forestRoute.encounters].filter(([,o])=>o.seam);
    assert.deepEqual(rocks.map(([x])=>(x-200)/12),[58,482,1138,1910,3110]);
    assert(rocks.every(([,o])=>o.type==='rock'));
    assert(!s.forestRoute.encounters.get(200+1700*12).seam);
    for(const block of ['lowProfile','graveRush']){
      s[block]=true;assert(!g.begin());s[block]=false;
    }
    p.grounded=false;assert(!g.begin());p.grounded=true;
    p.stone={};assert(!g.begin());delete p.stone;
    assert(g.begin());s.elapsed=.08;g.release();assert(!p.breaker);
    f.cut(()=>true);assert(!rock.destroyed&&s.swingSequence===1);
    assert(g.begin());p.grounded=false;g.step();assert(!p.breaker);p.grounded=true;
    assert(g.begin());p.x=rock.x-160;s.elapsed+=.45;g.step();
    const charged={...p};
    assert(charged.breaker.lit&&!g.hit(()=>true));
    s.ui.cutting=false;assert.equal(g.cue().text,'Tap Cut now');
    g.release();assert(!charged.breaker.queued&&p.breaker.queued);
    assert(!g.hit(()=>true));p.x=rock.x-106;g.step();
    assert(p.breaker.swing&& !g.hit(()=>false));
    assert(g.hit(box=>box.x<rock.x&&box.x+box.width>rock.x));
    assert(rock.destroyed&&!g.hit(()=>true));
    assert.deepEqual([p.rocksSplit,s.coinCount,s.goldCollected],[1,1,1]);
    rock.destroyed=false;Object.assign(p,charged);
    p.x=rock.x-72;g.step();g.release();assert(!p.breaker&&!rock.destroyed);
    f.enter();
    const b=c.guardian;
    Object.assign(b,{phase:'wind',attack:'sweep'});assert(!g.begin());
    b.attack='ridge';b.follow='sweep';b.hp=1;
    assert(g.begin());s.elapsed+=.55;b.ms=f.duration(b)-300;g.step();g.release();
    b.ms=f.duration(b)-195;g.step();
    assert(!g.hit(()=>false));assert.equal(b.hp,1);
    f.cut(()=>true);f.cut(()=>true);
    assert.deepEqual([b.hp,b.phase,b.follow,p.breakerDamage,s.goldCollected],[0,'stagger','',1,1]);
    f.step(f.duration(b));assert.equal(b.phase,'fall');
    const ordinary=setup();
    ordinary.rock.x=200+1700*12;ordinary.p.x=ordinary.rock.x-230;
    assert(!ordinary.g.begin());
  }
  console.log('Gravebreaker passed both routes, eligibility, taps, cancellation, charge restore, real hit requirement and last HP.');
})().catch(e=>{console.error(e);process.exitCode=1;});
