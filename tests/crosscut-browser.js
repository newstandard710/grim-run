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
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-cross-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {version:GRIM_CONFIG.version,enabled:c.crosscut,hp:p.hp,phase:b?.phase,ms:b?.ms,boss:b?.hp,
        hits:p.crosscuts||0,breaks:p.heartBreaks||0,gold:s.goldCollected,souls:s.soulCount,
        x:p.x,dir:b?.crossDir,travel:b?.crossTravel,until:b?.crossUntil,turn:b?.facing,
        text:c.encounter.grove.prompt?.text,control:document.querySelector('#controls').dataset.forestAim};
    });
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await page.close();
      page=await ctx.newPage();await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),before);
    };
    const audio=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('cross-')).map(a=>a.name));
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
      await frames(3);await tap('attack-btn');await h.untilBossPhase(page,'open',410);
      const max=hard?9:7,start=await read();
      assert.deepEqual([start.enabled,start.hp,start.gold,start.souls,start.boss],[true,3,23,2,max-1]);
      if(process.argv.includes('--timing'))await timing(page);
      await observe(page);
      await tap('attack-btn');await frames(15);await shot('approach');
      const mark=await read();
      assert.deepEqual([mark.dir,mark.boss,mark.text],[1,max-2,'Wait for pulse or slide down-right']);
      const touch=await ctx.newCDPSession(page);
      const stick=h.stickPoint(await page.locator('#arena-joystick').boundingBox(),1,1);
      try{
        await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[stick]});
        for(let n=0;n<24&&(await read()).travel==null;n++)await frames(1);
        await frames(4);
      }finally{
        await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await touch.detach();
      }
      const skid=await read();assert(skid.travel>0&&skid.travel<1,JSON.stringify(skid));
      await shot('skid');
      const heard=await audio();
      if(!hard){await reload();await observe(page);}
      await frames(13);await shot('turn');
      const planted=await read();
      assert.deepEqual([planted.turn,planted.boss,planted.text,planted.control],[-1,max-2,'Tap Cut · Crosscut','cut']);
      await tap('attack-btn');await frames(4);
      assert.equal((await read()).boss,max-2,'only the blade can deal damage');
      if(hard){await reload();await observe(page);}
      await frames(12);await shot('hit');
      const hit=await read();
      console.log('Crosscut',hard,hit);
      assert.deepEqual([hit.hits,hit.breaks,hit.boss,hit.hp,hit.text],[1,0,max-5,3,'Crosscut · −3']);
      assert.deepEqual(hard?await audio():heard.concat(await audio()),hard?[]:['cross-skid','cross-turn','cross-hit']);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      await shot('clear');
      assert.match(await page.locator('#campaign-detail').innerText(),/Crosscuts 1/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert.equal(receipt.Wallet,hard?'6':'5');
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).hits,0);
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last frame',await read().catch(()=>null),errors);await shot('error').catch(()=>{});throw e;}
    finally{await ctx.close();}
  }
};

// Replay a real pin with the production motion, attack and world clocks.
async function timing(page){
  const report=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,ui=s.ui,base=s.worldSnapshot();
    const levels=s.powerManager.levels,old={...levels},draw=s.drawScene,save=c.save;
    const failures=[];
    let trials=0,axis=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      Object.defineProperty(ui,'arenaDirection',{configurable:true,get:()=>axis});
      for(const hz of [30,60,120])for(const dir of [-1,1])for(const side of [-1,1])
      for(const cleave of [0,3])for(const delay of [0,4])for(const late of [false,true])
      for(const when of ['skid','turn','last','expired','walk']){
        s.applyRewindSnapshot(base);
        const b=c.guardian,p=s.player,dt=1000/hz,hp=b.hp;
        const tick=()=>s.update(0,dt);
        const until=test=>{for(let i=0;i<4*hz&&!test()&&b.phase==='open';i++)tick();};
        b.dir=dir;b.facing=side;b.anchor=dir<0 ? .36 : .64;
        if(late)b.ms=f.duration(b)-235;
        levels.soulCleave=cleave;levels.deathsDelay=delay;
        p.x=f.crossLine(b)-side*72;
        axis=0;s.attack();until(()=>b.cuts===1);
        if(when!=='walk')s.startSlide();
        axis=side;
        until(()=>side*(p.x-f.crossLine(b))>=0);
        if(when==='skid')s.attack();
        if(when==='walk'){
          axis=0;until(()=>b.ms-b.pulseAt>910);
        }else{
          if(when!=='turn'){axis=0;s.endSlide();}
          until(()=>b.crossTravel===1&&p.attackCooldownMs<=0);
          if(when==='last')until(()=>b.crossUntil-b.ms<=dt*(p.slowMs>0?s.powerManager.slowEffect().multiplier:1)+1e-6);
          if(when==='expired')until(()=>!b.crossDir);
          if(when!=='skid')s.attack();
          for(let i=0;i<Math.ceil(320/dt);i++)tick();
        }
        const scored=when!=='walk'&&when!=='expired';
        trials++;
        if(b.hp!==hp-(scored?4:when==='walk'?1:2)||p.hp!==3||(p.crosscuts||0)!==+scored||p.heartBreaks){
          if(failures.length<5)failures.push({hz,dir,side,cleave,delay,late,when,b,x:p.x,hp});
        }
      }
    }finally{
      delete ui.arenaDirection;
      s.applyRewindSnapshot(base);Object.assign(levels,old);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {trials,failures};
  });
  console.log('Timing',JSON.stringify(report));
  assert.deepEqual(report.failures,[]);
}
