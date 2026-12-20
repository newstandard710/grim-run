'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const errors=[];
    ctx.on('page',tab=>tab.on('pageerror',e=>errors.push(e.message)));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const meters=m=>h.advance(page,'meters',m);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {enabled:s.campaign.shardChase,m:s.distance,hp:p.hp,souls:s.soulCount,gold:s.goldCollected,
        caught:p.guardsCaught,blocks:p.guardsBroken,shield:p.guardShell,shards:p.shards,
        count:p.shardChases||0,cue:s.ui.trailWarning,result:p.trailResult};
    });
    const audio=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('shard-')).map(a=>a.name));
    const reopen=async()=>{
      const before=await read();
      await tap('pause-btn');await page.close();
      page=await ctx.newPage();await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),before);
      await observe(page);
    };
    const earn=async m=>{
      await h.touchApproach(page,m-26);await meters(m-10);
      await h.holdControl(page,'slide',()=>meters(m+4));
      await meters(m+(hard?9:11));
      assert.equal((await read()).cue,'Cut now for a shield');
      await tap('attack-btn');await frames(16);
      assert((await read()).shield);
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await earn(294);
      await h.touchApproach(page,hard?389:358);
      await meters(hard?393:367);
      const broken=await read();
      console.log('First block',hard,broken);
      assert(broken.enabled&&broken.shards&&!broken.shards.low&&!broken.shield&&broken.hp===3);
      if(process.argv.includes('--timing'))await timing(page);
      await observe(page);
      await frames(21);
      assert(await page.locator('#jump-btn.lesson-ready').isVisible());
      await shot('high');
      await h.holdControl(page,'jump',26);
      assert((await read()).shards?.first);
      assert.deepEqual(await audio(),hard?[]:['shard-catch']);
      if(!hard)await reopen();
      await frames(22);
      assert(await page.locator('#slide-btn.lesson-ready').isVisible());
      await shot('low');
      await h.holdControl(page,'slide',21);
      const repaired=await read();
      assert(repaired.shield?.restored&&repaired.count===1&&repaired.caught===1);
      assert.deepEqual(await audio(),hard?[]:['shard-join']);
      await shot('repaired');
      await meters(450);
      const spent=await read();
      console.log('Rebuilt shield blocked the branch',hard,spent);
      assert.deepEqual([spent.hp,spent.souls,spent.blocks,spent.shield,spent.shards],[3,2,2,undefined,undefined]);
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await earn(1302);await meters(1374);
      const reverse=await read();
      console.log('Reverse order',hard,reverse);
      assert(reverse.shards?.low);
      if(process.argv.includes('--timing'))await timing(page);
      await frames(11);
      assert(await page.locator('#slide-btn.lesson-ready').isVisible());
      await shot('reverse');
      await page.keyboard.down('ArrowDown');await frames(30);await page.keyboard.up('ArrowDown');
      await frames(6);
      assert((await read()).shards?.first);
      if(hard)await reopen();
      await page.keyboard.down('ArrowUp');await frames(26);await page.keyboard.up('ArrowUp');
      await frames(10);
      const second=await read();
      console.log('Second repair',hard,second);
      assert(second.shield?.restored&&second.count===2&&second.caught===2);
      await h.runForest(page);await h.untilBossPhase(page,'wind');
      assert((await read()).shield?.restored);
      await h.holdControl(page,'right',hard?25:32);
      await h.untilBossPhase(page,'open',80);
      const guard=await read();
      assert.deepEqual([guard.hp,guard.blocks,guard.shield,guard.shards],[3,4,undefined,undefined]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      assert.match(await page.locator('#campaign-detail').innerText(),/Shields rebuilt 2/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).count,0);
      // On replay, miss either the high catch or the landing. A partial
      // shield cannot rescue the runner at the next branch.
      await earn(294);await h.touchApproach(page,hard?389:358);
      await meters(hard?393:367);await frames(21);
      if(!hard)await h.holdControl(page,'jump',26);
      await meters(450);
      const missed=await read();
      assert.deepEqual([missed.hp,missed.blocks,missed.count,missed.shield,missed.shards],
        [2,1,0,undefined,undefined]);
      assert.deepEqual(errors,[]);
      console.log('Guardian block, clear and replay',hard,receipt);
    }catch(e){console.error('Last frame',await read().catch(()=>null),errors);await shot('error').catch(()=>{});throw e;}
    finally{await ctx.close();}
  }
};

// Replay both real collisions through the player clock. A missed half
// must leave the original block spent, including after restoring a frame.
async function timing(page){
  const report=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),draw=s.drawScene,save=c.save;
    const levels=s.powerManager.levels,delay=levels.deathsDelay,book=structuredClone(c.recording);
    const leap=s.runLoadout.levels.deathsLeap,pending=c.pendingFeedback.length;
    const play=GRIM_ACTION_AUDIO.play,errors=[],reverse=base.player.shards.low;
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const jump of [0,1,2,3])
        for(const path of ['early','middle','late','first only','miss']){
          s.applyRewindSnapshot(base);
          const p=s.player,start=p.shards.at;
          levels.deathsDelay=slow;s.runLoadout.levels.deathsLeap=jump;
          const until=t=>{for(let i=0;i<2*hz&&s.elapsed-start<t-1e-6;i++)s.update(0,1000/hz);};
          const win=path!=='first only'&&path!=='miss';
          if(path!=='miss'){
            if(reverse){
              until(.19);s.startSlide();until(.67);s.endSlide();
            }else{
              until(path==='early' ? .25 : path==='late' ? .56 : .4);s.jump();until(.82);s.jumpEnd();
            }
            if(!p.shards?.first)errors.push({hz,slow,jump,path,reason:'first'});
            if(win){
              if(path==='middle')s.applyRewindSnapshot(s.worldSnapshot());
              if(reverse){
                until(path==='early' ? .70 : path==='late' ? .98 : .84);s.jump();until(1.39);s.jumpEnd();
              }else{
                until(1.13);s.startSlide();until(1.62);s.endSlide();
              }
            }
          }
          until(1.8);
          const now=s.player;
          if(now.shards||!!now.guardShell?.restored!==win||now.hp!==base.player.hp||base.player.shards.first||
             (now.shardChases||0)!==(base.player.shardChases||0)+Number(win))
            errors.push({hz,slow,jump,path,reason:'outcome',shield:now.guardShell,shards:now.shards});
          trials++;
        }
    }finally{
      levels.deathsDelay=delay;s.runLoadout.levels.deathsLeap=leap;
      s.applyRewindSnapshot(base);c.recording=book;c.pendingFeedback.length=pending;
      c.save=save;GRIM_ACTION_AUDIO.play=play;s.drawScene=draw;s.refreshHud();s.drawScene();
    }
    return {reverse,trials,failed:errors.length,errors:errors.slice(0,8)};
  });
  console.log('Shard Chase timing',JSON.stringify(report));
  assert.equal(report.failed,0);
}
