'use strict';
const assert=require('node:assert/strict');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-snowball');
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
    const shoot=()=>hard?page.keyboard.press('f'):tap('crossbow-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-snow-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {enabled:!!c.snowball,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?.phase,ball:p.snowball,
        earned:p.snowGold||0,damage:p.snowDamage||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,
        cue:s.ui.trailWarning,option:s.ui.trailResult};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#tundra-hard').check();
      await tap('campaign-tundra');
    };
    async function reload(){
      const old=await read();await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old);
    }
    async function roll(name,track,amount,op='fit'){
      const start=await read();
      if(process.argv.includes('--timing')&&['first','double','narrow','crown'].includes(name))await timing(page,track,amount);
      await shot(name+'-entry');
      await cut();await frames(30);
      const ball=await read();
      assert.equal(ball.ball?.track,track,JSON.stringify(ball));
      await shot(name);
      if(name==='first'||name==='crown')await reload();
      if(track===1){
        assert.match(ball.cue,/Fits/);
        if(name==='double')for(const size of [{width:viewport.height,height:viewport.width},viewport]){
          const old=await read();await page.setViewportSize(size);
          await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
          await frames(0);assert.deepEqual(await read(),old);
        }
        await frames(39);await shot(name+'-second');
      }
      if(op==='shoot')await shoot();
      if(op==='fit'){
        assert.match((await read()).cue,/Cut/);
        await cut();await frames(27);
        if(track===2){await cut();await frames(8);}
        assert.match((await read()).cue,/Fits/);
        await shot(name+'-trim');
      }
      // Stop on the actual launch frame. A second shot cannot pay twice.
      for(let i=0;i<18;i++){
        const a=(await read()).ball;
        if(!a||a.flying)break;
        await frames(5);
      }
      if(amount){
        await frames(5);await shot(name+'-throw');
        const mid=await read();
        assert(mid.ball?.flying,JSON.stringify(mid));
        assert.equal(mid.boss,start.boss);assert.equal(mid.earned,start.earned);
        if(name==='narrow'||name==='crown')await reload();
        await shoot();await frames(17);
      }
      const end=await read();
      assert.equal(end.ball,undefined);assert.equal(end.hp,3);
      if(start.boss)assert.deepEqual([end.damage,end.boss,end.gold],[start.damage+amount,start.boss-amount,start.gold]);
      else assert.deepEqual([end.earned,end.gold,end.coins],[start.earned+amount,start.gold+amount,start.coins+amount]);
      console.log(name,hard,end.hp,end.gold,end.earned,end.boss,end.damage,end.phase);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.102.0':'0.108.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Use the regular Campaign menu with prerequisite wins in an empty profile.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothills:{cleared:true},tundraUnlocked:true,
        ...(hard?{tundra:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,45);await frames(16);
      assert.equal((await read()).enabled,!before);
      if(!before)await roll('first',0,3);
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      if(!before){
        await h.touchApproach(page,1330);await frames(15);await roll('double',1,4);
        await h.touchApproach(page,2875);await frames(15);await roll('narrow',2,4);
      }
      await h.touchApproach(page);
      const arrival=await read(),health=hard?9:7;
      console.log('Crown',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,health,before?0:11,2]);
      if(before)continue;
      const bank=(await h.wallet(page)).souls;
      const wave=async()=>{await h.untilBossPhase(page,'flight',120);assert.match((await read()).cue,/Cut now/);};
      await wave();await roll('crown',3,4);
      await wave();await roll('second',1,hard?4:3);
      if(hard){await wave();await roll('finish',2,1,'shoot');}
      await frames(90);await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Snowball 11 Gold, '+health+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).cavesUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY TUNDRA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,45);await frames(13);await roll('early',0,2,'shoot');
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,1330);await frames(12);await roll('miss',1,0,'miss');
      if(hard){
        await h.touchApproach(page,2875);await frames(12);await cut();await frames(15);
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-tundra-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.player.snowball);
        await tap('bosses-btn');
        for(const rematchHard of [false,true]){
          await page.locator('#boss-grid [data-chapter=tundra]').tap();
          if(rematchHard)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.wispDuel);
          await wave();
          if(rematchHard){
            await roll('break',3,0,'miss');
            assert.equal((await read()).phase,'gather');
            await h.untilBossPhase(page,'gather',710);await shoot();await h.untilBossPhase(page,'return');
          }else await roll('quick',3,3,'shoot');
          await wave();await roll('rematch',1,4);
          if(rematchHard){await wave();await roll('last',2,4);}
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        await tap('boss-back');await tap('campaign-btn');await page.locator('#tundra-hard').check();
        await tap('campaign-tundra');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
        await h.resume(page);await frames(0);
        assert.deepEqual((await read()).ball,JSON.parse(saved).world.player.snowball);
        console.log('Rematches preserved both the wallet and the suspended roll.');
      }
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear, replay and recovery passed');
    }catch(e){console.error('Last frame',await read(),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Branch from the real approach at each refresh rate. Replay the same impact
// twice from a Rewind snapshot, with and without the slowdown and reach perks.
async function timing(page,track,amount){
  const result=await page.evaluate(({track,amount})=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),levels=s.powerManager.levels;
    const draw=s.drawScene,save=c.save,old={...levels},pending=c.pendingFeedback.length,play=GRIM_ACTION_AUDIO.play;
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const reach of [0,3])
      for(const delay of [0,100])for(const choice of ['early','fit','late','miss']){
        s.applyRewindSnapshot(base);
        levels.deathsDelay=slow;levels.soulCleave=reach;s.player.slowMs=slow?1700:0;
        const tick=()=>s.update(0,1000/hz),ball=()=>s.player.snowball;
        const until=fn=>{for(let i=0;i<hz*6;i++){if(fn())return;tick();}throw Error('Missed event');};
        for(let i=0;i<Math.round(hz*delay/1000);i++)tick();
        s.attack();
        if(ball()?.track!==track)throw Error('No snowball at '+s.distance);
        const expected=choice==='early'?ball().size:choice==='miss'?0:amount;
        if(choice==='early')s.fireCrossbow();
        else if(choice!=='miss'){
          if(track===1)until(()=>ball().index===1);
          for(let i=0;i<(track===2?2:1);i++){
            const left=track===2&&!i?590:115;
            until(()=>!s.player.attackCooldownMs&&(choice!=='late'||c.encounter.snow.remaining()<=left));
            s.attack();
          }
          until(()=>ball().flying);
        }
        const snap=s.worldSnapshot();
        for(let i=0;i<2;i++){
          if(i)s.applyRewindSnapshot(snap);
          until(()=>!ball());tick();
          const b=base.guardian,delta=b?b.hp-c.guardian.hp:s.goldCollected-base.goldCollected;
          if(delta!==expected||s.player.hp!==3||s.coinCount!==base.coinCount+(b?0:expected)||
            (b&&choice==='miss'&&(!c.guardian.snowSpent||c.guardian.phase!=='gather')))
            throw Error(JSON.stringify({hz,slow,reach,delay,choice,track,expected,delta,i}));
          trials++;
        }
      }
    }finally{
      for(const key of ['deathsDelay','soulCleave'])if(!(key in old))delete levels[key];
      Object.assign(levels,old);s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;
      c.pendingFeedback.length=pending;GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return trials;
  },{track,amount});
  console.log('Track',track,'timing and Rewind',result);assert.equal(result,256);
}
