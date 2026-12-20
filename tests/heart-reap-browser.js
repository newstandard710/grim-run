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
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-reap-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {enabled:s.campaign.heartReap,at:s.elapsed,m:s.distance,hp:p.hp,
        crow:p.heartCrow,reaped:p.heartReaped,damage:s.lastDamage,
        gold:s.goldCollected,souls:s.soulCount};
    });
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
    const sounds=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name==='heart-reap').length);
    const cue=()=>page.locator('#trail-warning').textContent();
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
      assert((await read()).enabled);
      await meters(70);
      assert.equal((await read()).hp,2);
      assert((await read()).crow);
      if(process.argv.includes('--timing'))await timing(page);
      await meters(82);
      if(hard){
        // A grounded swing cannot heal. The next nonlethal hit offers another chance.
        await tap('attack-btn');await meters(110);
        assert.deepEqual([(await read()).hp,(await read()).crow],[2,undefined]);
        await meters(157);
        assert.equal((await read()).hp,1);
      }else await reopen();
      const before=await read();
      assert.equal(await cue(),'Hold Jump for your heart');
      if(!hard){
        // The damage caption and Jump prompt used to cover the crow on short phones.
        for(const size of [{width:680,height:320},viewport]){
          await page.setViewportSize(size);
          await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
          const box=await page.locator('.run-notices').boundingBox();
          assert(box.y>size.height/2&&box.y+box.height<=size.height,JSON.stringify(box));
        }
      }
      await shot('jump');
      await h.holdControl(page,'jump',13);
      assert.equal(await cue(),'Cut the crow');
      await shot('cut');
      await tap('attack-btn');await frames(10);
      const caught=await read();
      assert(caught.crow?.hit&&caught.reaped);
      assert.equal(caught.hp,before.hp+1);
      assert.deepEqual(caught.damage,before.damage);
      assert.equal(caught.souls,0);
      assert.equal(await page.locator('#health-notice').textContent(),'Heart Reap · +1 HP');
      assert.equal(await page.locator('#hearts').getAttribute('aria-label'),'Health '+caught.hp+' of 3');
      assert.equal(await sounds(),hard?0:1);
      await shot('return');
      if(hard)await reopen();
      await frames(13);
      console.log('Recovered',hard,await read());
      // Deliberately run into the next obstacle. The one recovery is spent.
      await meters(hard?222:152);
      assert.deepEqual([(await read()).hp,(await read()).crow],[before.hp,undefined]);
      assert.equal(await sounds(),hard?0:1);
      assert.equal(await page.locator('#hud').getAttribute('data-heart-reap'),null);
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page);
      const finish=await read();
      assert.deepEqual([finish.hp,finish.souls,finish.reaped],[before.hp,hard?0:1,true]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+1':'+4');
      assert.match(await page.locator('#campaign-detail').innerText(),/Heart Reap · \+1 HP/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      console.log('Clear',hard,finish,receipt);
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).reaped,undefined);
      if(hard){
        // Leave the first two hits alone. The final blow must still be lethal.
        await meters(160);
        assert.equal((await read()).hp,1);
        await frames(160);
        assert.deepEqual([(await read()).hp,(await read()).crow],[0,undefined]);
      }else{
        // A clean opening leaves the recovery available at the bramble.
        await h.touchApproach(page,195);
        assert.equal((await read()).hp,3);
        await meters(224);
        assert.equal((await read()).hp,2);
        await h.holdControl(page,'jump',13);
        await tap('attack-btn');await frames(12);
        const tree=await read();
        assert.deepEqual([tree.hp,tree.souls,tree.reaped],[3,1,true]);
        await shot('bramble');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Heart Reap',viewport,errors);throw e;}
    finally{await ctx.close();}
  }
};

async function timing(page){
  const report=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,draw=s.drawScene,save=c.save;
    const base=s.worldSnapshot(),rank=s.runLoadout.levels.deathsLeap;
    const errors=[],notice={...s.healthNotice},pending=c.pendingFeedback.length;
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,90,120])for(const leap of [0,3]){
        const advance=ms=>{for(let i=0;i<Math.round(ms*hz/1000);i++)s.update(0,1000/hz);};
        for(const delay of [350,450,550,650])for(const wind of [165,220,280,325])
          for(const action of ['air','ground','late','no swing']){
            s.applyRewindSnapshot(base);
            s.runLoadout.levels.deathsLeap=leap;
            advance(action==='late'?1250:delay);
            if(action!=='ground')s.jump();
            advance(wind);s.jumpEnd();
            if(action!=='no swing')s.attack();
            advance(260);
            const p=s.player,want=action==='air'?3:2;
            if(p.hp!==want||!!p.heartReaped!==(want===3)||s.soulCount)
              errors.push({hz,leap,delay,wind,action,want,hp:p.hp,m:s.distance});
            trials++;
          }
      }
    }finally{
      s.applyRewindSnapshot(base);s.runLoadout.levels.deathsLeap=rank;
      c.pendingFeedback.length=pending;s.healthNotice=notice;
      c.save=save;s.drawScene=draw;s.refreshHud();s.drawScene();
    }
    return {trials,failed:errors.length,errors:errors.slice(0,6)};
  });
  console.log('Heart Reap timing',JSON.stringify(report));
  assert.equal(report.failed,0);
}
