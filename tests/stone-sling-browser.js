'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','foothills');
  h.url.searchParams.set('session','sling');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-sling-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {m:s.distance,hp:p.hp,coins:s.coinCount,gold:p.slingGold||0,hits:p.slingHits||0,
        catches:p.slingCatches||0,damage:p.slingDamage||0,a:p.stone,b:s.campaign.guardian??null,
        enabled:s.campaign.stoneSling,state:s.state,cause:s.lastDamage?.source};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#foothills-hard').check();
      await tap('campaign-secondary');
    };
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await observe(page);
      assert.deepEqual(await read(),before);
    };
    const until=async text=>page.evaluate(text=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<240&&s.state==='playing';i++){
          if(s.ui.trailWarning?.includes(text))return;
          s.update(0,1000/60);
        }
        throw Error('Missing '+text+' at '+s.distance+' / '+s.ui.trailWarning);
      }finally{s.drawScene=draw;s.drawScene();}
    },text);
    const sling=async(upper,name,boss=false)=>{
      await until('Cut to hook · or Slide');
      if(name)await shot(name+'-hook');
      await tap('attack-btn');await frames(22);
      const before=await read();
      assert.equal(before.a.phase,'aim');
      if(name==='first')await reload();
      await until(boss?upper?'heart ×3':'fist ×1':upper?'2 Gold':'1 Gold');
      await frames(7);
      if(name)await shot(name+'-aim');
      await tap('attack-btn');await frames(8);
      const flight=await read();
      assert.equal(flight.a.phase,'throw');
      assert.deepEqual([flight.hits,flight.gold,flight.damage],[before.hits,before.gold,before.damage]);
      if(name)await shot(name+'-throw');
      if(name==='heart')await reload();
      await frames(14);
      if(name)await shot(name+'-impact');
      const after=await read();
      assert.equal(after.hits,before.hits+1);
      assert.equal(after.hp,3);
      assert.equal(after.gold,before.gold+(boss?0:upper?2:1));
      if(boss)assert.equal(after.b.hp,Math.max(0,before.b.hp-(upper?3:1)));
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas'),
        process.env.GRIM_RENDERER||'canvas');
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='foothills'||GRIM_META.testSave)throw Error('Expected isolated save');
        localStorage.setItem('grim-run-foothills-attempt-v1','untouched');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({foothills:{cleared:true,bonus:3,bonusTotal:3}}));
      },hard);
      await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      const markers=await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0];
        return s.forestRoute.stones.map(a=>(a.x-s.startX)/GRIM_CONFIG.pxPerMeter);
      });
      assert.equal(markers.length,12);
      for(const [i,m] of markers.entries()){
        if(i===4){
          await h.touchApproach(page);await tap('vendor-intro-skip');
          await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        }
        await h.touchApproach(page,m-23);
        assert((await read()).enabled);
        await sling(i!==0&&i!==3,['first','second','both','descending'][i]);
        if(i===1){
          const cues=await page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('sling-')).map(a=>a.name));
          assert.deepEqual(cues,hard?[]:['sling-cast','sling-split','sling-hook','sling-cast','sling-split']);
        }
      }
      await h.touchApproach(page);
      const entry=await read(),hp=hard?10:8;
      assert.deepEqual([entry.hp,entry.gold,entry.hits,entry.b.hp],[3,22,12,hp]);
      console.log(viewport,'Guardian arrival',entry.m,entry.hp,entry.gold,entry.coins);
      const balance=(await h.wallet(page)).souls;
      let throws=0;
      while((await read()).b.hp&&throws<5){
        const b=await h.untilBossPhase(page,'wind');
        if(b.cast){
          await sling(true,throws===0?'heart':throws===1?'return':null,true);
          throws++;
          await h.untilBossPhase(page,'stagger',400);
        }else{
          assert.equal(b.attack,'ridge');
          await h.untilBossPhase(page,'strike');await h.holdControl(page,'jump',25);
          await h.untilBossPhase(page,'open');
        }
      }
      const finish=await read();
      assert.deepEqual([throws,finish.damage,finish.hp],[Math.ceil(hp/3),hp,3]);
      await frames(120);
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),
        new RegExp('Sling '+finish.hits+' / '+finish.catches+' · 22 Gold · '+hp+' damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      await shot('receipt');
      await page.getByRole('button',{name:/REPLAY FOOTHILLS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();
      assert.deepEqual([replay.m,replay.gold,replay.hits,replay.damage],[0,0,0,0]);
      await h.touchApproach(page,89);
      await until('Cut to hook · or Slide');await tap('attack-btn');await frames(26);
      await tap('attack-btn');await frames(23);
      const miss=await read();
      assert.deepEqual([miss.a.hit,miss.gold,miss.hp,miss.hits],[0,0,3,0]);
      await h.touchApproach(page,292);
      await sling(true);
      assert.equal((await read()).gold,2);
      assert.equal(await page.evaluate(()=>localStorage.getItem('grim-run-foothills-attempt-v1')),'untouched');
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','12 stones, '+throws+' returns, reloads, payout, miss and replay passed');
    }catch(e){console.error('Last frame',await read(),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};
