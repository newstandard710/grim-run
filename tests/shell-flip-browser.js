'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-flip');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(60000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const meters=m=>h.advance(page,'meters',m);
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {enabled:!!s.campaign.shellFlip,m:s.distance,hp:p.hp,gold:s.goldCollected,coins:s.coinCount,
        souls:s.soulCount,ground:p.grounded,flip:p.shellFlip,shot:p.shellShot,earned:p.flipGold||0,
        cue:s.ui.trailWarning,option:s.ui.trailResult};
    });
    async function shot(name){
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    }
    async function reload(){
      const old=await read();await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old);
    }
    async function lowCut(n,miss=false){
      const slide=await h.controlPoint(page,'slide'),cut=await h.controlPoint(page,'attack',2);
      const touch=await ctx.newCDPSession(page);
      const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
      try{
        if(hard)await page.keyboard.down('ArrowDown');else await send('touchStart',slide);
        await frames(1);
        if(!before)assert.equal((await read()).cue,'Hold Cut to flip');
        if(hard)await page.keyboard.down('KeyA');else await send('touchStart',slide,cut);
        await frames(16);
        if(hard)await page.keyboard.up('ArrowDown');else await send('touchEnd',slide);
        if(!before)assert.equal((await read()).flip.n,n);
        if(!before)await frames(miss?6:39+Math.round((n-1)*42.6));
        await shot('turn-'+n);
        if(!before&&!miss)assert.match((await read()).cue,new RegExp('Release Cut · ×'+n));
        if(hard)await page.keyboard.up('KeyA');else await send('touchEnd');
      }finally{await touch.detach();}
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.124.0':'0.146.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      let earned=0;
      for(const [m,n,target] of [[30,1,70],[1255,2,1375],[1717,3,1760]]){
        await h.touchApproach(page,m-14);
        if(await page.locator('#vendor-intro-skip').isVisible()){
          await tap('vendor-intro-skip');
          await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
          await h.touchApproach(page,m-14);
        }
        if(!before&&process.argv.includes('--timing'))await timing(page,m,n);
        if(n===1)await observe(page);
        await meters(m);
        const start=await read();
        assert.equal(start.enabled,!before);await shot('entry-'+n);
        await lowCut(n);
        if(before){
          assert(!(await read()).flip);continue;
        }
        await frames(6);
        assert.equal((await read()).flip.score,n);
        if(n===3)await reload();
        await frames(14);
        earned+=n;
        const landed=await read();
        assert(landed.ground&&!landed.flip);
        assert.deepEqual([landed.earned,landed.gold,landed.coins,landed.shot.goal],[earned,start.gold+n,start.coins+n,target]);
        if(n===1){
          const heard=await page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&
            ['boulder-roll','braid-cross','boulder-drive','anvil-smash'].includes(a.name)).map(a=>a.name));
          assert.deepEqual(heard,hard?[]:['boulder-roll','braid-cross','boulder-drive','anvil-smash']);
        }
        if(n===2){
          await reload();
          for(const size of [{width:640,height:320},viewport]){
            await page.setViewportSize(size);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),landed);await shot('roll-'+size.width);
          }
        }
        await h.touchApproach(page,target-19);
        const rolling=await read();
        assert.equal(rolling.cue,n===3?'Shell heading for the tree':'Shell heading for the rock');
        assert.equal(rolling.shot.hit,undefined);
        await meters(target-12);
        const smashed=await read();
        assert(smashed.shot.hit!=null&&smashed.hp===3);
        assert(await page.evaluate(m=>{
          const s=grimRun.scene.scenes[0];
          const x=s.startX+m*GRIM_CONFIG.pxPerMeter;
          return s.player.shellShot.x===x&&!s.obstacles.some(o=>o.x===x&&!o.destroyed);
        },target));
        await shot('impact-'+n);
      }
      await h.touchApproach(page);
      const finish=await read();
      console.log('Forest clearing',hard,finish);
      assert.deepEqual([finish.hp,finish.souls,finish.earned],[3,2,earned]);
      if(before)continue;
      await h.checkArenaLayout(page);await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert((await page.locator('#campaign-detail').innerText()).includes('Shell Flip · 6 Gold'));
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await meters(30);await lowCut(1,true);await meters(53);
      const miss=await read();
      assert(miss.ground&&!miss.flip&&!miss.earned&&!miss.shot);
      await h.touchApproach(page,100);
      assert.equal((await read()).hp,3);
      assert.deepEqual(errors,[]);
      console.log('Cleared and replayed',hard,receipt);
    }catch(e){console.error('Shell Flip',hard,errors,await read().catch(()=>null));await shot('error').catch(()=>{});throw e;}
    finally{await ctx.close();}
  }
};

