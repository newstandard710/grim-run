'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-flight');
  const rewind=process.argv.includes('--flight-rewind');
  for(const hard of rewind?[false]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shoot=()=>hard?page.keyboard.press('f'):tap('crossbow-btn');
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-flight-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {on:!!c.shardflight,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?b.phase:p.prismPhase,
        flight:p.shard,earned:p.flightGold||0,damage:p.flightDamage||0,gold:s.goldCollected,coins:s.coinCount,
        souls:s.soulCount,mode:s.state,rewind:s.rewindPlayback?.elapsedMs};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#crystals-hard').check();
      await tap('campaign-crystals');
    }
    async function reopen(){
      const old=await read();
      if(old.mode==='playing')await tap('pause-btn');
      await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old);
    }
    async function steer(dir,n){
      if(hard){
        const key={jump:'ArrowUp',slide:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'}[dir];
        await page.keyboard.down(key);await frames(n);await page.keyboard.up(key);
      }else{
        const touch=await ctx.newCDPSession(page);
        try{
          const point=await h.controlPoint(page,dir);
          await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
          await frames(n);
          await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        }finally{await touch.detach();}
      }
    }
    async function launch(name){
      await shot(name+'-brackets');
      await shoot();
      if(name==='second'){
        await frames(2);await shoot();
        await reopen();await frames(23);
      }else{
        await frames(25);
        assert.equal((await read()).phase,'reel');
        await shot(name+'-hook');
        await shoot();await frames(1);
      }
      const state=await read();
      assert.equal(state.on,!before);
      assert.equal(state.phase,before?'reel':'flight');
      if(!before)assert(await page.locator('#arena-joystick').isVisible());
      await shot(name+'-start');
    }
    async function fly(name,n){
      const start=await read();
      await launch(name);
      const a=(await read()).flight;
      assert.equal(a.count,n);
      if(!a.first)await steer('jump',44);
      if(name==='second'){
        const old=await read();
        assert.equal(old.flight.hits,1);
        await reopen();
        for(const v of [{width:viewport.height,height:viewport.width},viewport]){
          await page.setViewportSize(v);
          await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,v.width);
          await frames(0);assert.deepEqual(await read(),old);
        }
      }
      await shot(name+'-turn');
      await steer(a.side===1?'right':'left',!a.first&&n===2?36:73);
      if(n===4)await steer('slide',43);
      const close=await read();
      assert.equal(close.flight.hits,n);assert(close.flight.closed!=null);
      assert.deepEqual([close.earned,close.boss],[start.earned,start.boss]);
      await shot(name+'-return');
      if(name==='boss')await reopen();
      await frames(16);
      const hit=await read();
      assert(hit.flight.paid);
      if(start.boss)assert.deepEqual([hit.damage,hit.boss,hit.gold],[start.damage+n,start.boss-n,start.gold]);
      else assert.equal(hit.earned,start.earned+n);
      await shot(name+'-hit');
      if(name==='last')await reopen();
      await frames(18);
      assert(!(await read()).flight);
      assert(!(await page.locator('#arena-joystick').isVisible()));
      console.log(name,hard,hit.hp,hit.earned,hit.damage,hit.boss);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.134.0':'0.144.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Only set the prerequisites. Start from Home and play the chapter on seed 33.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        caves:{cleared:true},crystalsUnlocked:true,...(hard?{crystals:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await shot('intro');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      if(rewind)await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
      await h.touchApproach(page,59);
      if(before){await launch('old');console.log('Previous response',await read());continue;}
      if(rewind){
        await launch('rewind');await steer('right',73);await frames(308);
        assert.equal((await read()).earned,2);
        await tap('rewind-btn');await frames(14);
        assert.equal((await read()).mode,'rewinding');
        await reopen();
        for(let i=0;i<120&&(await read()).mode==='rewinding';i++)await frames(1);
        const restored=await read();
        console.log('Rewind',restored);
        assert.equal(restored.earned,0);assert.equal(restored.flight.hits,2);
        await frames(60);assert.equal((await read()).earned,2);
        assert.deepEqual(errors,[]);continue;
      }
      await observe(page);
      await fly('first',2);
      assert.equal(await page.evaluate(()=>cueAudit.starts.some(x=>x.name==='glass-split'&&x.peak>0)),!hard);
      await h.touchApproach(page,hard?289:215);await fly('second',3);
      const last=await page.evaluate(()=>{const s=grimRun.scene.scenes[0];return (s.forestRoute.prisms.at(-1).x-s.startX)/GRIM_CONFIG.pxPerMeter;});
      await h.touchApproach(page,last+7);
      if(await page.locator('#vendor-intro-skip').isVisible()){
        await tap('vendor-intro-skip');await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        await h.touchApproach(page,last+7);
      }
      console.log('Last lantern',last);
      await fly('last',4);await h.touchApproach(page);
      const arrival=await read(),hp=hard?6:5,bank=(await h.wallet(page)).souls;
      console.log('Arrival',arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,hp,9,2]);
      const align=()=>h.untilBossPhase(page,'align',210);
      await align();await fly('boss',hp-2);await align();await fly('finish',2);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Shardflight · 9 Gold · '+hp+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).ashlandsUnlocked));
      await shot('clear');
      await page.getByRole('button',{name:/REPLAY CRYSTALS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,59);await launch('timeout');await frames(350);
      assert.equal((await read()).phase,'warning');
      await h.touchApproach(page,hard?289:215);await launch('early');
      await steer('jump',44);await cut();await frames(41);
      const early=await read();
      assert.deepEqual([early.hp,early.earned,early.damage],[3,1,0]);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-crystals-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert.equal(JSON.parse(saved).world.player.flightGold,1);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=crystals]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.mirrorDuel);
          await align();
          if(strong){
            await launch('saw');await frames(12);await steer('right',60);await frames(38);
            const miss=await read();
            assert.deepEqual([miss.phase,miss.boss,miss.damage],['align',6,0]);
            await h.untilBossPhase(page,'align',1330);await page.keyboard.down('ArrowUp');
            await frames(30);await page.keyboard.up('ArrowUp');
            await h.untilBossPhase(page,'facet');await shoot();await h.untilBossPhase(page,'expose');
            await align();
          }
          await fly('rematch',strong?4:3);await align();await fly('rematch-finish',2);
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        console.log('Both earned rematches preserved the wallet and suspended run.');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};
