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
    const meters=m=>h.advance(page,'meters',m),wait=(phase,ms)=>h.untilBossPhase(page,phase,ms);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-ram-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,b=s.campaign.guardian;
      return {hp:p.hp,gold:s.goldCollected,souls:s.soulCount,m:s.distance,at:s.elapsed,shield:!!p.guardShell,
        damage:p.ramDamage,boss:b?.hp,ms:b?.ms,phase:b?.phase,plates:b?.bark,run:b?.runUp,
        cue:b?s.campaign.encounter.grove.prompt.text:s.ui.trailWarning};
    });
    const heard=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name==='burr-ram').length);
    const reopen=async()=>{
      const before=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);await observe(page);
      assert.deepEqual(await read(),before);
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),'0.106.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,268);await meters(284);
      assert.equal((await read()).cue,'Slide under for a shield');
      await h.holdControl(page,'slide',()=>meters(298));
      await meters(hard?303:305);
      assert.equal((await read()).cue,'Cut now for a shield');
      await tap('attack-btn');await frames(16);
      assert((await read()).shield);
      await h.runForest(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.runForest(page);await h.checkArenaLayout(page);
      await wait('wind',1650);
      const approach=await read(),max=hard?9:7;
      console.log('Approach',hard,approach);
      assert.equal(approach.cue,'Run right at takeoff');
      assert(approach.shield&&approach.hp===3&&approach.boss===max);
      await wait('bound');await observe(page);
      assert.equal((await read()).cue,'Hold right to ram');
      assert.equal(await page.locator('#controls').getAttribute('data-forest-aim'),'right');
      await shot('ready');
      if(process.argv.includes('--timing'))await timing(page);
      if(hard){
        await page.keyboard.down('ArrowRight');await frames(6);
        await page.keyboard.up('ArrowRight');await reopen();
        await page.keyboard.down('ArrowRight');await frames(16);
        await page.keyboard.up('ArrowRight');
      }else await h.holdControl(page,'right',async()=>{
        await frames(14);assert.equal((await read()).cue,'Keep running · Ram ×3');
        await shot('run');await frames(13);
      });
      const hit=await read();
      console.log('Impact',hard,hit);
      assert.deepEqual([hit.phase,hit.boss,hit.hp,hit.shield,hit.damage,hit.plates.length],
        ['snag',max-3,3,false,3,3]);
      assert.equal(hit.cue,'Burr Ram · −3');assert.equal(await heard(),hard?0:1);
      await shot('impact');
      if(!hard)await reopen();
      await wait('open',410);
      assert.equal((await read()).cue,'Tap Cut · heartwood');
      assert.equal(await heard(),0,'no second impact on reload');
      await shot('heart');await tap('attack-btn');await frames(47);
      assert.equal((await read()).cue,'Tap Cut · Break heartwood');
      await tap('attack-btn');await frames(22);
      assert.equal((await read()).boss,max-6);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert.match(await page.locator('#campaign-detail').innerText(),/Burr Ram · 3 damage/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      console.log('Clear',hard,receipt);
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();
      assert(!replay.damage&&!replay.shield&&replay.hp===3);
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Burr Ram',errors,await read().catch(()=>null));throw e;}
    finally{await ctx.close();}
  }
};

async function timing(page){
  const results=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    const counts=[0,0,0,0],errors=[];
    let replays=0;
    const run=on=>on?s.ui.pressHold('right','ram-test'):s.ui.releaseHold('right','ram-test');
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [false,true]){
        const step=()=>s.update(0,1000/hz);
        s.applyRewindSnapshot(base);
        if(slow)s.player.focusMs=1300;
        // Record the passive crossing, then run from progressively later
        // frames. All inputs must share one original shield and health bar.
        const starts=[];
        while(s.player.guardShell&&starts.length<3*hz){
          starts.push(s.worldSnapshot());step();
        }
        if(s.player.guardsBroken!==1||s.player.ramDamage)errors.push({hz,slow,passive:true});
        counts[0]++;
        for(const fraction of [0,.3,.55,.72,.85,.95]){
          const a=starts[Math.floor(fraction*starts.length)];
          s.applyRewindSnapshot(a);run(true);
          let before;
          for(let i=0;i<hz*3&&s.player.guardShell;i++){before=s.worldSnapshot();step();}
          const damage=s.player.ramDamage;
          if(!damage||fraction===0&&damage!==3||s.player.hp!==3||
             c.guardian.hp!==base.guardian.hp-damage||!a.player.guardShell)
            errors.push({hz,slow,fraction,damage});
          else counts[damage]++;
          s.applyRewindSnapshot(before);step();run(false);
          if(s.player.ramDamage!==damage||c.guardian.hp!==base.guardian.hp-damage||
             c.guardian.bark.length!==damage||s.player.guardShell)errors.push({hz,slow,fraction,replay:true});
          replays++;
        }
      }
    }finally{
      run(false);s.applyRewindSnapshot(base);c.pendingFeedback.length=pending;
      GRIM_ACTION_AUDIO.play=play;s.drawScene=draw;c.save=save;s.drawScene();
    }
    return {counts,replays,errors};
  });
  console.log('Passive blocks, hits by damage and Rewind',results);
  assert.deepEqual(results.errors,[]);assert(results.counts.every(n=>n>0));
}
