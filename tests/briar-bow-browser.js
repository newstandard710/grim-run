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
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-bow-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {enabled:c.briarBow,hp:p.hp,x:p.x,hits:p.briarHits,boss:b?.hp,phase:b?.phase,ms:b?.ms,
        armed:b?.armed,bow:b?.bow,text:c.encounter.grove.prompt?.text,gold:s.goldCollected,souls:s.soulCount};
    });
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await page.close();
      page=await ctx.newPage();await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),before);
      await observe(page);
    };
    const heard=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('briar-')).map(a=>a.name));
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page);
      await h.untilBossPhase(page,'wind',100);
      if(!hard)await h.holdControl(page,'right',5);
      await frames(3);await tap('attack-btn');await frames(24);
      const max=hard?9:7,armed=await read();
      assert.deepEqual([armed.enabled,armed.hp,armed.armed,armed.boss,armed.text],
        [true,3,0,max,'Move left to draw the bow']);
      await observe(page);await shot('post');
      await h.holdControl(page,'left',14);await frames(2);
      const drawn=await read();
      assert(drawn.bow.ready&&drawn.x<armed.x);
      assert.equal(drawn.text,'Tap Cut · Fire thorn');
      await shot('drawn');
      if(hard)await reload();
      await tap('attack-btn');await frames(12);
      const flying=await read();
      assert(flying.bow.flying&&flying.boss===max&&flying.x>drawn.x);
      await shot('flight');
      const sounds=await heard();
      if(!hard)await reload();
      await frames(19);
      const hit=await read();await shot('hit');
      assert.deepEqual([hit.text,hit.boss,hit.hits,hit.armed],['Briar Bow · −1',max-1,1,0]);
      assert.deepEqual(sounds.concat(await heard()),hard?[]:['briar-draw','briar-loose','briar-hit']);
      await h.untilBossPhase(page,'open',410);
      const pin=await read();
      console.log('Pinned',hard,pin);
      assert.deepEqual([pin.hp,pin.boss,pin.gold,pin.souls,pin.text],[3,max-2,23,2,'Tap Cut · heartwood']);
      await tap('attack-btn');await frames(16);
      assert.equal((await read()).boss,max-3);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      console.log('Clear',hard,receipt);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert.match(await page.locator('#campaign-detail').innerText(),/Briar Bow hits 1/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).hits,undefined);
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Briar Bow',viewport,errors,await read().catch(()=>null));throw e;}
    finally{await ctx.close();}
  }
};