// Reuse a real approach at each refresh rate. Both edges of every gold
// interval must survive a restored frame, including a held Cut lost on pause.
async function timing(page,m,n){
  const trials=await page.evaluate(({m,n})=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter.trail.flip;
    const base=s.worldSnapshot(),draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play;
    const levels=s.powerManager.levels,old={...levels},pending=c.pendingFeedback.length;
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const reach of [0,3]){
        const tick=()=>s.update(0,1000/hz);
        const check=(ok,why)=>{if(!ok)throw Error(JSON.stringify({m,hz,slow,reach,why,
          distance:s.distance,hp:s.player.hp,a:s.player.shellFlip,cue:f.cue(),gold:s.goldCollected}));};
        s.applyRewindSnapshot(base);levels.deathsDelay=slow;levels.soulCleave=reach;
        const frames=[];
        for(let i=0;i<2*hz&&s.distance<m+6;i++){
          if(c.encounter.trail.spike.approach()?.ready)frames.push(s.worldSnapshot());
          tick();
        }
        check(frames.length>=hz*.31,'short approach');
        for(const launch of [frames[0],frames.at(-1)]){
          s.applyRewindSnapshot(launch);s.startSlide();s.ui.heldKeys.add('KeyA');s.attack();
          const windows=Array.from({length:n},()=>[]);
          for(let i=0;i<4*hz;i++){
            tick();
            const a=s.player.shellFlip;
            if(!a){if(s.player.lastShell===m)break;continue;}
            const k=Number(f.cue().text.match(/Release Cut · ×(\d)/)?.[1]);
            if(k)windows[k-1].push(s.worldSnapshot());
          }
          s.ui.heldKeys.delete('KeyA');
          check(s.player.grounded&&!s.player.shellShot&&s.goldCollected===launch.goldCollected,'overrun');
          count++;
          for(const [i,window] of windows.entries()){
            check(window.length>=hz*.30,'short catch '+(i+1));
            for(const snap of [window[0],window.at(-1)]){
              s.applyRewindSnapshot(snap);
              const frozen=JSON.stringify(snap.player.shellFlip);
              check(f.cue().text==='Tap Cut · ×'+(i+1),'resume cue');
              s.jump();s.startSlide();s.attack();s.attackEnd();s.attackEnd();
              const dropped=s.worldSnapshot();
              for(let pass=0;pass<2;pass++){
                if(pass)s.applyRewindSnapshot(dropped);
                for(let j=0;j<.39*hz;j++)tick();
                check(s.player.grounded&&!s.player.shellFlip&&s.player.hp===3,'landing');
                check(s.goldCollected===snap.goldCollected+i+1&&s.coinCount===snap.coinCount+i+1,'payout');
                check(!!s.player.shellShot===(i+1===n),'full set only');
                check(JSON.stringify(snap.player.shellFlip)===frozen,'rewrote frame');
                count++;
              }
            }
          }
        }
      }
    }finally{
      s.ui.heldKeys.delete('KeyA');Object.assign(levels,old);
      s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;c.pendingFeedback.length=pending;
      GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return count;
  },{m,n});
  assert.equal(trials,32*(1+4*n));
  console.log('Shell Flip timing and Rewind',m,trials);
}
