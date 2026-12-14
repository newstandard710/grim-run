'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ThornTrail,earnFocus}=await import('../assets/campaign/thorn-trail.js');
  const sounds=[];
  global.window={GRIM_ACTION_AUDIO:{play:name=>sounds.push(name)}};
  for(const hz of [30,60,120]){
    const s={campaign:{manualFocus:true,focusEnabled:true,study:{}},elapsed:0,distance:105,
      player:{grounded:true,slowMs:0,slowCooldownMs:0},forestRoute:{snares:[]},
      ui:{showForestTime(state){this.state=state;}},powerManager:{slowEffect:()=>({multiplier:.65})}};
    const trail=new ThornTrail(s),p=s.player;
    s.campaign.encounter={trail};
    assert.equal(trail.spend(),false);
    p.thorn={meters:111};earnFocus(s);earnFocus(s);
    assert.equal(s.ui.state,'ready');
    assert.equal(trail.rate(p),1);
    for(const blocked of [{slowMs:500},{grounded:false},{holdSlide:true}]){
      Object.assign(p,blocked);
      assert.equal(trail.spend(),false);
      assert(p.focusReady);
      Object.assign(p,{slowMs:0,grounded:true,holdSlide:false});
    }
    assert(trail.spend());
    assert.deepEqual([p.slowMs,p.slowCooldownMs,p.focusMs],[0,0,1300]);
    assert.equal(s.ui.state,'active');
    for(let i=0;i<hz*1.3-1;i++)trail.tick(1000/hz);
    const remaining=p.focusMs;
    assert(Math.abs(trail.worldMs(200)-(200-.52*1000/hz))<1e-6);
    p.thorn={meters:294};earnFocus(s);earnFocus(s);
    assert.equal(p.focusMs,remaining,'Refill cannot extend this use');
    assert.equal(s.ui.state,'refilled');
    assert.equal(trail.spend(),false);
    trail.tick(1000/hz);
    assert.deepEqual([p.focusMs,p.focusUses,p.focusReturns],[0,1,1]);
    delete p.thorn;s.campaign.guardian={phase:'arrival'};
    assert.equal(trail.spend(),false);
    s.campaign.guardian.phase='bound';
    assert(trail.spend());
    trail.tick(1300);trail.syncButton();
    assert.equal(s.ui.state,'empty');
    assert.equal(trail.spend(),false);
    assert.deepEqual(sounds.splice(0).filter(id=>id.startsWith('time-')),
      ['time-bank','time-spend','time-reclaim','time-spend']);
    assert.deepEqual(s.campaign.study.choices.map(c=>c.at),[111,105,294,'Guardian']);
    trail.reset(p);
    assert(!p.focusReady&&!p.focusMs);
    s.campaign.manualFocus=false;
    earnFocus(s);assert.equal(p.focusMs,780);
    trail.reset(p);s.campaign.focusEnabled=false;
    earnFocus(s);assert(!p.focusReady&&!p.focusMs);
  }
  console.log('One stored charge, exact duration, reclaim, blocked input, study, automatic and normal speed passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
