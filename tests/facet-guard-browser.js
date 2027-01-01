'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-guard');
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
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {on:!!c.facetGuard,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?b.phase:p.prismPhase,
        shield:p.facets,earned:p.facetGold||0,damage:p.facetDamage||0,gold:s.goldCollected,coins:s.coinCount,
        souls:s.soulCount,cue:s.ui.trailWarning,control:s.ui.lessonControl,bolts:s.bullets.length};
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
      assert.deepEqual(await read(),old,'Restore the orientation, projectile and exact payout');
    }
    async function volley(name,n,mode='full'){
      const start=await read();
      if(!before&&process.argv.includes('--timing')&&['first','second','last','boss'].includes(name))await timing(page);
      await shot(name+'-entry');
      await press('jump');await frames(7);
      if(!before)assert.equal(await page.locator('#trail-result').innerText(),'Or Cut to guard');
      await shot(name+'-jump');await press('attack');await frames(12);
      if(before){
        assert.equal((await read()).phase,'warning');
        return;
      }
      assert.equal((await read()).phase,'guard');
      await shot(name+'-launch');
      if(name==='last')assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='glass-link'&&a.peak>0)),!hard);
      let hits=0;
      for(let i=0;i<n;i++){
        const {shield:a}=await read();
        assert.equal(a.index,i);
        assert.equal(a.code.length,n);
        assert.equal(a.hits,hits);
        const span=a.interval+(i?0:450);
        const advanceTo=async ms=>frames(Math.ceil((ms-(await read()).shield.ms)*.06));
        await advanceTo(span*.43);
        await shot(name+'-'+i+'-in');
        const delta=(a.code[i]-a.face+3)%3;
        const match=mode==='full'||(mode==='recover'&&i>0);
        if(match){
          if(delta)await press(delta===1?'attack':'crossbow');
          assert.equal((await read()).cue,'Matched · stay put');
          hits++;
        }else if(!delta)await press('attack');
        await frames(11);await shot(name+'-'+i+'-turn');
        if(name==='first')await reload();
        if(name==='second'&&!i){
          for(const v of [{width:viewport.height,height:viewport.width},viewport]){
            const prev=await read();
            await page.setViewportSize(v);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,v.width);
            await frames(0);assert.deepEqual(await read(),prev);
          }
        }
        await advanceTo(span+145);
        const reflected=await read();
        assert.equal(reflected.shield.hits,a.hits,'No payment until impact');
        assert.equal(reflected.bolts,0);
        await shot(name+'-'+i+'-return');
        if(name==='boss'&&i===1)await reload();
        await advanceTo(span+355);
        const impact=await read();
        assert.equal(impact.shield.hits,hits);
        if(start.boss)assert.deepEqual([impact.boss,impact.damage,impact.gold],[start.boss-hits,start.damage+hits,start.gold]);
        else assert.equal(impact.earned,start.earned+hits);
        await shot(name+'-'+i+'-impact');
        if(name==='last'&&i===n-1||name==='finish'&&i===n-1)await reload();
      }
      await frames(11);
      const end=await read();
      assert.equal(end.hp,3);assert(!end.shield);
      assert.equal(end.phase,!hits?start.boss?'align':'warning':start.boss?end.boss?'struck':'fall':null);
      if(!start.boss)assert(end.gold>=start.gold+hits&&end.coins>=start.coins+hits);
      console.log(name,hard,end.phase,end.hp,end.earned,end.gold,end.damage,end.boss);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.118.0':'0.147.0');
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
      await volley('first',1);
      await h.touchApproach(page,hard?289:215);await volley('second',2);
      const last=await page.evaluate(()=>{const s=grimRun.scene.scenes[0];return (s.forestRoute.prisms.at(-1).x-s.startX)/GRIM_CONFIG.pxPerMeter;});
      await h.touchApproach(page,last+7);
      if(await page.locator('#vendor-intro-skip').isVisible()){
        await tap('vendor-intro-skip');await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        await h.touchApproach(page,last+7);
      }
      console.log('Last lantern',last);
      if(!before)await observe(page);
      await volley('last',3);
      await h.touchApproach(page);
      const arrival=await read(),hp=hard?6:5,bank=(await h.wallet(page)).souls;
      console.log('Sentinel',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,hp,before?0:6,2]);
      if(before)continue;
      const align=()=>h.untilBossPhase(page,'align',210);
      await align();await volley('boss',hp-2);
      await align();await volley('finish',2);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Facet Guard · 6 Gold · '+hp+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).ashlandsUnlocked));
      await shot('clear');
      await page.getByRole('button',{name:/REPLAY CRYSTALS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,59);await volley('miss',1,'miss');
      await h.touchApproach(page,hard?289:215);
      await volley('second-chance',2,'recover');
      assert.equal((await read()).earned,1);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-crystals-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert.equal(JSON.parse(saved).world.player.facetGold,1);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=crystals]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.mirrorDuel);
          await align();
          if(strong){
            await volley('boss-miss',4,'miss');
            await h.untilBossPhase(page,'align',1330);await h.holdControl(page,'jump',30);
            await h.untilBossPhase(page,'facet');await tap('crossbow-btn');await h.untilBossPhase(page,'expose');
            await align();
          }
          await volley('rematch',strong?4:3);await align();await volley('rematch-finish',2);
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
    h.url.searchParams.set('session','guard-rewind');
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const open=async()=>{await h.boot(page);await h.openChapters(page);await tap('campaign-crystals');};
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {mode:s.state,m:s.distance,shield:p.facets,gold:s.goldCollected,hp:p.hp,earned:p.facetGold||0,
        cooldown:s.rewindCooldownMs,playback:s.rewindPlayback?.elapsedMs};
    });
    await open();
    await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
    await h.touchApproach(page,59);await tap('jump-btn');await frames(6);await tap('attack-btn');
    await frames(31);await tap('attack-btn');await frames(326);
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
    assert.deepEqual([restored.shield.face,restored.shield.hits,restored.earned,restored.gold],[1,0,0,0]);
    await frames(78);
    const impact=await read();
    assert.deepEqual([impact.earned,impact.gold,impact.hp],[1,1,3]);
    assert.deepEqual(errors,[]);
    console.log('Interrupted Rewind',restored.m,restored.shield.ms,'Gold',paid.gold,restored.gold,impact.gold);
  }finally{h.url.search=search;await ctx.close();}
}

