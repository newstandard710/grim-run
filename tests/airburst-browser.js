'use strict';
const assert=require('node:assert/strict');
const {readable,observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-airburst');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(60000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {enabled:!!c.airburst,hp:p.hp,m:s.distance,slab:p.slab,phase:b?.phase,boss:b?.hp,
        damage:p.burstDamage||0,earned:p.burstGold||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#lava-hard').check();
      await tap('campaign-lava');
    };
    const reload=async()=>{
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old,'Same barrel, shell, targets and payout after resume');
    };
    const press=key=>hard?page.keyboard.press({jump:'ArrowUp',attack:'a',crossbow:'f'}[key]):tap(key+'-btn');
    async function burst(name,n,amount=n){
      const old=await read();
      if(!before&&process.argv.includes('--timing')&&['first','second','last','fist','return'].includes(name))
        await timing(page,n);
      if(before)await page.keyboard.down('ArrowUp');else await press('jump');
      await frames(5);
      if(!before)await readable(page,'trail-result','Shoot · Airburst');
      await shot(name+'-entry');await press('crossbow');await frames(1);
      if(before){
        assert(!(await read()).slab);
        await frames(26);await page.keyboard.up('ArrowUp');
        if(!old.boss)await frames(23);
        return;
      }
      if(name==='first')await reload();
      await frames(26);
      const initial=(await read()).slab.burst;
      assert.equal(initial.n,n);
      await shot(name+'-aim');
      const count=initial.row===110?78:initial.row===70?36:0;
      if(!count)await press('attack');
      else if(hard){
        await page.keyboard.down('a');await frames(count);await shot(name+'-high');await page.keyboard.up('a');
      }else await h.holdControl(page,'attack',async()=>{await frames(count);await shot(name+'-high');});
      await frames(10);
      if(name==='second')await reload();
      if(name==='last'){
        const state=await read();
        for(const size of [{width:viewport.height,height:viewport.width},viewport]){
          await page.setViewportSize(size);
          await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
          await frames(0);assert.deepEqual(await read(),state);
        }
        await observe(page);
      }
      await shot(name+'-flight');
      await frames(amount===0?1:amount<n?34:50);
      const cue=await page.evaluate(()=>{
        const c=grimRun.scene.scenes[0].campaign;
        return c.guardian?c.encounter.art.label.text:document.getElementById('trail-warning').textContent;
      });
      await shot(name+'-ready');
      if(amount)assert.equal(cue,'CUT NOW · '+amount+' / '+n);
      await press('attack');await frames(4);
      assert.equal((await read()).slab.burst.hits,amount);
      await shot(name+'-burst');
      if(name==='last')assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='coal-smash'&&a.peak>0)),!hard);
      if(name==='fist')await reload();
      await frames(29);await shot(name+'-hit');
      const end=await read();
      assert.equal(end.hp,3);assert(!end.slab);
      if(old.boss){
        const damage=Math.min(amount,old.boss);
        assert.deepEqual([end.boss,end.damage,end.gold],[old.boss-damage,old.damage+damage,old.gold]);
      }else assert.deepEqual([end.earned-old.earned,end.gold-old.gold,end.coins-old.coins],[amount,amount,amount]);
      console.log(name,hard,JSON.stringify(end));
    }
    const fist=async(name,n)=>{await h.basaltPosition(page,'gap');await burst(name,n);};
    const marks=hard?[50,166,4112]:[50,156,4239];
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.128.0':'0.154.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        ashlands:{cleared:true},lavaUnlocked:true,...(hard?{lava:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).waitFor();
      await shot('intro');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,marks[0]);
      assert.equal((await read()).enabled,!before);
      await burst('first',1);
      await h.touchApproach(page,marks[1]);await burst('second',2);
      await h.touchApproach(page,marks[2]);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,marks[2]);await burst('last',3);await h.touchApproach(page);
      const start=await read(),bank=(await h.wallet(page)).souls;
      console.log('Arrival',hard,JSON.stringify(start));
      assert.deepEqual([start.hp,start.boss,start.souls,start.earned],[3,hard?7:5,2,before?0:6]);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('basalt-causeway'));
      await fist('fist',hard?4:3);
      if(before)continue;
      await fist('return',hard?4:3);
      const end=await read();
      assert.deepEqual([end.boss,end.phase,end.damage],[0,'fall',start.boss]);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Airburst · 6 Gold · '+end.damage+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('clear');
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).finalRealmUnlocked));
      await page.getByRole('button',{name:/REPLAY LAVA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,marks[0]);await burst('miss',1,0);
      await h.touchApproach(page,marks[1]);await burst('partial',2,1);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-lava-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert.equal(JSON.parse(saved).world.player.burstGold,1);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=lava]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.causeway);
          await fist('rematch',strong?4:3);await fist('rematch-two',strong?4:3);
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        console.log('Both rematches preserved the wallet and suspended Hard run.');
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
    h.url.searchParams.set('playtest','lava');
    h.url.searchParams.set('session','airburst-rewind');
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const open=async()=>{await h.boot(page);await h.openChapters(page);await tap('campaign-lava');};
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {mode:s.state,m:s.distance,burst:p.slab?.burst,gold:s.goldCollected,hp:p.hp,earned:p.burstGold||0,
        cooldown:s.rewindCooldownMs,playback:s.rewindPlayback?.elapsedMs};
    });
    await open();
    await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
    await h.touchApproach(page,50);await tap('jump-btn');await frames(6);await tap('crossbow-btn');
    await frames(28);await tap('attack-btn');await frames(60);
    await tap('attack-btn');await frames(252);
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
    assert.deepEqual([restored.burst.hits,restored.earned,restored.gold],[undefined,0,0]);
    await frames(Math.round((1000-restored.burst.shot)*.06));await tap('attack-btn');await frames(32);
    const impact=await read();
    assert.deepEqual([impact.earned,impact.gold,impact.hp],[1,1,3]);
    assert.deepEqual(errors,[]);
    console.log('Interrupted Rewind',restored.m,restored.burst.shot,'Gold',paid.gold,restored.gold,impact.gold);
  }finally{h.url.search=search;await ctx.close();}
}

