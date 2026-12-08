'use strict';
const assert=require('node:assert/strict');
const {observe,readable,failWrites}=require('./fixtures/run-feedback.js');
const tap=(page,id)=>page.locator('#'+id).tap();
const step=1000/60;

async function hear(page,muted,...expected){
  const {calls,starts}=await page.evaluate(()=>({
    calls:cueAudit.calls.splice(0).filter(n=>n.startsWith('rewind-')),
    starts:cueAudit.starts.splice(0).filter(s=>s.name.startsWith('rewind-'))
  }));
  assert.deepEqual(calls,expected);
  assert.deepEqual(starts.map(s=>s.name),muted?[]:expected);
  for(const s of starts)assert(s.peak>.05&&s.peak<1&&s.duration<.5,s.name);
}

async function recordHistory(page,h,rank){
  await page.evaluate(rank=>{
    const s=grimRun.scene.scenes[0],p=s.player,x=s.startX;
    Object.assign(p,{x,y:s.terrain.groundAt(x),grounded:true,onSoulPlatform:false,
      hp:p.maxHp,invulMs:0,velocityY:0,jumpHeld:false,holdSlide:false,jumpsUsed:0,airJumpUsed:false});
    s.distance=0;s.speed=GRIM_CORE.runSpeed(0);s.enemies=[];s.obstacles=[];s.coins=[];s.souls=[];
    s.nextEncounterX=s.nextEnemySpawnX=s.nextGroundSpawnX=s.nextSnapSpawnX=x+9000;
    s.powerManager.levels.deathsReversal=rank;s.rewindCooldownMs=0;
    s.resetRewindHistory();s.captureRewind();
  },rank);
  await tap(page,'rewind-btn'); // Insufficient history.
  assert.equal(await page.locator('#rewind-playback').isVisible(),false);
  await h.advance(page,'frames',(4+rank)*60+2);
  assert.match(await page.locator('#rewind-btn').getAttribute('aria-label'),/ready/);
}

async function clipState(page){
  return page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.rewindPlayback;
    return {state:s.state,elapsed:c?.elapsedMs,duration:c?.durationMs,
      x:s.player.x,above:Number((s.player.y-s.groundY).toFixed(8)),wallet:s.meta.souls,
      frames:s.rewindFrames.length,frame:s.frame,rng:s.rng.state};
  });
}

async function checkMeter(page,rank){
  const {elapsed,duration}=await clipState(page),seconds=4+rank;
  const back=Math.floor(elapsed/duration*seconds*10)/10;
  await readable(page,'rewind-distance',back.toFixed(1)+' / '+seconds+' s back');
  assert.deepEqual(await page.locator('#rewind-meter').evaluate(m=>[m.value,m.max]),[back,seconds]);
  assert.equal(await page.locator('#controls').isVisible(),false);
  assert.equal(await page.getByRole('button',{name:'Pause game'}).isVisible(),true);
}

async function turnPhone(page){
  const {width,height}=page.viewportSize();
  await page.setViewportSize({width:height,height:width});
  await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,height);
}

async function interrupt(page,h,campaign,muted,rank){
  const before=await clipState(page);
  if(rank===1)await tap(page,'pause-btn');
  else if(muted)await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  else await page.evaluate(()=>GRIM_ACTION_AUDIO.context.suspend());
  await page.locator('#pause-screen').waitFor();
  assert.equal(await page.locator('#rewind-playback').isVisible(),false);
  await h.advance(page,'frames',135);
  if(!muted&&rank!==1)await page.evaluate(()=>GRIM_ACTION_AUDIO.context.resume());
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  assert.deepEqual(await clipState(page),{...before,state:'paused'});
  if(campaign&&rank===4){
    await tap(page,'campaign-save-menu');await turnPhone(page);
    await h.boot(page);await observe(page);await h.openChapters(page);await tap(page,'campaign-primary');
    await page.locator('#pause-screen').waitFor();
  }else await turnPhone(page);
  await h.resume(page);
  assert.deepEqual(await clipState(page),before);
  await checkMeter(page,rank);await hear(page,muted);
}

