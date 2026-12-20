'use strict';
const assert=require('node:assert/strict');
(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const played=[];
  global.window={GRIM_CONFIG:{slideMinMs:150,pxPerMeter:12},
    GRIM_CORE:{collisionBox:(x,y,low)=>low?{x:x-27,width:56}:{x:x-20,width:42}},
    GRIM_ACTION_AUDIO:{play:key=>played.push(key)}};
  const ob={x:1916,type:'branch',width:74};
  const s={startX:200,campaign:{manualFocus:true,closeShave:true},speed:300,
    obstacles:[ob],forestRoute:{snares:[]},ui:{showForestTime(){}},terrain:{anchorAt:()=>340}};
  const trail=new ThornTrail(s),shave=trail.shave;
  const reset=()=>{
    Object.assign(s,{elapsed:6,graveRush:null,player:{x:1840,y:340,hp:3,grounded:true,
      onSoulPlatform:false,invulMs:0,slideMs:0}});
    Object.assign(ob,{destroyed:false,dealtDamage:false});
    played.length=0;
    return s.player;
  };
  for(const input of [{grounded:false},{invulMs:1},{hp:0},{sliding:true},{holdSlide:true},
      {onSoulPlatform:0},{x:1839},{x:1895},{focusMs:800}]){
    const p=Object.assign(reset(),input);
    shave.press();assert(!p.shave,JSON.stringify(input));
  }
  for(const flag of ['destroyed','dealtDamage','disabled','rush']){
    const p=reset();
    if(flag==='disabled')s.campaign.closeShave=false;
    else if(flag==='rush')s.graveRush={};
    else ob[flag]=true;
    shave.press();assert(!p.shave,flag);s.campaign.closeShave=true;
  }
  for(const action of ['tap','full','long','rush','jump','hit','broken']){
    const p=reset();
    if(action==='full'){p.focusReady=true;p.focusAt=2;}
    assert.equal(shave.cue().control,'slide');
    shave.press();
    const press=p.shave;
    p.sliding=true;p.slideMs=action==='long'?151:150;s.elapsed+=p.slideMs/1000;
    shave.release();shave.release();
    assert.equal(press.tapped,undefined,'preserve a held press in Rewind');
    const saved=p.shave;
    if(action==='jump')p.grounded=false;
    if(action==='hit')p.invulMs=1000;
    if(action==='broken')ob.destroyed=true;
    if(action==='rush')s.graveRush={};
    p.x=ob.x+ob.width+26;
    shave.step();assert(!p.closeShaves,'trailing boot still under the branch');
    p.x++;shave.step();shave.step();
    const success=['tap','full'].includes(action);
    assert.equal(!!p.closeShaves,success,action);
    assert.equal(!!p.focusReady,success,action);
    assert.equal(played.filter(key=>key==='shave-clear').length,Number(success));
    assert.equal(played.filter(key=>key==='time-bank').length,Number(action==='tap'));
    if(action==='full')assert.equal(p.focusAt,2,'do not extend an existing charge');
    if(success){
      assert.equal(p.closeShaves,1);assert.equal(saved.tapped,true);
      assert.match(trail.result(),/Close Shaves 1/);
    }
    trail.reset(p);assert(!p.shave&&!p.closeShaves&&!p.shaveExit);
  }
  console.log('Close Shave passed timing edges, held inputs, interrupted slides, clean exits and one-charge limit.');
})().catch(e=>{console.error(e);process.exitCode=1;});
