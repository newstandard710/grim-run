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
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {m:s.distance,hp:p.hp,gold:s.goldCollected,souls:s.soulCount,elapsed:s.elapsed,
        count:p.diveSlides||0,dive:p.dive,cue:s.ui.trailWarning,result:s.ui.trailResult,
        sliding:p.sliding,grounded:p.grounded,vy:p.velocityY,springs:p.springs};
    });
    const sound=()=>page.evaluate(()=>cueAudit.starts.filter(v=>v.peak>0&&v.name.startsWith('dive-')).map(v=>v.name));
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
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),'0.111.0');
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

      for(const [i,m] of [143,581,1576].entries()){
        await h.touchApproach(page,m-16);
        if(await page.locator('#vendor-intro-skip').isVisible()){
          await tap('vendor-intro-skip');
          await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
          await h.touchApproach(page,m-16);
        }
        assert.equal((await read()).hp,3);
        if(process.argv.includes('--timing'))await timing(page,m);
        if(hard){
          await page.keyboard.down('ArrowUp');await frames(16);await page.keyboard.up('ArrowUp');
        }else await h.holdControl(page,'jump',16);
        await shot(m+'-arrow');
        assert.equal((await read()).cue,'Tap Slide to dive');
        assert(await page.locator('#slide-btn.lesson-ready').isVisible());
        if(hard)await page.keyboard.press('ArrowDown');
        else await tap('slide-btn');
        await frames(3);
        const mid=await read();
        assert(mid.dive&&mid.vy>0&&!mid.grounded);
        await shot(m+'-drop');
        if(i===0&&!hard){
          assert.deepEqual(await sound(),['dive-drop']);
          await restore();
        }
        await frames(8);
        const skid=await read();
        console.log('Landing',hard,m,skid);
        assert(skid.dive?.at!=null&&skid.sliding&&skid.grounded);
        await shot(m+'-skid');
        if(i===1&&hard)await restore();
        if(i===1)await tap('jump-btn');
        if(i===2){
          // The landing is a normal low stance. Steer the blade up to the
          // second bud and release to cut the last one on the ground.
          await h.holdControl(page,'attack',()=>h.advance(page,'meters',m+18));
          await h.advance(page,'meters',m+30);
          assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.buds),3);
        }else await h.advance(page,'meters',m+10);
        const after=await read();
        assert.deepEqual([after.hp,after.count],[3,i+1]);
        if(i===1)assert.equal(after.springs,1);
        if(i===0)assert.deepEqual(await sound(),hard?[]:['dive-skid','dive-clear']);
        await shot(m+'-exit');
      }
      await h.touchApproach(page);
      const arrival=await read();console.log('Guardian',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.souls,arrival.count],[3,2,3]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      assert.match(await page.locator('#campaign-detail').innerText(),/Dive Slides 3/);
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

// Exercise the running scene at the two edges of the prompt and beyond it.
// Save during the fall, then replay the landing from the same Rewind frame.
async function timing(page,m){
  const result=await page.evaluate(m=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,d=c.encounter.trail.dive;
    const base=s.worldSnapshot(),recording=structuredClone(c.recording),draw=s.drawScene,save=c.save;
    const levels=s.powerManager.levels,old={...levels},errors=[];
    const jump=s.runLoadout.levels.deathsLeap;
    let trials=0,rewinds=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,90,120])for(const slow of [false,true])for(const leap of [0,3])
        for(const action of ['first','last','late','miss','ground']){
          s.applyRewindSnapshot(base);
          levels.deathsDelay=slow?4:0;
          s.runLoadout.levels.deathsLeap=leap;
          const step=()=>s.update(0,1000/hz);
          const until=test=>{
            for(let n=0;n<4*hz&&!test();n++)step();
            if(!test())throw Error('Timed out at '+s.distance);
          };
          try{
            const lit=()=>d.cue()?.control==='slide';
            if(action==='ground'){
              until(()=>s.distance>=m-4);
              s.startSlide();
            }else{
              s.jump();
              until(lit);
              if(action==='last'){
                let last;
                while(lit()){last=s.worldSnapshot();step();}
                s.applyRewindSnapshot(last);
              }
              // A delayed road can still save a tap 3.5 m away. At 2.8 m even the
              // strongest Delay leaves the hood above the branch on contact.
              if(action==='late')until(()=>s.distance>=m-2.8);
              if(action!=='miss'){s.startSlide();s.endSlide();}
              s.jumpEnd();
            }
            const success=action==='first'||action==='last';
            const saved=s.worldSnapshot(),flight=JSON.stringify(s.player.dive);
            if(success&&!flight)throw Error('No dive on cue');
            const finish=()=>{
              until(()=>s.distance>=m+10);
              const p=s.player,count=(p.diveSlides||0)-(base.player.diveSlides||0);
              if(p.hp!==(success||action==='ground'?3:2)||count!==Number(success)||p.dive)
                throw Error('hp '+p.hp+' count '+count);
              return [p.hp,s.distance,s.elapsed,s.goldCollected,s.soulCount];
            };
            const first=finish();
            if(success){
              if(JSON.stringify(saved.player.dive)!==flight)throw Error('mutated launch');
              s.applyRewindSnapshot(saved);rewinds++;
              if(JSON.stringify(finish())!==JSON.stringify(first))throw Error('replay drift');
            }
          }catch(e){errors.push({hz,slow,leap,action,reason:e.message,m:s.distance});}
          trials++;
        }
    }finally{
      s.drawScene=draw;c.save=save;c.recording=recording;
      for(const key of Object.keys(levels))delete levels[key];
      Object.assign(levels,old);s.runLoadout.levels.deathsLeap=jump;
      s.applyRewindSnapshot(base);s.updateTrailFeedback(false);s.drawScene();
      cueAudit.starts.length=0;
    }
    return {m,trials,rewinds,errors};
  },m);
  console.log('Timing',JSON.stringify(result));
  assert.deepEqual(result.errors,[]);
}
