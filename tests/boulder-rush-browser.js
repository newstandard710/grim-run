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
        count:p.boulderRushes||0,rock:p.boulder,cue:s.ui.trailWarning,result:s.ui.trailResult,
        branch:s.obstacles.some(o=>o.type==='branch'&&o.x===s.startX+2354*GRIM_CONFIG.pxPerMeter)};
    });
    const sound=()=>page.evaluate(()=>cueAudit.starts.filter(v=>v.peak>0&&v.name.startsWith('boulder-')).map(v=>v.name));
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
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),'0.107.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());

      for(const [i,m] of [70,1375,2318].entries()){
        await h.touchApproach(page,m-16);
        if(await page.locator('#vendor-intro-skip').isVisible()){
          await tap('vendor-intro-skip');
          await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
          await h.touchApproach(page,m-16);
        }
        const before=await read();
        assert.equal(before.hp,3);
        if(process.argv.includes('--timing'))await timing(page,m);
        await observe(page);
        await shot(m+'-choice');
        const touch=await ctx.newCDPSession(page);
        const slide=await h.controlPoint(page,'slide'),attack=await h.controlPoint(page,'attack',2);
        const send=(type,...points)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:points});
        try{
          await send('touchStart',slide);
          await h.advance(page,'meters',m-11);
          assert.equal((await read()).cue,'Cut under the rock');
          await shot(m+'-wedge');
          await send('touchStart',slide,attack);
          await frames(12);
          assert.equal((await read()).cue,'Release Slide');
          await send('touchEnd');
        }finally{await touch.detach();}
        await frames(3);
        assert.deepEqual(await sound(),hard?[]:['boulder-roll']);
        if(i===0&&!hard)await restore();
        for(let n=0;n<(i===1?2:1);n++){
          for(let j=0;j<36&&(await read()).cue!=='Cut the stone now';j++)await frames(2);
          assert.equal((await read()).cue,'Cut the stone now');
          assert(await page.locator('#attack-btn.lesson-ready').isVisible());
          await shot(m+'-drive-'+n);
          if(hard)await page.keyboard.press('a');
          else await tap('attack-btn');
          await frames(10);
          const hit=await read();
          console.log('Drive',hard,m,n,hit.m,hit.count,hit.result);
          assert.equal(hit.rock?.drives,n+1);
          await shot(m+'-hit-'+n);
          if(i===1&&hard&&!n)await restore();
        }
        if(i===2)assert((await read()).branch);
        await h.advance(page,'meters',m+(i===2?28:i===1?44:23));
        const after=await read();
        assert.deepEqual([after.hp,after.count],[3,i+1]);
        if(i===0)assert.equal(after.souls,1);
        if(i===2){
          assert(!after.branch);
          assert.equal(after.result,'Branch smashed');
          await shot('smash');
        }
        if(i===1){
          // Both strikes on the trailing mask remain playable after the rush.
          await h.advance(page,'meters',1430);
          assert.equal((await read()).cue,'Cut behind you');
          await tap('attack-btn');await frames(13);
          const hit=await page.evaluate(()=>grimRun.scene.scenes[0].player.wraith.hit);
          assert(hit>1430);
          await h.advance(page,'meters',hit+14);
          assert.equal((await read()).cue,'Cut ahead for another Gold');
          await tap('attack-btn');await frames(13);
          assert(await page.evaluate(()=>grimRun.scene.scenes[0].player.maskSplit));
          assert.equal((await read()).gold,after.gold+2);
        }
        const sounds=await sound();
        assert.deepEqual(sounds,hard?[]:[...(i?['boulder-roll']:[]),'boulder-drive',
          ...(i===1?['boulder-drive']:i===2?['boulder-break']:[])]);
      }

      await h.touchApproach(page);
      const arrival=await read();console.log('Guardian',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.souls,arrival.count],[3,2,3]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      assert.match(await page.locator('#campaign-detail').innerText(),/Boulder Rush 3\/3/);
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

// Replay the live approach with the real blade boxes, cooldown and terrain.
// Restore the race recording too so timing trials cannot affect the shadow.
async function timing(page,m){
  const result=await page.evaluate(m=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,b=c.encounter.trail.boulder;
    const base=s.worldSnapshot(),recording=structuredClone(c.recording),draw=s.drawScene,save=c.save;
    const levels=s.powerManager.levels,old={...levels},errors=[];
    let trials=0,rewinds=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,90,120])for(const slow of [false,true])
        for(const action of ['first','last','miss','late','jump']){
          s.applyRewindSnapshot(base);
          const step=()=>s.update(0,1000/hz);
          const until=test=>{
            for(let n=0;n<5*hz&&!test();n++)step();
            if(!test())throw Error('Timed out at '+s.distance);
          };
          try{
            const p=s.player;
            levels.deathsDelay=slow?4:0;
            if(action==='jump'){
              until(()=>s.distance>=m-7.4);s.jump();
              until(()=>s.distance>m+9);s.jumpEnd();
              if(p.boulder||p.hp!==3)throw Error('ordinary jump');
            }else{
              s.startSlide();
              if(slow)p.slowMs=1450;
              until(()=>s.distance>=m-11);
              s.attack();s.endSlide();
              until(()=>p.boulder||p.hp<3);
              if(!p.boulder)throw Error('low hit');
              const saved=s.worldSnapshot(),original=JSON.stringify(p.boulder);
              const drive=()=>{
                until(()=>b.ready(s.player.boulder)&&!s.player.attackCooldownMs);
                if(action==='last'||action==='late'){
                  // Compute the last lit frame on an independent timeline.
                  let last;
                  while(b.ready(s.player.boulder)){last=s.worldSnapshot();step();}
                  if(action==='last')s.applyRewindSnapshot(last);
                }
                s.attack();
              };
              const success=action==='first'||action==='last';
              for(const replay of success?[false,true]:[false]){
                if(replay){
                  if(JSON.stringify(saved.player.boulder)!==original)throw Error('shared roll');
                  s.applyRewindSnapshot(saved);rewinds++;
                }
                if(action!=='miss')drive();
                if(success&&m===1375){
                  until(()=>s.player.boulder?.drives===1);
                  drive();
                }
                until(()=>s.distance>m+(m===1375?47:m===2318?30:23));
                const count=(s.player.boulderRushes||0)-(base.player.boulderRushes||0);
                if(s.player.hp!==3||count!==Number(success))throw Error('count '+count);
                if(m===70&&s.soulCount!==1)throw Error('opening Soul');
                if(m===2318){
                  const branch=s.obstacles.some(o=>o.type==='branch'&&o.x===s.startX+2354*GRIM_CONFIG.pxPerMeter);
                  if(branch===success)throw Error('branch');
                  if(branch)s.startSlide();
                  until(()=>s.distance>2368);
                  if(s.player.hp!==3)throw Error('slide recovery');
                }
              }
            }
          }catch(e){errors.push({hz,slow,action,reason:e.message,m:s.distance,rock:s.player.boulder});}
          trials++;
        }
    }finally{
      s.drawScene=draw;c.save=save;c.recording=recording;
      for(const key of Object.keys(levels))delete levels[key];
      Object.assign(levels,old);
      s.applyRewindSnapshot(base);s.updateTrailFeedback(false);s.drawScene();
    }
    return {m,trials,rewinds,errors};
  },m);
  console.log('Timing',JSON.stringify(result));
  assert.deepEqual(result.errors,[]);
}
