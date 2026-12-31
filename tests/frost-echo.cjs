'use strict';
const assert=require('node:assert/strict');
global.window={GRIM_CONFIG:{pxPerMeter:12,reaperXRatio:.32},GRIM_CORE:{makeRng:()=>({integer:lo=>lo})}};

(async()=>{
  const {FrostCrown}=await import('../assets/campaign/frost-duel.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  let tested=0;
  function setup(seed,hard,m,hp){
    const route=forestRoute(seed,200,12,'tundra',5,hard),x=200+12*m;
    const p={x,y:320,hp:3,grounded:true,nextWisp:route.wisps.indexOf(x)+1,wispMs:315};
    const s={player:p,forestRoute:route,state:'playing',width:seed%2?344:844,height:seed%2?882:390,
      terrain:{anchorAt:()=>320},elapsed:0,coinCount:4,goldCollected:8,bullets:[],tips:[],puff(){},trailCounter(){}};
    const c=s.campaign={scene:s,frostEcho:true,hard,piercingBolt:true,packHunt:true};
    const f=new FrostCrown(c);
    if(hp){
      f.prepare=()=>{};f.enter();
      Object.assign(c.guardian,{phase:'open',hp,ms:155});
    }else assert(p.nextWisp);
    return {s,p,f,c,b:c.guardian,aim:f.target()};
  }
  for(const hard of [false,true])for(let seed=1;seed<=64;seed++){
    const dt=1000/[30,60,90,120][seed%4];
    for(const [m,n,hp] of [[45,1],[1330,2],[2875,3],[0,hard?4:3,hard?9:7],[0,1,3]]){
      const {s,p,f,c,b,aim}=setup(seed,hard,m,hp);
      if(seed%2){
        s.bullets.push({kind:'frost',campaignTarget:aim.id});
        f.cast();assert.equal(p.echo.queued,aim.id);s.bullets.length=0;
      }
      const pierce=!b&&seed%3===0;
      f.strike(aim,pierce);
      if(seed%2===0){assert(p.echo.offer);f.cast();}
      assert(p.echo.active);assert.equal(f.target(),null);
      const first=p.echo,freeze=JSON.stringify(first);
      const tick=()=>{
        const t=(p.echo.ms+dt)/1000;
        p.y=320-Math.max(0,610*t-775*t*t);
        if(b)f.step(dt);else f.crossing(dt);
      };
      for(let i=0;i<2&&p.echo;i++){
        if(!i&&n===2)continue;
        while(p.echo&&p.echo.ms<(i?1030:390))tick();
        if(!p.echo)break;
        assert.match(f.echo.cue().text,/Cut now/);
        const gold=s.coinCount,left=b?.hp;
        f.cast();
        const saved=p.echo;
        f.cast();assert.equal(p.echo,saved);
        tick();assert.equal(gold,s.coinCount);assert.equal(b?.hp,left);
        p.echo=JSON.parse(JSON.stringify(p.echo));
        assert(!saved.slash.paid);
      }
      while(p.echo&&p.echo.ms<4200)tick();
      assert(!p.echo);
      assert.equal(JSON.stringify(first),freeze,'Rewind frame changed');
      assert.deepEqual([p.hp,s.coinCount,s.goldCollected],[3,4+(b?0:n)+Number(pierce),8+(b?0:n)+Number(pierce)]);
      if(b)assert.deepEqual([p.echoDamage,b.hp,b.phase],[n,hp-2-n,hp-2===n?'fall':'struck']);
      else assert.equal(p.echoGold,n);
      tested++;
    }
  }
  for(const mode of ['timeout','old','rush','late','twins','lost bolt','quiver','lethal','untagged','partial','miss']){
    const {p,s,f,c,b,aim}=setup(1,false,mode==='untagged'?238:1330,mode==='quiver'?7:mode==='lethal'?2:0);
    if(mode==='rush')s.graveRush={};
    if(mode==='old')c.frostEcho=false;
    if(mode==='late')p.x+=601;
    if(mode==='twins'){p.twins={};assert.equal(f.echo.track(),undefined);continue;}
    if(mode==='quiver'){p.iceStock=2;c.iceQuiver=true;}
    if(mode==='lost bolt'){
      s.bullets=[{kind:'frost',campaignTarget:aim.id}];f.cast();s.bullets=[];f.echo.expire(10);
    }else f.strike(aim);
    if(mode==='timeout'){assert(p.echo.offer);f.echo.expire(761);}
    if(mode==='partial'||mode==='miss'){
      f.cast();
      p.y=mode==='partial'?275:320;
      f.crossing(25);f.cast();
      for(let i=0;i<180&&p.echo;i++)f.crossing(25);
      assert.equal(s.coinCount,mode==='partial'?5:4);
    }
    assert(!p.echo,mode);
    if(b)assert.equal(b.phase,mode==='quiver'?'quiver':'fall');
  }
  console.log('Frost Echo passed',tested,'encounters and 11 edge cases.');
})().catch(e=>{console.error(e);process.exitCode=1;});
