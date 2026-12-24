'use strict';
const assert=require('node:assert/strict');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-fork');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    const split=()=>hard?page.keyboard.press('f'):tap('crossbow-btn');
    const photo=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {enabled:!!c.forkedLight,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?b.phase:p.prismPhase,
        fork:p.fork,earned:p.forkGold||0,damage:p.forkDamage||0,gold:s.goldCollected,coins:s.coinCount,
        souls:s.soulCount,cue:s.ui.trailWarning,control:s.ui.lessonControl};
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
      assert.deepEqual(await read(),old,'Restore both forks, the committed shot and the exact payout');
    };
    const wait=async condition=>{
      await page.evaluate(condition=>{
        const s=grimRun.scene.scenes[0],draw=s.drawScene;
        s.drawScene=()=>{};
        try{
          for(let i=0;i<300;i++){
            const a=s.player.fork;
            if(condition==='end'?!a:condition==='impact'?a?.hits!=null:
              condition==='pair'?a?.second:a&&s.ui.lessonControl==='crossbow')return;
            s.update(0,1000/60);
          }
          throw Error('Missed '+condition+' during '+s.ui.trailWarning);
        }finally{s.drawScene=draw;s.drawScene();s.campaign.save();}
      },condition);
      return read();
    };
    async function volley(name,n,mode='all'){
      const start=await read();
      if(before){
        await cut();await frames(4);
        assert.equal((await read()).phase,'warning');
        return;
      }
      assert.match(start.cue,/Cut to fork/);
      if(process.argv.includes('--timing')&&['first','second','last','boss'].includes(name))await timing(page);
      await photo(name+'-entry');
      await cut();await frames(6);
      assert.equal((await read()).phase,'fork');
      await photo(name+'-sight');
      if(mode!=='early'){
        await wait('ready');await frames(9);
        assert.equal((await read()).cue,'Shoot to split');
        await photo(name+'-ready');
      }
      await split();await frames(9);
      assert.ok((await read()).fork.at>0);
      await photo(name+'-split');
      if(name==='first')await reload();
      if(n>2&&mode!=='early'){
        await wait('pair');await frames(5);await photo(name+'-pair');
        if(name==='second'){
          for(const next of [{width:viewport.height,height:viewport.width},viewport]){
            const a=await read();await page.setViewportSize(next);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,next.width);
            await frames(0);assert.deepEqual(await read(),a);
          }
        }
        if(name==='boss')await reload();
        await wait('ready');await frames(10);
        assert.match((await read()).cue,new RegExp('Shoot for '+n));
        await photo(name+'-again');
        if(mode!=='keep')await split();
      }
      const hits=mode==='early'?0:mode==='keep'?2:n;
      const hit=await wait('impact');
      assert.equal(hit.fork.hits,hits);
      await frames(5);await photo(name+'-impact');
      if(name==='last'||name==='finish')await reload();
      const end=await wait('end');
      assert.equal(end.hp,3);
      assert.equal(end.phase,!hits?start.boss?'align':'warning':start.boss?end.boss?'struck':'fall':null);
      if(start.boss)assert.deepEqual([end.boss,end.damage,end.coins],[start.boss-hits,start.damage+hits,start.coins]);
      else{
        assert.equal(end.earned,start.earned+hits);
        assert(end.gold>=start.gold+hits&&end.coins>=start.coins+hits);
      }
      console.log(name,hard,end.phase,end.hp,end.earned,end.gold,end.damage,end.boss);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.110.0':'0.111.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        caves:{cleared:true},crystalsUnlocked:true,...(hard?{crystals:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,59);
      assert.equal((await read()).enabled,!before);
      await volley('first',2);
      await h.touchApproach(page,hard?289:215);await volley('second',3);
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,hard?4082:4121);await volley('last',4);
      await h.touchApproach(page);
      const arrival=await read(),hp=hard?6:5,bank=(await h.wallet(page)).souls;
      console.log('Sentinel',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,hp,before?0:9,2]);
      if(before)continue;
      const align=()=>h.untilBossPhase(page,'align',240);
      await align();await volley('boss',hp-2);
      await align();await volley('finish',2);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Forked Light · 9 Gold · '+hp+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).ashlandsUnlocked));
      await photo('clear');
      await page.getByRole('button',{name:/REPLAY CRYSTALS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,59);await volley('miss',2,'early');
      await h.touchApproach(page,hard?289:215);
      assert.equal((await read()).hp,3);
      await volley('safe',3,'keep');
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-crystals-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert.equal(JSON.parse(saved).world.player.forkGold,2);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=crystals]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.mirrorDuel);
          await align();
          if(strong){
            await volley('miss-boss',4,'early');
            await h.untilBossPhase(page,'align',1330);await h.holdControl(page,'jump',30);
            await h.untilBossPhase(page,'facet');await tap('crossbow-btn');await h.untilBossPhase(page,'expose');
            await align();
          }
          await volley('rematch',strong?4:3);await align();await volley('rematch-finish',2);
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        console.log('Both rematches preserved the wallet and Crystals save.');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await photo('error');throw e;}
    finally{await ctx.close();}
  }
};

