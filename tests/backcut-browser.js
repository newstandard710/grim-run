'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const errors=[];
    ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
    let page=await ctx.newPage();
    const frames=n=>h.advance(page,'frames',n),meters=m=>h.advance(page,'meters',m);
    const tap=id=>page.locator('#'+id).tap();
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {enabled:s.campaign.backcut,m:s.distance,hp:p.hp,gold:s.goldCollected,souls:s.soulCount,
        hits:p.backcuts,split:p.maskSplit,face:s.playerFacing,wraith:p.wraith,low:p.sliding,
        cue:document.querySelector('#trail-warning').textContent};
    });
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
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
    const ready=async(front=false)=>{
      assert.equal((await read()).cue,front?'Cut ahead for another Gold':'Cut behind you');
      assert(await page.locator('#attack-btn.lesson-ready').isVisible());
    };
    const sounds=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&/^(wraith-|mask-)/.test(a.name)).map(a=>a.name));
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
      await h.touchApproach(page,158);
      assert.equal((await read()).cue,'Behind you · Cut on gold');
      if(process.argv.includes('--timing'))await timing(page);
      await meters(168);await ready();await shot('ready');
      const start=await read();
      assert.equal(start.enabled,true);
      await tap('attack-btn');await frames(2);
      assert.equal((await read()).face,-1);
      if(!hard)await reopen();
      await frames(6);await shot('hit');
      await meters(178);
      assert.equal((await read()).gold,start.gold+1);
      await meters(185);
      const first=await read();
      // The trail also supplies its usual pickup at 185 m.
      assert.deepEqual([first.hits,first.gold,first.hp,first.face],[1,start.gold+2,3,1]);
      assert.deepEqual(await sounds(),hard?[]:['wraith-cut']);
      console.log('First backcut',hard,first);
      await h.touchApproach(page,460);
      assert.equal((await read()).cue,'Hold Slide for a low cut');
      if(process.argv.includes('--timing'))await timing(page);
      const touch=await ctx.newCDPSession(page);
      const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
      try{
        const slide=await h.controlPoint(page,'slide'),cut=await h.controlPoint(page,'attack',2);
        await send('touchStart',slide);
        await meters(470);await ready();await shot('low');
        assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].holdingUnderOverhang()),false,
          'a wraith cannot extend the clearance of the previous branch');
        await send('touchStart',slide,cut);await send('touchEnd');
        await frames(6);await shot('low-hit');
        assert.doesNotMatch((await read()).cue,/vault/i);
      }finally{await touch.detach();}
      await meters(483);
      const low=await read();
      console.log('Low',hard,low);
      assert.deepEqual([low.hits,low.hp,low.souls],[2,3,2]);
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,1400);
      if(process.argv.includes('--timing'))await timing(page);
      await meters(1410);
      await ready();await shot('third');
      const before=await read();
      await tap('attack-btn');await frames(13);
      const flight=await read();
      assert.deepEqual([flight.hits,flight.gold,flight.split],[3,before.gold+1,undefined]);
      assert(flight.wraith.hit>1410);
      if(hard)await reopen();
      await meters(flight.wraith.hit+6);await shot('flight');
      if(process.argv.includes('--timing'))await timing(page);
      await meters(flight.wraith.hit+14);await ready(true);await shot('ahead');
      await tap('attack-btn');await frames(5);assert.equal((await read()).face,1);
      await meters(1445);
      const pair=await read();
      console.log('Mask',hard,pair);
      assert.deepEqual([pair.hits,pair.gold,pair.split,pair.hp],[3,before.gold+2,true,3]);
      assert.deepEqual(await sounds(),hard?[]:['wraith-cut','wraith-call','wraith-cut','wraith-call','wraith-cut','mask-split']);
      await h.touchApproach(page);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert((await page.locator('#campaign-detail').innerText()).includes('Backcut · 4 Gold'));
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      console.log('Clear',hard,receipt);
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,161);
      await tap('attack-btn');await frames(3);
      assert.equal((await read()).face,1,'early cut still faces forward');
      await meters(185);
      const miss=await read();
      assert.deepEqual([miss.hits,miss.split,miss.gold,miss.hp],[undefined,undefined,first.gold-1,3]);
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Backcut',viewport,errors,await read().catch(()=>null));throw e;}
    finally{await ctx.close();}
  }
};

// Fork the approach at every lit frame. Rewinding must restore both the
// unbroken mask and the wallet even if the last cut triggered a hit stop.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,t=c.encounter.trail,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,levels=s.powerManager.levels,original={...levels};
    const pending=c.pendingFeedback.length,play=GRIM_ACTION_AUDIO.play;
    const low=base.player.wraith.low,front=!!base.player.wraith.hit;
    const times=[],errors=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const delay of [0,4])for(const cleave of [0,2]){
        const dt=1000/hz,step=()=>s.update(0,dt);
        levels.deathsDelay=delay;levels.soulCleave=cleave;
        s.applyRewindSnapshot(base);
        if(delay)s.player.slowMs=1700;
        const ring=[];
        for(let i=0;i<hz*2&&s.player.wraith;i++){
          if(low&&!s.player.holdSlide&&s.distance>=460)s.startSlide();
          if(t.cue()?.control==='attack')ring.push(s.worldSnapshot());
          else if(ring.length)break;
          step();
        }
        times.push(Math.round(ring.length*dt));
        for(const [i,snap] of ring.entries()){
          s.applyRewindSnapshot(snap);
          const p=s.player;
          if(low)p.holdSlide=true;
          s.attack();
          const face=s.playerFacing;
          if(low)s.endSlide();
          for(let j=0;j<Math.ceil(300/dt);j++)step();
          trials++;
          if(face!==(front?1:-1)||s.playerFacing!==1||p.hp!==snap.player.hp||
             s.goldCollected!==snap.goldCollected+1||snap.player.wraith.swing!=null||
             (front?!p.maskSplit:p.backcuts!==(snap.player.backcuts||0)+1))
            errors.push({hz,delay,cleave,i,m:snap.distance,face,hp:p.hp,hits:p.backcuts,gold:s.goldCollected-snap.goldCollected});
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
    return {at:base.distance,trials,fastest:Math.min(...times),slowest:Math.max(...times),
      failed:errors.length,errors:errors.slice(0,5)};
  });
  console.log('Backcut timing',JSON.stringify(result));
  assert(result.fastest>=300);assert.equal(result.failed,0);
}
