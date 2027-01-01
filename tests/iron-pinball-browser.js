'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

// Aim at the drawn lock positions on seed 33. Checks run through the ordinary Campaign buttons.
module.exports=async(browser,h)=>{
  if(process.argv.includes('--pinball-rewind'))return interruptedRewind(browser,h);
  const before=process.argv.includes('--before-pinball');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian,g=b||p.gate;
      return {on:!!c.ironPinball,hp:p.hp,m:s.distance,boss:b?.hp,phase:g?.phase,ms:g?.ms,pin:g?.pin,
        earned:p.pinballGold||0,hits:p.pinballHits||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');
    };
    const reload=async()=>{
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old,'Same roll, aim, deadline and reward');
    };
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    let rematch=false;
    async function play(name,targets){
      const start=await read(),miss=name==='miss',partial=name==='partial';
      await frames(1);
      await shot(name+'-start');
      if(!before)await readable(page,'trail-warning','Jump + Cut · Iron Pinball');
      await highCut(page,h,hard);
      const first=await read();
      if(before){assert.equal(first.pin,undefined);return;}
      assert.equal(first.phase,'pinball',JSON.stringify(first));
      assert.equal(first.pin.n,targets.length);
      await shot(name+'-drop');
      for(const [i,x] of targets.entries()){
        const a=await read();
        assert.equal(a.pin.stage,'drop');
        assert.equal(a.pin.hits,i);
        await frames(Math.round((650-a.ms+a.pin.span*(1+x*a.pin.side)/2)*.06));
        const ready=await read();
        assert.equal(ready.pin.stage,'roll');
        if(name==='second'&&!i){
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),ready);await shot('rotate-'+size.width);
          }
        }
        if(name==='first'){await reload();await observe(page);}
        if(!rematch&&name==='duel'&&i===1)await reload();
        if(!miss&&!(partial&&i))await readable(page,'trail-warning','Cut now · '+i+' / '+targets.length);
        await shot(name+'-roll-'+i);
        await cut();await frames(6);
        const fired=await read();
        assert.equal(fired.pin.stage,'fire');
        assert.deepEqual([fired.earned,fired.hits],[start.earned,start.hits]);
        // Repeated presses in flight cannot fire or settle another shot.
        await cut();await frames(2);
        if(name==='last'&&i===1)await reload();
        await shot(name+'-fire-'+i);await frames(13);
      }
      if(!rematch&&name==='finish')await reload();
      await shot(name+'-impact');await frames(31);
      const end=await read();
      if(miss){
        assert.equal(end.phase,'recover');await frames(45);
        assert.equal((await read()).phase,'warning');return;
      }
      if(name==='first')assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='seal-break'&&a.peak>0)),!hard);
      assert.equal(end.hp,3);
      const n=partial?1:targets.length;
      if(start.boss)assert.deepEqual([end.boss,end.hits,end.gold],[start.boss-1,start.hits+1,start.gold]);
      else assert.deepEqual([end.earned,end.coins,end.gold],[start.earned+n,start.coins+n,start.gold+n]);
      await shot(name+'-open');
      console.log(name,JSON.stringify(end));
    }
    async function keeper(){
      await h.breachGate(page,1,hard);await cut();await h.untilBossPhase(page,'struck');
      await h.untilBossPhase(page,'doors',230);
      await play('duel',[.58,-.58]);
      await h.breachGate(page,3,hard);await h.untilBossPhase(page,'doors',230);
      await play('finish',(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.hard))?[.75,-.75,-.25,.25]:[.68,-.68,0]);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.137.0':'0.146.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Only supply the prior wins needed to make these Campaign buttons available.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        lava:{cleared:true},...(hard?{finalRealm:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();const skip=page.getByRole('button',{name:'SKIP',exact:true});
      await skip.waitFor();await shot('lesson');await skip.tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,155);assert.equal((await read()).on,!before);
      await play('first',[0]);
      if(before){
        await h.touchApproach(page,180);
        const old=await read();assert.equal(old.earned,0);console.log('Before',hard,old);continue;
      }
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,2150);await play('second',[-.58,.58]);
      await h.touchApproach(page,4510);await play('last',[-.68,.68,0]);
      await h.touchApproach(page);
      const arrival=await read();console.log('Arrival',hard,JSON.stringify(arrival));
      assert.deepEqual([arrival.earned,arrival.boss,arrival.hp],[6,3,3]);
      await keeper();
      const end=await read(),bank=(await h.wallet(page)).souls;
      assert.deepEqual([end.hits,end.hp,end.boss,end.gold],[2,3,0,arrival.gold]);
      await frames(95);await tap('forest-story-skip');await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),/Iron Pinball · 6 Gold · 2 seals/);
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('receipt');
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert.deepEqual([replay.m,replay.earned,replay.hits],[0,0,0]);
      await h.touchApproach(page,155);await play('miss',[-.7]);await h.touchApproach(page,180);
      const after=await read();assert.deepEqual([after.hp,after.earned],[3,0]);
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,2150);await play('partial',[.58,0]);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-finalRealm-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.distance>=2150);
        rematch=true;await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=finalRealm]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.gatehouse);
          await keeper();await frames(95);
          await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
      }
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard clear, replay, recovery and both rematches':'Normal clear, replay and recovery');
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

