'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const rewind=process.argv.includes('--hammer-rewind'),before=process.argv.includes('--before-hammer');
  for(const hard of rewind?[false]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const press=name=>hard?page.keyboard.press(name==='attack'?'a':'f'):tap(name+'-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-hammer-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {version:GRIM_CONFIG.version,enabled:!!c.meteorHammer,hp:p.hp,m:s.distance,time:s.elapsed,mode:s.state,
        gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,knell:p.knellGold||0,ring:p.knellDamage||0,
        extra:p.hammerGold||0,hits:p.hammerDamage||0,hammer:p.hammer,boss:b?.hp,phase:b?.phase,
        wave:p.knellWave?.n,playback:s.rewindPlayback?.elapsedMs,action:s.ui.lessonControl};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#lava-hard').check();
      await tap('campaign-lava');
    }
    async function reopen(){
      await page.close();page=await ctx.newPage();await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    }
    async function reload(){
      const old=await read();
      await tap('pause-btn');await reopen();await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old);
    }
    async function ring(name){
      const entry=await read();
      if(hard){
        await page.keyboard.down('ArrowUp');await frames(29);await page.keyboard.up('ArrowUp');
      }else await h.holdControl(page,'jump',29);
      await frames(18);await press('attack');await frames(6);
      const hit=await read();
      assert.equal(hit.hp,3);
      assert.equal(hit.wave,entry.m<80?1:2);
      if(entry.boss)assert.equal(hit.boss,Math.max(0,entry.boss-2));
      else assert.equal(hit.gold,entry.gold+hit.wave);
      if(!hit.boss&&entry.boss)return hit;
      await shot(name+'-hook');
      if(!before)assert.equal(hit.action,'crossbow');
      await press('crossbow');await frames(1);
      return read();
    }
    async function cast(name,count,aim=count){
      const start=await ring(name);
      if(before){
        assert(!start.enabled&&!start.hammer);
        await frames(98);
        const old=await read();assert.deepEqual([old.extra,old.hp],[0,3]);
        console.log('Previous shot',hard,old);return;
      }
      assert(start.enabled);assert.equal(start.hammer.count,count);
      if(name==='first')await observe(page);
      if(aim===0)await frames(15);
      else if(aim<0)await frames(330);
      else{
        await frames(63);
        if(count>1)await shot(name+'-choice');
        if(name==='second')await reload();
        if(aim>1)await frames(103*(aim-1));
      }
      if(aim>=0){
        const ready=await read();
        if(aim)assert.equal(ready.action,'attack');
        if(name==='last'){
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),ready);
          }
        }
        await shot(name+'-aim');await press('attack');await frames(6);
        assert.equal((await read()).hammer.hits.length,aim);
        if(name==='last'||name==='boss'){
          await frames(9);await shot(name+'-impact');
          assert.equal((await read()).hammer.paid,1);
          await reload();
        }
        // Give control back before the second gap at 203 m on Hard.
        await frames(count===2&&aim?43:74);
      }
      const end=await read(),n=Math.max(0,aim);
      assert.equal(end.hp,3);assert(!end.hammer);
      if(start.boss)assert.deepEqual([end.boss,end.hits,end.gold],[start.boss-n,start.hits+n,start.gold]);
      else assert.deepEqual([end.extra,end.gold,end.coins],[start.extra+n,start.gold+n,start.coins+n]);
      if(name==='first')assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='chain-1'&&a.peak>0)),!hard);
      console.log(name,hard,JSON.stringify(end));
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.153.0':'0.154.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        ashlands:{cleared:true},lavaUnlocked:true,...(hard?{lava:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();
      // Let the timed introduction finish even on a slow WebGL startup.
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      if(rewind)await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
      await h.touchApproach(page,53);await cast('first',1);
      if(before)continue;
      if(rewind){
        await frames(186);
        const paid=await read();
        await tap('rewind-btn');await frames(14);
        const cut=await read();assert.equal(cut.mode,'rewinding');assert(cut.playback>0);
        await reopen();assert.equal((await read()).playback,cut.playback);await h.resume(page);
        for(let i=0;i<120&&(await read()).mode==='rewinding';i++)await frames(1);
        const restored=await read();assert.equal(restored.mode,'playing');
        assert(restored.hammer&&restored.hammer.fired==null);assert.equal(restored.extra,0);
        await frames(Math.round((1060-restored.hammer.ms)*.06));
        await press('attack');await frames(78);await h.advance(page,'meters',paid.m);
        const end=await read();
        assert.deepEqual([end.gold,end.coins,end.extra,end.hp],[paid.gold,paid.coins,1,3]);
        console.log('Interrupted Rewind',JSON.stringify({paid,restored,end}));
        assert.deepEqual(errors,[]);continue;
      }
      await h.touchApproach(page,hard?169:159);await cast('second',2);
      const last=hard?4553:4477;
      await h.touchApproach(page,last);assert.equal((await read()).mode,'vendorIntro');
      await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,last);await cast('last',3);await h.touchApproach(page);
      const start=await read(),bank=(await h.wallet(page)).souls;
      console.log('Arrival',hard,JSON.stringify(start));
      assert.deepEqual([start.hp,start.boss,start.extra,start.souls,start.knell],[3,hard?7:5,6,2,5]);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('basalt-causeway'));
      await h.basaltPosition(page,'gap');await cast('boss',3);
      if(hard){await h.basaltPosition(page,'gap');await ring('finish');}
      const end=await read();
      assert.deepEqual([end.phase,end.boss,end.hits,end.hp],['fall',0,3,3]);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),/Meteor Hammer · 6 Gold · 3 damage/);
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('clear');
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).finalRealmUnlocked));
      await page.getByRole('button',{name:/REPLAY LAVA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).extra,0);
      await h.touchApproach(page,53);await cast('miss',1,hard?-1:0);
      await h.touchApproach(page,hard?169:159);await cast('early',2,1);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-lava-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert.equal(JSON.parse(saved).world.player.hammerGold,1);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=lava]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.causeway);
          await h.basaltPosition(page,'gap');
          // Bank a single hit, then attack the returning arm at a new angle.
          await cast('rematch',3,1);
          await h.basaltPosition(page,'gap');
          if(strong)await cast('return',2);
          else await ring('finish');
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        console.log('Both rematches preserved the wallet and suspended run.');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last frame',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};
