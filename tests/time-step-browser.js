'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(120000);
    const errors=[];
    ctx.on('page',tab=>tab.on('pageerror',e=>errors.push(e.message)));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const wait=(phase,ms)=>h.untilBossPhase(page,phase,ms);
    const time=()=>hard?page.keyboard.press('f'):tap('crossbow-btn');
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-step-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,b=c.guardian,p=s.player;
      return {hp:p.hp,x:p.x,phase:b?.phase,ms:b?.ms,boss:b?.hp,plates:b?.bark.length,
        gold:s.goldCollected,souls:s.soulCount,steps:p.timeSteps,damage:p.stepDamage,
        uses:p.focusUses,clock:s.ui.forestTime,cue:c.encounter.grove.prompt?.text};
    });
    const heard=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('step-')).map(a=>a.name));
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
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),'0.91.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.runForest(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.runForest(page);await h.checkArenaLayout(page);
      await wait('wind',350);
      if(!hard)await h.holdControl(page,'right',6);
      await cut();await wait('hoof',60);
      const start=await read(),hp=hard?8:6;
      console.log('First vine',hard,start);
      assert.deepEqual([start.cue,start.hp,start.clock,start.boss],['Move right for Time Step',3,'ready',hp]);
      if(hard){
        await page.keyboard.down('ArrowRight');await frames(51);await page.keyboard.up('ArrowRight');
      }else await h.holdControl(page,'right',43);
      await wait('burr',hard?275:460);await observe(page);
      if(process.argv.includes('--timing'))await timing(page);
      await time();await frames(36);
      const ready=await read();
      assert.equal(ready.cue,'Tap Time Step');
      assert.equal(ready.clock,'step');
      assert.equal(await page.locator('#crossbow-btn').getAttribute('aria-disabled'),'false');
      await shot('ready');
      if(hard)await reopen();
      await time();await frames(6);
      const crossed=await read();
      console.log('Step',crossed);
      assert(crossed.x<ready.x-100);
      assert.deepEqual([crossed.cue,crossed.hp,crossed.boss,crossed.steps,crossed.uses,crossed.clock],
        ['Cut the heart · ×2',3,hp,1,1,'empty']);
      await shot('heart');
      const sounds=await heard();
      if(!hard)await reopen();
      await cut();await frames(13);await shot('impact');await frames(19);
      const hit=await read();
      console.log('Impact',hit);
      assert.deepEqual([hit.hp,hit.boss,hit.plates,hit.damage,hit.gold,hit.souls,hit.cue],
        [3,hp-2,3,2,start.gold,start.souls,'Time Step · −2']);
      assert.deepEqual(sounds.concat(await heard()),hard?[]:['step-through','step-strike']);
      await wait('wind');await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert.match(await page.locator('#campaign-detail').innerText(),/Time Step · 2 damage/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      console.log('Clear',hard,receipt);
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();
      assert(!replay.damage&&!replay.uses&&!replay.steps&&replay.hp===3);
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Time Step',errors,await read().catch(()=>null));throw e;}
    finally{await ctx.close();}
  }
};

async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    let hits=0,misses=0,rewinds=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const dir of [1,-1]){
        const tick=()=>s.update(0,1000/hz);
        s.applyRewindSnapshot(base);
        const b=c.guardian;
        if(dir!==b.dir){
          s.player.x=2*f.world(b,.5)-s.player.x;
          b.dir=dir;b.anchor=1-b.anchor;b.facing=-b.facing;
        }
        const check=(ok,why)=>{if(!ok)throw Error(JSON.stringify({hz,dir,why,b:c.guardian}));};
        check(s.fireCrossbow()&&!s.fireCrossbow(),'early repeat');
        const ready=[];
        for(let i=0;i<hz*2&&s.player.hp===base.player.hp;i++){
          f.trail.syncButton();
          if(s.ui.forestTime==='step')ready.push(s.worldSnapshot());
          tick();
        }
        check(ready.length&&s.player.hp===base.player.hp-1&&!s.fireCrossbow(),'miss');misses++;
        for(const frame of [ready[0],ready.at(-1)]){
          s.applyRewindSnapshot(frame);
          check(s.fireCrossbow()&&!s.fireCrossbow(),'cross once');
          const landed=s.worldSnapshot();
          for(const delay of [0,.27,.49,1]){
            s.applyRewindSnapshot(landed);
            for(let i=0;i<delay*hz;i++)tick();
            if(delay<1)s.attack();
            for(let i=0;i<.29*hz;i++)tick();
            const expected=delay<1?2:0;
            check((s.player.stepDamage||0)===expected&&c.guardian.hp===base.guardian.hp-expected&&
              s.player.hp===base.player.hp&&!landed.guardian.step.damage&&!frame.player.timeSteps,'strike '+delay);
            if(expected)hits++;else misses++;
            rewinds++;
          }
        }
      }
    }finally{
      s.applyRewindSnapshot(base);c.pendingFeedback.length=pending;
      GRIM_ACTION_AUDIO.play=play;s.drawScene=draw;c.save=save;s.drawScene();
    }
    return {hits,misses,rewinds};
  });
  console.log('Time Step timing',result);
  assert.deepEqual(result,{hits:48,misses:24,rewinds:64});
}
