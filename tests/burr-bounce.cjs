'use strict';
const assert=require('node:assert/strict');
(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const html=require('node:fs').readFileSync(require.resolve('../index.html'),'utf8');
  global.window={};
  require('node:vm').runInNewContext(html.match(/<script>\s*(\/\/ Deterministic, engine-independent [\s\S]+?)<\/script>/)[1],{window});
  const sounds=[];
  window.GRIM_ACTION_AUDIO={play:name=>sounds.push(name)};
  const s={terrain:{anchorAt:x=>340+20*Math.sin(x/340)},puff(){},speed:320};
  const trail=new ThornTrail(s),move=trail.bounce;
  function reset(m=294,hard=false){
    s.campaign={burrBounce:true,hard,study:{}};
    s.forestRoute=forestRoute(33,200,12,'forest',4,hard,true,true);
    s.elapsed=0;s.graveRush=null;s.coins=[];sounds.length=0;
    const thorn={...s.forestRoute.snares.find(k=>k.meters===m),action:'evade'};
    const x=thorn.x+(hard?192:240);
    return s.player={x,y:s.terrain.anchorAt(x)-97,jumpsUsed:1,grounded:false,hp:3,thorn};
  }
  for(const fields of [{grounded:true},{jumpsUsed:0},{airJumpUsed:true},{hovering:true},{hp:0},
      {sail:{}},{vine:{}},{thread:{}},{holdSlide:true}]){
    Object.assign(reset(),fields);
    assert(!move.press(),JSON.stringify(fields));
  }
  for(const fields of [{action:'miss'},{action:'cut'},{action:'rush'},{burr:'guard'},{burr:'hit'},{paired:false}]){
    Object.assign(reset().thorn,fields);
    assert(!move.press(),JSON.stringify(fields));
  }
  reset(2400);assert(!move.press());
  reset();s.campaign.burrBounce=false;assert(!move.press());
  reset();s.graveRush={};assert(!move.press());
  reset();s.campaign.guardian={};assert(!move.press());
  const low=reset();low.y=s.terrain.anchorAt(low.x)-54;assert(!move.press());
  const early=reset();early.x-=100;assert(!move.press());
  const late=reset();late.x+=90;assert(!move.press());
  let trials=0;
  for(const hard of [false,true])for(const [m,max] of [[294,1],[1302,2],[1657,3]])
    for(const hz of [30,60,90,120])for(const rate of [1,.75,.65,.55,.45])
      for(const wait of [0,.10,.19])for(let hits=1;hits<=max;hits++){
        const p=reset(m,hard),step=()=>{
          s.elapsed+=1/hz;p.x+=s.speed*rate/hz;move.ride();move.tick();
        };
        for(let i=1;i<=hits;i++){
          if(i>1){
            while(p.bounce&&!move.ready())step();
            for(let j=0;j<Math.round(hz*wait);j++)step();
          }
          assert(move.press());
          assert(!move.press());
          const dive=p.bounce;
          assert.equal(s.coins.length,i-1);
          while(p.bounce?.dive)step();
          assert.equal(dive.count,i-1,'snapshot retained its pending stomp');
          assert.equal(p.bounceGold,i);
          assert.equal(p.y,s.terrain.anchorAt(p.x)-36);
          assert(p.velocityY<0);
          assert.equal(s.coins.length,i);
          assert.equal(sounds.at(-1),'bounce-'+i);
        }
        p.holdSlide=true;
        while(p.bounce){assert(!move.press());step();}
        assert.equal(p.bounceBest,hits);
        assert.equal(s.coins.length,hits);
        assert.equal(s.campaign.study.choices.length,hits+(hits<max?1:0));
        assert.match(trail.result(),/Burr Bounce/);
        trail.reset(p);
        assert(!p.bounceBest&&!p.bounceGold&&!p.bounceHit&&!p.bounce);
        trials++;
      }
  console.log(trials+' Burr Bounce chains, including early exits, held inputs and slowed travel.');
})().catch(e=>{console.error(e);process.exitCode=1;});
