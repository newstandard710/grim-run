'use strict';
const assert=require('node:assert/strict');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-switch');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-pair-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {on:!!c.silkSwitch,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?.phase,pair:p.silkPair,
        earned:p.switchGold||0,damage:p.switchDamage||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,
        cue:b?c.encounter.art.title?.text:s.ui.trailWarning};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#caves-hard').check();
      await tap('campaign-caves');
    }
    async function reload(){
      const old=await read();await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old);
    }
    async function lowCut(name){
      if(hard){
        await page.keyboard.down('ArrowDown');await frames(6);await shot(name+'-loop');
        await page.keyboard.press('a');await frames(13);await page.keyboard.up('ArrowDown');
      }else{
        const touch=await ctx.newCDPSession(page);
        const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
        try{
          const slide=await h.controlPoint(page,'slide');
          await send('touchStart',slide);await frames(6);await shot(name+'-loop');
          await send('touchStart',slide,await h.controlPoint(page,'attack',2));await frames(13);
        }finally{await send('touchEnd');await touch.detach();}
      }
      const state=await read();
      assert(state.pair,JSON.stringify(state));
    }
    const next=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene,start=s.player.silkPair?.next;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<170&&s.state==='playing';i++){
          if(!s.player.silkPair||s.player.silkPair.next!==start)return;
          s.update(0,1000/60);
        }
        throw Error('Stuck on '+JSON.stringify(s.player.silkPair));
      }finally{s.drawScene=draw;s.drawScene();}
    });
    async function play(name,count,miss=false){
      const start=await read();
      if(process.argv.includes('--timing')&&['first','rock','boss'].includes(name))await timing(page,name,count);
      await lowCut(name);
      for(let i=0;i<count;i++){
        await frames(19);
        const a=await read();
        assert.equal(a.pair?.next,i,JSON.stringify(a));
        if(!i||name==='rock')await shot(name+i);
        if(/swap|Jump over/i.test(a.cue)!==(miss&&!i)){
          if(hard)await page.keyboard.press('ArrowUp');
          else await h.holdControl(page,'jump',2);
        }else assert(miss&&!i||/stay/i.test(a.cue),a.cue);
        if(!i&&(name==='first'||name==='boss')){
          await frames(4);await shot(name+'-cross');await reload();
        }
        if(i===1&&name==='rock')for(const size of [{width:viewport.height,height:viewport.width},viewport]){
          const old=await read();await page.setViewportSize(size);
          await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
          await frames(0);assert.deepEqual(await read(),old);
        }
        await next();await frames(2);
        const hit=await read();
        assert.equal(hit.pair?.caught,i+1-Number(miss),JSON.stringify(hit));
        if(!i||name==='rock')await shot(name+i+'-hit');
      }
      await next();await frames(3);
      const end=await read(),amount=count-Number(miss);
      assert.equal(end.hp,3,JSON.stringify(end));
      if(start.boss)assert.deepEqual([end.damage,end.boss,end.gold],[start.damage+amount,start.boss-amount,start.gold]);
      else assert.equal(end.earned,start.earned+amount);
      console.log(name,hard,end.hp,end.gold,end.earned,end.boss,end.damage,end.phase);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.101.0':'0.104.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // The regular Campaign entry with the prerequisite wins for this chapter.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothills:{cleared:true},tundra:{cleared:true},cavesUnlocked:true,
        ...(hard?{caves:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,52);assert.equal((await read()).on,!before);
      if(!before){
        await play('first',1);
        await h.touchApproach(page,(hard?267:157)-13);await play('second',2);
        await h.touchApproach(page,(hard?390:398)-13);await play('rock',4);
      }
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await h.touchApproach(page);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('brood-ambush'));
      const arrival=await read(),health=hard?8:6;
      console.log('Nest',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,health,before?0:7,2]);
      if(before)continue;
      const bank=(await h.wallet(page)).souls;
      for(let i=0;i<2;i++){
        await h.untilBossPhase(page,'coil',230);
        await play(i?'finish':'boss',i?health-4:4);
      }
      await frames(95);await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Silk Switch 7 Gold · '+health+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).crystalsUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY CAVES/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,52);await play('miss',1,true);
      await h.touchApproach(page,(hard?267:157)-13);await play('recover',2,true);
      if(hard){
        // Normal and Hard are now both earned. Leave a live pair suspended.
        await h.touchApproach(page,377);await lowCut('suspend');
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-caves-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.player.silkPair);
        await tap('bosses-btn');
        for(const rematchHard of [false,true]){
          await page.locator('#boss-grid [data-chapter=caves]').tap();
          if(rematchHard)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.silkArena);
          await h.untilBossPhase(page,'coil',220);
          await play('rematch',4,!rematchHard);
          if(!rematchHard){
            // One missed catch restores the windup. Shoot to cancel this dive.
            assert.equal((await read()).phase,'coil');
            await h.untilBossPhase(page,'coil',275);await tap('crossbow-btn');
            await h.untilBossPhase(page,'pinned');
          }
          await h.untilBossPhase(page,'coil',220);
          await play('return',rematchHard?4:3);
          await frames(80);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        await tap('boss-back');await tap('campaign-btn');await page.locator('#caves-hard').check();
        await tap('campaign-caves');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
        await h.resume(page);await frames(0);
        assert.deepEqual((await read()).pair,JSON.parse(saved).world.player.silkPair);
        console.log('Rematches preserved both the wallet and the interrupted pair.');
      }
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear, replay and recovery passed');
    }finally{await ctx.close();}
  }
};

