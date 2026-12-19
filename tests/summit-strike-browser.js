'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','foothills');
  h.url.searchParams.set('session','summit');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-summit-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {b:s.campaign.guardian,enabled:s.campaign.summitStrike,hp:p.hp,damage:p.summitDamage||0,
        gold:s.goldCollected,souls:s.soulCount,y:p.y,vy:p.velocityY,cue:s.ui.trailWarning};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#foothills-hard').check();
      await tap('campaign-secondary');
    };
    async function ridge(){
      for(let i=0;i<6;i++){
        const b=await h.untilBossPhase(page,'strike');
        if(b.attack==='ridge'){
          await h.holdControl(page,'jump',29);
          if(!b.follow){
            assert.equal((await read()).cue,'Tap Jump again');
            await tap('jump-btn');await frames(1);
            assert((await read()).b.stepQueued);
            return;
          }
          await h.untilBossPhase(page,'link');
        }else await h.holdControl(page,'slide',b.follow?'link':'open');
      }
      throw Error('No closing ridge');
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='foothills'||GRIM_META.testSave)throw Error('Expected isolated save');
        localStorage.setItem('grim-run-foothills-attempt-v1','untouched');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({foothills:{cleared:true,bonus:3,bonusTotal:3}}));
      },hard);
      await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.locator('#mute-actions').evaluate(el=>el.click());
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page);
      const start=await read(),health=hard?10:8;
      assert.deepEqual([start.enabled,start.b.hp,start.hp],[true,health,3]);
      const balance=(await h.wallet(page)).souls;
      console.log(viewport,'Arrival',start.gold,'Gold',start.souls,'Souls');
      if(process.argv.includes('--timing'))await timing(page,h);
      await ridge();await h.untilBossPhase(page,'summit',260);
      await shot('choice');await h.untilBossPhase(page,'recover');
      const miss=await read();
      assert.deepEqual([miss.b.hp,miss.damage,miss.hp],[health,0,3]);
      await observe(page);await ridge();await h.untilBossPhase(page,'summit',220);
      await tap('attack-btn');await frames(17);
      const chest=await read();
      assert.deepEqual([chest.b.hp,chest.hp,chest.damage],[health-2,3,2]);
      const cues=await page.evaluate(()=>cueAudit.starts.filter(a=>a.name.startsWith('summit-')&&a.peak>0).map(a=>a.name));
      assert.deepEqual(cues,hard?[]:['summit-low','summit-chest']);
      for(let i=0;i<2;i++){
        await ridge();await h.untilBossPhase(page,'summit',315);
        assert.match((await read()).cue,/Jump higher/);
        await tap('jump-btn');await frames(5);
        if(!i){
          const before=await read();
          assert(before.b.stepQueued&&before.b.tier===1);
          await tap('pause-btn');await h.boot(page);await open();
          await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
          await h.resume(page);await frames(0);
          assert.deepEqual(await read(),before,'Reload keeps the queued leap and the exact arc');
          await observe(page);
        }
        await frames(26);
        const crown=await read();
        assert.equal(crown.b.tier,2);assert.match(crown.cue,/crown/);
        if(!i)await shot('crown');
        await tap('attack-btn');await frames(10);
        if(!i)await shot('impact');
        await frames(9);
        const after=await read(),hp=Math.max(0,health-6-4*i);
        assert.deepEqual([after.b.hp,after.damage,after.hp],[hp,health-hp,3]);
        if(!i){
          const audio=await page.evaluate(()=>cueAudit.starts.filter(a=>a.name.startsWith('summit-')&&a.peak>0).map(a=>a.name));
          assert.deepEqual(audio,hard?[]:['summit-high','summit-crown']);
        }
      }
      const end=await read();
      assert.deepEqual([end.b.phase,end.gold,end.souls],['fall',start.gold,start.souls]);
      await frames(120);
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Summit Strike '+health+' damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      await shot('clear');
      await page.getByRole('button',{name:/REPLAY FOOTHILLS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();
      assert.deepEqual([replay.damage,replay.hp,replay.b,replay.enabled],[0,3,null,true]);
      assert.equal(await page.evaluate(()=>localStorage.getItem('grim-run-foothills-attempt-v1')),'untouched');
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal',health,'damage, miss, both heights, reload, audio, rewards and replay passed');
    }catch(e){console.error('Last frame',await read(),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Start each trial on the first real strike. Restore both movement and boss
// state between trials so the Scythe sweep always runs on the same approach.
async function timing(page,h){
  await h.untilBossPhase(page,'strike');
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),levels=s.powerManager.levels;
    const draw=s.drawScene,save=c.save,old={...levels},errors=[];
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const slow of [false,true])for(const rank of [0,3])
        for(const high of [false,true])for(const lag of [140,235,340]){
          s.applyRewindSnapshot(base);
          levels.soulCleave=rank;levels.deathsDelay=slow?4:0;
          if(slow)s.activateSlowTime();
          const b=c.guardian,dt=1000/hz;
          const until=check=>{
            for(let i=0;i<2*hz&&!check();i++)s.update(0,dt);
            if(!check())throw Error(JSON.stringify({hz,slow,rank,high,lag,b,hp:s.player.hp}));
          };
          s.jump();until(()=>s.player.jumpAgeMs>=455);s.jumpEnd();
          s.jump();s.jumpEnd();
          until(()=>b.tier===1&&b.ms>=(high?310:lag));
          if(high){s.jump();s.jumpEnd();until(()=>b.tier===2&&b.ms>=lag);}
          s.attack();s.attackEnd();
          for(let i=0;i<.34*hz;i++)s.update(0,dt);
          if(s.player.hp!==3||base.guardian.hp-b.hp!==(high?4:2))
            errors.push({hz,slow,rank,high,lag,b,hp:s.player.hp});
          count++;
        }
    }finally{
      Object.assign(levels,old);s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {count,failed:errors.length,examples:errors.slice(0,3)};
  });
  console.log('Timing',JSON.stringify(result));
  assert.equal(result.failed,0);
}
