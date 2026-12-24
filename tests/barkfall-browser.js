'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const errors=[];
    ctx.on('page',tab=>tab.on('pageerror',e=>errors.push(e.message)));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const wait=(phase,ms)=>h.untilBossPhase(page,phase,ms);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],b=s.campaign.guardian,g=s.campaign.encounter.grove;
      return {hp:s.player.hp,gold:s.goldCollected,souls:s.soulCount,elapsed:s.elapsed,
        boss:b?.hp,phase:b?.phase,ms:b?.ms,bark:b?.bark,time:b?.barkMs,guide:g.prompt?.text};
    });
    const heard=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('bark-')).map(a=>a.name));
    const reopen=async()=>{
      const before=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);await observe(page);
      assert.deepEqual(await read(),before);
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),'0.110.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.runForest(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.runForest(page);await h.checkArenaLayout(page);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('forest-hart'));
      const max=hard?9:7;
      await wait('wind',100);await observe(page);
      assert.deepEqual((await read()).bark,[]);
      await shot('whole');
      if(!hard)await h.holdControl(page,'right',5);
      await frames(3);await tap('attack-btn');await frames(20);
      assert.deepEqual((await read()).bark,[],'setting the trap costs no health');
      await wait('snag',180);await shot('caught');
      assert.equal((await read()).bark.length,1);
      await wait('open',410);
      const caught=await read();
      assert.deepEqual([caught.boss,caught.bark,caught.guide],[max-1,[null],'Tap Cut · heartwood']);
      await tap('attack-btn');await frames(15);
      const first=await read();
      assert.equal(first.boss,max-2);assert(first.bark[1]);
      await frames(32);
      assert.equal((await read()).guide,'Tap Cut · Break heartwood');
      if(hard)await page.keyboard.press('a');else await tap('attack-btn');
      await frames(3);assert.equal((await read()).bark.length,2);
      await frames(20);await shot('double');
      const hit=await read();
      assert.equal(hit.boss,max-4);assert.equal(hit.bark.length,4);
      assert.equal(hit.bark[2].at,hit.bark[3].at);
      assert.notEqual(hit.bark[2].u,hit.bark[3].u);
      assert.deepEqual(await heard(),hard?[]:['bark-1','bark-1','bark-2']);
      await reopen();await frames(10);await shot('flight');
      assert.deepEqual(await heard(),[],'no repeat crack after reload');
      await h.defeatGuardian(page);await frames(16);
      const finish=await read();
      assert.deepEqual([finish.phase,finish.boss,finish.hp,finish.gold,finish.souls],['fall',0,3,23,2]);
      assert.equal(finish.bark.length,max);await shot('last');
      if(!hard)await reopen();
      await wait('fall',830);await shot('flowers');
      const fallen=await read();
      assert.deepEqual(fallen.bark,Array(max).fill(null));
      assert.deepEqual(await heard(),hard?[]:['bark-bloom']);
      await frames(40);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      console.log({hard,plates:max,doubleAt:hit.elapsed,finishAt:finish.elapsed,receipt});
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).bark,undefined);
      assert.deepEqual(errors,[]);
    }catch(e){console.error(errors,await read().catch(()=>null));throw e;}
    finally{await ctx.close();}
  }
};
