'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const rewind=process.argv.includes('--loop-rewind');
  let clear;
  for(const hard of rewind?[false]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(75000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const press=id=>hard?page.keyboard.press(id==='jump'?'ArrowUp':'a'):tap(id+'-btn');
    const hold=async(id,n)=>{
      if(!hard)return h.holdControl(page,id,n);
      await page.keyboard.down('ArrowUp');await frames(n);await page.keyboard.up('ArrowUp');
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,a=p.wraithLoop;
      return {m:s.distance,hp:p.hp,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,
        row:a?.row,caught:a?.caught,paid:p.loopGold||0,ground:p.grounded,hit:p.wraith?.hit,
        back:p.backcuts,split:p.maskSplit,mode:s.state,rewind:s.rewindPlayback?.elapsedMs,
        cue:s.ui.trailWarning,result:s.ui.trailResult};
    });
    async function shot(label){
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-loop-'+label+'.png'});
    }
    async function reload(){
      const before=await read();
      if(before.mode==='playing')await tap('pause-btn');
      await page.close();page=await ctx.newPage();await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),before);
    }
    async function offer(i){
      const distance=[168,470,1410][i];
      if(i===1){
        await h.touchApproach(page,460);
        if(hard){
          await page.keyboard.down('ArrowDown');await h.advance(page,'meters',distance);
          await press('attack');await page.keyboard.up('ArrowDown');
        }else{
          const touch=await ctx.newCDPSession(page);
          try{
            const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
            const slide=await h.controlPoint(page,'slide'),cut=await h.controlPoint(page,'attack',2);
            await send('touchStart',slide);await h.advance(page,'meters',distance);
            await send('touchStart',slide,cut);await send('touchEnd');
          }finally{await touch.detach();}
        }
      }else{
        await h.touchApproach(page,distance);
        if(await page.locator('#vendor-intro-skip').isVisible()){
          await tap('vendor-intro-skip');
          await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
          await h.touchApproach(page,distance);
        }
        assert.equal((await read()).cue,'Cut behind you');
        await press('attack');
        if(i===2){
          await frames(16);
          const a=await read();assert(a.hit&&a.row==null);
          await h.advance(page,'meters',a.hit+14);
          assert.equal((await read()).cue,'Cut ahead for another Gold');
          await press('attack');
        }
      }
      await frames(33);
      const state=await read();
      assert.equal(state.row,i);assert.equal(state.back,rewind?1:i+1);
      assert(await page.locator('#jump-btn.lesson-ready').isVisible());
      await shot('offer-'+i);
      return state;
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),'0.153.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(clear=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,clear),clear);
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      if(rewind){
        await h.touchApproach(page,115);
        await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
        async function catchLow(){
          await offer(1);await press('jump');await frames(31);
          const a=await read();assert.equal(a.paid,2);return a;
        }
        const paid=await catchLow();
        await tap('rewind-btn');await frames(14);
        assert.equal((await read()).mode,'rewinding');
        await reload();
        for(let i=0;i<140&&(await read()).mode==='rewinding';i++)await frames(1);
        const back=await read();assert.equal(back.mode,'playing');assert.equal(back.paid,0);
        const again=await catchLow();
        assert.equal(paid.gold,again.gold);assert.equal(again.hp,3);
        console.log('Interrupted Rewind',back,paid,again);
        assert.deepEqual(errors,[]);continue;
      }
      for(let i=0;i<3;i++){
        const before=await offer(i);
        if(i===1){await press('jump');await frames(20);}
        else await hold('jump',28);
        await shot('arc-'+i);
        const arc=await read();
        assert.equal(arc.caught,i+1);assert(!arc.ground);
        if(!i){
          const starts=await page.evaluate(()=>cueAudit.starts.filter(v=>v.peak>0&&
            ['thread-lift','bounce-1'].includes(v.name)).map(v=>v.name));
          assert.deepEqual(starts,hard?[]:['thread-lift','bounce-1']);
          if(!hard)await reload();
        }
        if(i===2){
          assert.equal(arc.cue,'Cut to close the loop');
          assert(await page.locator('#attack-btn.lesson-ready').isVisible());
          if(hard)await reload();
          else{
            await page.setViewportSize({width:640,height:320});
            await page.waitForFunction(()=>grimRun.scene.scenes[0].width===640);
            await frames(0);await shot('short');
          }
          await press('attack');await frames(4);await shot('snap');
          assert.equal((await read()).paid,6);
          await press('attack');
        }
        await frames(i===1?30:52);
        const after=await read();
        assert.equal(after.paid-before.paid,i+1);
        assert(after.gold-before.gold>=i+1&&after.coins===after.gold);
        assert.equal(after.row,undefined);assert(after.ground&&after.hp===3);
        console.log('Loop',i,hard,after);
      }
      await h.touchApproach(page);
      const end=await read();assert.deepEqual([end.hp,end.paid,end.souls,end.split],[3,6,2,true]);
      await h.checkArenaLayout(page);await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      clear=await page.evaluate(()=>localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS));
      assert(JSON.parse(clear).foothillsUnlocked);
      assert.match(await page.locator('#campaign-detail').innerText(),/Wraith Loop · 6 Gold/);
      console.log('Forest clear',hard,end,receipt);
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).paid,0);
      await offer(0);await press('jump');await frames(45);
      assert.equal((await read()).paid,0);
      await offer(1);await hold('jump',28);await frames(28);
      assert.equal((await read()).paid,0);
      await offer(2);await hold('jump',21);
      if(!hard)await press('attack');
      await frames(90);
      const miss=await read();assert.deepEqual([miss.paid,miss.hp],[hard?0:2,3]);
      assert.deepEqual(errors,[]);
      console.log('Replay and misses',hard,miss);
    }catch(e){console.error('Wraith Loop',hard,errors,await read().catch(()=>null));await shot('error').catch(()=>{});throw e;}
    finally{await ctx.close();}
  }
};
