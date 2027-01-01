'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-tilt'),rewind=process.argv.includes('--tilt-rewind');
  if(rewind){
    h.url.searchParams.set('playtest','foothills');
    h.url.searchParams.set('session','tilt-rewind');
  }
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(60000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage(),rematch=false;
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    const slide=()=>hard?page.keyboard.press('ArrowDown'):tap('slide-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS&&!rematch)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,b=s.campaign.guardian;
      return {on:!!s.campaign.shaleTilt,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?.phase,a:p.stone,
        gold:s.goldCollected,coins:s.coinCount,paid:p.tiltGold||0,hits:p.tiltDamage||0,souls:s.soulCount,
        mode:s.state,playback:s.rewindPlayback?.elapsedMs,cooldown:s.rewindCooldownMs};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#foothills-hard').check();
      await tap('campaign-secondary');
    };
    async function reload(){
      const previous=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);assert.deepEqual(await read(),previous);
    }
    const until=event=>page.evaluate(event=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<650&&s.state==='playing';i++){
          const a=s.player.stone;
          if(event==='end'&&!a)return;
          if(event==='paid'&&a?.paid)return;
          if(s.ui.trailWarning===event)return;
          s.update(0,1000/60);
        }
        throw Error('Missing '+event+' at '+s.distance+' / '+s.ui.trailWarning);
      }finally{s.drawScene=draw;s.drawScene();}
    },event);
    async function hook(){
      await until('Cut to hook · or Slide');
      await cut();await frames(23);
      assert.equal((await read()).a?.phase,'aim');
      if(!before)await readable(page,'trail-result','Slide · tip the slab');
    }
    async function roll(name,n,turns){
      await hook();
      const start=await read();
      if(name==='first'){
        await shot('hook');
        if(before){
          await slide();await frames(12);assert.equal((await read()).a?.phase,'aim');
          console.log('Previous build kept the Sling sight',start.m);return;
        }
        await observe(page);
      }
      await slide();await frames(32);
      assert.equal((await read()).a?.phase,'tilt');
      if(name==='first'){
        await readable(page,'trail-warning','Cut · tip right');
        await shot('first');
        assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='stone-lift'&&a.peak>0)),!hard);
        await cut();await frames(24);
        if(!rewind)await reload();
      }
      for(let i=0;i<turns;i++){
        await until('Cut now · brake');await frames(8);
        const ready=await read();
        await readable(page,'trail-warning','Cut now · brake');
        if(!i&&name==='last'){
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),ready);
          }
        }
        await shot(name+'-brake'+i);
        await cut();await frames(7);
        const next=await read();
        assert.equal(next.a.slope,-ready.a.slope);
        assert(next.a.velocity*ready.a.velocity>0,'Inertia survives a reversal');
        assert.equal(next.m,ready.m);
        if(!rematch&&!i&&name==='boss')await reload();
        if(name==='last'&&!i){await until('paid');await shot('shatter');await reload();}
      }
      await until('end');
      const end=await read();
      assert.equal(end.hp,3);
      assert.deepEqual([end.paid,end.hits,end.gold,end.coins],
        [start.paid+(start.boss?0:n),start.hits+(start.boss?n:0),
          start.gold+(start.boss?0:n),start.coins+(start.boss?0:n)]);
      if(start.boss)assert.equal(end.boss,start.boss-n);
      console.log(name,'at',Math.round(end.m),'Gold',end.paid,'damage',end.hits);
    }
    async function guardian(strong=hard){
      for(let i=0;i<6&&(await read()).boss;i++){
        const b=await h.untilBossPhase(page,'wind');
        if(b.cast)await roll(b.pass===2?'boss':'return',strong?5:4,2);
        else{
          assert.equal(b.attack,'ridge');await h.untilBossPhase(page,'strike');
          await h.holdControl(page,'jump',25);await h.untilBossPhase(page,'open');
        }
      }
      const end=await read();assert.deepEqual([end.boss,end.hp,end.hits],[0,3,strong?10:8]);
      await frames(150);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.138.0':'0.140.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(!rewind)await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothillsUnlocked:true,...(hard?{foothills:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      if(rewind)await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
      await h.touchApproach(page,89);assert.equal((await read()).on,!before);
      await roll('first',1,0);
      if(before)continue;
      if(rewind){
        const after=await read();
        await tap('rewind-btn');await frames(14);
        const mid=await read();assert.equal(mid.mode,'rewinding');assert(mid.playback>0);
        await page.close();page=await ctx.newPage();await page.setViewportSize({width:390,height:844});
        await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
        assert.equal((await read()).playback,mid.playback);
        await h.resume(page);
        for(let i=0;i<150&&(await read()).mode==='rewinding';i++)await frames(1);
        const back=await read();assert.equal(back.mode,'playing');assert(back.cooldown>0);
        assert.equal(back.paid,0);
        await h.touchApproach(page,89);await roll('first',1,0);assert.equal((await read()).gold,after.gold);
        console.log('Interrupted Rewind paid once',back.m);return;
      }
      await h.touchApproach(page,829);await roll('second',2,1);
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,2507);await roll('last',3,2);
      await h.touchApproach(page);
      const entry=await read(),balance=(await h.wallet(page)).souls;
      assert.deepEqual([entry.hp,entry.boss,entry.paid,entry.souls],[3,hard?10:8,6,2]);
      await guardian();
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Shale Tilt 6 Gold · '+(hard?10:8)+' damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).tundraUnlocked));
      await shot('receipt');await page.getByRole('button',{name:/REPLAY FOOTHILLS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert.deepEqual([replay.paid,replay.hits,replay.m],[0,0,0]);
      for(const m of [89,829]){
        await h.touchApproach(page,m);await hook();await slide();await frames(3);await until('end');
        const end=await read();assert.deepEqual([end.hp,end.paid],[3,m===89?0:1]);
      }
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-foothills-hard-attempt-v1'));
        const saved=await slot(),bank=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.distance>=829);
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
