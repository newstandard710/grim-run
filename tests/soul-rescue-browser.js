'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const rewind=process.argv.includes('--rescue-rewind');
  const before=process.argv.includes('--before-rescue');
  if(rewind){
    h.url.searchParams.set('playtest','finalRealm');
    h.url.searchParams.set('session','rescue-rewind');
  }
  for(const hard of rewind?[false]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage(),rematch=false;
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    const shoot=()=>hard?page.keyboard.press('f'):tap('crossbow-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian,g=b||p.gate;
      return {active:!!c.soulRescue,hp:p.hp,m:s.distance,boss:b?.hp,phase:g?.phase,ms:g?.ms,a:g?.rescue,
        earned:p.rescueGold||0,hits:p.rescueHits||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');
    };
    const reopen=async()=>{
      await page.close();page=await ctx.newPage();await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
    };
    const reload=async()=>{
      const old=await read();
      await tap('pause-btn');await reopen();
      assert.deepEqual(await read(),old,'The chase, shot and pending reward must survive interruption');
    };
    const advanceTo=async time=>{
      const state=await read();
      await frames(Math.max(0,Math.round((time*state.a.pace-state.ms)*.06)));
    };
    async function play(name,n){
      await frames(3);
      const start=await read();
      await shot(name+'-offer');
      await shoot();await frames(5);
      const mounted=await read();
      if(before){
        assert.equal(mounted.a,undefined);
        assert(await page.evaluate(()=>grimRun.scene.scenes[0].bullets.some(b=>b.kind==='free')));
        return;
      }
      assert.equal(mounted.a?.n,n,JSON.stringify(mounted));
      await shoot();await cut();await frames(20);
      assert.equal((await read()).a.end,undefined);
      if(name==='miss'){
        await cut();await frames(40);
        const miss=await read();
        assert.deepEqual([miss.hp,miss.earned,miss.phase],[3,0,'recover']);
        await frames(41);assert.equal((await read()).phase,'warning');
        return;
      }
      if(name==='late'){
        await frames(126);
        const late=await read();
        assert.deepEqual([late.hp,late.earned,late.a.caught],[3,start.earned,true]);
        await cut();await frames(40);
        assert.equal((await read()).phase,'recover');
        return;
      }
      const partial=name==='partial';
      if(n>1&&!partial){
        await advanceTo([0,0,1630,2100,2310][n]);
        const now=await read();
        const choice=start.boss?'Shoot the hound · '+now.a.safe+' / '+n:'Cut for '+now.a.safe+' · Shoot for '+n;
        await readable(page,'trail-warning',choice);
        if(name==='last'){
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),now);await shot('rotate-'+size.width);
          }
        }
        await shot(name+'-aim');
        await shoot();await frames(6);
        const fired=await read();assert(fired.a.hit);
        if(!rematch&&name==='duel')await reload();
        await shoot();await frames(6);assert.equal((await read()).a.shot,fired.a.shot);
        await shot(name+'-drive');
      }
      await advanceTo(partial?1660:[0,1810,2900,3810,4110][n]);
      const count=partial?1:n;
      assert.equal((await read()).a.safe,count);
      if(!partial)await readable(page,'trail-warning','Cut now · '+n+' / '+n);
      if(name==='first')await observe(page);
      await shot(name+'-safe');
      await cut();await frames(11);
      const swing=await read();
      assert.deepEqual([swing.a.saved,swing.earned,swing.boss,swing.hits],[count,start.earned,start.boss,start.hits]);
      await shot(name+'-cut');await shoot();await cut();
      if(name==='second'||!rematch&&name==='finish')await reload();
      await frames(30);
      const end=await read();
      if(start.boss)assert.deepEqual([end.boss,end.hits,end.gold],[start.boss-1,start.hits+1,start.gold]);
      else assert.deepEqual([end.earned,end.coins,end.gold],[start.earned+count,start.coins+count,start.gold+count]);
      assert.deepEqual([end.hp,end.souls],[3,start.souls]);
      if(name==='first'){
        assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='seal-break'&&a.peak>0)),!hard);
        if(!rewind)await reload();
      }
      await shot(name+'-paid');console.log(name,JSON.stringify(end));
    }
    async function keeper(strong){
      await h.breachGate(page,1,hard);await cut();await h.untilBossPhase(page,'struck');
      await h.untilBossPhase(page,'doors',260);await play('duel',2);
      await h.breachGate(page,3,hard);await h.untilBossPhase(page,'doors',260);
      await play('finish',strong?4:3);
    }
    const approach=async()=>{
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,2150);
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.154.0':'0.159.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Only supply the previous wins needed for chapter and difficulty selection.
      if(!rewind)await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        lava:{cleared:true},...(hard?{finalRealm:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();
      // The introduction ends on a real timer, independently of the simulation.
      await shot('lesson');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await approach();
      if(rewind)await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
      assert.equal((await read()).active,!before);
      await play('first',1);
      if(rewind){
        const paid=await read();await frames(214);await tap('rewind-btn');await frames(14);
        const playback=()=>page.evaluate(()=>grimRun.scene.scenes[0].rewindPlayback?.elapsedMs);
        const at=await playback();assert(at>0);await reopen();assert.equal(await playback(),at);
        for(let i=0;i<120&&await playback();i++)await frames(1);
        const back=await read();console.log('Rewind restored',back);
        assert.equal(back.earned,0);assert.equal(back.a.n,1);assert.equal(back.a.end,undefined);
        await advanceTo(1800);await cut();await frames(41);
        const after=await read();
        assert.deepEqual([after.hp,after.earned,after.gold],[3,1,paid.gold]);
        assert.deepEqual(errors,[]);continue;
      }
      await h.touchApproach(page,4250);await play('second',2);
      await h.touchApproach(page,4510);await play('last',3);
      await h.touchApproach(page);
      const arrival=await read();console.log('Arrival',hard,JSON.stringify(arrival));
      assert.deepEqual([arrival.earned,arrival.boss,arrival.hp,arrival.souls],[before?0:6,3,3,2]);
      if(before)continue;
      await keeper(hard);
      const end=await read(),bank=(await h.wallet(page)).souls;
      assert.deepEqual([end.hits,end.hp,end.boss,end.gold],[2,3,0,arrival.gold]);
      await frames(95);await tap('forest-story-skip');await page.locator('#campaign-souls').waitFor();
      const result=await page.locator('#campaign-detail').innerText();
      assert.match(result,/Soul Rescue · 6 Gold · 2 seals/);
      assert.doesNotMatch(result,/Bell Drop/);
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('receipt');
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert.deepEqual([replay.m,replay.earned,replay.hits],[0,0,0]);
      await approach();await play('miss',1);
      await h.touchApproach(page,4250);await play('partial',2);
      await h.touchApproach(page,4510);await play('late',3);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-finalRealm-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.distance>=4510);
        rematch=true;await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=finalRealm]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.gatehouse);
          await keeper(strong);await frames(95);
          await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
      }
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard clear, replay, recovery and both rematches':'Normal clear, replay and recovery');
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};
