'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {TimberKick}=await import('../assets/campaign/timber-kick.js');
  global.window={GRIM_CONFIG:{pxPerMeter:12,reaperXRatio:.32}};
  let hits=0;
  for(const m of [...Array.from({length:13},(_,i)=>205+i),635]){
    const p={grounded:true,y:360};
    const s={width:344,player:p,campaign:{timberKick:true},terrain:{anchorAt:()=>360},startX:200,
      cutLessons:[200+(m===635?212:m)*12],coins:[],puff(){},trailCounter(){},elapsed:0};
    const move=d=>{s.distance=m+d;p.x=200+s.distance*12;};
    const k=new TimberKick({s,observe(){}}),tree={type:'bramble',x:200+m*12};
    move(-6);
    for(const [obj,key,value] of [[s.campaign,'timberKick',false],[s,'graveRush',true],
        [tree,'dealtDamage',true],[tree,'type','rock'],[tree,'x',200+1095*12],
        [s.campaign,'guardian',{}],[p,'heartCrow',{}]]){
      const old=obj[key];obj[key]=value;k.release(tree,295);
      assert.equal(p.timber,undefined);obj[key]=old;
    }
    k.release(tree,295);
    const base=p.timber,open=m===635?50:5;
    for(const delta of [-.01,9,11.99,21]){
      move(open+delta);k.press();assert.equal(p.timber,base);
    }
    move(open);
    for(const [key,bad] of [['holdSlide',true],['slideConsumed',true],['grounded',false],['onSoulPlatform',true]]){
      const old=p[key];p[key]=bad;k.press();assert.equal(p.timber,base);p[key]=old;
    }
    for(const delay of [0,8.99,12,20.99]){
      move(open+delay);
      if(m!==635&&delay>=12){k.press();assert.equal(p.timber,base);continue;}
      const aim=delay<9?1:2;
      assert.equal(k.cue().control,'slide');
      const q=k.point(base);
      k.press();
      const launch=p.timber;
      assert.equal(launch.aim,aim);
      assert.equal(k.point(launch).x,q.x);assert(Math.abs(k.point(launch).y-q.y)<1e-7);
      assert.equal(base.kick,undefined);
      move(open+delay+5.9);k.advance();k.press();
      assert.equal(p.timber,launch);assert.equal(s.coins.length,0);
      move(open+delay+6.6);
      for(const width of [320,344,844,1280]){
        s.width=width;
        assert.deepEqual(k.point(launch),k.target(aim===2));
      }
      k.advance();k.advance();k.press();
      assert.equal(launch.hit,undefined);
      assert.equal(s.coins.length,aim);assert.equal(p.timberGold,aim);
      s.elapsed+=.4;k.advance();assert(!p.timber);
      p.timber=base;p.timberGold=0;s.coins.length=0;
      hits++;
    }
    move(open+28);k.advance();assert(!p.timber);
  }
  console.log('Timber Kick passed',hits,'edge launches, exclusions, misses, rotation and single awards');
})().catch(e=>{console.error(e);process.exitCode=1;});
