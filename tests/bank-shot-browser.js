'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-bank');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const press=key=>hard?page.keyboard.press(key==='attack'?'a':'f'):tap(key+'-btn');
    const photo=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {enabled:!!c.bankShot,hp:p.hp,m:s.distance,phase:b?b.phase:p.ashPhase,ms:b?b.ms:p.ashMs,
        bank:p.bank,cue:s.ui.trailWarning,boss:b?.hp,damage:p.bankDamage||0,earned:p.bankGold||0,
        gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#ashlands-hard').check();
      await tap('campaign-ashlands');
    };
    const reload=async()=>{
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old,'Resume with the same angle, shot and rewards');
    };
    const scoop=async()=>{
      if(hard){
        await page.keyboard.down('ArrowDown');await frames(2);
        await press('attack');await frames(10);await page.keyboard.up('ArrowDown');
      }else{
        const touch=await ctx.newCDPSession(page);
        const down=await h.controlPoint(page,'slide'),cut=await h.controlPoint(page,'attack',2);
        const send=touchPoints=>touch.send('Input.dispatchTouchEvent',{type:touchPoints.length?'touchStart':'touchEnd',touchPoints});
        try{await send([down]);await frames(2);await send([down,cut]);await frames(10);await send([]);}
        finally{await touch.detach();}
      }
      await frames(3);
    };
    const play=async(name,count)=>{
      const start=await read();
      await photo(name+'-entry');
      if(!before&&process.argv.includes('--timing')&&['first','last','keeper','return'].includes(name))await timing(page,count);
      await scoop();
      if(before){
        assert.equal((await read()).phase,'travel');
        await frames(5);await press('crossbow');await frames(22);
        assert.equal((await read()).phase,null);
        return;
      }
      assert.equal((await read()).bank.count,count);
      await photo(name+'-aim');
      if(name==='expire'){await frames(135);assert.equal((await read()).earned,0);return;}
      if(name==='blank'){
        await frames(14);await press('crossbow');await frames(50);
        const end=await read();
        assert.deepEqual([end.boss,end.damage,end.phase],[start.boss,0,'stoke']);
        return;
      }
      await press('attack');await frames(8);
      if(name==='first')await reload();
      if(count>=3&&name!=='keeper'&&name!=='rematch'){await press('attack');await frames(8);}
      if(name==='last'){
        await page.setViewportSize({width:viewport.height,height:viewport.width});
        await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,viewport.height);
        await frames(1);await photo(name+'-turned');
        await page.setViewportSize(viewport);
        await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,viewport.width);
      }
      if(count===4){
        // Miss the first pass deliberately and wait for the returning skull.
        await frames(22);
        await readable(page,'trail-warning','Wait for the last skull');
        for(let i=0;i<10&&!(await read()).cue.startsWith('Shoot');i++)await frames(4);
        await frames(7);
      }
      await readable(page,'trail-warning','Shoot · '+count+' of '+count);
      await photo(name+'-ready');
      await press('crossbow');await frames(12);
      const mid=await read();
      assert.equal(mid.bank.hits,1);
      if(name==='last'||name==='keeper')await reload();
      await photo(name+'-impact');
      await frames(36);
      const end=await read();
      assert.equal(end.hp,3);assert.equal(end.bank,undefined);
      if(start.boss){
        const hits=Math.min(start.boss,count);
        assert.deepEqual([end.boss,end.damage,end.coins],[start.boss-hits,start.damage+hits,start.coins]);
      }else{
        assert.equal(end.earned,start.earned+count);
        assert(end.gold>=start.gold+count&&end.coins>=start.coins+count);
      }
      console.log(name,hard,end.phase,end.hp,end.earned,end.gold,end.damage,end.boss);
    };
    const road=async(m,i,n,name)=>{
      await h.touchApproach(page,m);await h.untilRoadEmber(page,i,580);
      await frames(0);await play(name,n);
    };
    const stoke=async()=>{await h.untilBossPhase(page,'stoke',140);await frames(0);};
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.104.0':'0.108.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        crystals:{cleared:true},ashlandsUnlocked:true,...(hard?{ashlands:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await photo('intro');
      await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      assert.equal((await read()).enabled,!before);
      await road(52,1,2,'first');
      await road(hard?240:168,hard?3:2,3,'second');
      const last=hard?4312:4355;
      await h.touchApproach(page,last);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await road(last,await page.evaluate(()=>grimRun.scene.scenes[0].forestRoute.embers.length),4,'last');
      await h.touchApproach(page);
      const start=await read(),bank=(await h.wallet(page)).souls;
      console.log('Arrival',hard,JSON.stringify(start));
      assert.deepEqual([start.hp,start.boss,start.souls,start.earned],[3,hard?8:6,2,before?0:9]);
      if(before)continue;
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('cinder-hearth'));
      await stoke();await play('keeper',4);
      await stoke();await observe(page);await play('return',4);
      const end=await read();
      assert.deepEqual([end.boss,end.damage,end.souls],[0,start.boss,2]);
      assert.equal(await page.evaluate(()=>cueAudit.starts.some(v=>v.name==='coal-pop'&&v.peak>0)),!hard);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Bank Shot · 9 Gold · '+end.damage+' Keeper damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await photo('clear');
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).lavaUnlocked));
      await page.getByRole('button',{name:/REPLAY ASHLANDS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await road(52,1,2,'expire');
      const next=hard?240:168;
      await h.touchApproach(page,next);await h.untilRoadEmber(page,hard?3:2,580);
      await scoop();await press('attack');await frames(2);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-ashlands-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.player.bank);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=ashlands]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.hearthHunt);
          await stoke();
          if(strong){
            await play('blank',4);await h.untilBossPhase(page,'carry',250);
            await press('crossbow');await h.untilBossPhase(page,'open');await stoke();
            await play('rematch-two',4);await stoke();await play('rematch',4);
          }else{
            await play('rematch',4);await stoke();await play('rematch-two',4);
          }
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        await tap('boss-back');await tap('campaign-btn');await page.locator('#ashlands-hard').check();
        await tap('campaign-ashlands');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
        await h.resume(page);await frames(0);
        assert.deepEqual((await read()).bank,JSON.parse(saved).world.player.bank);
        console.log('Both rematches preserved the wallet and suspended aim.');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await photo('error');throw e;}
    finally{await ctx.close();}
  }
};