// Reuse a real approach. Tap from the displayed count, then rewind over
// the same impact. A silent launch or a missed burst must still land safely.
async function timing(page,n){
  const trials=await page.evaluate(n=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),boss=base.guardian;
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    const keys=s.ui.heldKeys;
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const lag of [80,160,245])
      for(const mode of ['full','early','late','idle']){
        s.applyRewindSnapshot(base);
        const dt=1000/hz,tick=()=>s.update(0,dt),burst=()=>s.player.slab?.burst;
        const until=fn=>{
          for(let i=0;i<hz*7;i++){if(fn())return;tick();}
          throw Error(JSON.stringify({hz,lag,mode,burst:burst(),m:s.distance}));
        };
        s.jump();s.jumpEnd();
        for(let t=0;t<75;t+=dt)tick();
        if(!s.fireCrossbow()||s.fireCrossbow())throw Error('One shot per split');
        until(()=>burst().ms>=390);
        const entry=s.worldSnapshot();
        if(mode!=='idle'){
          keys.add('KeyA');s.attack();
          const row=burst().row;
          until(()=>burst().charge>=(row===30?0:row===70?600:1200));
          keys.delete('KeyA');s.attackEnd();
          if(mode==='full'){
            until(()=>c.encounter.ride.cue()==='CUT NOW · '+n+' / '+n);
            for(let t=0;t<lag;t+=dt)tick();
          }
          if(mode!=='late'){s.attack();s.attackEnd();}
        }
        until(()=>burst()?.done!=null);
        const paid=mode==='full'?n:0,snap=s.worldSnapshot();
        if(entry.player.slab.burst.shot!=null||burst().hits!==paid)
          throw Error(JSON.stringify({hz,lag,mode,n,entry:entry.player.slab,burst:burst()}));
        for(const rewind of [false,true]){
          if(rewind)s.applyRewindSnapshot(snap);
          until(()=>!burst());
          if(s.player.hp!==3||s.goldCollected!==base.goldCollected+(boss?0:paid)||
            s.coinCount!==base.coinCount+(boss?0:paid)||boss&&c.guardian.hp!==Math.max(0,boss.hp-paid))
            throw Error('Airburst settlement changed');
        }
        count++;
      }
    }finally{
      keys.delete('KeyA');s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;GRIM_ACTION_AUDIO.play=play;
      c.pendingFeedback.length=pending;s.drawScene();
    }
    return count;
  },n);
  assert.equal(trials,48);console.log('Timing and Rewind',trials);
}
