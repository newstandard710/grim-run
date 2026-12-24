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
      return {m:s.distance,hp:p.hp,gold:s.goldCollected,souls:s.soulCount,elapsed:s.elapsed,
        x:p.x,loose:s.coins.filter(c=>c.interval!=null&&!c.taken).map(c=>c.x),
        count:p.goldBraids||0,thorn:p.thorn,ground:p.grounded,coins:s.coins.filter(c=>c.knot===p.thorn?.x)};
    });
    const sound=()=>page.evaluate(()=>cueAudit.starts.filter(v=>v.peak>0&&v.name.startsWith('braid-')).map(v=>v.name));
    const restore=async()=>{
      const before=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),before);
      await observe(page);
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),'0.103.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      const cue=()=>page.evaluate(()=>grimRun.scene.scenes[0].ui.trailWarning);
      for(const [i,m] of [111,853,1657].entries()){
        await h.touchApproach(page,m-13);
        if(await page.locator('#vendor-intro-skip').isVisible()){
          await tap('vendor-intro-skip');
          await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
          await h.touchApproach(page,m-13);
        }
        await meters(m-(i===2?9:11.5));
        const before=await read();
        assert(before.ground&&before.thorn?.meters===m&&before.hp===3,JSON.stringify(before));
        if(process.argv.includes('--timing'))await timing(page,m);
        await observe(page);
        await shot(m+'-choice');
        const draw=async()=>{
          await frames(14);await shot(m+'-draw');
          assert.match(await cue(),/Hold Cut/);
          await frames(14);
          assert.equal(await cue(),'Release Cut now');
          assert(await page.locator('#attack-btn.lesson-ready').isVisible());
          await shot(m+'-cross');
        };
        if(hard){
          await page.keyboard.down('a');await draw();
          if(i===0){
            await restore();
            assert.equal(await cue(),'Tap Cut now');
            await page.keyboard.down('a');
          }
          await page.keyboard.up('a');
        }else await h.holdControl(page,'attack',draw);
        await frames(2);
        const tied=await read();
        assert.equal(tied.coins.length,3);
        assert(tied.coins.every(c=>c.lane==='low')&&tied.thorn.tied!=null);
        assert.deepEqual(await sound(),hard?[]:['braid-cross']);
        await shot(m+'-pull');
        if(!hard&&i===0)await restore();
        await meters(m+17);
        const collected=await read();
        console.log('Braid',hard,m,collected.m,collected.gold,collected.count,await cue());
        const loose=before.loose.filter(x=>x>before.x-34&&!collected.loose.includes(x)).length;
        assert.equal(loose,i===2?1:0);
        assert.deepEqual([collected.count,collected.hp,collected.gold-before.gold-loose],[i+1,3,3]);
        if(i)assert.equal(collected.thorn.burr,'broken');
        assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].ui.trailResult),'Gold Braid · 3 Gold');
        assert.deepEqual(await sound(),hard?[]:i===0?['braid-tie']:['braid-cross','braid-tie']);
        await shot(m+'-swept');
      }
      await h.touchApproach(page);
      const arrival=await read();console.log('Guardian',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.souls,arrival.count],[3,2,3]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      assert.match(await page.locator('#campaign-detail').innerText(),/Gold Braids 3\/3/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      const receipt=await h.soulResult(page);
      console.log('Clear',hard,receipt);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).count,0);
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last frame',await read().catch(()=>null),errors);throw e;}
    finally{await ctx.close();}
  }
};

// Use each live approach frame to exercise the blade sweep, pickup boxes
// and Rewind. Restore the race recorder before returning to the touch run.
async function timing(page,m){
  const result=await page.evaluate(m=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,record=structuredClone(c.recording);
    const levels=s.powerManager.levels,old={...levels},errors=[];
    let cases=0,rewinds=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,90,120])for(const slow of ['full','focus','delay'])
        for(const action of ['early','first','last','late','vault']){
          s.applyRewindSnapshot(base);
          const p=s.player,a=p.thorn;
          const step=()=>s.update(0,1000/hz);
          const until=test=>{
            for(let i=0;i<3*hz&&!test();i++)step();
            if(!test())throw Error(JSON.stringify({m,hz,slow,action,a}));
          };
          if(slow==='focus')p.focusMs=1300;
          if(slow==='delay'){levels.deathsDelay=4;p.slowMs=1450;}
          s.ui.heldKeys.add('KeyA');s.attack();
          until(()=>a.braiding);
          if(action==='vault'){s.jump();s.jumpEnd();}
          if(action==='first')until(()=>c.encounter.trail.braid.ready(a));
          if(action==='last')until(()=>p.x-a.launch>=132-s.speed/hz);
          if(action==='late')until(()=>p.x-a.launch>132);
          s.ui.heldKeys.delete('KeyA');s.attackEnd();
          const success=action==='first'||action==='last';
          const tied=s.worldSnapshot();
          for(const replay of success?[false,true]:[false]){
            if(replay){s.applyRewindSnapshot(tied);rewinds++;}
            until(()=>s.distance>=m+18);
            const loose=base.coins.filter(c=>c.interval!=null&&!c.taken&&c.x>base.player.x-34&&
              !s.coins.some(other=>other.x===c.x&&!other.taken)).length;
            const earned=s.goldCollected-base.goldCollected-loose;
            const count=(s.player.goldBraids||0)-(base.player.goldBraids||0);
            if(earned!==(success?3:action==='vault'?2:1)||count!==Number(success)||
              s.player.hp!==base.player.hp||!!a.tied!==success)
              errors.push({m,hz,slow,action,replay,earned,count,hp:s.player.hp});
          }
          cases++;
        }
    }finally{
      s.ui.heldKeys.delete('KeyA');s.drawScene=draw;c.save=save;c.recording=record;
      for(const id of Object.keys(levels))delete levels[id];
      Object.assign(levels,old);
      s.applyRewindSnapshot(base);s.updateTrailFeedback(false);s.drawScene();
    }
    return {m,cases,rewinds,errors};
  },m);
  console.log('Timing',result);
  assert.deepEqual(result.errors,[]);
}
