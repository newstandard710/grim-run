'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async function testTwins(browser,h){
  h.url.searchParams.set('playtest','tundra');
  h.url.searchParams.set('session','rime');
  for(const [width,height] of [[844,390],[344,882],[680,320]]){
    const muted=width===344;
    const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,
      reducedMotion:muted?'reduce':'no-preference',ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    const page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap();
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+width+'-'+name+'.png'});
    };
    const frames=n=>h.advance(page,'frames',n);
    const fire=()=>tap('crossbow-btn');
    const state=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {a:p.twins,hp:p.hp,score:p.twinGold||0,finishes:p.twinFinishes||0,coins:s.coinCount,
        cue:s.ui.trailWarning,lock:s.bullets.at(-1)?.campaignTarget,ground:p.grounded,ms:s.gunCooldownMs,m:s.distance};
    });
    const until=async text=>page.evaluate(text=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<230&&s.state==='playing';i++){
          if(s.ui.trailWarning?.includes(text))return;
          s.update(0,1000/60);
        }
        throw Error('No '+text+' at '+s.distance+' / '+JSON.stringify(s.player.twins)+' / '+s.ui.trailWarning);
      }finally{s.drawScene=draw;s.drawScene();}
    },text);
    const resume=async()=>{
      await tap('pause-btn');
      const paused=await state();
      await h.boot(page);await h.openChapters(page);await tap('campaign-tundra');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      const after=await state();
      assert.deepEqual(after.a,paused.a);
      assert.equal(after.lock,paused.lock);
      assert.equal(after.coins,paused.coins);
      await h.resume(page);
      await observe(page);
    };
    try{
      await h.boot(page);
      await page.evaluate(()=>{
        localStorage.setItem('grim-run-tundra-attempt-v1','untouched');
        if(GRIM_META.testSave||!GRIM_META.tundraPlaytest)throw Error('Expected isolated profile');
      });
      await h.openChapters(page);await tap('campaign-tundra');
      await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      if(muted)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      await h.touchApproach(page,106);await until('Shoot low');await frames(18);
      await shot('choice');
      assert.equal((await state()).a.index,0);

      await fire();await frames(2);await shot('bolt');
      assert.equal((await state()).lock,'twins-0-low');
      if(width===844)await resume();
      await frames(14);await shot('split');
      await until('Hold Slide now');await shot('slide');
      await h.holdControl(page,'slide',async()=>{
        await frames(26);await shot('wave');await frames(17);
      });
      await until('Shoot again');await shot('return');const before=await state();await fire();await frames(14);
      await shot('won');
      const won=await state();
      assert.deepEqual([won.hp,won.score,won.finishes,won.coins-before.coins],[3,2,1,2],JSON.stringify(won));
      const audio=await page.evaluate(()=>cueAudit.starts.filter(s=>s.peak>0).map(s=>s.name));
      if(muted)assert.deepEqual(audio,[]);
      else for(const name of ['twins-crack','twins-turn','twins-latch','twins-gold'])assert(audio.includes(name),name+' in '+audio);
      if(muted)await resume();
      await h.touchApproach(page,559);await until('Shoot low');
      // Keep Jump down while the second thumb fires just before landing.
      // Landing must not steer the launched bolt into the other wisp.
      const touch=await ctx.newCDPSession(page);
      const point=async (id,key)=>{
        const b=await page.locator('#'+key+'-btn').boundingBox();
        return {id,x:b.x+b.width/2,y:b.y+b.height/2};
      };
      const jump=await point(1,'jump'),bow=await point(2,'crossbow');
      const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
      try{
        await send('touchStart',jump);
        await frames(41);await until('Shoot high');await shot('high');
        await send('touchStart',jump,bow);
        await send('touchEnd',jump);await send('touchEnd');
      }finally{await touch.detach();}
      assert.equal((await state()).lock,'twins-1-high');
      await frames(17);
      const hit=await state();
      assert.equal(hit.ground,true);
      assert.equal(hit.a.high,false,JSON.stringify(hit));
      await until('Hold Jump now');await h.holdControl(page,'jump',38);
      // One input just before the rebound latches to it, even on touch.
      await until('Shoot on the rebound');await fire();
      assert.equal((await state()).a.queued,'twins-1-return');
      await frames(27);
      assert.equal((await state()).score,4);
      assert.equal((await state()).hp,3);
      assert.equal(await page.evaluate(()=>localStorage.getItem('grim-run-tundra-attempt-v1')),'untouched');
      console.log('Rime Twins',width,height,'both lanes, 4 Gold, 3 HP, audio',muted?'off':'on');
      if(width===844){
        await h.touchApproach(page);
        await tap('vendor-intro-skip');
        const card=page.getByRole('button',{name:/DEATH.S DELAY/i});
        assert.match(await card.getAttribute('aria-label'),/Shoot during slowdown/);
        await shot('shop');
        const balance=(await state()).coins;
        await card.tap();
        assert.equal((await state()).coins,balance-5);
        await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        await h.touchApproach(page,1104);
        await until('Shoot low');
        await tap('slide-btn');await frames(3);await until('Ice link');
        await shot('link');await fire();await frames(13);await shot('frozen');
        const frozen=await state();
        assert.equal(frozen.a.phase,'won');
        assert.equal(frozen.score,5);
        assert.equal(frozen.hp,3);
        await resume();await frames(28);
        assert.equal((await state()).score,5);
        console.log('First Angel, real 5 Gold purchase, frozen double and receipt resume passed.');
      }
      if(width===680){
        await h.touchApproach(page);await tap('vendor-intro-skip');
        await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        await h.touchApproach(page,1104);
        await until('Shoot low');
        // Isolate a lethal miss. Only HP is staged. The wave must hit the runner.
        await page.evaluate(()=>{grimRun.scene.scenes[0].player.hp=1;});
        await fire();await frames(235);
        const cause=await page.evaluate(()=>grimRun.scene.scenes[0].lastDamage?.source);
        assert.equal(cause,'Frost wisp');
        if(await page.locator('#revive-no-btn').isVisible())await tap('revive-no-btn');
        await tap('retry-btn');
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
        const retry=await state();
        assert.deepEqual([retry.hp,retry.m,retry.score,retry.finishes],[3,0,0,0]);
        await h.touchApproach(page,106);await frames(200);
        assert.equal((await state()).hp,3,'First uncaught twins are safe in Normal');
        assert.equal((await state()).score,0);
        console.log('Lethal wave, retry and practice miss passed.');
      }
      assert.deepEqual(errors,[]);
    }finally{await ctx.close();}
  }
};
