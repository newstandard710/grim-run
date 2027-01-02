'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-skyfire');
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
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-sky-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {on:!!c.skyfire,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?b.phase:p.ashPhase,
        sky:p.sky,earned:p.skyGold||0,damage:p.skyDamage||0,gold:s.goldCollected,coins:s.coinCount,
        souls:s.soulCount,cue:s.ui.trailWarning,control:s.ui.lessonControl,lock:s.bullets.find(v=>!v.dead)?.campaignTarget};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#ashlands-hard').check();
      await tap('campaign-ashlands');
    }
    async function reload(){
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old,'Restore the masks, projectile and exact payout');
    }


    const carry=()=>h.untilBossPhase(page,'carry',135);
    async function skyfire(name,n,mode='full'){
      const start=await read();
      if(!before&&process.argv.includes('--timing')&&['first','second','last','boss','finish'].includes(name))
        await timing(page,n);
      if(name==='first'&&!before)await readable(page,'trail-warning','Jump · Cut or Shoot');
      if(hard)await press('jump');else await h.holdControl(page,'jump',0);
      await frames(6);await shot(name+'-entry');
      if(!before)await readable(page,'trail-warning',start.boss?'Shoot · Skyfire':'Cut · Fireline or Shoot');
      await press('crossbow');
      if(before){
        assert.match((await read()).lock,/^wraith-/);
        await frames(25);assert.equal((await read()).phase,null);
        return;
      }
      assert.match((await read()).lock,/^sky-/);
      if(name==='first'){await frames(1);await reload();}
      await frames(26);
      const initial=await read();
      assert.equal(initial.phase,'sky');
      assert.equal(initial.sky.count,n);
      const order=n===1?[76]:n===2?[124,28]:initial.sky.reverse?[76,28,124]:[28,124,76];
      if(n===4)order.push(0);
      const hits=mode==='full'?n:mode==='partial'?1:0;
      if(mode==='shield')order[0]=124;
      if(mode==='miss')order[0]=156;
      for(const [i,mask] of order.entries()){
        const {sky:a}=await read();
        const at=mask===156?410:mask===0?986:480+(156-mask)/.12;
        await frames(Math.ceil((at-a.ms)*.06));
        const ready=await read();
        await shot(name+'-aim'+i);
        if(i<hits)assert.equal(ready.control,'crossbow',JSON.stringify(ready));
        if(name==='last'&&!i){
          for(const v of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(v);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,v.width);
            await frames(0);assert.deepEqual(await read(),ready);
          }
        }
        await press('crossbow');await frames(4);
        const fired=await read();
        assert.equal(fired.sky.hits,i);
        assert.equal(fired.boss,start.boss);
        assert.equal(fired.sky.shot.id,mask===156?-1:mask);
        if((name==='second'&&!i)||(name==='boss'&&i===1))await reload();
        await shot(name+'-bolt'+i);
        await frames(6);
        const contact=await read();
        if(i<hits){
          assert.equal(contact.sky.hits,i+1);
          if(!start.boss)assert.equal(contact.earned,start.earned+i+1);
          if(name==='last'&&!i){
            assert.equal(await page.evaluate(()=>cueAudit.starts.some(v=>v.name==='coal-smash'&&v.peak>0)),!hard);
            await reload();
          }
          await frames(4);await shot(name+'-burst'+i);
        }else{
          assert.equal(contact.sky.done,mode==='shield'?'Shield hit':'Miss');
          break;
        }
        if(mode==='partial')break;
      }
      await frames(mode==='partial'?114:26);
      const end=await read();
      assert.equal(end.hp,3);assert(!end.sky);
      if(start.boss){
        assert.deepEqual([end.boss,end.damage,end.gold],[start.boss-hits,start.damage+hits,start.gold]);
        assert.equal(end.phase,hits?end.boss?'struck':'fall':'stoke');
      }else{
        assert.equal(end.earned,start.earned+hits);assert.equal(end.phase,null);
        assert(end.gold>=start.gold+hits&&end.coins>=start.coins+hits);
      }
      console.log(name,hard,end.phase,end.hp,end.earned,end.gold,end.damage,end.boss);
    }

    async function road(m,i,name,count,mode){
      await h.touchApproach(page,m);await h.untilRoadEmber(page,i,250);
      await frames(0);await skyfire(name,count,mode);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.127.0':'0.156.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Supply the chapter prerequisites only. Enter and replay through the actual buttons.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        crystals:{cleared:true},ashlandsUnlocked:true,...(hard?{ashlands:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());

      assert.equal((await read()).on,!before);
      await road(52,1,'first',1);
      const second=hard?240:168,i=hard?3:2,last=hard?4312:4355;
      await road(second,i,'second',2);
      await h.touchApproach(page,last);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      if(!before)await observe(page);
      await road(last,await page.evaluate(()=>grimRun.scene.scenes[0].forestRoute.embers.length),'last',3);
      await h.touchApproach(page);
      const a=await read(),hp=hard?8:6,bank=(await h.wallet(page)).souls;
      console.log('Keeper',hard,a);
      assert.deepEqual([a.hp,a.boss,a.earned,a.souls],[3,hp,before?0:6,2]);
      if(before)continue;
      await carry();await skyfire('boss',hp/2);await carry();await skyfire('finish',hp/2);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Skyfire · 6 Gold · '+hp+' Keeper damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).lavaUnlocked));
      await shot('clear');
      await page.getByRole('button',{name:/REPLAY ASHLANDS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');

      await road(52,1,'miss',1,'miss');await road(second,i,'partial',2,'partial');
      assert.equal((await read()).earned,1);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-ashlands-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert.equal(JSON.parse(saved).world.player.skyGold,1);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=ashlands]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.hearthHunt);

          if(strong){
            await carry();await skyfire('shield',4,'shield');
            await h.untilBossPhase(page,'carry',250);await tap('crossbow-btn');await h.untilBossPhase(page,'open');
          }
          await carry();await skyfire('rematch',strong?4:3);
          await carry();await skyfire('rematch-finish',strong?4:3);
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
    h.url.searchParams.set('playtest','ashlands');
    h.url.searchParams.set('session','skyfire-rewind');
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const open=async()=>{await h.boot(page);await h.openChapters(page);await tap('campaign-ashlands');};
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {mode:s.state,m:s.distance,sky:p.sky,gold:s.goldCollected,hp:p.hp,earned:p.skyGold||0,
        cooldown:s.rewindCooldownMs,playback:s.rewindPlayback?.elapsedMs};
    });
    await open();
    await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
    await h.touchApproach(page,59);await tap('jump-btn');await frames(6);await tap('crossbow-btn');
    await frames(72);assert.equal(await page.locator('#trail-warning').innerText(),'Shoot now');
    await tap('crossbow-btn');await frames(308);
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
    assert.deepEqual([restored.sky.shot.id,restored.sky.hits,restored.earned,restored.gold],[76,0,0,0]);
    await frames(26);
    const impact=await read();
    assert.deepEqual([impact.earned,impact.gold,impact.hp],[1,1,3]);
    assert.deepEqual(errors,[]);
    console.log('Interrupted Rewind',restored.m,restored.sky.ms,'Gold',paid.gold,restored.gold,impact.gold);
  }finally{h.url.search=search;await ctx.close();}
}

