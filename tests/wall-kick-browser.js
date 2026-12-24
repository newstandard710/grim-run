'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('page',tab=>tab.on('pageerror',e=>errors.push(e.message)));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const meters=n=>h.advance(page,'meters',n);
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {m:s.distance,hp:p.hp,souls:s.soulCount,gold:s.goldCollected,kicks:p.wallKicks||0,
        wall:p.wall,kick:p.kick,ground:p.grounded,gales:p.gales||0,cue:s.ui.trailWarning};
    });
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-wall-'+name+'.png'});
    };
    const reopen=async()=>{
      const before=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),before.wall?{...before,cue:'Tap Jump to kick'}:before);
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),'0.110.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      const rocks=hard?[70,1375,2318]:[70,368,977,1375,1830,2318];
      for(const [i,m] of rocks.entries()){
        await h.touchApproach(page,m-16);
        if(await page.locator('#vendor-intro-skip').isVisible()){
          await tap('vendor-intro-skip');
          await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
          await h.touchApproach(page,m-16);
        }
        if(process.argv.includes('--timing')&&m===70)await timing(page);
        if(m===70)await observe(page);
        await meters(m-2.8);
        const start=await read();
        assert.equal(start.hp,3);
        assert.equal(start.cue,'Hold Jump at the rock');
        const low=m===977||m===1830||hard&&m===1375;
        const brace=async()=>{
          await frames(low?7:m===70?21:18);
          const a=await read();
          assert(a.wall&&a.hp===3&&a.kicks===i);
          assert.equal(a.cue,low?'Release Jump or hold for gold':'Release for a high kick');
          assert(await page.locator('#jump-btn.lesson-ready').isVisible());
          if(m===70)await shot('plant');
        };
        if(hard){
          await page.keyboard.down('ArrowUp');await brace();
          if(m===70){await reopen();await observe(page);await page.keyboard.down('ArrowUp');}
          await page.keyboard.up('ArrowUp');
        }else await h.holdControl(page,'jump',brace);
        await frames(9);
        const kick=await read();
        assert(!kick.wall&&kick.kick?.high===!low&&kick.kicks===i+1);
        if(m===70){
          const heard=await page.evaluate(()=>cueAudit.starts.filter(s=>s.name.startsWith('wall-')&&s.peak>0).map(s=>s.name));
          assert.deepEqual(heard,hard?[]:['wall-plant','wall-ready','wall-kick']);
          await shot('launch');
          if(!hard)await reopen();
        }
        if(m===368||m===2318){
          await frames(3);
          await tap('attack-btn');await frames(10);
          assert(await page.evaluate(()=>grimRun.scene.scenes[0].player.gale?.sent>0));
          await shot('gale-'+m);
        }
        await meters(m+(low?15:24));
        const exit=await read();
        console.log('Wall Kick',hard,m,exit);
        assert(exit.ground&&!exit.kick&&exit.hp===3);
        if(m===70)assert.equal(exit.souls,1);
      }
      await h.touchApproach(page);
      const finish=await read();
      assert.deepEqual([finish.hp,finish.souls,finish.kicks,finish.gales],[3,2,rocks.length,hard?1:2]);
      await h.checkArenaLayout(page);await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert((await page.locator('#campaign-detail').innerText()).includes('Wall Kicks '+rocks.length));
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).kicks,0);
      assert.deepEqual(errors,[]);
      console.log('Cleared and replayed',finish,receipt);
    }catch(e){console.error('Wall Kick',errors,await read().catch(()=>null));await shot('error').catch(()=>{});throw e;}
    finally{await ctx.close();}
  }
};

// Start each timing trial from the untouched approach. Rewind clears held
// inputs, so a fresh press and release must work from a braced snapshot.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),draw=s.drawScene;
    const save=c.save,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    const levels=s.powerManager.levels,delay=levels.deathsDelay,rank=s.runLoadout.levels.deathsLeap;
    let kicks=0,slips=0,replays=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,1550])for(const leap of [0,3]){
        const tick=()=>s.update(0,1000/hz);
        const check=(ok,why)=>{if(!ok)throw Error(JSON.stringify({hz,slow,leap,why,m:s.distance,
          hp:s.player.hp,wall:s.player.wall,kick:s.player.kick}));};
        s.applyRewindSnapshot(base);
        s.player.openingGateX=-1;
        levels.deathsDelay=slow?4:0;s.runLoadout.levels.deathsLeap=leap;
        // Take off on the last whole frame before the face.
        s.player.slowMs=slow;
        const step=s.speed/hz*(slow?s.powerManager.slowEffect().multiplier:1);
        for(let i=0;i<hz*3&&s.forestRoute.first-s.player.x>22+step;i++)tick();
        s.jump();for(let i=0;i<4&&!s.player.wall;i++)tick();
        check(s.player.wall,'plant');
        const plant=s.worldSnapshot(),original=JSON.stringify(plant.player.wall);
        for(let i=0;i<hz*.8;i++)tick();
        check(!s.player.wall&&!s.player.kick&&s.player.hp===2&&s.player.heartCrow,'slip');
        slips++;
        for(const wait of [0,.15,.33,.61]){
          s.applyRewindSnapshot(plant);s.jump();
          for(let i=0;i<Math.floor(wait*hz);i++)tick();
          s.jumpEnd();
          check(s.player.kick?.high===(wait===.33),'height '+wait);
          const launch=s.worldSnapshot();
          for(const replay of [false,true]){
            if(replay){s.applyRewindSnapshot(launch);replays++;}
            for(let i=0;i<hz*1.2;i++)tick();
            check(s.player.wallKicks===1&&s.player.grounded&&!s.player.kick&&
              s.player.hp===3&&s.distance>78,'landing '+wait);
            kicks++;
          }
          check(JSON.stringify(plant.player.wall)===original&&!plant.player.wallKicks,'mutated rewind');
        }
      }
    }finally{
      levels.deathsDelay=delay;s.runLoadout.levels.deathsLeap=rank;
      s.applyRewindSnapshot(base);c.pendingFeedback.length=pending;
      GRIM_ACTION_AUDIO.play=play;s.drawScene=draw;c.save=save;s.drawScene();
    }
    return {kicks,slips,replays};
  });
  console.log('Wall Kick timing',result);
  assert.deepEqual(result,{kicks:128,slips:16,replays:64});
}
