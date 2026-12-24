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
        count:p.bounceGold||0,best:p.bounceBest||0,flight:p.bounce,ground:p.grounded,
        seed:p.thorn?.burr,cue:s.ui.trailWarning,control:s.ui.lessonControl,enabled:s.campaign.burrBounce};
    });
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),before);
    };
    const until=async control=>{
      await page.evaluate(control=>{
        const s=grimRun.scene.scenes[0];
        for(let i=0;i<85;i++){
          if(control?s.ui.lessonControl===control:!s.player.bounce?.dive)return;
          s.update(0,1000/60);
        }
        throw Error('Missed '+control+' at '+s.distance+' '+s.ui.trailWarning);
      },control);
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
      for(const [m,length] of [[294,1],[1302,2],[1657,3]]){
        if(length===2){
          await h.runForest(page);
          if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
          await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        }
        await h.touchApproach(page,m-14);
        await meters(m-7);
        await h.holdControl(page,'slide',()=>meters(m+4));
        await until('jump');
        const start=await read();
        console.log('Takeoff',hard,m,start);
        assert.equal(start.enabled,true);
        if(process.argv.includes('--timing'))await timing(page,length);
        if(hard){
          await page.keyboard.down('ArrowUp');await until('slide');await page.keyboard.up('ArrowUp');
        }else await h.holdControl(page,'jump',()=>until('slide'));
        for(let i=1;i<=length;i++){
          if(i>1)await until('slide');
          await frames(5);
          const ready=await read();
          assert.equal(ready.control,'slide',JSON.stringify(ready));
          assert(await page.locator('#slide-btn.lesson-ready').isVisible());
          await shot(m+'-ready-'+i);
          if(i===1&&length===1)await observe(page);
          if(hard)await page.keyboard.press('ArrowDown');else await tap('slide-btn');
          await frames(3);
          const dive=await read();
          assert(dive.flight?.dive&&dive.count===ready.count,JSON.stringify(dive));
          await shot(m+'-dive-'+i);
          if(i===1&&length===2)await reload();
          await until(null);
          const hit=await read();
          assert.deepEqual([hit.count,hit.best,hit.gold,hit.hp,hit.souls],
            [start.count+i,Math.max(start.best,i),start.gold+i,3,2]);
          if(length===1){
            const heard=await page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('bounce-')).map(a=>a.name));
            assert.deepEqual(heard,hard?[]:['bounce-dive','bounce-1']);
          }
          await frames(5);await shot(m+'-hit-'+i);
          if(i===2&&length===3)await reload();
        }
        await frames(31);
        const finish=await read();
        console.log('Landing',hard,m,finish);
        assert(finish.ground&&!finish.flight&&finish.hp===3&&finish.count===start.count+length);
      }
      await h.runForest(page);
      const arrival=await read();console.log('Guardian',hard,arrival);
      assert.deepEqual([arrival.count,arrival.best,arrival.souls,arrival.hp],[6,3,2,3]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      await shot('summary');
      assert.match(await page.locator('#campaign-detail').innerText(),/Burr Bounce · 6 Gold · Best ×3/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(!hard)assert.equal((await h.soulResult(page)).Wallet,'5');
      else assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).count,0);
      assert.deepEqual(errors,[]);
    }finally{await ctx.close();}
  }
};

// Replay the same takeoff with different input timings and frame budgets.
// Use the actual update, collision, pickup and Rewind paths on every pass.
async function timing(page,length){
  const report=await page.evaluate(length=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,record=structuredClone(c.recording);
    const powers=s.powerManager.levels,previous={...powers};
    const errors=[];
    let cases=0,rewinds=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,90,120])for(const slow of [false,true])
        for(const wait of [0,80,160])for(const action of ['jump','legacy','hold','chain']){
          s.applyRewindSnapshot(base);
          c.burrBounce=action!=='legacy';
          const move=c.encounter.trail.bounce;
          const fail=why=>errors.push({why,hz,slow,wait,action,m:s.distance,hp:s.player.hp});
          const step=()=>s.update(0,1000/hz);
          const until=test=>{
            for(let j=0;j<3*hz&&!test();j++)step();
            return test();
          };
          powers.deathsDelay=slow?4:0;
          if(slow){
            // A slide starts Death's Delay before takeoff. Wait for the
            // slower seed to enter the Jump window on the player's clock.
            s.player.slowMs=570;s.player.slowCooldownMs=2320;
            if(!until(()=>c.encounter.trail.cue()?.control==='jump'))fail('slow jump cue');
          }
          s.jump();
          if(action==='legacy'){
            for(let i=0;i<hz*.21;i++)step();
            s.startSlide();s.endSlide();
          }
          const goal=action==='chain'?length:action==='hold'?1:0;
          for(let i=1;i<=goal;i++){
            if(!until(()=>move.ready())){fail('no cue');break;}
            for(let j=0;j<Math.round(hz*wait/1000);j++)step();
            s.startSlide();
            if(action!=='hold')s.endSlide();
            step();
            if(!s.player.bounce?.dive){fail('missed dive');break;}
            const dive=s.worldSnapshot();
            if(!until(()=>!s.player.bounce?.dive)){fail('stuck');break;}
            const gold=s.goldCollected;
            if(gold!==base.goldCollected+i)fail('reward');
            if(action==='chain'){
              s.applyRewindSnapshot(dive);
              if(!until(()=>!s.player.bounce?.dive)||s.goldCollected!==gold||
                 s.player.bounceGold!==(base.player.bounceGold||0)+i)
                fail('rewound impact');
              rewinds++;
            }
          }
          if(!until(()=>s.player.grounded)||s.player.hp!==base.player.hp||s.player.bounce||
             (s.player.bounceGold||0)!==(base.player.bounceGold||0)+goal)fail('unsafe landing');
          if(length===2&&s.distance>1365)fail('too close to rock');
          cases++;
        }
    }finally{
      c.burrBounce=true;
      Object.assign(powers,previous);
      c.recording=record;s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;s.drawScene();
    }
    return {cases,rewinds,failed:errors.length,errors:errors.slice(0,5)};
  },length);
  console.log('Burr Bounce timing',length,JSON.stringify(report));
  assert.equal(report.failed,0);
}
