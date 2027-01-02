'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const rewind=process.argv.includes('--ladder-rewind');
  const before=process.argv.includes('--before-ladder');
  if(rewind){
    h.url.searchParams.set('playtest','finalRealm');
    h.url.searchParams.set('session','bolt-rewind');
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
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian,g=b||p.gate;
      return {on:!!c.boltLadder,hp:p.hp,m:s.distance,boss:b?.hp,phase:g?.phase,ms:g?.ms,a:g?.ladder,
        height:Math.round(s.terrain.anchorAt(p.x)-p.y),earned:p.ladderGold||0,hits:p.ladderHits||0,
        gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount};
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
      assert.deepEqual(await read(),old,'Same foothold, direction, time and reward');
    };
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    const shoot=()=>hard?page.keyboard.press('f'):tap('crossbow-btn');
    const jump=()=>hard?page.keyboard.press('ArrowUp'):h.holdControl(page,'jump',2);
    async function mount(){
      if(hard){
        await page.keyboard.down('ArrowDown');await frames(5);
        await shoot();await frames(4);await page.keyboard.up('ArrowDown');
      }else{
        const touch=await ctx.newCDPSession(page);
        const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
        try{
          const down=await h.controlPoint(page,'slide');
          await send('touchStart',down);await frames(5);
          if(!before)await readable(page,'trail-warning','Shoot · Bolt Ladder');
          await send('touchStart',down,await h.controlPoint(page,'crossbow',2));await frames(4);
        }finally{await send('touchEnd');await touch.detach();}
      }
    }
    // The dive can carry the player straight through a regular pickup.
    const nearby=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];
      return s.coins.filter(c=>!c.taken&&Math.abs(c.x-s.player.x)<180).map(c=>c.x);
    });
    async function play(name,path,options={}){
      const pickups=await nearby();
      const start=await read();
      await frames(1);await shot(name+'-offer');
      if(name==='first')await observe(page);
      await mount();
      if(before){await frames(14);assert.equal((await read()).phase,'fracture');return;}
      const mounted=await read();
      assert.equal(mounted.a?.path,path,JSON.stringify(mounted));
      await frames(34);await shot(name+'-takeoff');
      for(const [i,dir] of Array.from(path).entries()){
        if(i)await jump();
        const air=await read();
        assert.equal(air.a.stage,'leap');
        const late=dir==='D'&&!options.miss;
        if(late){
          await frames(Math.round((air.a.period*.2-air.ms)*.06));
          await readable(page,'trail-warning','Shoot on the way down');
          await shot(name+'-blocked');
        }
        const target=options.miss&&i===0?.5:late?.79:.21;
        await frames(Math.round((air.a.period*target-(await read()).ms)*.06));
        if(!options.miss)await readable(page,'trail-warning','Shoot now · plant bolt');
        if(!rematch&&name==='last'&&i===1){
          const high=await read();
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),high);await shot('rotate-'+size.width);
          }
        }
        await shot(name+'-aim-'+i);
        await shoot();await frames(5);
        if(options.miss){
          assert.equal((await read()).a.stage,'fall');
          await frames(30);const end=await read();
          assert.deepEqual([end.phase,end.hp,end.earned,end.boss],[start.boss?'measure':'recover',3,start.earned,start.boss]);
          return;
        }
        if(!rematch&&name==='second'&&i===1)await reload();
        await shoot();await frames(20);
        const resting=await read();
        assert.deepEqual([resting.a.stage,resting.height,resting.a.count],['perch',54*(i+1),i+1]);
        if(!rematch&&name==='duel'&&!i)await reload();
        if(start.boss&&i<path.length-1){await cut();assert.deepEqual(await read(),resting);}
        await shot(name+'-rest-'+i);
        if(options.early)break;
      }
      if(rewind)await frames(138);
      await cut();await frames(12);
      if(!rematch&&name==='finish')await reload();
      await shot(name+'-dive');
      const pending=await read();
      assert.deepEqual([pending.earned,pending.hits,pending.boss],[start.earned,start.hits,start.boss]);
      await cut();await shoot();await frames(11);
      const end=await read(),n=options.early?1:path.length;
      assert.equal(end.hp,3);
      if(start.boss)assert.deepEqual([end.boss,end.hits,end.gold],[start.boss-1,start.hits+1,start.gold]);
      else {
        const remaining=await nearby(),extra=pickups.filter(x=>!remaining.includes(x)).length;
        assert.deepEqual([end.earned,end.coins,end.gold],[start.earned+n,start.coins+n+extra,start.gold+n+extra]);
      }
      if(name==='first'){
        assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='seal-break'&&a.peak>0)),!hard);
        if(!rewind)await reload();
      }
      await shot(name+'-impact');console.log(name,JSON.stringify(end));
    }
    async function keeper(strong){
      await h.breachGate(page,1,hard);await cut();await h.untilBossPhase(page,'struck');
      await h.untilBossPhase(page,'doors',230);
      await play('duel','*D');
      await h.breachGate(page,3,hard);await h.untilBossPhase(page,'doors',230);
      await play('finish',strong?'DUUD':'UDU');
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.145.0':'0.150.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Supply only the prior clears needed to select the chapter and difficulty.
      if(!rewind)await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        lava:{cleared:true},...(hard?{finalRealm:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();const skip=page.getByRole('button',{name:'SKIP',exact:true});
      await skip.waitFor();await shot('lesson');await skip.tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      if(rewind)await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
      await h.touchApproach(page,868);assert.equal((await read()).on,!before);
      await play('first','*');
      if(before){console.log('Before',hard,await read());continue;}
      if(rewind){
        const paid=await read();await frames(155);await tap('rewind-btn');await frames(14);
        const playback=()=>page.evaluate(()=>grimRun.scene.scenes[0].rewindPlayback?.elapsedMs);
        const at=await playback();assert(at>0);await reopen();assert.equal(await playback(),at);
        for(let i=0;i<120&&await playback();i++)await frames(1);
        const back=await read();console.log('Rewind restored',back);
        assert.equal(back.earned,0);
        assert.equal(back.a.stage,'perch');
        await cut();await frames(22);const after=await read();
        assert.deepEqual([after.earned,after.gold,after.hp],[1,paid.gold,3]);
        assert.deepEqual(errors,[]);continue;
      }
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,2390);await play('second','*D');
      await h.touchApproach(page,6230);await play('last','*DU');
      await h.touchApproach(page);
      const arrival=await read();console.log('Arrival',hard,JSON.stringify(arrival));
      assert.deepEqual([arrival.earned,arrival.boss,arrival.hp],[6,3,3]);
      await keeper(hard);
      const end=await read(),bank=(await h.wallet(page)).souls;
      assert.deepEqual([end.hits,end.hp,end.boss,end.gold],[2,3,0,arrival.gold]);
      await frames(95);await tap('forest-story-skip');await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),/Bolt Ladder · 6 Gold · 2 seals/);
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('receipt');
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert.deepEqual([replay.m,replay.earned,replay.hits],[0,0,0]);
      await h.touchApproach(page,868);await play('miss','*',{miss:true});
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,2390);await play('early','*D',{early:true});
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-finalRealm-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.distance>=2390);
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
