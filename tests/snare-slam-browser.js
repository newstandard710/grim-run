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
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-slam-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian,g=c.encounter.grove;
      return {enabled:c.snareSlam,x:p.x,y:p.y,hp:p.hp,gold:s.goldCollected,souls:s.soulCount,
        phase:b?.phase,boss:b?.hp,hits:p.snareSlams,ms:b?.ms,cuts:b?.cuts,drop:b?.plunge,
        grounded:p.grounded,text:g.prompt?.text,title:g.caption?.text,pad:s.ui.joystick.pad.dataset.dodge};
    });
    const heard=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('snare-')).map(a=>a.name));
    const reload=async()=>{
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
      await h.runForest(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.runForest(page);await h.untilBossPhase(page,'wind',100);
      if(!hard)await h.holdControl(page,'right',5);
      await frames(3);await tap('attack-btn');
      await h.untilBossPhase(page,'snag',180);
      const catchHit=await read(),max=hard?9:7;
      console.log('Catch',hard,catchHit);
      assert.deepEqual([catchHit.enabled,catchHit.hp,catchHit.gold,catchHit.souls,catchHit.boss,catchHit.pad],
        [true,3,23,2,max-1,'jump']);
      await shot('jump');
      if(process.argv.includes('--timing'))await timings(page);
      await observe(page);
      const touch=await ctx.newCDPSession(page);
      const up=await h.controlPoint(page,'jump'),down=await h.controlPoint(page,'slide');
      const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
      try{
        await send('touchStart',up);
        await frames(20);
        const high=await read();
        assert.equal(high.pad,'slide');
        assert.equal(high.text,'Flick Down · Snare Slam');
        assert(high.y<catchHit.y-100&&!high.grounded);
        await shot('gold');
        await send('touchMove',down);await frames(3);
        await send('touchEnd');
      }finally{await touch.detach();}
      const drop=await read();
      assert(drop.drop&&!drop.grounded&&drop.boss===max-1&&drop.hits===undefined);
      assert(drop.y>catchHit.y-90);
      await shot('dive');
      const sound=await heard();
      if(!hard)await reload();
      await frames(9);
      const hit=await read();
      console.log('Landed',hard,hit);
      assert.deepEqual([hit.grounded,hit.hits,hit.boss,hit.phase,hit.cuts,hit.hp,hit.title],
        [true,1,max-2,'open',0,3,'SNARE SLAM · −1']);
      assert.deepEqual(hard?await heard():sound.concat(await heard()),hard?[]:['snare-lift','snare-pull','snare-slam']);
      await shot('impact');
      if(hard)await reload();
      await h.untilBossPhase(page,'open',420);
      await tap('attack-btn');await frames(18);
      const heart=await read();
      assert.deepEqual([heart.boss,heart.cuts,heart.hits],[max-3,1,1]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      console.log('Clear',hard,receipt);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert.match(await page.locator('#campaign-detail').innerText(),/Snare Slams 1/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).hits,undefined);
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Snare Slam',viewport,errors,await read().catch(()=>null));throw e;}
    finally{await ctx.close();}
  }
};

// Replay actual jump, collision and input code from the first trapped charge.
async function timings(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,levels=s.powerManager.levels,old={...levels};
    const errors=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const fps of [30,60,90,120])for(const dir of [-1,1])for(const slot of [0,1])
        for(const slow of [false,true])for(const start of [0,240,470])
          for(const at of [60,170,320,510,640]){
            s.applyRewindSnapshot(base);
            const b=c.guardian,p=s.player,hp=b.hp;
            b.ms=start;b.dir=dir;b.armed=slot;b.anchor=f.catchU(b,slot);
            p.x=f.vinePoint(b,slot).x+dir*60;
            levels.deathsDelay=slow?4:0;
            const dt=1000/fps,step=()=>s.update(0,dt);
            s.jump();
            for(let i=0;i<Math.ceil(at/dt);i++)step();
            s.jumpEnd();s.startSlide();s.endSlide();
            if(b.hp!==hp)throw Error('Awarded before landing');
            for(let i=0;i<fps;i++)step();
            const hit=at>=170&&at<=510;
            trials++;
            if(b.hp!==hp-Number(hit)||b.phase!=='open'||b.cuts||!!p.snareSlams!==hit||p.hp!==3||!p.grounded){
              if(errors.length<5)errors.push({fps,dir,slot,slow,start,at,hp,boss:b.hp,phase:b.phase,hits:p.snareSlams});
            }
          }
    }finally{
      s.applyRewindSnapshot(base);Object.assign(levels,old);c.save=save;
      GRIM_ACTION_AUDIO.play=play;s.drawScene=draw;s.drawScene();
    }
    return {trials,errors};
  });
  console.log('Slam timings',result);
  assert.equal(result.trials,480);
  assert.deepEqual(result.errors,[]);
}
