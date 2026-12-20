'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {version:GRIM_CONFIG.version,hp:p.hp,m:s.distance,on:c.tripwire,phase:b?.phase,ms:b?.ms,
        boss:b?.hp,stake:b?.stake,taut:b?.taut,x:p.x,hits:p.wireHits||0,gold:s.goldCollected,souls:s.soulCount};
    });
    const audio=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('wire-')).map(a=>a.name));
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');
    };
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),before);
    };
    const plant=async name=>{
      const touch=await ctx.newCDPSession(page);
      const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
      try{
        const down=await h.controlPoint(page,'slide');
        await send('touchStart',down);await frames(4);
        assert.match(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.art.label.text),/PLANT TRIPWIRE/);
        await shot(name+'-pin');
        await send('touchStart',down,await h.controlPoint(page,'attack',2));await frames(13);
      }finally{await send('touchEnd');await touch.detach();}
      assert.equal((await read()).phase,'wire');
      await shot(name+'-planted');
    };
    const cross=async(name,direction,n)=>{
      await h.holdControl(page,direction,n);
      const now=await read();
      assert.equal(now.taut,true,JSON.stringify(now));await shot(name+'-taut');
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Supply only the unlocks. Start a fresh, ordinary Campaign from Home.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        lava:{cleared:true},...(hard?{finalRealm:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();const skip=page.getByRole('button',{name:'SKIP',exact:true});
      await skip.waitFor();await shot('lesson');await skip.tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await h.touchApproach(page);
      const arrival=await read();console.log('Arrival',arrival);
      assert.deepEqual([arrival.on,arrival.hp,arrival.boss],[true,3,3]);
      await h.breachGate(page,1);await tap('attack-btn');await h.untilBossPhase(page,'struck');
      await h.untilBossPhase(page,'brace',200);
      if(process.argv.includes('--timing'))await timing(page);
      await observe(page);await plant('miss');
      // Cross without lifting. The charge warning starts over in full.
      await cross('miss','right',42);
      const loose=await h.untilBossPhase(page,'brace');
      assert.deepEqual([loose.triedWire,loose.hp,loose.ms],[true,2,0]);await shot('loose');
      assert.deepEqual(await audio(),hard?[]:['wire-plant','wire-tight','wire-slack']);
      await h.untilBossPhase(page,'jam');
      const guard=await h.untilBossPhase(page,'brace',120);
      assert.equal(guard.dir,1);await h.holdControl(page,'left',4);
      await plant('first');await h.holdControl(page,'left',15);
      await reload();await observe(page);
      await cross('first','left',40);
      await h.holdControl(page,'jump',1);await frames(15);
      assert.equal((await read()).phase,'topple');await shot('first-trip');
      await h.untilBossPhase(page,'struck');
      assert.deepEqual(await audio(),hard?[]:['wire-tight','wire-snap','wire-crash']);
      const first=await read();assert.deepEqual([first.hp,first.hits,first.boss],[3,1,1]);
      await h.breachGate(page,3);await h.untilBossPhase(page,'brace',200);
      if(process.argv.includes('--timing'))await timing(page);
      await plant('last');await cross('last','right',42);
      // The same short hop will not lift the final seal. Land and try again.
      await h.holdControl(page,'jump',1);await frames(31);
      const short=await read();assert.deepEqual([short.phase,short.hits,short.boss],['wire',1,1]);
      await h.holdControl(page,'jump',14);await shot('last-lift');
      assert.equal((await read()).phase,'topple');
      await reload();await observe(page);
      await h.untilBossPhase(page,'fall',45);
      assert.deepEqual(await audio(),hard?[]:['wire-crash']);await shot('last-fall');
      const end=await read(),bank=(await h.wallet(page)).souls;
      assert.deepEqual([end.hp,end.boss,end.hits,end.gold,end.souls],[3,0,2,arrival.gold,arrival.souls]);await frames(90);
      await tap('forest-story-skip');await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),/Tripwire · 2 seals/);
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('receipt');
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const retry=await read();assert.deepEqual([retry.m,retry.hits],[0,0]);
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear and replay',end);
    }catch(e){console.error('Last frame',await read(),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Start each trial at the actual brace reached above. Use the production
// low swing, stick movement and jump arc, then restore the untouched fight.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,ui=s.ui;
    const base=s.worldSnapshot(),draw=s.drawScene,save=c.save;
    const levels=s.powerManager.levels,old={...levels},kit=s.runLoadout.levels,prior={...kit};
    const failures=[];
    let trials=0,axis=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      Object.defineProperty(ui,'arenaDirection',{configurable:true,get:()=>axis});
      for(const hz of [30,60,120])for(const dir of [-1,1])for(const jump of [0,1,2,3])
      for(const cleave of [0,3])for(const slow of [0,4])for(const kind of ['tap','hold','last']){
        s.applyRewindSnapshot(base);
        const b=c.guardian,p=s.player,dt=1000/hz;
        const step=()=>s.update(0,dt);
        if(dir>0){
          b.keeper=b.from=1-b.keeper;b.dir=dir;b.facing=-dir;b.stop=1-b.stop;
          p.x=f.world(b,.68);
        }
        kit.deathsLeap=jump;levels.soulCleave=cleave;levels.deathsDelay=slow;
        axis=0;s.startSlide();step();draw.call(s);s.attack();
        for(let i=0;i<hz*.25&&b.phase==='brace';i++)step();
        s.endSlide();axis=-dir;
        for(let i=0;i<hz*1.2&&b.phase==='wire'&&!b.taut;i++)step();
        axis=0;
        if(kind==='last'&&b.phase==='wire'){
          while(b.ms+dt<f.duration(b)&&b.phase==='wire')step();
        }
        s.jump();if(kind==='tap')s.jumpEnd();
        for(let i=0;i<hz*2&&b.phase!=='struck'&&b.phase!=='fall';i++)step();
        const expected=Number(kind!=='tap'||b.court===2);
        if(b.hp!==base.guardian.hp-expected||p.hp!==base.player.hp||
           (p.wireHits||0)!==(base.player.wireHits||0)+expected)
          failures.push({hz,dir,jump,cleave,slow,kind,phase:b.phase,hp:b.hp,player:p.hp,taut:b.taut});
        trials++;
      }
    }finally{
      delete ui.arenaDirection;
      Object.assign(levels,old);Object.assign(kit,prior);
      s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;s.drawScene();
    }
    return {court:base.guardian.court,trials,failed:failures.length,examples:failures.slice(0,5)};
  });
  console.log('Timing',JSON.stringify(result));assert.equal(result.failed,0);
}