// Exercise the live input handlers and simulation on both sides of contact.
// A turn must not change a saved frame, and a return must pay exactly once.
async function timing(page){
  const count=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const lag of [85,350,710])
      for(const mode of ['full','miss','correct','skip','bolt']){
        s.applyRewindSnapshot(base);
        const dt=1000/hz,tick=()=>s.update(0,dt),shield=()=>s.player.facets;
        const until=fn=>{
          for(let i=0;i<hz*3;i++){if(fn())return;tick();}
          throw Error('Stalled '+JSON.stringify({hz,lag,mode,shield:shield()}));
        };
        trials++;
        if(mode==='bolt')s.fireCrossbow(); // Commit a standing hook before the air cut.
        s.jump();tick();s.jumpEnd();
        s.attack();s.attackEnd();tick();
        if(mode==='bolt'){
          if(shield())throw Error('Guard stole a committed hook');
          until(()=>(c.guardian?.phase??s.player.prismPhase)==='reel');
          continue;
        }
        const n=shield().code.length;
        let hits=0;
        for(let i=0;i<n;i++){
          until(()=>shield().ms>=lag);
          const a=shield(),snap=s.worldSnapshot(),span=a.interval+(i?0:450);
          const want=mode!=='miss'&&(mode!=='skip'||i!==0);
          const turn=()=>{s.attack();s.attackEnd();};
          if(mode==='correct'){
            turn();tick();s.applyRewindSnapshot(snap);
            if(shield().face!==a.face)throw Error('Turn leaked into previous frame');
            turn();
          }
          const delta=(a.code[i]-shield().face+3)%3;
          if(want){
            if(delta===1)turn();
            if(delta===2&&!s.fireCrossbow())throw Error('Missed upper stone');
            hits++;
          }else if(!delta)turn();
          until(()=>shield().ms>=span);
          const returned=s.worldSnapshot();
          const lock=shield().face;
          turn();
          if(s.fireCrossbow()||shield().face!==lock||shield().hits!==a.hits)throw Error('Late turn or early reward');
          for(let pass=0;pass<2;pass++){
            if(pass)s.applyRewindSnapshot(returned);
            until(()=>shield().done||shield().index!==i);
            const gained=c.guardian?base.guardian.hp-c.guardian.hp:(s.player.facetGold||0)-(base.player.facetGold||0);
            if(shield().hits!==hits||gained!==hits||s.player.hp!==3)
              throw Error(JSON.stringify({hz,lag,mode,i,hits,gained,pass,shield:shield()}));
          }
        }
        until(()=>!shield());
        if(!hits&&(c.guardian?c.guardian.phase!=='align':s.player.prismPhase!=='warning'))throw Error('Lost warning');
        if(c.guardian&&s.goldCollected!==base.goldCollected)throw Error('Gold from boss');
      }
    }finally{
      s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;GRIM_ACTION_AUDIO.play=play;
      c.pendingFeedback.length=pending;s.drawScene();
    }
    return trials;
  });
  console.log('Timing and Rewind',count);assert.equal(count,60);
}
