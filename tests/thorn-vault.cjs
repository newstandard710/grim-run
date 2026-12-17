'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {vaultPace,vaultFlight,vaultReady,vaultJump}=await import('../assets/campaign/thorn-vault.js');
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const cues=[];
  global.window={GRIM_CORE:{collisionBox:()=>({})},GRIM_CONFIG:{gravity:1550,jumpVelocity:-610},GRIM_META:{jumpVelocity:v=>v},
    GRIM_ACTION_AUDIO:{play:n=>cues.push(n)}};
  function setup(){
    const a={meters:111,x:100,index:0,practice:true};
    const p={x:0,y:400,grounded:true,thorn:a,attackMs:250};
    const s={player:p,elapsed:10,speed:300,terrain:{anchorAt:()=>400},campaign:{thornVault:true},
      swingSequence:3,coins:[],puff(){},forestRoute:{snares:[a]}};
    const trail=new ThornTrail(s);
    const jump=()=>{
      Object.assign(p,{grounded:false,jumpsUsed:1,y:399,velocityY:-610});
      vaultJump(trail);
    };
    return {a,p,s,trail,jump,contact:()=>trail.cut(()=>true)};
  }
  for(const reason of ['old','late','miss','rush','tuck','unrelated swing','air jump']){
    const {a,p,s,trail,jump,contact}=setup();
    if(reason==='old')s.campaign.thornVault=false;
    if(reason==='unrelated swing'||reason==='air jump'){
      jump();
      if(reason==='unrelated swing')s.swingSequence++;
      else p.airJumpUsed=true;
      contact();
    }else{
      if(reason==='miss')trail.cut(()=>false);else contact();
      if(reason==='late')s.elapsed+=.221;
      if(reason==='rush')s.graveRush=true;
      if(reason==='tuck')p.airTuck=true;
      jump();
    }
    assert(!p.vaults&&!vaultFlight(p),reason);
    assert.equal(trail.speed(),1);
    assert.equal(a.vaultAt,undefined);
  }
  assert(!cues.includes('thorn-vault'));
  for(const early of [true,false]){
    const {a,p,s,trail,jump,contact}=setup();
    if(early){
      jump();assert(!vaultFlight(p));
      p.y=379;p.velocityY=-250;contact();
      assert(p.velocityY< -540&&p.velocityY> -610);
    }else{
      contact();s.elapsed+=.22;assert(vaultReady(s,a));
      jump();assert.equal(p.velocityY,-610);
    }
    assert.equal(p.vaults,1);assert(!vaultReady(s,a));assert(vaultFlight(p));
    assert.equal(s.coins.length,3);
    const [first,second,low]=s.coins;
    assert(first.x<second.x&&first.offset< -140);
    assert.equal(low.x,170);assert(!low.taken);
    trail.collect(first);assert(low.taken&&!second.taken);
    const mid=JSON.parse(JSON.stringify(p));
    contact();assert.equal(s.coins.length,3);assert.equal(p.vaults,1);
    s.elapsed+=.24;assert.equal(trail.speed(),2.08);
    p.airJumpUsed=true;assert.equal(trail.speed(),1);
    s.player=mid;assert.equal(trail.speed(),2.08);
    s.elapsed+=.26;assert.equal(trail.speed(),1);
    mid.grounded=true;trail.resolve();assert(!vaultFlight(mid));
    assert.match(trail.result(),/Thorn Vaults 1/);
    trail.reset(mid);assert(!mid.vaults&&!mid.thorn);
  }
  assert.equal(cues.filter(c=>c==='thorn-vault').length,2);
  for(const fps of [30,60,120]){
    const {s,a}=setup();
    let gain=0;
    for(let i=1;i<=fps;i++)gain+=(vaultPace(s,a,i/fps)-1)*300/fps;
    assert(Math.abs(gain-103.68)<.6);
    a.fork='swing';
    assert(vaultPace(s,a,.24)<1.4);
    s.player.slowMs=950;
    assert(vaultPace(s,a,.24)>2);
  }
  console.log('Thorn Vault contact, tap window, Gold lanes, interruptions, recovery and movement passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
