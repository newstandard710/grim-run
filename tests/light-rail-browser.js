'use strict';
const assert=require('node:assert/strict');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-rail');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage(),touch;
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const photo=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {enabled:!!c.lightRail,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?b.phase:p.prismPhase,
        rail:p.rail,earned:p.railGold||0,damage:p.railDamage||0,gold:s.goldCollected,coins:s.coinCount,
        souls:s.soulCount,cue:s.ui.trailWarning,held:p.holdSlide};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#crystals-hard').check();
      await tap('campaign-crystals');
    };
    const reload=async()=>{
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old,'Exact rail progress, speed and rewards after resume');
      touch=await ctx.newCDPSession(page);
    };
    const slide=async(down,cut=false)=>{
      if(hard){
        if(down)await page.keyboard.down('ArrowDown');
        else await page.keyboard.up('ArrowDown');
        if(cut){await frames(2);await page.keyboard.press('a');}
      }else{
        const points=down?[await h.controlPoint(page,'slide')]:[];
        const send=(type,touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
        await send(down?'touchStart':'touchEnd',points);
        if(cut){
          const blade=await h.controlPoint(page,'attack',2);
          await frames(2);await send('touchStart',[...points,blade]);
          await send('touchEnd',[blade]);
        }
      }
    };
    // Follow the same text the player sees with a short reaction delay.
    const wait=async cue=>{
      await page.evaluate(cue=>{
        const s=grimRun.scene.scenes[0],draw=s.drawScene;
        s.drawScene=()=>{};
        try{
          for(let i=0;i<720;i++){
            if(!s.player.rail||cue&&s.ui.trailWarning?.startsWith(cue))return;
            s.update(0,1000/60);
          }
          throw Error('Missed '+cue+' '+JSON.stringify(s.player.rail));
        }finally{s.drawScene=draw;s.drawScene();s.campaign.save();}
      },cue);
      return read();
    };
    async function ride(name,count,miss=false){
      const start=await read();
      assert.match(start.cue,/Slide \+ Cut/);
      if(process.argv.includes('--timing')&&['first','second','last','boss'].includes(name))await timing(page,count);
      await photo(name+'-entry');
      await slide(true,true);await frames(8);
      assert.equal((await read()).phase,'rail');
      await photo(name+'-lift');
      if(!miss)for(let i=0;i<count;i++){
        if(i){
          await wait('Hold');await frames(6);await slide(true);
        }
        const a=await wait('Release');
        assert.equal(a.rail?.hits,i,JSON.stringify(a));
        await frames(6);await photo(name+'-dip'+i);await slide(false);
        await frames(10);await photo(name+'-climb'+i);
        if(i===0&&['first','boss'].includes(name))await reload();
        if(i===0&&name==='second')for(const next of [{width:viewport.height,height:viewport.width},viewport]){
          const old=await read();await page.setViewportSize(next);
          await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,next.width);
          await frames(0);assert.deepEqual(await read(),old);
        }
        if(i===1&&name==='last')await reload();
      }
      const end=await wait(null);
      if(miss)await slide(false);
      const n=miss?0:count;
      assert.equal(end.hp,3);
      assert.equal(end.phase,miss?start.boss?'align':'warning':start.boss?end.boss?'struck':'fall':null);
      if(start.boss)assert.deepEqual([end.boss,end.damage,end.coins],[start.boss-n,start.damage+n,start.coins]);
      else{
        assert.equal(end.earned,start.earned+n);
        assert(end.gold>=start.gold+n&&end.coins>=start.coins+n,'Ordinary pickups also count');
      }
      console.log(name,hard,end.phase,end.hp,end.earned,end.gold,end.damage,end.boss);
    }
    try{
      await h.boot(page);touch=await ctx.newCDPSession(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.103.0':'0.104.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        caves:{cleared:true},crystalsUnlocked:true,...(hard?{crystals:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,59);
      assert.equal((await read()).enabled,!before);
      if(!before){
        await ride('first',1);
        await h.touchApproach(page,hard?289:215);await ride('second',2);
      }
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      if(!before){
        await h.touchApproach(page,hard?4082:4121);await ride('last',3);
      }
      await h.touchApproach(page);
      const arrival=await read(),hp=hard?6:5,bank=(await h.wallet(page)).souls;
      console.log('Sentinel',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,hp,before?0:6,2]);
      if(before)continue;
      const align=()=>h.untilBossPhase(page,'align',240);
      await align();await ride('boss',3);
      await align();await ride('finish',hp-3);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Light Rail · 6 Gold · '+hp+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).ashlandsUnlocked));
      await photo('clear');
      await page.getByRole('button',{name:/REPLAY CRYSTALS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,59);await ride('miss',1,true);
      await h.touchApproach(page,hard?289:215);
      assert.equal((await read()).hp,3);
      if(hard){
        await slide(true,true);await frames(25);await slide(false);await frames(2);
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-crystals-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.player.rail);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=crystals]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.mirrorDuel);
          await align();
          if(strong){
            await ride('miss-boss',3,true);
            await h.untilBossPhase(page,'align',1330);await h.holdControl(page,'jump',30);
            await h.untilBossPhase(page,'facet');await tap('crossbow-btn');await h.untilBossPhase(page,'expose');
            await align();
          }
          await ride('rematch',3);await align();await ride('rematch-finish',strong?3:2);
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        await tap('boss-back');await tap('campaign-btn');await page.locator('#crystals-hard').check();
        await tap('campaign-crystals');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
        await h.resume(page);await frames(0);
        assert.deepEqual((await read()).rail,JSON.parse(saved).world.player.rail);
        console.log('Both rematches preserved the wallet and the suspended rail.');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await photo('error');throw e;}
    finally{await ctx.close();}
  }
};

