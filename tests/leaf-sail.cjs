'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  global.window={GRIM_CONFIG:{pxPerMeter:12}};
  function setup(m=70){
    const p={x:200+12*m,y:286,jumpsUsed:1,velocityY:-160,attackCooldownMs:0};
    const s={player:p,startX:200,distance:m,terrain:{anchorAt:()=>400},elapsed:0,
      speed:320,ui:{cutting:true},campaign:{leafSail:true},coins:[],puff(){}};
    const trail=new ThornTrail(s);
    return {s,p,trail,sail:trail.sail};
  }
  for(const reason of ['legacy','boss','later','rush','ground','short','tuck','hover','wings','tap','miss','spent']){
    const {s,p,sail}=setup(reason==='later'?368:70);
    if(reason==='legacy')delete s.campaign.leafSail;
    if(reason==='boss')s.campaign.guardian={};
    if(reason==='rush')s.graveRush={};
    if(reason==='ground')p.grounded=true;
    if(reason==='short')p.y=361;
    if(reason==='tuck')s.lowProfile=true;
    if(reason==='hover')p.hovering=true;
    if(reason==='wings')p.airJumpUsed=true;
    if(reason==='tap')s.ui.cutting=false;
    if(reason==='spent')p.lastDraft=70;
    sail.cut(()=>reason!=='miss');
    assert(!p.sail,reason);
  }
  let flights=0;
  for(const [m,goal,prize] of [[70,87.5,1],[683,704.5,1],[1523,1539,1],[1523,1554,2]])
    for(const hz of [30,60,120])for(const slow of [1,.45])for(const mode of ['early','edge','hit','late'])
      for(const height of [62,120,168]){
        const {s,p,trail,sail}=setup(m);
        const x=p.x;p.x-=71;p.y=400-height;
        sail.cut(()=>true);assert(p.sail);
        const first=p.sail,copy=structuredClone(first);
        assert.equal(trail.speed(),1.22);
        const advance=()=>{
          p.x+=s.speed*slow*trail.speed()/hz;s.elapsed+=1/hz;s.distance=(p.x-200)/12;
          sail.ride();
          if(m===70&&p.x>=x-22&&p.x<=x+81)assert(p.y<=s.terrain.anchorAt(p.x)-48,'clip on an early release');
          assert(s.elapsed<5);
        };
        if(mode==='early')sail.fold();
        while(p.sail.to==null){
          if(mode==='hit'&&p.x+84>=200+goal*12||mode==='edge'&&sail.cue().text.startsWith('Release')&&
            (prize===1||sail.cue().text==='Release · 2 Gold'))sail.fold();
          else advance();
        }
        assert.equal(s.coins.length,0,'folding does not pay');
        assert.deepEqual(first,copy);
        const folded=p.sail;
        sail.fold();assert.equal(p.sail,folded);
        assert.equal(trail.speed(),1);
        p.sail=JSON.parse(JSON.stringify(folded));
        // The anchor shifts under the saved height on a rotation.
        s.terrain.anchorAt=()=>440;p.y+=40;
        while(p.y<440)advance();
        sail.land();
        const want=mode==='hit'||mode==='edge'?prize:0;
        assert.equal(s.coins.length,want);
        assert(s.coins.every(coin=>coin.kind==='sail'&&!coin.taken&&coin.x===p.x));
        assert.equal(p.sailGold||0,want);
        assert(!p.sail);
        trail.reset(p);assert(!p.sailHit&&!p.lastDraft&&!p.sailGold);
        flights++;
      }
  console.log('Leaf Sail passed',flights,'flights and 12 exclusions.');
})().catch(e=>{console.error(e);process.exitCode=1;});
