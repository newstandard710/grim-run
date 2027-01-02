'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  if(process.argv.includes('--billiards-rewind'))return rewind(browser,h);
  let clear;
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(75000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const key=id=>hard?page.keyboard.press({jump:'ArrowUp',slide:'ArrowDown',attack:'KeyA'}[id]):tap(id+'-btn');
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {m:s.distance,hp:p.hp,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,
        shot:p.billiards,paid:p.billiardsGold||0,focus:p.focusReady,ground:p.grounded,
        cue:s.ui.trailWarning,option:s.ui.trailResult};
    });
    async function shot(name){
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-pool-'+name+'.png'});
    }
    async function reload(){
      const before=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),before);
    }
    async function catchPair(i){
      const at=[294,853,1657][i]+8;
      await h.touchApproach(page,at);
      if(await page.locator('#vendor-intro-skip').isVisible()){
        await tap('vendor-intro-skip');
        await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        await h.touchApproach(page,at);
      }
      const before=await read();
      assert.equal(before.cue,'Cut again to catch both seeds');
      assert(await page.locator('#attack-btn.lesson-ready').isVisible());
      if(i===0)await shot('offer');
      await key('attack');await frames(2);
      assert.equal((await read()).shot.row,i);
      return before;
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),'0.152.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Carry only the earned Normal clear into a fresh, unupgraded Hard profile.
      if(hard)await page.evaluate(clear=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,clear),clear);
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      for(let i=0;i<3;i++){
        const before=await catchPair(i);
        if(i){
          const dir=i===1?'jump':'slide';
          await shot('aim-'+i);
          await key(dir);await key(dir);
          assert.equal((await read()).shot.aim,i===1?2:-2);
        }
        if(i===1&&!hard)await reload();
        if(i===2){
          assert.equal((await read()).cue,'Wait for the third ring');
          await frames(60);
          if(!hard){
            await page.setViewportSize({width:640,height:320});
            await page.waitForFunction(()=>grimRun.scene.scenes[0].width===640);
            await frames(0);await shot('short');
            await page.setViewportSize(viewport);
            await page.waitForFunction(()=>grimRun.scene.scenes[0].width===844);
          }
        }
        await frames(0);
        assert.equal((await read()).cue,'Cut to strike');
        await shot('strike-'+i);await key('attack');await frames(31);
        if(i===2){
          const mid=await read();assert.equal(mid.paid,4);
          await key('attack');await key('jump');await key('slide');
          assert.deepEqual(await read(),mid);
          if(hard)await reload();
        }
        await frames(40);
        const after=await read();
        assert(!after.shot&&after.focus&&after.ground&&after.hp===3);
        assert.equal(after.paid-before.paid,i+1);
        assert.equal(after.gold-before.gold,i+1);assert.equal(after.coins-before.coins,i+1);
        if(i===0){
          const audio=await page.evaluate(()=>cueAudit.starts.filter(v=>v.peak>0&&
            ['burr-catch','timber-kick','bounce-1','lash-hit'].includes(v.name)).map(v=>v.name));
          assert.deepEqual(audio,hard?[]:['burr-catch','timber-kick','bounce-1','lash-hit']);
        }
      }
      await h.touchApproach(page);
      const end=await read();assert.deepEqual([end.hp,end.paid,end.souls],[3,6,2]);
      await h.checkArenaLayout(page);await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      clear=await page.evaluate(()=>localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS));
      assert(JSON.parse(clear).foothillsUnlocked);
      assert.match(await page.locator('#campaign-detail').innerText(),/Burr Billiards · 6 Gold/);
      console.log('Forest clear',hard,end,receipt);
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).paid,0);
      await catchPair(0);await key('jump');await key('attack');await frames(70);
      assert.equal((await read()).paid,0);
      await catchPair(1);await frames(390);
      assert(!(await read()).shot);assert.equal((await read()).paid,0);
      await catchPair(2);await key('slide');await key('slide');await key('attack');await frames(70);
      const partial=await read();
      assert.deepEqual([partial.paid,partial.hp],[2,3]);
      assert.deepEqual(errors,[]);
      console.log('Replay miss, timeout and early split',hard,partial);
    }catch(e){console.error('Burr Billiards',hard,errors,await read().catch(()=>null));await shot('error').catch(()=>{});throw e;}
    finally{await ctx.close();}
  }
};

async function rewind(browser,h){
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,
    ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
  ctx.setDefaultTimeout(75000);
  const search=h.url.search;
  try{
    h.url.searchParams.set('playtest','forest');h.url.searchParams.set('session','pool-rewind');
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const open=async()=>{await h.boot(page);await h.openChapters(page);await tap('campaign-primary');};
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {mode:s.state,m:s.distance,gold:s.goldCollected,paid:p.billiardsGold||0,
        hp:p.hp,cooldown:s.rewindCooldownMs,playback:s.rewindPlayback?.elapsedMs};
    });
    async function earn(){
      await h.touchApproach(page,302);await tap('attack-btn');
      // The bramble Soul clears the history. Spend two seconds aiming so
      // a full five seconds of play have elapsed since banking it.
      await frames(120);await tap('attack-btn');await frames(70);
      const end=await read();assert.deepEqual([end.paid,end.hp],[1,3]);return end;
    }
    await open();await tap('forest-story-skip');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await h.touchApproach(page,170);
    await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
    const paid=await earn();
    assert.equal(await page.locator('#rewind-btn').getAttribute('aria-label'),'Rewind 5 seconds · ready');
    await tap('rewind-btn');await frames(14);
    const mid=await read();assert.equal(mid.mode,'rewinding');assert(mid.playback>0);
    await page.close();page=await ctx.newPage();await page.setViewportSize({width:390,height:844});
    await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.equal((await read()).playback,mid.playback);
    await h.resume(page);
    for(let i=0;i<140&&(await read()).mode==='rewinding';i++)await frames(1);
    const back=await read();assert.equal(back.mode,'playing');assert(back.cooldown>0);
    assert.equal(back.paid,0);assert(back.m<280);
    const again=await earn();
    assert.equal(paid.gold,again.gold);
    console.log('Interrupted Rewind',back,paid,again);
  }finally{h.url.search=search;await ctx.close();}
}
