'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  for(const hard of [true,false]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const errors=[];
    ctx.on('page',tab=>tab.on('pageerror',e=>errors.push(e.message)));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {m:s.distance,hp:p.hp,souls:s.soulCount,gold:s.goldCollected,at:s.elapsed,
        charge:p.focusReady,cast:p.cast,trees:p.castTrees,caught:p.castCatches,
        log:p.timber?.m,moth:p.moth?.launch,guide:s.ui.trailWarning};
    });
    const heard=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.name.startsWith('cast-')&&a.peak>0).map(a=>a.name));
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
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
    const arrive=async m=>{
      await h.touchApproach(page,m-28);
      assert.equal((await read()).guide,'Slow Time for a long cut');
      if(hard)await page.keyboard.press('f');else await tap('crossbow-btn');
      await h.advance(page,'meters',m-21);
      assert.equal((await read()).guide,'Cut to cast the blade');
      await shot('cast-'+m);
      if(process.argv.includes('--timing'))await timing(page,m);
      await cut();await frames(12);
      assert((await read()).cast?.sent>0);
      await shot('out-'+m);
      if(m===212&&!hard)await reopen();
      await frames(14);
      const hit=await read();
      console.log('Hit',hard,hit);
      assert(hit.cast?.hit&&hit.hp===3&&!hit.charge);
      if(m===212)assert.equal(hit.log,m);
      if(m===1095)assert(hit.moth>0);
      if(m===1095&&hard)await reopen();
    };
    const catchBlade=async(m,strike=cut)=>{
      await frames(18);
      assert.equal((await read()).guide,'Cut to catch the blade');
      await shot('return-'+m);
      await strike();await frames(15);
      const done=await read();
      console.log('Catch',hard,done);
      assert(!done.cast&&done.charge&&done.caught===done.trees);
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),'0.106.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      await arrive(212);await catchBlade(212);
      assert.deepEqual(await heard(),hard?[]:['cast-turn','cast-catch']);
      await h.advance(page,'meters',235);
      const exit=await read();
      assert.deepEqual([exit.hp,exit.souls,exit.charge],[3,2,true]);
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      for(const [m,control] of [[1095,'slide'],[2125,'jump']]){
        await arrive(m);
        assert.equal((await read()).guide,m===1095?'Hold Slide for the blade':'Hold Jump for the blade');
        if(hard){
          const key=m===1095?'ArrowDown':'ArrowUp';
          await page.keyboard.down(key);await catchBlade(m);await page.keyboard.up(key);
        }else{
          // Keep the first finger down through contact. Both pointers must
          // belong to one touchscreen for the subsequent gap jump.
          const touch=await ctx.newCDPSession(page);
          const down=await h.controlPoint(page,control,1),blade=await h.controlPoint(page,'attack',2);
          const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
          try{
            await send('touchStart',down);
            await catchBlade(m,()=>send('touchStart',down,blade));
            await send('touchEnd');
          }finally{await touch.detach();}
        }
        assert(await page.evaluate(()=>!grimRun.scene.scenes[0].player.holdSlide));
      }
      assert.equal((await read()).caught,3);
      assert.deepEqual(await heard(),hard?[]:['cast-turn','cast-catch','cast-send','cast-turn','cast-catch',
        'cast-send','cast-turn','cast-catch']);
      await h.runForest(page);await h.checkArenaLayout(page);
      console.log('Clearing',hard,await read());
      assert.equal((await read()).hp,3);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert.match(await page.locator('#campaign-detail').innerText(),/Time Cast · 3\/3 caught/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      console.log('Clear',hard,receipt);
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();
      assert(!replay.cast&&!replay.trees&&!replay.caught&&!replay.charge&&replay.hp===3);
      await h.touchApproach(page,184);
      await tap('crossbow-btn');await h.advance(page,'meters',191);await cut();
      await h.advance(page,'meters',235);
      const miss=await read();
      assert(miss.trees===1&&!miss.cast&&!miss.charge&&!miss.caught&&miss.souls===2&&miss.hp===3);
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Time Cast',errors,await read().catch(()=>null));throw e;}
    finally{await ctx.close();}
  }
};

// Use the actual approach from Home. Replay a range of follow-ups with
// the live physics, animation contact tests and Rewind snapshot path.
async function timing(page,m){
  const result=await page.evaluate(m=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,t=c.encounter.trail;
    const base=s.worldSnapshot(),draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play;
    const pending=c.pendingFeedback.length,errors=[];
    let caught=0,missed=0,replayed=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120]){
        const step=()=>s.update(0,1000/hz);
        for(const delay of [0,.08,.18]){
          s.applyRewindSnapshot(base);
          for(let i=0;i<Math.round(hz*delay);i++)step();
          const before=s.worldSnapshot(),trees=s.player.castTrees||0,catches=s.player.castCatches||0;
          const send=()=>{
            s.attack();
            for(let i=0;i<hz&&!s.player.cast?.hit;i++)step();
            if(s.player.castTrees!==trees+1)throw Error('Cast missed at '+[m,hz,delay]);
            return s.worldSnapshot();
          };
          const hit=send();
          for(const age of [.15,.32,.43,.52,.60,.69]){
            s.applyRewindSnapshot(hit);
            if(m===1095)s.startSlide();
            // A later Cut goes with a later takeoff so the feet are
            // still above the stump when the painted blade connects.
            for(let i=0;i<2*hz&&s.elapsed-hit.elapsed<age;i++){
              if(m===2125&&i===Math.max(0,Math.round((age-.32)*hz)))s.jump();
              step();
            }
            const expect=age>.29&&age<.64;
            const ready=t.cast.ready(s.player.cast);
            s.attack();
            for(let i=0;i<hz*.28;i++)step();
            const p=s.player;
            if(!!p.focusReady!==expect||!!ready!==expect||(p.castCatches||0)!==catches+Number(expect)||
              p.hp!==base.player.hp||p.castTrees!==trees+1||hit.player.cast.catchSwing!=null)
              errors.push({hz,delay,age,ready,cast:p.cast,hp:p.hp,caught:p.castCatches});
            else if(expect)caught++;else missed++;
          }
          s.applyRewindSnapshot(before);
          const replay=send();
          if(replay.player.cast.hit!==hit.player.cast.hit||replay.souls.length!==hit.souls.length||
            replay.player.castTrees!==hit.player.castTrees)errors.push({hz,delay,replay:true});
          replayed++;
        }
      }
    }finally{
      s.applyRewindSnapshot(base);c.pendingFeedback.length=pending;
      GRIM_ACTION_AUDIO.play=play;s.drawScene=draw;c.save=save;s.drawScene();
    }
    return {m,caught,missed,replayed,errors};
  },m);
  console.log('Time Cast timing',result);
  assert.deepEqual(result.errors,[]);
}
