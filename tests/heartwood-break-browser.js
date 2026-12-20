'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

// Start with a real trapped opening. Use the full blade and world clocks on
// both sides, including a pin so late that the original window would close.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,levels=s.powerManager.levels,old={...levels};
    let breaks=0,ordinary=0;
    const errors=[];
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const fps of [30,60,120])for(const dir of [-1,1])for(const clock of ['normal','focus','delay'])
        for(const late of [false,true])for(const cleave of [0,3])for(const delay of [380,505,690,855,955]){
          s.applyRewindSnapshot(base);
          const b=c.guardian,p=s.player,hp=b.hp,dt=1000/fps;
          const frame=()=>s.update(0,dt);
          b.dir=dir;b.facing=-dir;b.anchor=dir<0 ? .25 : .75;
          if(late)b.ms=f.duration(b)-230;
          levels.soulCleave=cleave;
          if(clock==='delay'){levels.deathsDelay=4;s.activateSlowTime();}
          if(clock==='focus'&&!f.trail.spend())throw Error('Expected stored time');
          p.x=f.heart(b).x+dir*72;
          s.attack();
          for(let i=0;i<fps*3 && (b.pulseAt==null || b.ms-b.pulseAt<delay);i++)frame();
          const age=b.ms-b.pulseAt,strong=delay>=500&&delay<=900;
          s.attack();
          for(let i=0;i<Math.ceil(280/dt);i++)frame();
          if(strong)breaks++;else ordinary++;
          if(b.hp!==hp-(strong?3:2)||(p.heartBreaks||0)!==+strong||p.hp!==3||b.phase!=='rise'){
            if(errors.length<5)errors.push({fps,dir,clock,late,cleave,delay,age,hp,b,x:p.x});
          }
        }
    }finally{
      s.applyRewindSnapshot(base);Object.assign(levels,old);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {breaks,ordinary,errors};
  });
  console.log('Pulse timings',JSON.stringify(result));
  assert.deepEqual(result.errors,[]);
}

module.exports=async(browser,h)=>{
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL),
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=async id=>page.locator('#'+id).tap();
    const frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-heart-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,b=c.guardian;
      return {version:GRIM_CONFIG.version,enabled:c.heartwoodBreak,hp:s.player.hp,boss:b.hp,ms:b.ms,phase:b.phase,
        gold:s.goldCollected,souls:s.soulCount,hits:s.player.heartBreaks||0,age:b.pulseAt==null?null:b.ms-b.pulseAt,
        text:c.encounter.grove.prompt.text,control:document.querySelector('#controls').dataset.forestAim};
    });
    try{
      await h.boot(page);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.runForest(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.runForest(page);
      await h.untilBossPhase(page,'wind',100);
      if(!hard)await h.holdControl(page,'right',5);
      await frames(3);
      assert.equal((await read()).text,'Tap Cut · golden vine');
      await tap('attack-btn');await h.untilBossPhase(page,'open',410);
      const start=await read(),max=hard?9:7;
      assert.deepEqual([start.enabled,start.text,start.boss,start.hp,start.gold,start.souls],
        [true,'Tap Cut · heartwood',max-1,3,23,2]);
      if(process.argv.includes('--timing'))await timing(page);
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      const audio=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.name.startsWith('heart-')&&a.peak>0).map(a=>a.name));
      await tap('attack-btn');await frames(15);await shot('wait');
      const first=await read();
      assert.deepEqual([first.boss,first.text,first.control],[max-2,'Wait for pulse or slide down-right',undefined]);
      const reload=async()=>{
        const before=await read();
        await tap('pause-btn');await h.boot(page);
        if(hard){
          await h.openChapters(page);await page.locator('#forest-hard').check();
          await page.getByRole('button',{name:'RESUME FOREST HARD'}).tap();
          await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
        }else await h.restoreForest(page);
        await h.resume(page);await observe(page);
        const after=await read();
        assert.deepEqual([after.age,after.boss,after.ms,after.hits],[before.age,before.boss,before.ms,0]);
      };
      if(hard)await reload();
      await frames(32);await shot('ready');
      const ready=await read();
      assert.deepEqual([ready.text,ready.control],['Tap Cut · Break heartwood','cut']);
      await tap('attack-btn');await frames(3);
      assert.equal((await read()).boss,first.boss,'no damage before contact');
      const heard=await audio();
      if(!hard)await reload();
      await frames(13);await shot('hit');
      const hit=await read();console.log('Timed cut',hard,hit);
      assert.deepEqual([hit.boss,hit.hp,hit.hits,hit.text],[max-4,3,1,'Heartwood Break · −2']);
      assert.deepEqual(hard?await audio():heard.concat(await audio()),hard?[]:['heart-pulse','heart-break']);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      await shot('clear');
      assert.match(await page.locator('#campaign-detail').innerText(),/Heartwood Breaks 1/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(!hard)assert.equal((await h.soulResult(page)).Wallet,'5');
      else assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.heartBreaks),undefined);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
    }finally{await ctx.close();}
  }
};