// Restore halfway up the first climb and play its impact twice. Alternate
// between coasting, dragging the entire run, and riding just the final dip.
async function timing(page,count){
  const trials=await page.evaluate(count=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    const levels=s.powerManager.levels,old={...levels};
    let runs=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const lag of [50,140])
      for(const mode of ['ride','drag','last','coast']){
        s.applyRewindSnapshot(base);
        levels.deathsDelay=slow;
        const dt=1000/hz,tick=()=>s.update(0,dt);
        s.startSlide();tick();s.attack();
        if(!s.player.rail)throw Error('No rail at '+s.distance);
        const respond=()=>{
          const r=s.player.rail;
          const tuck=mode==='drag'||(mode!=='coast'&&(mode==='ride'||r.leg>=2*count-3)&&
            c.encounter.rail.cue().control==='slide');
          if(tuck!==s.player.holdSlide){
            for(let i=0;i<lag/dt;i++)tick();
            if(s.player.rail)tuck?s.startSlide():s.endSlide();
          }
          tick();
        };
        for(let i=0;i<hz*6&&s.player.rail.leg<1;i++)respond();
        const snap=s.worldSnapshot(),held=s.player.holdSlide;
        for(let repeat=0;repeat<2;repeat++){
          if(repeat){s.applyRewindSnapshot(snap);if(held)s.startSlide();}
          for(let i=0;i<hz*12&&s.player.rail;i++)respond();
          const n=mode==='ride'?count:mode==='last'?1:0;
          const delta=base.guardian?base.guardian.hp-c.guardian.hp:
            (s.player.railGold||0)-(base.player.railGold||0);
          if(delta!==n||s.player.rail||s.player.hp!==3||
            (!n&&(c.guardian?c.guardian.phase!=='align':s.player.prismPhase!=='warning')))
            throw Error(JSON.stringify({count,hz,slow,lag,mode,repeat,n,delta,phase:c.guardian?.phase}));
          runs++;
        }
      }
    }finally{
      if(!('deathsDelay' in old))delete levels.deathsDelay;
      Object.assign(levels,old);s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;
      c.pendingFeedback.length=pending;GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return runs;
  },count);
  console.log('Timing and Rewind',trials);assert.equal(trials,128);
}
