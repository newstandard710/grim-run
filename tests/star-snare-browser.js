'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-snare');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const press=key=>hard?page.keyboard.press({jump:'ArrowUp',attack:'a',crossbow:'f'}[key]):tap(key+'-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-star-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {on:!!c.starSnare,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?b.phase:p.prismPhase,
        ring:p.snare,earned:p.snareGold||0,damage:p.snareDamage||0,gold:s.goldCollected,coins:s.coinCount,
        souls:s.soulCount,cue:s.ui.trailWarning,control:s.ui.lessonControl,lock:s.bullets.find(v=>!v.dead)?.campaignTarget};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#crystals-hard').check();
      await tap('campaign-crystals');
    }
    async function reload(){
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old,'Restore the corners, projectile and exact payout');
    }

    async function snare(name,n,mode='full'){
      const start=await read();
      if(!before&&process.argv.includes('--timing')&&['first','second','last','boss'].includes(name))await timing(page);
      await shot(name+'-entry');
      await press('jump');await frames(7);
      if(!before)assert.equal((await read()).cue,'Shoot for Star Snare');
      await shot(name+'-jump');
      await press('crossbow');await frames(1);
      if(before){
        assert.match((await read()).lock,/^hook-/);
        await frames(22);assert.equal((await read()).phase,'reel');
        return;
      }
      assert.match((await read()).lock,/^star-/);
      if(name==='first')await reload();
      await frames(21);
      const initial=await read();
      assert.equal(initial.phase,'snare');
      assert.equal(initial.ring.count,n);
      if(name==='last')assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='glass-link'&&a.peak>0)),!hard);
      await shot(name+'-launch');
      const aim=async deg=>{
        const {ring:a}=await read();
        await frames(Math.ceil((180+a.period*(deg+50)/100+a.since-a.ms)*.06));
      };
      for(let i=0;i<Math.min(n,3);i++){
        const {ring:a}=await read();
        assert.equal(a.pins.length,i);
        if(name==='second'&&!i){
          await aim(42);await press('attack');await frames(12);
          await press('crossbow');await frames(1);
          assert.equal((await read()).ring.pins.length,0);
        }
        await aim(mode==='miss'?(i?-10:-43)*a.sign:mode==='partial'&&!i?44:(i?-10:10)*a.sign);
        const last=i===Math.min(3,n)-1;
        if(last&&mode==='full')assert.equal((await read()).cue,'Cut to catch ×'+n);
        await shot(name+'-aim'+i);
        await press('attack');await frames(6);
        const pinned=await read();
        assert.equal(pinned.ring.pins.length,i+1);
        assert.equal(pinned.earned,start.earned);
        assert.equal(pinned.boss,start.boss);
        if(i===0&&name==='second'){
          for(const v of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(v);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,v.width);
            await frames(0);assert.deepEqual(await read(),pinned);
          }
        }
        if(i===0&&name==='last'||last&&name==='boss')await reload();
      }
      const hits=mode==='full'?n:mode==='miss'?0:1;
      assert.equal((await read()).ring.hits,hits);
      await frames(9);await shot(name+'-in-flight');
      await frames(11);await shot(name+'-burst');
      const impact=await read();
      if(start.boss)assert.deepEqual([impact.boss,impact.damage,impact.gold],[start.boss-hits,start.damage+hits,start.gold]);
      else assert.equal(impact.earned,start.earned+hits);
      if(name==='last'||name==='finish')await reload();
      await frames(16);
      const end=await read();
      assert.equal(end.hp,3);assert(!end.ring);
      assert.equal(end.phase,!hits?start.boss?'align':'warning':start.boss?end.boss?'struck':'fall':null);
      if(!start.boss)assert(end.gold>=start.gold+hits&&end.coins>=start.coins+hits);
      console.log(name,hard,end.phase,end.hp,end.earned,end.gold,end.damage,end.boss);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.126.0':'0.140.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Supply the chapter prerequisites only. Enter and replay through the actual buttons.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        caves:{cleared:true},crystalsUnlocked:true,...(hard?{crystals:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,59);
      assert.equal((await read()).on,!before);
      await snare('first',1);
      await h.touchApproach(page,hard?289:215);await snare('second',2);
      const last=await page.evaluate(()=>{const s=grimRun.scene.scenes[0];return (s.forestRoute.prisms.at(-1).x-s.startX)/GRIM_CONFIG.pxPerMeter;});
      await h.touchApproach(page,last+7);
      if(await page.locator('#vendor-intro-skip').isVisible()){
        await tap('vendor-intro-skip');await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        await h.touchApproach(page,last+7);
      }
      console.log('Last lantern',last);
      if(!before)await observe(page);
      await snare('last',3);
      await h.touchApproach(page);
      const arrival=await read(),hp=hard?6:5,bank=(await h.wallet(page)).souls;
      console.log('Sentinel',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,hp,before?0:6,2]);
      if(before)continue;
      const align=()=>h.untilBossPhase(page,'align',210);
      await align();await snare('boss',hp-2);
      await align();await snare('finish',2);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Star Snare · 6 Gold · '+hp+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).ashlandsUnlocked));
      await shot('clear');
      await page.getByRole('button',{name:/REPLAY CRYSTALS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,59);await snare('miss',1,'miss');
      await h.touchApproach(page,hard?289:215);
      await snare('second-chance',2,'partial');
      assert.equal((await read()).earned,1);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-crystals-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert.equal(JSON.parse(saved).world.player.snareGold,1);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=crystals]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.mirrorDuel);
          await align();
          if(strong){
            await snare('boss-miss',4,'miss');
            await h.untilBossPhase(page,'align',1330);await h.holdControl(page,'jump',30);
            await h.untilBossPhase(page,'facet');await tap('crossbow-btn');await h.untilBossPhase(page,'expose');
            await align();
          }
          await snare('rematch',strong?4:3);await align();await snare('rematch-finish',2);
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        console.log('Rematches kept both the wallet and the suspended run.');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
  if(!before)await interruptedRewind(browser,h);
};

