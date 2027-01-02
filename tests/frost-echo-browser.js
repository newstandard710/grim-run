'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  if(process.argv.includes('--echo-rewind'))return interruptedRewind(browser,h);
  const before=process.argv.includes('--before-echo');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    const shoot=()=>hard?page.keyboard.press('f'):tap('crossbow-btn');
    const hold=async(key,n)=>{
      if(!hard)return h.holdControl(page,key,n);
      const k=key==='slide'?'ArrowDown':'Space';
      await page.keyboard.down(k);await frames(n);await page.keyboard.up(k);
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {m:s.distance,enabled:!!c.frostEcho,hp:p.hp,phase:b?.phase,boss:b?.hp,
        echo:p.echo,gold:s.goldCollected,paid:p.echoGold||0,hits:p.echoDamage||0,
        coins:s.coinCount,souls:s.soulCount,cue:s.ui.trailWarning};
    });
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#tundra-hard').check();
      await tap('campaign-tundra');
    }
    async function reload(){
      const old=await read();await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);assert.deepEqual(await read(),old);
    }
    async function strike(n,name,restore){
      const ready=await read();
      await readable(page,'trail-warning','Cut now ×'+n);
      if(name)await shot(name);
      await cut();await frames(4);
      const slash=await read();
      assert.deepEqual([slash.gold,slash.boss],[ready.gold,ready.boss]);
      assert(slash.echo.slash.mask);
      if(name==='second-back'){
        const audible=await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='twins-latch'&&a.peak>0));
        assert.equal(audible,!hard);
      }
      if(restore)await reload();
      await frames(7);
      const hit=await read();
      assert.equal(hit.echo.hits,ready.echo.hits+Math.min(ready.boss??n,n));
      if(name)await shot(name+'-impact');
    }
    async function play(n,name,miss=false){
      const start=await read();
      if(name==='first')await shot('offer');
      await cut();await frames(15);
      if(before){assert(!(await read()).echo);return;}
      if(name==='last'){
        await shot('bound');
        assert(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.echoInk.visible));
      }
      if(name==='second')await observe(page);
      assert.equal((await read()).echo.cuts,2);
      if(process.argv.includes('--timing')&&['first','last','heart'].includes(name))await timing(page,n);
      if(miss){
        await frames(14);await cut();await frames(33);await cut();await frames(31);
      }else{
        await hold('jump',22);
        if(n!==2){
          await strike(n===1||n===3?1:2,name&&name+'-up',name==='first'||name==='heart');
          if(n===1)await frames(31);
        }
        if(n>1){
          if(name==='last'){
            await reload();
            const mid=await read();
            for(const size of [{width:viewport.height,height:viewport.width},viewport]){
              await page.setViewportSize(size);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
              await frames(0);assert.deepEqual(await read(),mid);await shot('turn-'+size.width);
            }
          }
          await frames(n===2?40:29);
          if((await read()).boss!==0)await strike(2,name&&name+'-back',name==='second');
          await frames(26);
        }
      }
      const end=await read(),value=miss?0:Math.min(start.boss??n,n);
      assert(!end.echo);assert.equal(end.hp,3);
      if(start.boss)assert.deepEqual([end.boss,end.hits,end.gold],[start.boss-value,start.hits+value,start.gold]);
      else assert.deepEqual([end.paid,end.gold,end.coins],[start.paid+value,start.gold+value,start.coins+value]);
      console.log(name,hard,end.m.toFixed(1),end.gold,end.paid,end.boss,end.hits);
    }
    async function road(m,n,name,miss){
      await h.touchApproach(page,m);await frames(12);
      await shoot();await frames(17);
      if(!before)await readable(page,'trail-warning','Cut to bind the wisp');
      await play(n,name,miss);
    }
    async function crown(strong,rematch=false){
      for(let i=0;i<3;i++){
        let b;
        do{
          b=await h.untilBossPhase(page,'flight',155);
          await hold(b.kind==='halo'?'slide':'jump',29);
        }while(b.paired&&!b.follow);
        await h.untilBossPhase(page,'open',215);await shoot();
        await h.untilBossPhase(page,b.hp<=2?'fall':'struck');
        if(b.hp<=2)break;
        await frames(8);
        await play(strong?4:3,i||rematch?'':'heart');
        if(!(await read()).boss)break;
      }
      await frames(83);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.131.0':'0.156.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothills:{cleared:true},tundraUnlocked:true,
        ...(hard?{tundra:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      assert.equal((await read()).enabled,!before);
      await road(45,1,'first');
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await road(1330,2,'second');
      await road(2875,3,'last');
      await h.touchApproach(page);
      const end=await read();
      console.log('Arrival',hard,end);
      assert.deepEqual([end.hp,end.souls,end.paid,end.boss],[3,2,before?0:6,hard?9:7]);
      if(before)continue;
      const balance=(await h.wallet(page)).souls;
      await crown(hard);
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Frost Echo 6 Gold, '+(hard?5:3)+' damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).cavesUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY TUNDRA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await road(45,1,'miss',true);
      await h.touchApproach(page,200);assert.equal((await read()).hp,3);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-tundra-hard-attempt-v1'));
        const saved=await slot(),bank=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).frostEcho);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=tundra]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.wispDuel);
          await crown(strong,true);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,bank);
          await tap('boss-back');
        }
      }
      assert.deepEqual(errors,[]);console.log(hard?'Hard and both rematches':'Normal','passed');
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Roll forward from an actual bound wisp. Repeat each slash from its
// saved flight and check both world copies paid the same amount once.
async function timing(page,n){
  const result=await page.evaluate(n=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),loadout=s.runLoadout;
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,levels=s.powerManager.levels;
    const old=levels.deathsDelay,pending=c.pendingFeedback.length,errors=[];
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const leap of [0,1,2,3])
      for(const delay of [0,120,230]){
        s.applyRewindSnapshot(base);
        s.runLoadout={...loadout,levels:{...loadout.levels,deathsLeap:leap}};
        levels.deathsDelay=slow;s.player.slowMs=slow?1800:0;
        const tick=()=>s.update(0,1000/hz),a=()=>s.player.echo;
        const until=fn=>{
          for(let i=0;i<hz*4;i++){if(fn())return;tick();}
          throw Error('Missed window');
        };
        try{
          count++;
          s.jump();
          for(const k of n===1?[1]:[n-2,2]){
            until(()=>s.ui.trailWarning==='Cut now ×'+k);
            for(let i=0;i<Math.round(hz*delay/1000);i++)tick();
            s.jumpEnd();s.attack();
            if(!a()?.slash?.mask)throw Error('Missed slash');
            const snap=s.worldSnapshot(),hits=a().hits+k;
            for(let j=0;j<2;j++){
              if(j)s.applyRewindSnapshot(snap);
              until(()=>a()?.slash?.paid);
              if(a().hits!==hits)throw Error('Unexpected hits');
            }
          }
          until(()=>!a());
          if(s.goldCollected!==base.goldCollected+(base.guardian?0:n)||s.player.hp!==3||
             base.guardian&&c.guardian.hp!==base.guardian.hp-n)throw Error('Payout');
        }catch(e){errors.push({hz,slow,leap,delay,error:e.message});}
      }
    }finally{
      if(old===undefined)delete levels.deathsDelay;else levels.deathsDelay=old;
      s.runLoadout=loadout;s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;
      GRIM_ACTION_AUDIO.play=play;c.pendingFeedback.length=pending;s.drawScene();
    }
    return {count,failed:errors.length,examples:errors.slice(0,4)};
  },n);
  console.log('Timing',n,result);assert.equal(result.failed,0);
}

async function interruptedRewind(browser,h){
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,
    ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
  const search=h.url.search;
  try{
    h.url.searchParams.set('playtest','tundra');h.url.searchParams.set('session','echo-rewind');
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const open=async()=>{await h.boot(page);await h.openChapters(page);await tap('campaign-tundra');};
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {mode:s.state,m:s.distance,gold:s.goldCollected,paid:p.echoGold||0,
        hp:p.hp,cooldown:s.rewindCooldownMs,playback:s.rewindPlayback?.elapsedMs};
    });
    async function earn(){
      await h.touchApproach(page,45);await frames(12);
      await tap('crossbow-btn');await tap('attack-btn');await frames(31);
      await h.holdControl(page,'jump',22);await tap('attack-btn');await frames(32);
      const end=await read();assert.deepEqual([end.gold,end.paid,end.hp],[1,1,3]);
      return end;
    }
    await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
    const paid=await earn();
    await frames(116);await tap('rewind-btn');await frames(14);
    const cut=await read();assert.equal(cut.mode,'rewinding');assert(cut.playback>0);
    await page.close();page=await ctx.newPage();await page.setViewportSize({width:390,height:844});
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
