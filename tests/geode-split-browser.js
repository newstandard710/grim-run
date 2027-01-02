'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  if(process.argv.includes('--geode-rewind'))return interruptedRewind(browser,h);
  const before=process.argv.includes('--before-geode');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(70000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage(),rematch=false;
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    const slide=()=>hard?page.keyboard.press('ArrowDown'):tap('slide-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,b=s.campaign.guardian;
      return {enabled:!!s.campaign.geodeSplit,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?.phase,ms:b?.ms,
        a:p.geode,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,breaks:p.rocksSplit||0,
        paid:p.geodeGold||0,hits:p.geodeDamage||0};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#foothills-hard').check();
      await tap('campaign-secondary');
    }
    async function reload(){
      const saved=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);assert.deepEqual(await read(),saved);
    }
    async function until(text){
      await page.evaluate(text=>{
        const s=grimRun.scene.scenes[0],draw=s.drawScene;
        try{
          s.drawScene=()=>{};
          for(let i=0;i<190&&s.state==='playing';i++){
            if(s.ui.trailWarning===text)return;
            s.update(0,1000/60);
          }
          throw Error(text+' missing at '+s.distance+' / '+s.ui.trailWarning);
        }finally{s.drawScene=draw;s.drawScene();}
      },text);
    }
    async function smash(){
      const hold=async()=>{await until('Release Cut now');await frames(5);};
      if(hard){
        await page.keyboard.down('a');await hold();await page.keyboard.up('a');
      }else await h.holdControl(page,'attack',hold);
      await frames(24);
    }
    async function split(n,name){
      const start=await read();
      if(!rematch)await shot(name+'-lift');
      assert.equal(start.a?.total,n);
      await readable(page,'trail-warning','Slide · lift geode');
      if(name==='first')await observe(page);
      if(process.argv.includes('--timing')&&!rematch&&['last','boss'].includes(name))await timing(page);
      await slide();await frames(18);
      if(name==='first'){
        assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='stone-lift'&&a.peak>0)),!hard);
        await shot(name+'-edge');
      }
      for(let i=0;i<(n===2?1:2);i++){
        await until('Cut now');await frames(9);
        const ready=await read();
        assert.equal(ready.a.axis,i);
        assert.equal(ready.m,start.m);
        if(name==='last'&&!i){
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),ready);await shot('rotate'+size.width);
          }
        }
        await readable(page,'trail-warning','Cut now');
        if(!rematch)await shot(name+'-ready'+i);
        await cut();await frames(8);await cut();
        const hit=await read();
        assert(hit.a.strike.perfect);
        assert.deepEqual([hit.gold,hit.boss],[ready.gold,ready.boss]);
        if(!rematch)await shot(name+'-slash'+i);
        if(name==='first'||name==='boss'&&i&&!rematch)await reload();
        await frames(21);
        if(name==='middle'&&!i)await reload();
      }
      const end=await read();
      assert(!end.a);
      if(start.boss){
        assert.deepEqual([end.boss,end.hits,end.gold],[start.boss-n,start.hits+n,start.gold]);
      }else{
        assert.deepEqual([end.paid,end.gold,end.coins],[start.paid+n,start.gold+n,start.coins+n]);
      }
      assert.equal(end.hp,3);
      console.log(name,n,'freed',end.m,end.paid,end.hits);
    }
    async function guardian(strong=hard){
      await h.untilBossPhase(page,'wind',80);await smash();
      await split(strong?4:3,'boss');
      await h.untilBossPhase(page,'open',180);
      await cut();await frames(26);
      if(strong){await cut();await frames(26);}
      assert.equal((await read()).boss,2);
      // Jump onto the next throw and take the classic rebound counter.
      const b=await h.untilBossPhase(page,'wind');
      assert(b.cast);
      await until('Hold Jump now · tap on rebound');await frames(5);
      await h.holdControl(page,'jump',42);
      if((await read()).boss)await tap('slide-btn');
      await frames(60);
      if((await read()).boss){
        await h.untilBossPhase(page,'open',130);await cut();await frames(32);
      }
      const end=await read();
      assert.deepEqual([end.boss,end.hp,end.hits],[0,3,strong?4:3]);
      await frames(150);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.130.0':'0.149.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothillsUnlocked:true,...(hard?{foothills:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      for(const [m,n,name] of [[58,2,'first'],[1910,3,'middle'],[3110,4,'last']]){
        await h.touchApproach(page,m-24);
        if(await page.locator('#vendor-intro-skip').isVisible()){
          await tap('vendor-intro-skip');await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
          await h.touchApproach(page,m-24);
        }
        await smash();
        const state=await read();
        assert.equal(state.breaks,n-1);assert.equal(state.enabled,!before);
        if(before){await slide();await frames(12);assert(!(await read()).a);}
        else await split(n,name);
      }
      await h.touchApproach(page);
      const entry=await read(),balance=(await h.wallet(page)).souls;
      console.log('Arrival',viewport,JSON.stringify(entry));
      assert.deepEqual([entry.hp,entry.paid,entry.boss,entry.souls],[3,before?0:9,hard?10:8,2]);
      if(before)continue;
      await guardian();
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Geode Split · 9 Gold · '+(hard?4:3)+' damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).tundraUnlocked));
      await shot('receipt');await page.getByRole('button',{name:/REPLAY FOOTHILLS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert.deepEqual([replay.paid,replay.hits,replay.m],[0,0,0]);
      await h.touchApproach(page,34);await smash();await slide();await frames(34);
      await cut();await frames(30);
      const miss=await read();
      assert.deepEqual([miss.gold,miss.paid,miss.a],[1,0,undefined]);
      await h.touchApproach(page,180);assert.equal((await read()).hp,3);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-foothills-hard-attempt-v1'));
        const saved=await slot(),bank=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.distance>=180);
        rematch=true;await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=foothills]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.ridgeVersion);
          await guardian(strong);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,bank);
          await tap('boss-back');
        }
      }
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard and both earned rematches':'Normal','passed');
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Start from a real shattered rock or broken fist. Restore a cut in flight
// at different simulation rates, including at both ends of the Slide window.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const save=c.save,draw=s.drawScene,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    const boss=!!c.guardian,n=s.player.geode.total,errors=[];
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [false,true])for(const late of [false,true])
      for(const delay of [0,85,165])for(const reverse of [false,true]){
        s.applyRewindSnapshot(base);
        const dt=1000/hz,tick=()=>s.update(0,dt),a=()=>s.player.geode;
        const until=fn=>{for(let i=0;i<hz*4;i++){if(fn())return;tick();}throw Error('Missing cue');};
        count++;
        try{
          if(slow)s.player.slowMs=2100;
          if(late)until(()=>c.encounter.geode.age(a())+dt>=900);
          s.startSlide();s.endSlide();
          if(!a().active)throw Error('Lift');
          const x=s.player.x;
          for(let i=0;i<2;i++){
            if(reverse)until(()=>c.encounter.geode.age(a())>=1660);
            until(()=>s.ui.trailWarning==='Cut now');
            for(let j=0;j<delay/dt;j++)tick();
            s.attack();s.attack();
            if(!a().strike?.perfect)throw Error('Cut '+i);
            for(let j=0;j<hz*.18;j++)tick();
            const mid=s.worldSnapshot();
            for(const rewind of [false,true]){
              if(rewind)s.applyRewindSnapshot(mid);
              until(()=>!a()?.strike);
              const paid=i?n:n===3?1:0;
              if(s.player.x!==x||s.player.hp!==3||s.goldCollected!==base.goldCollected+(boss?0:paid)||
                 s.coinCount!==s.goldCollected||boss&&c.guardian.hp!==base.guardian.hp-paid)
                throw Error('Payout '+i);
            }
          }
          if(a())throw Error('Did not finish');
        }catch(e){errors.push({hz,slow,late,delay,reverse,error:e.message});}
      }
    }finally{
      s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;GRIM_ACTION_AUDIO.play=play;
      c.pendingFeedback.length=pending;s.drawScene();
    }
    return {boss,count,failed:errors.length,examples:errors.slice(0,5)};
  });
  console.log('Timing',result);assert.equal(result.failed,0);
}

