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
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-guard-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {enabled:s.campaign.burrGuard,m:s.distance,hp:p.hp,shell:p.guardShell,caught:p.guardsCaught,
        blocked:p.guardsBroken,seed:p.thorn?.burr,damage:s.lastDamage?.source,phase:s.campaign.guardian?.phase,
        gold:s.goldCollected,souls:s.soulCount,cue:document.querySelector('#trail-warning').textContent};
    });
    const sounds=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('burr-')).map(a=>a.name));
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
    const dodge=async m=>{
      await h.touchApproach(page,m-26);
      assert.equal((await read()).cue,'Shield seed · Get ready to slide');
      // Follow the first actionable cue. A slide started on the advance
      // warning would run out before the knot reached the player.
      await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],prompt=document.querySelector('#trail-warning');
        for(let i=0;i<50&&prompt.textContent!=='Slide under for a shield';i++)s.update(0,1000/60);
      });
      assert.equal((await read()).cue,'Slide under for a shield');
      await h.holdControl(page,'slide',()=>meters(m+4));
      if(process.argv.includes('--timing'))await timing(page);
      await meters(m+(hard?9:11));
      const ready=await read();
      assert.equal(ready.cue,'Cut now for a shield');
      assert(await page.locator('#attack-btn.lesson-ready').isVisible());
      await shot(m+'-ready');
    };
    const catchSeed=async(m,n)=>{
      await dodge(m);
      await page.evaluate(()=>{cueAudit.starts.length=0;});
      await tap('attack-btn');await frames(15);
      const contact=await read();
      assert(contact.shell&&contact.caught===n&&contact.seed==='guard');
      assert.deepEqual(await sounds(),hard?[]:['burr-catch']);
      await shot(m+'-cut');
      if(n===1&&!hard)await reopen();
      await meters(m+32);
      await shot(m+'-held');
      console.log('Caught',hard,await read());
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
      await observe(page);
      await catchSeed(294,1);
      const first=await read();
      assert.deepEqual([first.enabled,first.hp,first.gold,first.souls],[true,3,3,2]);
      if(hard)await h.touchApproach(page,389);
      await meters(hard?396:370);
      const spent=await read();
      assert.deepEqual([spent.blocked,spent.shell,spent.hp,spent.damage],[1,undefined,3,undefined]);
      assert.deepEqual(await sounds(),hard?[]:['burr-block']);
      await shot('block');
      await meters(450);
      assert.equal((await read()).hp,2,'the next branch costs a heart');
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await catchSeed(1302,2);
      if(!hard){
        await meters(1380);
        assert.equal((await read()).blocked,2);
        await catchSeed(2400,3);
      }
      await h.touchApproach(page);
      await h.untilBossPhase(page,'wind');
      assert((await read()).shell);
      if(hard)await reopen();
      await h.holdControl(page,'right',hard?25:32);
      await shot('wind');
      await h.untilBossPhase(page,'open',80);
      const after=await read();
      console.log('Guardian',hard,after);
      assert.deepEqual([after.hp,after.shell,after.blocked],[2,undefined,hard?2:3]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert((await page.locator('#campaign-detail').innerText()).includes('Burr Guard · '+after.blocked+' blocked'));
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      console.log('Clear',hard,receipt);
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).caught,undefined);
      await dodge(294);
      if(!hard){
        await meters(309);
        await h.holdControl(page,'jump',33);
      }
      await meters(326);
      const replay=await read();
      assert.deepEqual([replay.hp,replay.seed,replay.shell],[hard?2:3,hard?'hit':'clear',undefined]);
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Burr Guard',viewport,errors,await read().catch(()=>null));throw e;}
    finally{await ctx.close();}
  }
};
async function timing(page){
  const summary=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,t=c.encounter.trail,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,levels=s.powerManager.levels,original={...levels};
    const pending=c.pendingFeedback.length,play=GRIM_ACTION_AUDIO.play;
    const errors=[],times=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const delay of [0,4])for(const cleave of [0,2])for(const low of [false,true]){
        const dt=1000/hz,step=()=>s.update(0,dt);
        levels.deathsDelay=delay;levels.soulCleave=cleave;
        s.applyRewindSnapshot(base);
        if(delay)s.player.slowMs=1500;
        if(low)s.startSlide();
        const waiting=[];
        for(let i=0;i<hz*2&&!s.player.thorn?.burr;i++){
          if(t.cue()?.text==='Cut now for a shield')waiting.push(s.worldSnapshot());
          else if(waiting.length)break;
          step();
        }
        times.push(Math.round(waiting.length*dt));
        for(const [i,snap] of waiting.entries()){
          s.applyRewindSnapshot(snap);
          const p=s.player;
          if(low)p.holdSlide=true;
          s.attack();
          for(let j=0;j<Math.ceil(300/dt);j++)step();
          trials++;
          if(!p.guardShell||p.thorn?.burr!=='guard'||p.hp!==base.player.hp||
             p.guardsCaught!==(base.player.guardsCaught||0)+1||snap.player.guardShell)
            errors.push({hz,delay,cleave,low,i,m:snap.distance,dx:t.roller(p.thorn).x-p.x,hp:p.hp});
        }
      }
    }finally{
      s.applyRewindSnapshot(base);
      for(const k of ['deathsDelay','soulCleave']){
        if(original[k]===undefined)delete levels[k];else levels[k]=original[k];
      }
      c.pendingFeedback.length=pending;GRIM_ACTION_AUDIO.play=play;
      s.drawScene=draw;c.save=save;s.drawScene();
    }
    return {trials,fastest:Math.min(...times),slowest:Math.max(...times),failed:errors.length,errors:errors.slice(0,8)};
  });
  console.log('Burr Guard timing',JSON.stringify(summary));
  assert(summary.fastest>=180);assert.equal(summary.failed,0);
}
