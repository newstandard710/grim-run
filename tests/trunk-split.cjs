'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const sounds=[],events=[];
  global.window={GRIM_CONFIG:{pxPerMeter:12,attackDurationMs:260},GRIM_ACTION_AUDIO:{play:name=>sounds.push(name)}};
  const s={startX:200,elapsed:8,cutLessons:[2744],forestRoute:{snares:[]},
    removeCutSign(ob){assert.equal(ob,this.obstacles[0]);this.sign=false;},
    cutObstacle(ob,target){
      assert.equal(target,ob);assert.equal(ob,this.obstacles[0]);
      assert(!ob.destroyed&&!ob.dealtDamage);ob.destroyed=true;
    },
    hitObstacle(ob){assert(!ob.destroyed&&!ob.dealtDamage);ob.dealtDamage=true;this.player.hp--;},
    refreshTrailFeedback(){},trailCounter(name,text){sounds.push(name);assert.equal(text,'Trunk Split');}
  };
  const trail=new ThornTrail(s),split=trail.split;
  const reset=(m=212)=>{
    const x=s.startX+m*12;
    sounds.length=0;events.length=0;
    s.campaign={trunkSplit:true,study:{choices:events}};
    s.sign=true;s.graveRush=null;s.godMode=false;s.lowProfile=false;
    s.player={x:x-17,grounded:true,onSoulPlatform:false,attackMs:180,hp:3,invulMs:0};
    s.obstacles=[{type:'bramble',x}];
    return s.obstacles[0];
  };
  let excluded=0;
  for(const [key,change] of [
    ['campaign',{trunkSplit:false}],['campaign',{guardian:{}}],['scene',{graveRush:{}}],
    ['scene',{godMode:true}],['scene',{lowProfile:true}],['tree',{dealtDamage:true}],
    ['tree',{destroyed:true}],['tree',{x:2200}],['tree',{type:'rock'}],['tree',{type:'snappingBramble'}],
    ['player',{grounded:false}],['player',{hp:0}],['player',{onSoulPlatform:'moss'}],
    ['player',{holdSlide:true}],['player',{slideConsumed:true}],['player',{invulMs:1}],
    ['player',{attackMs:0}],['player',{attackMs:139}]
  ]){
    const ob=reset();
    Object.assign(key==='tree'?ob:key==='scene'?s:s[key],change);
    assert(!split.catchTree(ob)&&!s.player.split&&s.sign&&!sounds.length,JSON.stringify(change));
    excluded++;
  }
  let checks=0;
  for(const m of [205,212,217,635,1095,1760,2125]){
    const first=m<=217,duration=first?650:480;
    for(const age of [1,60,120])for(const hz of [30,60,90,120])for(const result of ['tap','timeout','rush','gone']){
      const ob=reset(m),p=s.player;
      if(first)s.cutLessons[0]=ob.x;
      p.attackMs=260-age;
      assert(split.catchTree(ob));assert(!split.catchTree(ob));assert(!s.sign);
      assert.equal(trail.cue().control,'slide');
      const original=p.split;
      assert.equal(original.total,duration);
      const dt=1000/hz;
      let spent=0;
      while(spent+dt<duration-.01){assert.equal(split.step(dt),0);spent+=dt;}
      assert.equal(original.left,duration);
      assert(Math.abs(p.split.left-(duration-spent))<1e-6);
      assert.deepEqual(events.map(e=>[e.action,e.at]),[['Blade caught',m]]);
      if(result==='tap'){
        p.sliding=true;split.pull();
        assert.equal(p.trunkSplits,1);assert.equal(p.hp,3);assert(ob.destroyed);
        assert.equal(p.attackMs,130);assert.match(trail.result(),/Trunk Splits 1/);
        assert.deepEqual(sounds,['trunk-catch','trunk-rip']);
      }else if(result==='timeout'){
        const extra=split.step(dt+1);
        assert(Math.abs(extra-(spent+dt+1-duration))<1e-6);
        assert.equal(p.hp,2);assert(ob.dealtDamage&&!ob.destroyed);
        assert.equal(events.at(-1).action,'Grip lost');
      }else{
        if(result==='rush')s.graveRush={};
        else ob.destroyed=true;
        assert.equal(split.step(dt),dt);
        assert(!p.trunkSplits&&!ob.dealtDamage&&p.hp===3);
      }
      assert(!p.split);trail.reset(p);assert(!p.splitHit&&!p.trunkSplits);
      checks++;
    }
  }
  console.log('Trunk Split passed',checks,'resolutions and',excluded,'exclusions');
})().catch(e=>{console.error(e);process.exitCode=1;});