async function highCut(page,h,hard){
  const frames=n=>h.advance(page,'frames',n);
  if(hard){
    await page.keyboard.down('Space');await frames(10);
    await page.keyboard.press('a');await frames(13);await page.keyboard.up('Space');
    return;
  }
  const touch=await page.context().newCDPSession(page);
  const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
  try{
    const move=await h.controlPoint(page,'jump');
    await send('touchStart',move);await frames(10);
    await send('touchStart',move,await h.controlPoint(page,'attack',2));await frames(13);
  }finally{await send('touchEnd');await touch.detach();}
}

// Cross a paid impact backwards, interrupt playback and resume on a rotated phone.
async function interruptedRewind(browser,h){
  const search=h.url.search;
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,
    ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
  ctx.setDefaultTimeout(90000);
  const errors=[];
  ctx.on('weberror',e=>errors.push(e.error().message));
  try{
    h.url.searchParams.set('playtest','finalRealm');
    h.url.searchParams.set('session','pinball-rewind');
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const open=async()=>{await h.boot(page);await h.openChapters(page);await tap('campaign-final');};
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {mode:s.state,m:s.distance,stage:p.gate?.pin?.stage,ms:p.gate?.ms,gold:s.goldCollected,hp:p.hp,earned:p.pinballGold||0,
        cooldown:s.rewindCooldownMs,playback:s.rewindPlayback?.elapsedMs};
    });
    await open();
    await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
    await h.touchApproach(page,155);await highCut(page,h,false);
    const shoot=async()=>{
      const a=await read();
      assert.equal(a.stage,'roll');
      await frames(Math.round((1100-a.ms)*.06));
      await readable(page,'trail-warning','Cut now · 0 / 1');
      await tap('attack-btn');
    };
    await frames(48);await shoot();await frames(258);
    const paid=await read();
    assert.equal(paid.earned,1);
    await tap('rewind-btn');await frames(14);
    const cut=await read();
    assert.equal(cut.mode,'rewinding');assert(cut.playback>0);
    await page.close();
    page=await ctx.newPage();await page.setViewportSize({width:390,height:844});
    await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.equal((await read()).playback,cut.playback);
    await h.resume(page);
    for(let i=0;i<120&&(await read()).mode==='rewinding';i++)await frames(1);
    const restored=await read();
    assert.equal(restored.mode,'playing');assert(restored.cooldown>0);
    assert.deepEqual([restored.stage,restored.earned],['roll',0]);
    await shoot();await frames(54);
    const impact=await read();
    assert.deepEqual([impact.earned,impact.gold,impact.hp,impact.stage],[1,paid.gold,3,undefined]);
    assert.deepEqual(errors,[]);
    console.log('Interrupted Rewind',restored.m,'Gold',paid.gold,restored.gold,impact.gold);
  }finally{h.url.search=search;await ctx.close();}
}
