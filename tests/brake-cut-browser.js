'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async (browser,h)=>{
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const errors=[];
    ctx.on('page',tab=>tab.on('pageerror',e=>errors.push(e.message)));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-brake-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      const aim=c.encounter.target();
      return {enabled:c.brakeCut,x:p.x,hp:p.hp,gold:s.goldCollected,souls:s.soulCount,
        phase:b?.phase,boss:b?.hp,slot:b?.armed,plant:b?.brake,hits:p.brakeCuts,ms:b?.ms,
        gap:aim&&aim.x-p.x,axis:s.ui.arenaDirection,text:c.encounter.grove.prompt?.text};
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
      await observe(page);
    };
    const sound=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.name==='brake-step'&&a.peak>0).length);
    async function runCut(vine){
      const touch=await ctx.newCDPSession(page);
      const right=await h.controlPoint(page,'right'),cut=await h.controlPoint(page,'attack',2);
      const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
      const saving=vine!==hard;
      try{
        await send('touchStart',right);
        await frames(vine?2:hard?7:6);
        const aim=await read();
        console.log('Approach',hard,aim);
        assert.equal(aim.text,vine?'Tap Cut · Brake at vine':'Tap Cut · Brake at heart');
        assert.equal(await page.locator('#controls').getAttribute('data-forest-aim'),'cut');
        assert.equal(aim.axis,1);
        if(!vine)assert(aim.gap>=0&&aim.gap<30,'close enough to run past during windup');
        await shot(vine?'vine':'heart');
        await send('touchStart',right,cut);
        await frames(4);
        const step=await read();
        assert.equal(step.plant.slot,vine?0:null);
        assert.equal(step.axis,1);
        assert.equal(step.boss,aim.boss);
        assert.equal(step.slot,aim.slot);
        assert.equal(step.hits,aim.hits);
        assert(Math.abs(step.gap-68)<Math.abs(aim.gap-68));
        assert.equal(await sound(),hard?0:1);
        await shot(vine?'plant':'heel');
        if(!saving){
          await frames(12);
          const landed=await read();
          assert.equal(landed.axis,1);
          assert.equal(landed.hits,vine?1:2);
          await frames(3);
          assert((await read()).x>landed.x,'the held stick resumes moving after contact');
        }
      }finally{await send('touchEnd');await touch.detach();}
      if(saving){
        await frames(0);await reload();await frames(15);
        assert.equal(await sound(),0,'resume must not repeat the skid');
      }
      const hit=await read();
      assert.equal(hit.plant,undefined);
      assert.equal(hit.hits,vine?1:2);
      assert.equal(hit.hp,3);
      assert.equal(hit.slot,0);
      assert.equal(hit.boss,(hard?9:7)-(vine?0:2));
      await shot(vine?'snare':'hit');
      console.log('Contact',hard,hit);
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
      await h.runForest(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.runForest(page);
      await h.untilBossPhase(page,'wind',100);
      assert.equal((await read()).enabled,true);
      await observe(page);
      await runCut(true);
      await h.untilBossPhase(page,'open',410);
      const pin=await read();
      assert.deepEqual([pin.gold,pin.souls,pin.hp,pin.boss],[23,2,3,hard?8:6]);
      if(process.argv.includes('--timing'))await timing(page);
      await runCut(false);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      console.log('Clear',hard,receipt);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert.match(await page.locator('#campaign-detail').innerText(),/Brake Cuts [2-9]/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).hits,undefined);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Brake Cut',viewport,errors,await read().catch(()=>null));throw e;}
    finally{await ctx.close();}
  }
};

// Fork the touch run at the first pin. Use the live sweep, including the
// rising heart, the last legal tap and the opposite-facing blade.
async function timing(page){
  const report=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,levels=s.powerManager.levels,old={...levels};
    const play=GRIM_ACTION_AUDIO.play;
    let total=0;
    const errors=[];
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const fps of [30,60,90,120])for(const dir of [-1,1])for(const slow of ['normal','focus','delay'])
        for(const cleave of [0,3])for(const kind of ['vine','rise','heart','late'])for(const gap of [0,15,80,148]){
          s.applyRewindSnapshot(base);
          const b=c.guardian,p=s.player,axis=dir<0?'left':'right',slot=dir<0?1:0;
          const vine=kind==='vine',hp=b.hp;
          b.dir=-dir;b.facing=dir;b.anchor=f.catchU(b,slot);b.armed=slot;
          if(vine){b.phase='wind';b.armed=-1;b.caught=false;b.anchor=1-slot;}
          if(kind==='rise')b.ms=0;
          if(kind==='late')b.ms=f.duration(b)-230;
          p.x=(vine?f.vinePoint(b,slot):f.heart(b)).x-dir*gap;
          const {left,right}=f.bounds(b);
          if(p.x<left||p.x>right)continue;
          levels.soulCleave=cleave;
          if(slow==='delay'){levels.deathsDelay=4;s.activateSlowTime();}
          if(slow==='focus'&&!f.trail.spend())throw Error('Expected stored time');
          s.ui.pressHold(axis,'timing');
          try{
            s.attack();
            const started=!!b.brake;
            for(let frame=0;frame<Math.ceil(.27*fps);frame++)s.update(0,1000/fps);
            total++;
            if(!started||b.brake||p.brakeCuts!==base.player.brakeCuts+1||p.hp!==3||
                b.armed!==slot||b.hp!==hp-(vine?0:1)){
              if(errors.length<5)errors.push({fps,dir,slow,cleave,kind,gap,started,hp,boss:b.hp,slot:b.armed,hits:p.brakeCuts});
            }
          }finally{s.ui.releaseHold(axis,'timing');}
        }
    }finally{
      s.applyRewindSnapshot(base);Object.assign(levels,old);c.save=save;
      GRIM_ACTION_AUDIO.play=play;s.drawScene=draw;s.drawScene();
    }
    return {total,errors};
  });
  console.log('Brake Cut timing',report);
  assert(report.total>500);
  assert.deepEqual(report.errors,[]);
}
