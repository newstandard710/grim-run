'use strict';
const assert=require('node:assert/strict');
(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const audio=[];
  global.window={GRIM_CONFIG:{pxPerMeter:12},GRIM_ACTION_AUDIO:{play:id=>audio.push(id)}};
  const rows=[[257],[789,815],[2251,2279,2307]];
  function setup(m){
    const x=m*12-110;
    const player={x,y:280,jumpsUsed:1,jumpAgeMs:340,attackCooldownMs:0};
    const s={campaign:{vineSwing:true},forestRoute:{snares:[]},terrain:{anchorAt:()=>400},
      player,speed:320,distance:x/12,startX:0,elapsed:12,coins:[],swingSequence:1,puff(){}};
    const trail=new ThornTrail(s);
    return {s,p:player,trail,v:trail.vines};
  }
  for(const reason of ['old','tuck','feet','fall','low','rush','thread','boss','miss','later']){
    const {s,p,v}=setup(reason==='later'?815:257);
    if(reason==='old')s.campaign.vineSwing=false;
    if(reason==='tuck')s.lowProfile=true;
    if(reason==='feet')p.grounded=true;
    if(reason==='fall')p.jumpsUsed=0;
    if(reason==='low')p.y=364;
    if(reason==='rush')s.graveRush={};
    if(reason==='thread')p.thread={};
    if(reason==='boss')s.campaign.guardian={};
    v.cut(()=>reason!=='miss');
    assert(!p.vine&&!p.vineCatches&&!s.coins.length,reason);
  }
  assert.deepEqual(audio,[]);
  for(const hz of [30,60,120])for(const row of rows){
    const {s,p,v,trail}=setup(row[0]);
    for(const [i,m] of row.entries()){
      s.swingSequence++;
      p.x=m*12-110;s.distance=p.x/12;
      assert.equal(v.target().m,m);
      assert(v.ready(v.target()));
      v.cut(box=>box.x+box.width/2===m*12);
      const saved=p.vine;
      assert.equal(p.vineCatches,i+1);
      assert.equal(audio.at(-1),'vine-'+(i+1));
      assert.equal(s.coins.length,i===row.length-1?row.length:0);
      for(let n=0;n<hz&&!p.vine.released;n++){
        const x=p.x;
        s.elapsed+=1/hz;
        v.move();v.ride();s.distance=p.x/12;
        v.cut(()=>true);
        assert(p.x>x&&p.y<350);
      }
      assert.equal(p.x,m*12+136);
      assert(p.velocityY<0&&p.vine.released);
      assert(!saved.released,'Rewind frame mutated');
      assert.equal(p.vineCatches,i+1);
    }
    assert.equal(p.vineBest,row.length);
    assert.equal(s.coins.length,row.length);
    assert(s.coins.every(o=>o.kind==='vine'&&!o.taken));
    assert.match(trail.result(),new RegExp('Best chain '+row.length));
    p.grounded=true;trail.tick(16);
    assert(!p.vine);
    trail.reset(p);assert(!p.vineCatches&&!p.vineBest);
  }
  console.log('Vine Swing targeting, arcs, releases, one reward per chain and snapshot isolation passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
