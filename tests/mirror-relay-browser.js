'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-relay');
  const rewind=process.argv.includes('--relay-rewind');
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
    const slide=()=>hard?page.keyboard.press('ArrowDown'):tap('slide-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-relay-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {on:!!c.mirrorRelay,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?b.phase:p.prismPhase,
        a:p.relay,earned:p.relayGold||0,damage:p.relayDamage||0,gold:s.goldCollected,coins:s.coinCount,
        souls:s.soulCount,mode:s.state};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#crystals-hard').check();
      await tap('campaign-crystals');
    }
    async function reopen(){
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);await observe(page);
      assert.deepEqual(await read(),old);
    }
    async function begin(name){
      await shoot();await frames(name==='second'?2:25);
      if(name!=='second')assert.equal((await read()).phase,'reel');
      await slide();
      if(name==='second')await reopen();
      await frames(name==='second'?24:1);
      const state=await read();
      assert.equal(state.on,!before);
      assert.equal(state.phase,before?'reel':'relay');
      await shot(name+'-start');
    }
    async function clear(name,n){
      const start=await read();
      await begin(name);
      assert.equal((await read()).a.count,n);
      await cut();await frames(11);
      assert((await read()).a.charge>0);
      await shot(name+'-focus');
      if(name==='first')await reopen();
      await frames(10);
      const hit=await read();
      assert.equal(hit.a.hits,1);
      if(name==='last'){
        await reopen();
        for(const size of [{width:viewport.height,height:viewport.width},viewport]){
          await page.setViewportSize(size);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
          await frames(0);assert.deepEqual(await read(),hit);
        }
      }
      if(name==='boss')await reopen();
      async function aim(turn,index){
        await turn();await frames(10);
        await shot(name+'-'+index);
        for(let j=0;j<16;j++){
          if((await read()).a.mask&(1<<index))return;
          await frames(5);
        }
        assert.fail('Gem '+index+' did not break');
      }
      if(n>=2)await aim(shoot,1);
      if(n===4)await aim(cut,3);
      if(n===3)await cut();
      if(n>=3)await aim(shoot,2);
      // A late input during recoil cannot deal the last hit twice.
      const paid=await read();
      await cut();await shoot();await frames(29);
      const end=await read();
      assert(!end.a);
      assert.equal(end.hp,3);
      if(start.boss)assert.deepEqual([end.boss,end.damage,end.gold],[start.boss-n,start.damage+n,start.gold]);
      else assert.deepEqual([end.earned,end.coins,end.gold],[start.earned+n,start.coins+n,start.gold+n]);
      assert.deepEqual([paid.gold,paid.damage],[end.gold,end.damage]);
      console.log(name,hard,end.m,end.hp,end.earned,end.damage,end.boss);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.142.0':'0.157.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Unlock the chapter and difficulty only. Play from Home with seed 33.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        caves:{cleared:true},crystalsUnlocked:true,...(hard?{crystals:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await shot('intro');
      await page.waitForFunction(()=>{
        const s=grimRun.scene.scenes[0];
        return s.state==='playing'&&s.campaign.active&&!s.campaign.frozen;
      });
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      if(rewind)await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
      await h.touchApproach(page,59);
      if(rewind){
        // Queue both inputs while the bolt is travelling. Rewind through the
        // payment and interrupt playback, then check the charge pays just once.
        await shoot();await slide();await cut();await frames(21);
        assert((await read()).a.lit);
        await frames(300);
        assert.equal((await read()).earned,1);
        await tap('rewind-btn');await frames(12);
        assert.equal((await read()).mode,'rewinding');
        await page.close();page=await ctx.newPage();
        await h.boot(page);await open();
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
        await h.resume(page);
        for(let i=0;i<120&&(await read()).mode==='rewinding';i++)await frames(1);
        const restored=await read();
        console.log('Restored',restored);
        assert.equal(restored.earned,0);assert(restored.a.lit);
        await frames(55);
        const paid=await read();
        assert.deepEqual([paid.earned,paid.hp,paid.gold-restored.gold],[1,3,1]);
        assert.deepEqual(errors,[]);continue;
      }
      if(before){
        await begin('previous');await cut();await frames(50);
        console.log('Before',await read());continue;
      }
      await clear('first',1);
      await h.touchApproach(page,hard?289:215);
      await clear('second',2);
      assert.equal(await page.evaluate(()=>cueAudit.starts.some(x=>x.name==='glass-split'&&x.peak>0)),!hard);
      const last=await page.evaluate(()=>{const s=grimRun.scene.scenes[0];return (s.forestRoute.prisms.at(-1).x-s.startX)/GRIM_CONFIG.pxPerMeter;});
      await h.touchApproach(page,last+7);
      if(await page.locator('#vendor-intro-skip').isVisible()){
        await tap('vendor-intro-skip');await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        await h.touchApproach(page,last+7);
      }
      console.log('Last lantern',last);
      await clear('last',4);
      await h.touchApproach(page);
      const arrival=await read(),hp=hard?6:5,bank=(await h.wallet(page)).souls;
      console.log('Arrival',arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,hp,7,2]);
      const align=()=>h.untilBossPhase(page,'align',210);
      await align();await clear('boss',hp-2);await align();await clear('finish',2);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Mirror Relay · 7 Gold · '+hp+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).ashlandsUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY CRYSTALS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,59);await begin('miss');await frames(336);
      assert.equal((await read()).phase,'warning');
      await h.touchApproach(page,hard?289:215);
      await begin('partial');await cut();await frames(340);
      const partial=await read();
      assert.deepEqual([partial.hp,partial.earned,partial.damage],[3,1,0]);
      console.log('Replay, timeout, beam dodge and partial hit passed',hard);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-crystals-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert.equal(JSON.parse(saved).world.player.relayGold,1);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=crystals]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.mirrorDuel);
          await align();await clear('rematch',strong?4:3);
          await align();await clear('rematch-finish',2);
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};