async function reversal(page,h,campaign,muted,rank){
  await recordHistory(page,h,rank);
  await hear(page,muted,'rewind-ready');
  const healed=rank%2===0;
  if(healed)await page.evaluate(()=>grimRun.scene.scenes[0].takeDamage(1,'rock'));
  await tap(page,'rewind-btn');await hear(page,muted,'rewind-start');await checkMeter(page,rank);
  const start=await clipState(page);
  assert.equal(start.wallet,9);
  const target=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],f=s.rewindPlayback.target;
    return {x:f.player.x,above:Number((f.player.y-s.groundY).toFixed(8)),hp:f.player.hp,rng:f.rngState};
  });
  // Ordinary controls stay locked even when keyboard events arrive during travel.
  for(const key of ['Space','KeyA','KeyR'])await page.keyboard.press(key);
  assert.deepEqual(await clipState(page),start);await hear(page,muted);
  await h.advance(page,'frames',Math.floor(start.duration*.35/step));
  assert((await clipState(page)).x<start.x);await checkMeter(page,rank);
  if(rank===1||rank===2)await interrupt(page,h,campaign,muted,rank);
  if(rank===3)await turnPhone(page); // Rescale a running clip too.
  await h.advance(page,'frames',Math.ceil(start.duration*.32/step));
  await checkMeter(page,rank);await hear(page,muted,'rewind-pass');
  if(rank===4)await interrupt(page,h,campaign,muted,rank); // Resume beyond the one-shot cue.
  const mid=await clipState(page);
  const remaining=Math.ceil((mid.duration-mid.elapsed)/step);
  if(campaign&&rank===2){
    await h.advance(page,'frames',remaining-1);
    await failWrites(page,'grim-run-forest-attempt-v1');
    await h.advance(page,'frames',1);
    assert.equal(await page.locator('#campaign-title').innerText(),'FOREST SAVE PAUSED');
    await tap(page,'campaign-primary');await hear(page,muted);
    await page.evaluate(()=>window.releaseWrites());await tap(page,'campaign-primary');
    assert.equal((await clipState(page)).state,'paused');await hear(page,muted);
    await h.resume(page);
  }else await h.advance(page,'frames',remaining);
  const end=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];
    return {x:s.player.x,above:Number((s.player.y-s.groundY).toFixed(8)),hp:s.player.hp,rng:s.rng.state,
      cooldown:s.rewindCooldownMs,bank:s.meta.souls,state:s.state};
  });
  assert.deepEqual(end,{...target,cooldown:65000-5000*rank,bank:start.wallet,state:'playing'});
  assert.equal(await page.locator('#rewind-playback').isVisible(),false);
  await readable(page,'health-notice',healed?'Back in control · +1 HP':'Back in control');
  await hear(page,muted,healed?'rewind-heal':'rewind-return');
  await tap(page,'rewind-btn');await tap(page,'jump-btn');
  assert(await page.evaluate(()=>{const s=grimRun.scene.scenes[0];return s.state==='playing'&&!s.player.grounded&&s.player.velocityY<0;}));
  await hear(page,muted);
}

module.exports=async function(browser,h){
  for(const campaign of [false,true])for(const muted of [false,true]){
    const ctx=await browser.newContext({viewport:muted?{width:768,height:832}:{width:344,height:882},
      reducedMotion:muted?'reduce':'no-preference',hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
    const errors=[];ctx.on('weberror',e=>errors.push(e.error().message));
    try{
      await ctx.addInitScript(muted=>{
        if(!location.protocol.startsWith('http'))return;
        localStorage.setItem('grim-run-forest-opening-seen-v1','1');
        localStorage.setItem('grimRun.actionSoundsMuted',muted?'1':'0');
        localStorage.setItem('grimRun.musicMuted','1');
      },muted);
      const page=await ctx.newPage();await h.boot(page);await observe(page);
      await page.evaluate(()=>{
        const scene=grimRun.scene.scenes[0];
        scene.meta=GRIM_META.normalize({souls:9});GRIM_META.save(scene.meta);
      });
      if(campaign){await h.openChapters(page);await tap(page,'campaign-primary');}
      else{await tap(page,'home-enter-btn');await tap(page,'start-btn');}
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas'),process.env.GRIM_RENDERER||'canvas');
      for(let rank=1;rank<=4;rank++)await reversal(page,h,campaign,muted,rank);
      if(!campaign){
        await recordHistory(page,h,1);await tap(page,'rewind-btn');await h.advance(page,'frames',15);
        await tap(page,'pause-btn');await tap(page,'quit-btn');await tap(page,'abandon-confirm-btn');await tap(page,'start-btn');
        assert.equal(await page.locator('#rewind-playback').isVisible(),false);
        assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].rewindPlayback),null);
      }
      assert.deepEqual(errors,[]);
      console.log(campaign?'Forest':'Endless',muted?'muted':'audible','four Rewind ranks, interrupts, rotation and return inputs passed');
    }finally{await ctx.close();}
  }
};