// Drive the same inputs at different update rates, then rewind across
// the first split and the award. A committed hook must win the input race.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),boss=!!c.guardian;
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const lag of [65,170,260])
      for(const mode of ['full','keep','miss','risk','timeout','bolt']){
        s.applyRewindSnapshot(base);
        const dt=1000/hz,tick=()=>s.update(0,dt),a=()=>s.player.fork;
        const until=fn=>{
          for(let i=0;i<hz*5;i++){if(fn())return;tick();}
          throw Error('Stalled '+JSON.stringify({hz,lag,mode,fork:a()}));
        };
        const aim=()=>{
          until(()=>s.ui.lessonControl==='crossbow');
          for(let i=0;i<lag/dt;i++)tick();
          if(!s.fireCrossbow()||s.fireCrossbow())throw Error('Split should commit exactly once');
        };
        trials++;
        if(mode==='bolt'){
          s.fireCrossbow();s.attack();s.attackEnd();
          if(a())throw Error('Stole a hook');
          until(()=>(c.guardian?.phase??s.player.prismPhase)==='reel');
          continue;
        }
        s.attack();s.attackEnd();tick();
        const n=a().count;
        if(mode!=='timeout'){
          const before=s.worldSnapshot();
          s.fireCrossbow();tick();
          if(mode!=='miss'){
            s.applyRewindSnapshot(before);
            if(a().at!=null)throw Error('Leaked a split into an earlier frame');
            aim();
            if(n>2){
              until(()=>a().second);
              if(mode==='risk')s.fireCrossbow();
              if(mode==='full')aim();
            }
          }
        }
        const hits=mode==='full'?n:mode==='keep'?2:mode==='risk'?n===2?2:4-n:0;
        const shot=s.worldSnapshot();
        for(let pass=0;pass<2;pass++){
          if(pass)s.applyRewindSnapshot(shot);
          until(()=>!a());
          const gained=boss?base.guardian.hp-c.guardian.hp:(s.player.forkGold||0)-(base.player.forkGold||0);
          if(gained!==hits||s.player.hp!==3||(!hits&&(boss?c.guardian.phase!=='align':s.player.prismPhase!=='warning')))
            throw Error(JSON.stringify({hz,lag,mode,n,hits,gained,pass,hp:s.player.hp}));
          if(boss&&s.goldCollected!==base.goldCollected)throw Error('Gold from boss');
        }
      }
    }finally{
      s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;GRIM_ACTION_AUDIO.play=play;
      c.pendingFeedback.length=pending;s.drawScene();
    }
    return trials;
  });
  console.log('Timing and Rewind',result);assert.equal(result,72);
}