// Capture after the first impact. Rewind to the airborne shot and check
// that the locked aim, even in slow time, pays for each skull only once.
async function timing(page,count){
  const trials=await page.evaluate(count=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    const levels=s.powerManager.levels,old={...levels};
    let runs=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const lag of [0,110,230]){
        s.applyRewindSnapshot(base);
        levels.deathsDelay=slow;
        const dt=1000/hz,tick=()=>s.update(0,dt);
        const wait=fn=>{for(let i=0;i<6*hz;i++){if(fn())return;tick();}throw Error('Bank timing '+[hz,slow,lag,s.distance,s.ui.trailWarning]);};
        for(let i=0;i<lag/dt;i++)tick();
        s.startSlide();s.attack();s.endSlide();
        wait(()=>s.player.bank);
        const angle=base.guardian?1+base.guardian.cycle%2:count===2?1:2;
        for(let i=0;i<angle;i++){s.attack();tick();}
        wait(()=>s.ui.lessonControl==='crossbow');
        for(let i=0;i<lag/dt;i++)tick();
        if(!s.fireCrossbow())throw Error('No banked shot');
        wait(()=>s.player.bank?.hits===1);
        const snap=s.worldSnapshot();
        for(let repeat=0;repeat<2;repeat++){
          if(repeat)s.applyRewindSnapshot(snap);
          s.attack();
          wait(()=>!s.player.bank);
          const delta=base.guardian?base.guardian.hp-c.guardian.hp:
            (s.player.bankGold||0)-(base.player.bankGold||0);
          if(delta!==Math.min(base.guardian?.hp??count,count)||s.player.hp!==3)
            throw Error(JSON.stringify({count,hz,slow,lag,repeat,delta,boss:base.guardian?.hp}));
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
  console.log('Timing and Rewind',trials);assert.equal(trials,48);
}