// Cross a paid impact backwards, interrupt playback and resume on a rotated phone.
async function interruptedRewind(browser,h){
  const search=h.url.search;
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,
    ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
  ctx.setDefaultTimeout(90000);
  const errors=[];
  ctx.on('weberror',e=>errors.push(e.error().message));
  try{
    h.url.searchParams.set('playtest','crystals');
    h.url.searchParams.set('session','star-rewind');
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const open=async()=>{await h.boot(page);await h.openChapters(page);await tap('campaign-crystals');};
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {mode:s.state,m:s.distance,ring:p.snare,gold:s.goldCollected,hp:p.hp,earned:p.snareGold||0,
        cooldown:s.rewindCooldownMs,playback:s.rewindPlayback?.elapsedMs};
    });
    await open();
    await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
    await h.touchApproach(page,59);await tap('jump-btn');await frames(6);await tap('crossbow-btn');
    await frames(74);await tap('attack-btn');await frames(310);
    const paid=await read();
    // The runner has also passed a trail coin by the time Rewind can reach the volley.
    assert.deepEqual([paid.earned,paid.gold],[1,2]);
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
    assert.deepEqual([restored.ring.pins.length,restored.ring.hits,restored.earned,restored.gold],[1,1,0,0]);
    await frames(78);
    const impact=await read();
    assert.deepEqual([impact.earned,impact.gold,impact.hp],[1,1,3]);
    assert.deepEqual(errors,[]);
    console.log('Interrupted Rewind',restored.m,restored.ring.ms,'Gold',paid.gold,restored.gold,impact.gold);
  }finally{h.url.search=search;await ctx.close();}
}

// Start at a real warning. Run the input handlers at different frame rates,
// undo a corner or hit the trap, then cross the same impact twice via Rewind.
async function timing(page){
  const trials=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const offset of [-60,0,60])
      for(const mode of ['full','miss','undo','jump-after','cut-after']){
        s.applyRewindSnapshot(base);
        const dt=1000/hz,tick=()=>s.update(0,dt),ring=()=>s.player.snare;
        const until=fn=>{
          for(let i=0;i<hz*4;i++){if(fn())return;tick();}
          throw Error('Stalled '+JSON.stringify({hz,mode,ring:ring()}));
        };
        const cut=()=>{s.attack();s.attackEnd();};
        trials++;
        if(mode==='jump-after')s.fireCrossbow();
        s.jump();tick();s.jumpEnd();
        if(mode==='jump-after'){
          until(()=>(c.guardian?.phase??s.player.prismPhase)==='reel');
          continue;
        }
        if(!s.fireCrossbow())throw Error('Air shot failed');
        if(mode==='cut-after')cut();
        until(ring);
        const count=ring().count,n=Math.min(count,3);
        for(let k=0;k<n;k++){
          const before=s.worldSnapshot();
          if(mode==='undo'){
            until(()=>ring().ms-ring().since>=250);cut();
            if(k<n-1){
              if(!s.fireCrossbow()||ring().pins.length!==k)throw Error('Undo failed');
            }
            s.applyRewindSnapshot(before);
            if(ring().pins.length!==k)throw Error('A pin leaked across Rewind');
          }
          const angle=ring().sign*(k?-10:mode==='miss'?-43:10);
          const lag=180+ring().period*(angle+50)/100+(mode==='miss'?0:offset);
          until(()=>ring().ms-ring().since>=lag);
          cut();tick();
        }
        const hits=mode==='miss'?(count===2&&ring().sign===-1?1:0):count;
        if(ring().hits!==hits)throw Error(JSON.stringify({mode,hz,offset,ring:ring()}));
        const closed=s.worldSnapshot();
        if(s.fireCrossbow())throw Error('Undo after closing');
        for(let pass=0;pass<2;pass++){
          if(pass)s.applyRewindSnapshot(closed);
          const gain=()=>c.guardian?base.guardian.hp-c.guardian.hp:(s.player.snareGold||0)-(base.player.snareGold||0);
          if(gain())throw Error('Paid before impact');
          until(()=>!ring());
          if(gain()!==hits||s.player.hp!==3)throw Error('Incorrect impact');
          if(!hits&&(c.guardian?c.guardian.phase!=='align':s.player.prismPhase!=='warning'))throw Error('Lost warning');
          if(c.guardian&&s.goldCollected!==base.goldCollected)throw Error('Gold from boss');
        }
      }
    }finally{
      s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;GRIM_ACTION_AUDIO.play=play;
      c.pendingFeedback.length=pending;s.drawScene();
    }
    return trials;
  });
  console.log('Timing and Rewind',trials);assert.equal(trials,60);
}
