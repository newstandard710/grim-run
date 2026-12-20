'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {Backcut}=await import('../assets/campaign/backcut.js');
  global.window={GRIM_CONFIG:{pxPerMeter:12,reaperXRatio:.32}};
  for(const [m,low,double] of [[154,false,false],[456,true,false],[1395,false,true]]){
    const p={grounded:true,sliding:low,x:200,y:400};
    const s={width:344,startX:200,player:p,distance:m,terrain:{anchorAt:()=>400},swingSequence:1,
      campaign:{backcut:true},coins:[],puff(){},trailCounter(){},elapsed:0};
    const move=d=>{s.distance=m+d;p.x=s.startX+s.distance*12;};
    const fight=new Backcut({s,bite:{hit(){}},observe(){}});
    move(0);
    const start=()=>fight.advance(p.x-5);
    for(const [obj,key,value] of [[s,'graveRush',true],[p,'heartCrow',{}]]){
      obj[key]=value;start();assert(!p.wraith);delete obj[key];
    }
    start();
    const before=p.wraith;
    assert.equal(before.m,m);
    for(const [obj,key,value] of [[p,'grounded',false],[p,'sliding',!low],[p,'attackCooldownMs',10],
        [s.campaign,'backcut',false],[s.campaign,'guardian',{}],[s,'graveRush',true]]){
      const old=obj[key];obj[key]=value;
      move(14);fight.begin();assert.equal(p.backSwing,undefined);
      obj[key]=old;
    }
    for(const d of [10.99,20]){
      move(d);fight.begin();assert.equal(p.backSwing,undefined);
    }
    move(11);
    for(const width of [320,344,390,844]){
      s.width=width;
      assert(fight.point(before).x-p.x+width*.32>=28,'visible ring');
    }
    fight.begin();
    assert.equal(p.backSwing,1);
    assert.equal(before.swing,undefined,'windup leaves the previous frame intact');
    move(15);
    fight.cut(()=>false);
    assert.equal(s.coins.length,0,'tap alone cannot score');
    const contact=box=>box.x>p.x&&box.x<p.x+126&&box.y<400;
    fight.cut(contact);fight.cut(contact);
    assert.equal(s.coins.length,1);assert.equal(p.backcuts,1);
    if(double){
      const flight=p.wraith;
      assert.equal(flight.hit,s.distance);
      move(26);fight.cut(contact);
      assert.equal(s.coins.length,1,'the same swing never breaks a second target');
      s.swingSequence++;fight.begin();assert.notEqual(p.backSwing,s.swingSequence);
      move(29);fight.cut(contact);fight.cut(contact);
      assert.equal(s.coins.length,2);assert.equal(p.maskSplit,true);
      assert.deepEqual(flight,{m,hit:m+15,from:flight.from});
    }
    s.elapsed=.4;fight.advance(p.x-5);
    assert.equal(p.wraith,undefined);
    fight.advance(p.x-5);assert.equal(p.wraith,undefined);
  }
  console.log('Backcut windows, facing, contact, shared snapshots and single rewards passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
