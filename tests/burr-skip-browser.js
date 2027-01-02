'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  if(process.argv.includes('--skip-rewind'))return rewind(browser,h);
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(60000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const meters=m=>h.advance(page,'meters',m);
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {m:s.distance,hp:p.hp,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,
        ground:p.grounded,skip:p.owl?.skip,earned:p.skipGold||0,feathers:p.owlGold||0,
        cue:s.ui.trailWarning,option:s.ui.trailResult};
    });
    const jump=()=>hard?page.keyboard.press('ArrowUp'):tap('jump-btn');
    async function shot(name){
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-skip-'+name+'.png'});
    }
    const heard=[];
    const listen=async()=>heard.push(...await page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&
      ['raven-hover','flock-clear'].includes(a.name)).map(a=>a.name)));
    async function reload(){
      await listen();
      const old=await read();await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);await observe(page);
      assert.deepEqual(await read(),old);
    }
    async function approach(perch){
      await h.touchApproach(page,perch-11);
      if(await page.locator('#vendor-intro-skip').isVisible()){
        await tap('vendor-intro-skip');
        await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        await h.touchApproach(page,perch-11);
      }
      const start=await read();
      assert.equal(start.cue,'Cut to ride the owl');
      assert.equal(start.option,'Hold Cut for Burr Skip');
      return start;
    }
    async function drop(m,early=false){
      const touch=await ctx.newCDPSession(page);
      try{
        if(hard)await page.keyboard.down('KeyA');
        else await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[await h.controlPoint(page,'attack')]});
        await meters(m);
        assert.equal((await read()).cue,early?'Release Cut on gold':'Release Cut now');
        await shot('drop-'+m);
        if(hard)await page.keyboard.up('KeyA');
        else await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        assert.equal((await read()).skip.start,(await read()).m);
      }finally{await touch.detach();}
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),'0.160.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      for(const [perch,m,exit,n] of [[417,419,435,1],[1041,1044,1075,2],[1895,1898,1985,3]]){
        const before=await approach(perch);
        if(n===1)await observe(page);
        await shot('cue-'+n);
        await drop(m);await meters(m+2);
        if(n===1&&!hard)await reload();
        await meters(m+5);
        assert.equal((await read()).earned,before.earned+1);
        assert.equal((await read()).gold,before.gold+1);
        if(n===3){
          assert.equal((await read()).cue,'Short bounce · wait');
          await shot('short');
          await meters(m+11);
        }
        if(n>1){
          assert.equal((await read()).cue,'Jump for a long bounce');
          assert(await page.locator('#jump-btn.lesson-ready').isVisible());
          await shot('before-gust-'+n);await jump();await frames(12);
          assert.equal((await read()).cue,'Long bounce');
          await shot('gust-'+n);
          if(n===2&&hard)await reload();
        }
        if(n===3){
          await meters(1964);await shot('cross');
          const over=await read();
          assert(over.skip.cross&&!over.ground&&over.cue.includes('Fly over'));
          assert(await page.evaluate(()=>{const s=grimRun.scene.scenes[0];return s.terrain.groundAt(s.player.x)===null;}));
          if(!hard)await reload();
        }
        await meters(exit);
        const after=await read();
        console.log('Burr Skip',hard,perch,after);
        assert(after.ground&&!after.skip&&after.hp===3&&!after.feathers);
        assert.equal(after.earned,before.earned+n);
        assert.equal(after.gold,before.gold+n);
        assert.equal(after.coins,before.coins+n);
      }
      await listen();
      assert.deepEqual(heard,hard?[]:['raven-hover','raven-hover','flock-clear']);
      await h.touchApproach(page);
      const finish=await read();
      assert.deepEqual([finish.hp,finish.souls,finish.earned],[3,2,6]);
      await h.checkArenaLayout(page);await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert((await page.locator('#campaign-detail').innerText()).includes('Burr Skip · 6 Gold'));
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await approach(417);await drop(415,true);await meters(435);
      assert.equal((await read()).earned,0);
      await approach(1041);await drop(1044);await meters(1075);
      assert.equal((await read()).earned,1);
      await approach(1895);await drop(1898);await meters(1904);
      if(hard)await jump();
      await meters(1944);
      const end=await read();
      assert(end.ground&&!end.skip&&end.cue==='Chasm ahead');
      assert.equal(end.earned,hard?2:3);
      await h.touchApproach(page,1985);
      assert.equal((await read()).hp,3);
      assert.deepEqual(errors,[]);
      console.log('Cleared and replayed',hard,receipt,end);
    }catch(e){console.error('Burr Skip',hard,errors,await read().catch(()=>null));await shot('error').catch(()=>{});throw e;}
    finally{await ctx.close();}
  }
};

async function rewind(browser,h){
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,
    ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
  const search=h.url.search;
  try{
    h.url.searchParams.set('playtest','forest');h.url.searchParams.set('session','burr-rewind');
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const open=async()=>{await h.boot(page);await h.openChapters(page);await tap('campaign-primary');};
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {mode:s.state,m:s.distance,gold:s.goldCollected,paid:p.skipGold||0,
        hp:p.hp,cooldown:s.rewindCooldownMs,playback:s.rewindPlayback?.elapsedMs};
    });
    async function earn(){
      await h.touchApproach(page,406);
      await h.holdControl(page,'attack',()=>h.advance(page,'meters',419));
      await h.advance(page,'meters',435);
      const end=await read();assert.deepEqual([end.paid,end.hp],[1,3]);return end;
    }
    await open();await tap('forest-story-skip');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await h.touchApproach(page,300);
    await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
    const paid=await earn();
    await tap('rewind-btn');await frames(14);
    const cut=await read();assert.equal(cut.mode,'rewinding');assert(cut.playback>0);
    await page.close();page=await ctx.newPage();await page.setViewportSize({width:390,height:844});
    await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.equal((await read()).playback,cut.playback);
    await h.resume(page);
    for(let i=0;i<140&&(await read()).mode==='rewinding';i++)await frames(1);
    const back=await read();
    assert.equal(back.mode,'playing');assert(back.cooldown>0);
    assert.equal(back.paid,0);assert(back.m<406);
    const again=await earn();
    assert.equal(paid.gold,again.gold);
    console.log('Interrupted Rewind',back.m,'Gold',paid.gold,back.gold,again.gold);
  }finally{h.url.search=search;await ctx.close();}
}
