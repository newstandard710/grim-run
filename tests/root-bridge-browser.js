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
        count:p.rootBridges||0,bridge:p.rootBridge,ground:p.grounded,warning:p.trailWarning};
    });
    const sound=()=>page.evaluate(()=>cueAudit.starts.filter(v=>v.peak>0&&v.name.startsWith('bridge-')).map(v=>v.name));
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
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),'0.105.0');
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
      for(const [i,m] of [1170,1630,1960].entries()){
        await h.touchApproach(page,m-32);
        if(process.argv.includes('--timing'))await timing(page,m);
        await observe(page);
        const cut=async()=>{
          await meters(m-[22,24,18][i]);
          await shot(m+'-ready');
          assert(await page.locator('#attack-btn.lesson-ready').isVisible(),JSON.stringify(await read()));
          if(hard)await page.keyboard.press('a');else await tap('attack-btn');
          await frames(13);
        };
        if(i===1){
          await meters(m-30);
          assert(await page.locator('#slide-btn.lesson-ready').isVisible());
          if(hard){await page.keyboard.down('ArrowDown');await cut();await page.keyboard.up('ArrowDown');}
          else await h.holdControl(page,'slide',cut);
        }else await cut();
        const hit=await read();
        console.log('Cut',hard,m,hit);
        assert.equal(hit.bridge?.m,m);
        assert(!hit.bridge.locked);
        assert.deepEqual(await sound(),hard?[]:['bridge-sprout']);
        await frames(7);await shot(m+'-growing');
        if(i===0&&!hard)await restore();
        await meters(m+4);await shot(m+'-crossing');
        const crossing=await read();
        assert(crossing.ground&&crossing.bridge.locked&&!crossing.warning);
        assert.equal(crossing.count,i+1);
        assert(await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0],p=s.player;
          return s.terrain.groundAt(p.x)===null&&p.y===s.terrain.anchorAt(p.x)&&s.bootMaterial(p.x)==='forest';
        }));
        const heard=hard?[]:i===0?['bridge-lock']:['bridge-sprout','bridge-lock'];
        assert.deepEqual(await sound(),heard);
        if(i===1)await restore();
        await meters(m+12);
        const exit=await read();
        assert.deepEqual([exit.hp,exit.ground,exit.count,exit.gold,exit.souls],[3,true,i+1,hit.gold,hit.souls]);
        assert.deepEqual(await sound(),i===1?[]:heard);
      }
      await h.runForest(page);
      const arrival=await read();console.log('Guardian',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.souls,arrival.count,arrival.bridge],[3,2,3,undefined]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      assert.match(await page.locator('#campaign-detail').innerText(),/Root Bridges 3\/3/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      const receipt=await h.soulResult(page);
      console.log('Clear',hard,receipt);
      if(!hard)assert.equal(receipt.Wallet,'5');
      else assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).count,0);
      assert.deepEqual(errors,[]);
    }finally{await ctx.close();}
  }
};

// Replay the approach through the scene's ordinary blade, foot and warning tests.
async function timing(page,m){
  const report=await page.evaluate(m=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,record=structuredClone(c.recording);
    const powers=s.powerManager.levels,previous={...powers},errors=[];
    let cases=0,rewinds=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,90,120])for(const delay of [0,4])for(const wait of [0,80,155,'miss']){
        s.applyRewindSnapshot(base);
        powers.deathsDelay=delay;s.updateTrailFeedback(false);
        const step=()=>s.update(0,1000/hz);
        const fail=why=>errors.push({why,hz,delay,wait,m:s.distance,hp:s.player.hp});
        const until=test=>{
          for(let i=0;i<4*hz&&!test();i++)step();
          return test();
        };
        if(wait==='miss'){
          s.attack();
          if(!until(()=>s.player.trailWarning==='Chasm · hold Jump')){fail('no jump warning');continue;}
          s.jump();
          if(!until(()=>s.player.grounded)||s.player.rootBridge||s.distance<m+7||s.player.hp!==base.player.hp)
            fail('miss recovery');
        }else{
          if(m===1630){
            if(!until(()=>s.ui.lessonControl==='slide')){fail('slide cue');continue;}
            s.startSlide();
          }else if(delay){
            s.player.slowMs=1250;s.player.slowCooldownMs=2100;
          }
          if(!until(()=>s.ui.lessonControl==='attack')){fail('cut cue');continue;}
          for(let i=0;i<Math.round(hz*wait/1000);i++)step();
          s.attack();
          if(!until(()=>s.player.rootBridge)){fail('no contact');continue;}
          if(m===1630)s.endSlide();
          const growing=s.worldSnapshot();
          for(let pass=0;pass<2;pass++){
            if(pass){s.applyRewindSnapshot(growing);rewinds++;}
            if(!until(()=>s.distance>=m+11)||!s.player.grounded||s.player.hp!==base.player.hp||
              s.player.rootBridges!==(base.player.rootBridges||0)+1||s.player.crossingGapEnd!=null)
              fail('crossing');
          }
        }
        cases++;
      }
    }finally{
      s.drawScene=draw;c.save=save;c.recording=record;
      for(const id of Object.keys(powers))delete powers[id];
      Object.assign(powers,previous);
      s.applyRewindSnapshot(base);s.updateTrailFeedback(false);s.drawScene();
    }
    return {m,cases,rewinds,errors};
  },m);
  console.log('Timing',report);
  assert.deepEqual(report.errors,[]);
}
