'use strict';
const assert=require('node:assert/strict');
(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const sounds=[];
  global.window={GRIM_ACTION_AUDIO:{play:name=>sounds.push(name)},GRIM_CONFIG:{pxPerMeter:12},
    GRIM_CORE:{makeRng:()=>({next:()=>.5,integer:(min,max)=>max})}};
  function fall(start=1200,end=start+88){
    const gap={kind:'gap',start,end,y1:300};
    const p={x:start+35,y:310,grounded:false,velocityY:190,focusReady:true,crossingGapEnd:end,attackCooldownMs:0};
    const s={campaign:{manualFocus:true,lastThread:true},forestRoute:{snares:[]},
      terrain:{anchorAt:()=>300,sectionAt:()=>gap},speed:320,startX:0,player:p,elapsed:1,
      swingSequence:3,puff(){},ui:{showForestTime(){}},
      attack(){trail.threadInput();if(!p.attackCooldownMs){this.swingSequence++;p.attackMs=260;}}};
    const trail=new ThornTrail(s);
    const tick=ms=>{s.elapsed+=ms/1000;trail.tick(ms);};
    return {p,s,trail,tick,gap};
  }
  for(const state of ['old','empty','ground','late jump','hover','bridge','rush','boss','rising','lip']){
    const {p,s,trail,tick,gap}=fall();
    if(state==='old')delete s.campaign.lastThread;
    if(state==='empty')p.focusReady=false;
    if(state==='ground')p.grounded=true;
    if(state==='late jump')p.coyoteMs=5;
    if(state==='hover')p.hovering=true;
    if(state==='bridge')gap.kind='rubble';
    if(state==='rush')s.graveRush={};
    if(state==='boss')s.campaign.guardian={};
    if(state==='rising')p.velocityY=-30;
    if(state==='lip'){p.x=gap.end+4;p.y=328;}
    tick(0);
    assert(!p.thread,state);
    assert.equal(trail.rate(p),1);
  }
  assert.equal(sounds.length,0);
  for(const delay of [0,799,800,801]){
    const {p,s,tick,trail}=fall();p.bufferCutMs=80;
    tick(0);
    const snapshot={...p};
    assert.equal(trail.rate(p),0);
    assert.equal(trail.cue().control,'attack');
    trail.cut(()=>true); // No consent from a swing already in progress.
    assert.equal(p.focusReady,true);
    tick(delay);
    if(delay<800){
      s.attack();tick(120);
      trail.cut(()=>false);assert.equal(p.focusReady,true);
      trail.cut(()=>true);trail.cut(()=>true);
      assert.equal(p.threadSaves,1);assert.equal(p.focusReady,false);
      assert.equal(snapshot.thread.swing,undefined);assert.equal(snapshot.focusReady,true);
      trail.reset(p);assert(!p.threadSaves&&!p.threadTried&&!p.thread);
    }else{
      tick(25);assert(!p.thread,'one offer per fall');
      assert(p.focusReady);assert(!p.threadSaves);
    }
    assert.equal(trail.rate(p),1);
  }
  {
    const {p,s,tick,trail}=fall();
    p.attackCooldownMs=230;tick(0);s.attack();tick(210);
    assert(p.thread.queued);assert(!p.thread.swing);
    p.attackCooldownMs=0;tick(20);trail.cut(()=>true);
    assert.equal(p.threadSaves,1);
  }
  assert.equal(sounds.filter(n=>n==='thread-lift').length,3);
  let arcs=0;
  for(const hard of [false,true]){
    const route=forestRoute(33,0,12,'forest',4,hard,true,true);
    const gaps=[];
    let cursor=0;
    route.terrain(end=>{cursor=end;},()=>cursor,300,gaps);
    assert.equal(gaps.length,hard?7:4);
    for(const {startX,endX} of gaps)for(const hz of [30,60,120])for(const speed of [160,320])
      for(const offset of [18,35,endX-startX-2]){
        const {p,s,trail,tick}=fall(startX,endX);
        p.x=startX+offset;p.y=332;
        tick(0);s.attack();trail.cut(()=>true);
        const landing=endX+88;
        while(p.x<landing){
          p.x+=speed/hz;trail.rideThread();
          if(p.x>endX+12&&p.x<landing)assert(p.y<300,JSON.stringify({startX,endX,hz,speed,offset,x:p.x,y:p.y,landing}));
        }
        assert(p.y>=300&&p.velocityY>0);
        p.grounded=true;tick(0);assert(!p.thread);arcs++;
      }
  }
  console.log('Last Thread passed eligibility, timeout, queued Cut, single cost, snapshots and '+arcs+' Forest arcs.');
})().catch(error=>{console.error(error);process.exitCode=1;});