// Start from the real encounter. React to the on-screen indicator at four
// frame rates and restore a flying shot to check that it can pay only once.
async function timing(page,count){
  const trials=await page.evaluate(count=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),boss=!!c.guardian;
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    let runs=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const lag of [65,145,220])
      for(const mode of ['all','drop','partial','miss']){
        s.applyRewindSnapshot(base);
        const dt=1000/hz,tick=()=>s.update(0,dt),sky=()=>s.player.sky;
        const until=fn=>{
          for(let i=0;i<hz*4;i++){if(fn())return;tick();}
          throw Error('Skyfire timeout '+JSON.stringify([hz,lag,mode,sky(),s.ui.trailWarning]));
        };
        const wait=ms=>{for(let t=0;t<ms;t+=dt)tick();};
        s.jump();s.jumpEnd();wait(83);s.fireCrossbow();until(sky);
        let saved;
        if(mode==='miss'){
          until(()=>sky().ms>=380);
          s.fireCrossbow();
        }
        const n=mode==='all'?count:mode==='partial'?1:0;
        for(let i=0;i<n;i++){
          until(()=>s.ui.lessonControl==='crossbow'&&sky()?.ms>=380&&!sky().shot);
          wait(lag);
          if(!s.fireCrossbow()||s.fireCrossbow())throw Error('Expected a single shot');
          saved=s.worldSnapshot();
          until(()=>!sky()||sky().hits>i);
          if(!sky())throw Error(JSON.stringify([mode,hz,lag,saved.player.sky]));
        }
        const check=()=>{
          until(()=>!sky());
          const gain=boss?base.guardian.hp-c.guardian.hp:(s.player.skyGold||0)-(base.player.skyGold||0);
          if(gain!==n||s.player.hp!==3||boss&&s.goldCollected!==base.goldCollected)
            throw Error(JSON.stringify({hz,lag,mode,gain,n,hp:s.player.hp}));
        };
        check();
        if(saved){
          s.applyRewindSnapshot(saved);
          if(!sky().shot||sky().hits!==n-1)throw Error('Paid before impact');
          check();
        }
        runs++;
      }
    }finally{
      s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;GRIM_ACTION_AUDIO.play=play;
      c.pendingFeedback.length=pending;s.drawScene();
    }
    return runs;
  },count);
  assert.equal(trials,48);console.log('Timing and Rewind',trials);
}