// Branch from the live approach. Cross one payout twice from the same
// Rewind frame, then carry the second branch through the rest of the line.
async function timing(page,name,count){
  const result=await page.evaluate(({name,count})=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),boss=name==='boss';
    const draw=s.drawScene,save=c.save,levels=s.powerManager.levels,old={...levels};
    const pending=c.pendingFeedback.length,play=GRIM_ACTION_AUDIO.play,errors=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const reach of [0,3])
      for(const delay of [50,145,235])for(const late of [false,true]){
        trials++;
        const dt=1000/hz,tick=()=>s.update(0,dt),a=()=>s.player.silkPair;
        const wait=fn=>{for(let i=0;i<hz*6;i++){if(fn())return;tick();}throw Error('Missed window');};
        try{
          s.applyRewindSnapshot(base);levels.deathsDelay=slow;levels.soulCleave=reach;
          s.startSlide();
          for(let j=0;j<Math.round(delay/dt);j++)tick();
          s.attack();wait(()=>a());s.attackEnd();s.endSlide();
          for(let i=0;i<count;i++){
            const at=a().first+i*a().interval;
            wait(()=>a().age>=at-(late?210:510));
            if(c.encounter.pair.cue().control){s.jump();s.jumpEnd();}
            const snap=s.worldSnapshot();
            for(let j=0;j<(i?1:2);j++){
              if(j)s.applyRewindSnapshot(snap);
              wait(()=>a().next===i+1);
              if(a().caught!==i+1||s.player.hp!==3||
                (boss?c.guardian.hp!==base.guardian.hp-i-1:s.player.switchGold!==(base.player.switchGold||0)+i+1))
                throw Error('Catch '+i+' at '+Math.round(s.distance)+' m');
            }
          }
          wait(()=>!a());tick();
          if(!s.player.grounded||s.player.hp!==3)throw Error('Bad landing');
        }catch(e){errors.push({hz,slow,reach,delay,late,reason:e.message,m:s.distance});}
      }
    }finally{
      for(const k of ['deathsDelay','soulCleave'])if(!(k in old))delete levels[k];
      s.ui.runNotice('ability-notice','');
      Object.assign(levels,old);s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;
      c.pendingFeedback.length=pending;GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return {name,trials,failed:errors.length,examples:errors.slice(0,5)};
  },{name,count});
  console.log('Timing',JSON.stringify(result));assert.equal(result.failed,0);
}
