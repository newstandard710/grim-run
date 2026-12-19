'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({hasTouch:true,viewport,reducedMotion:hard?'reduce':'no-preference',
      ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const frames=n=>h.advance(page,'frames',n);
    const tap=id=>page.locator('#'+id).tap();
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-wave-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,b=s.campaign.guardian;
      return {version:GRIM_CONFIG.version,enabled:s.campaign.reapingWave,m:s.distance,hp:p.hp,
        gold:s.goldCollected,souls:s.soulCount,buds:p.buds||0,damage:p.waveDamage||0,a:p.reap,
        guard:b?.hp,phase:b?.phase,ms:b?.ms,cue:b?s.campaign.encounter.grove.prompt.text:s.ui.trailWarning};
    });
    async function reload(){
      const before=await read();
      await tap('pause-btn');await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);
      const after=await read();
      for(const k of ['enabled','m','gold','hp','a','guard','phase','ms','damage','buds'])
        assert.deepEqual(after[k],before[k],k);
    }
    async function approach(m){
      await h.touchApproach(page,m);
      if(await page.locator('#vendor-intro-skip').isVisible()){
        await tap('vendor-intro-skip');
        await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        await h.touchApproach(page,m);
      }
    }
    async function cast(n,boss=false,miss=false){
      const touch=await ctx.newCDPSession(page);
      const point=async(id,selector,y=.5)=>{
        const box=await page.locator(selector).boundingBox();
        return {id,x:box.x+box.width*.5,y:box.y+box.height*y};
      };
      const down=await point(1,boss?'#arena-joystick':'#slide-btn',boss ? .82 : .5);
      const cut=await point(2,'#attack-btn');
      const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
      const id=boss?'guardian':miss?'miss':String(n);
      try{
        await send('touchStart',down);await frames(7);
        const start=await read();assert.match(start.cue,/Cut/,JSON.stringify(start));
        await shot(id+'-ready');
        await send('touchStart',down,cut);await frames(5);
        if(n===1||miss)await send('touchEnd');
        await frames(9);await shot(id+'-launch');
        const low=await read();assert(low.a,JSON.stringify(low));
        if(n===3&&!miss){
          for(let i=0;i<24&&(await read()).a.hits<2;i++)await frames(3);
          const high=await read();
          assert.equal(high.a.hits,2,JSON.stringify(high));
          assert.match(high.cue,/Release Cut/);
          await shot(id+'-high');
          await frames(6);
        }else await frames(42);
        if(n>1&&!miss)await send('touchEnd');
        if(n===3&&!miss)await reload();
        if(boss)await h.untilBossPhase(page,'reap',1310);
        else await h.advance(page,'meters',low.a.m+[0,26,36,41][n]);
        await shot(id+'-result');
      }finally{await touch.detach();}
    }
    try{
      await h.boot(page);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      for(const [i,m] of [143,916,1576].entries()){
        await approach(m-7);
        const before=await read();
        assert(before.enabled&&before.hp===3,JSON.stringify(before));
        if(process.argv.includes('--timing'))await timing(page,i+1);
        await cast(i+1);
        const after=await read();
        console.log('Branch',hard,m,JSON.stringify(after));
        assert.deepEqual([after.buds-before.buds,after.hp],[i+1,3]);
        assert(after.gold-before.gold>=i+1);
        if(i===1){
          const sounds=await page.evaluate(()=>cueAudit.starts.filter(c=>c.name.startsWith('reap-')&&c.peak>0).map(c=>c.name));
          if(hard)assert.deepEqual(sounds,[]);
          else for(const cue of ['reap-cast','reap-1','reap-2'])assert(sounds.includes(cue),JSON.stringify(sounds));
        }
      }
      await h.runForest(page);
      const arrival=await read();console.log('Guardian',JSON.stringify(arrival));
      assert.deepEqual([arrival.phase,arrival.hp,arrival.buds,arrival.souls],['arrival',3,6,2]);
      // Let the first charge pass and move into the path of the rolling thorn.
      await h.untilBossPhase(page,'wind');
      const walk=await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],f=s.campaign.encounter;
        return Math.round((f.world(s.campaign.guardian,.5)-s.player.x)*60/f.moveSpeed());
      });
      if(walk)await h.holdControl(page,walk>0?'right':'left',Math.abs(walk));
      // The antlers already reach close to center on a narrow screen.
      // Slide in the final tenth of the first tell, before contact.
      await h.untilBossPhase(page,'wind',2080);
      await h.holdControl(page,'slide','land');
      const paw=await h.untilBossPhase(page,'hoof',300);
      assert.equal(paw.playerHp,3,'The opening charge must clear before trying the wave');
      await cast(3,true);
      const hit=await read();console.log('Return',JSON.stringify(hit));
      assert.deepEqual([hit.hp,hit.damage,hit.guard],[3,3,arrival.guard-3]);
      await h.untilBossPhase(page,'wind');
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      await shot('clear');
      assert.match(await page.locator('#campaign-detail').innerText(),/Reaping Wave · 6\/6 buds · 3 damage/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(!hard)assert.equal((await h.soulResult(page)).Wallet,'5');
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).buds,0);
      await approach(909);await cast(2,false,true);
      const miss=await read();assert.deepEqual([miss.buds,miss.hp,miss.damage],[1,3,0]);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
    }finally{await ctx.close();}
  }
};

// Start each variant from the same real approach. Include releasing both
// buttons immediately, ordinary slides and a delayed world at full rank.
async function timing(page,count){
  const report=await page.evaluate(count=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),draw=s.drawScene,save=c.save;
    const levels=s.powerManager.levels,old={...levels},book=structuredClone(c.recording);
    const errors=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const cleave of [0,3])for(const delay of [0,4])
        for(const lag of [0,95,190])for(const mode of ['full','tap','hold','skip']){
          s.applyRewindSnapshot(base);
          const dt=1000/hz,p=s.player;
          levels.soulCleave=cleave;levels.deathsDelay=delay;
          const tick=()=>s.update(0,dt);
          const wait=()=>{for(let n=0;n<Math.round(lag/dt);n++)tick();};
          s.startSlide();wait();
          if(mode!=='skip'){
            s.ui.heldKeys.add('KeyA');s.attack();s.endSlide();
            if(mode==='tap')s.ui.heldKeys.delete('KeyA');
          }
          const start=p.buds||0;
          for(let n=0;n<hz*6&&s.distance<base.distance+48;n++){
            if(mode==='full'&&p.reap?.hits===2&&s.ui.cutting){wait();s.ui.heldKeys.delete('KeyA');}
            tick();
          }
          s.ui.heldKeys.delete('KeyA');s.endSlide();
          const want=mode==='skip'?0:mode==='tap'?1:mode==='hold'?Math.min(2,count):count;
          const hits=(p.buds||0)-start;
          if(hits!==want||p.hp!==3||s.goldCollected-base.goldCollected<want||s.state!=='playing')
            errors.push({hz,cleave,delay,lag,mode,hits,want,hp:p.hp,m:s.distance});
          trials++;
        }
    }finally{
      s.ui.heldKeys.delete('KeyA');s.applyRewindSnapshot(base);Object.assign(levels,old);
      c.recording=book;c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {trials,errors};
  },count);
  assert.deepEqual(report.errors,[]);
  console.log('Branch timing',count,report.trials);
}
