'use strict';
const assert=require('node:assert/strict');
(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const sounds=[];
  global.window={GRIM_ACTION_AUDIO:{play:name=>sounds.push(name)}};
  const make=(meters,hard=false)=>{
    const a={meters,x:1120},p={x:1000,hp:3,grounded:true,thorn:a};
    const s={elapsed:0,speed:320,player:p,coins:[],campaign:{hard,goldBraid:true,thornVault:true},
      forestRoute:{snares:[a]},ui:{cutting:true},terrain:{anchorAt:x=>410-x*.03},
      puff(){},trailCounter(name){sounds.push(name);}};
    const trail=new ThornTrail(s);
    return {a,p,s,trail,b:trail.braid};
  };
  for(const reason of ['old','other','release','air','slide','miss','rush']){
    const {s,p,a,trail}=make(reason==='other'?294:111);
    if(reason==='old')s.campaign.goldBraid=false;
    if(reason==='release')s.ui.cutting=false;
    if(reason==='air')p.grounded=false;
    if(reason==='slide')s.lowProfile=true;
    if(reason==='rush')s.graveRush=true;
    trail.cut(()=>reason!=='miss');
    assert(!a.braiding,reason);
  }
  let trials=0;
  for(const [m,start] of [[111,74],[853,82],[1657,88]])for(const hard of [false,true])
    for(const fps of [30,60,90,120])for(const speed of [1,.48,.65])
      for(const release of [start-1,start,132,133]){
        sounds.length=0;
        const {a,p,s,trail,b}=make(m,hard);
        trail.cut(()=>true);
        const original=structuredClone(s.coins);
        assert(a.braiding);
        const step=()=>{s.elapsed+=1/fps;p.x+=speed*s.speed/fps;b.step(a);};
        while(p.x-a.launch+s.speed*speed/fps<release)step();
        p.x=a.launch+release;b.step(a);
        const good=release>=start&&release<=132;
        assert.equal(!!b.ready(a),good);
        b.release();
        assert(!a.braiding);
        if(!good){
          assert.deepEqual(s.coins,original);
          assert.equal(a.tied,undefined);
        }else{
          assert.equal(a.tied,p.x);
          assert.equal(sounds.filter(n=>n==='braid-cross').length,1);
          assert(s.coins.every(c=>!c.taken&&c.lane==='low'));
          assert(!p.goldBraids);
          // Only entering the three actual pickup boxes can finish the move.
          const collected=[];
          while(p.x<a.launch+255){
            step();
            for(const c of s.coins){
              if(!c.taken&&Math.abs(c.x-p.x)<34&&Math.abs(c.offset+43)<41){
                c.taken=true;trail.collect(c);
                collected.push(c.x-a.launch);
                assert.equal(p.goldBraids||0,collected.length===3?1:0);
              }
            }
          }
          assert.deepEqual(collected,[170,206,242]);
          b.collect(a);b.release();
          assert.equal(sounds.filter(n=>n==='braid-tie').length,1);
          assert.equal(p.goldBraids,1);
          assert.match(trail.result(),/Gold Braids 1\/3/);
          trail.reset(p);assert.equal(p.goldBraids,undefined);
        }
        trials++;
      }
  // Leave the loose trail pickup alone even if the last jump puts it
  // underneath the original low coin. A release earns nothing by itself.
  for(const dx of [140,170,196]){
    const {a,p,s,trail,b}=make(1657);
    trail.cut(()=>true);
    const loose={interval:2,x:a.launch+dx,taken:false};
    s.coins.push(loose);
    p.x=a.launch+120;b.step(a);b.release();
    p.x=a.launch+300;b.step(a);
    assert.deepEqual(s.coins.slice(0,3).map(c=>c.x-loose.x),[72,108,36]);
    assert.deepEqual(loose,{interval:2,x:a.launch+dx,taken:false});
    assert(!p.goldBraids);
  }
  console.log(trials,'Gold Braid window, collection and reset cases passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