async function interruptedRewind(browser,h){
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,
    ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
  const search=h.url.search;
  try{
    h.url.searchParams.set('playtest','foothills');h.url.searchParams.set('session','geode-rewind');
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const open=async()=>{await h.boot(page);await h.openChapters(page);await tap('campaign-secondary');};
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {mode:s.state,m:s.distance,gold:s.goldCollected,paid:p.geodeGold||0,
        hp:p.hp,cooldown:s.rewindCooldownMs,playback:s.rewindPlayback?.elapsedMs};
    });
    async function earn(){
      await h.touchApproach(page,34);
      await h.holdControl(page,'attack',30);await frames(24);
      await tap('slide-btn');await frames(58);await tap('attack-btn');await frames(29);
      const end=await read();
      assert.deepEqual([end.gold,end.paid,end.hp],[3,2,3]);
      return end;
    }
    await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
    const paid=await earn();
    await frames(95);
    await tap('rewind-btn');await frames(14);
    const cut=await read();
    assert.equal(cut.mode,'rewinding');assert(cut.playback>0);
    await page.close();
    page=await ctx.newPage();await page.setViewportSize({width:390,height:844});
    await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.equal((await read()).playback,cut.playback);
    await h.resume(page);
    for(let i=0;i<140&&(await read()).mode==='rewinding';i++)await frames(1);
    const back=await read();
    assert.equal(back.mode,'playing');assert(back.cooldown>0);
    assert.deepEqual([back.paid,back.gold],[0,0]);
    const again=await earn();
    console.log('Interrupted Rewind',back.m,'Gold',paid.gold,back.gold,again.gold);
  }finally{h.url.search=search;await ctx.close();}
}
