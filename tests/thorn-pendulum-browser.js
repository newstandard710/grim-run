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
    const spend=()=>hard?page.keyboard.press('f'):tap('crossbow-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-pendulum-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,b=c.guardian,p=s.player,g=c.encounter.grove;
      return {version:GRIM_CONFIG.version,enabled:c.thornPendulum,phase:b?.phase,ms:b?.ms,hp:p.hp,
        boss:b?.hp,gold:s.goldCollected,souls:s.soulCount,cuts:b?.cuts,counter:b?.countered,
        ready:p.focusReady,uses:p.focusUses||0,damage:p.pendulumDamage,hits:p.pendulumHits,
        drop:b?.pendulum,control:g.promptControl,text:g.prompt?.text,title:g.caption?.text};
    });
    const heard=()=>page.evaluate(()=>cueAudit.starts.filter(c=>c.name.startsWith('pendulum-')&&c.peak>0).map(c=>c.name));
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);
      if(hard){
        await h.openChapters(page);await page.locator('#forest-hard').check();
        await page.getByRole('button',{name:'RESUME FOREST HARD'}).tap();
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      }else await h.restoreForest(page);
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
      await h.runForest(page);await h.checkArenaLayout(page);
      await h.untilBossPhase(page,'bound');
      if(hard)await spend();
      await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],f=s.campaign.encounter,b=s.campaign.guardian;
        while(b.phase==='bound'&&!f.chargeGuide(b))s.update(0,1000/60);
        if(b.phase!=='bound')throw Error('No counter cue');
      });
      await frames(4);await shot('counter');
      if(hard)await page.keyboard.press('a');else await tap('attack-btn');
      await h.untilBossPhase(page,'snag',320);await shot('catch');
      await h.untilBossPhase(page,'open');
      const start=await read(),hp=hard?7:5,power=hard?1:2;
      console.log('Counter',viewport,start);
      assert.deepEqual([start.enabled,start.hp,start.boss,start.counter,start.ready],[true,3,hp,true,true]);
      if(process.argv.includes('--timing'))await timing(page);
      await observe(page);
      await h.untilBossPhase(page,'open',410);await shot('first');
      assert.equal((await read()).control,'time');
      if(!hard){
        await h.untilBossPhase(page,'open',870);await shot('turn');
        await h.untilBossPhase(page,'open',1240);await shot('return');
      }
      assert.equal((await read()).text,hard?'Slow Time · 1 now, 2 on return':'Tap Slow Time · 2 damage');
      const sounds=await heard();
      await spend();await frames(5);await shot('drop');
      const drop=await read();
      assert.deepEqual([drop.boss,drop.drop?.power,drop.ready,drop.uses],[hp,power,false,hard?2:1]);
      await reload();
      await frames(11);await shot('strike');
      const hit=await read();
      console.log('Impact',hit);
      assert.deepEqual([hit.hp,hit.boss,hit.damage,hit.hits,hit.cuts,hit.title,hit.gold,hit.souls],
        [3,hp-power,power,1,0,'THORN PENDULUM · −'+power,start.gold,start.souls]);
      assert.deepEqual(sounds.concat(await heard()),hard?[]:['pendulum-tick','pendulum-tock','pendulum-strike']);
      if(hard){
        await reload();await h.defeatGuardian(page);
      }else{
        // The return plus two registered heart strikes can finish Normal
        // on the first charge without a purchase, moth or extra damage.
        assert.equal(hit.control,'cut');
        await tap('attack-btn');await frames(22);
        assert.equal((await read()).boss,2);
        const beat=await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.pulseAt+570);
        await h.untilBossPhase(page,'open',beat);
        assert.equal((await read()).text,'Tap Cut · Break heartwood');
        await tap('attack-btn');await frames(20);await shot('finish');
        const end=await read();
        console.log('First charge finish',end);
        assert.deepEqual([end.boss,end.phase,end.cuts,end.hp],[0,'fall',2,3]);
      }
      await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      console.log('Clear',hard,receipt);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert((await page.locator('#campaign-detail').innerText()).includes('Thorn Pendulum · '+power+' damage'));
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();
      assert.deepEqual([replay.damage,replay.hits,replay.uses,replay.hp],[undefined,undefined,0,3]);
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Pendulum',viewport,errors,await read().catch(()=>null));throw e;}
    finally{await ctx.close();}
  }
};

// Replay the first counter reached through Campaign. Run both directions
// with the real movement, slowdown and contact clocks, then restore play.
async function timing(page){
  const report=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play;
    const levels=s.powerManager.levels,old={...levels},errors=[];
    let trials=0,hits=0,rewinds=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const fps of [30,60,90,120])for(const dir of [-1,1])for(const delay of [false,true])
        for(const age of [230,285,465,603,670,1050,1125,1300,1440,1500,0]){
          s.applyRewindSnapshot(base);
          const b=c.guardian,p=s.player,hp=b.hp,dt=1000/fps;
          const fail=why=>errors.push({why,dir,age,fps,delay,hp:b.hp,ms:b.ms});
          const frame=()=>s.update(0,dt);
          b.dir=dir;b.facing=-dir;
          if(dir>0)b.anchor=1-b.anchor;
          levels.deathsDelay=delay?4:0;
          if(delay)p.slowMs=185;
          for(let i=0;i<fps*3&&b.ms<age;i++)frame();
          const power=[285,465,603].includes(age)?1:[1125,1300,1440].includes(age)?2:0;
          if(age&&(!s.fireCrossbow()||s.fireCrossbow()))fail('spend');
          if((b.pendulum?.power||0)!==power||b.hp!==hp)fail('tap');
          for(let i=0;i<Math.ceil(fps*.08);i++)frame();
          const mid=s.worldSnapshot();
          for(let i=0;i<Math.ceil(fps*.3);i++)frame();
          if(b.hp!==hp-power||p.hp!==3||b.cuts||p.focusReady!==!age||
             (p.pendulumDamage||0)!==power||mid.guardian.pendulum?.hit!=null)fail('impact');
          if(power){
            hits++;
            s.applyRewindSnapshot(mid);
            for(let i=0;i<Math.ceil(fps*.4);i++)frame();
            if(c.guardian.hp!==hp-power||s.player.pendulumHits!==1||s.player.pendulumDamage!==power)
              fail('rewind');
            rewinds++;
          }
          trials++;
        }
    }finally{
      s.applyRewindSnapshot(base);Object.assign(levels,old);s.drawScene=draw;c.save=save;
      GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return {trials,hits,rewinds,errors:errors.slice(0,5)};
  });
  console.log('Pendulum timing',report);
  assert.deepEqual(report,{trials:176,hits:96,rewinds:96,errors:[]});
}
