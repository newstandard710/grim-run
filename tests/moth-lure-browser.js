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
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-lure-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian,g=c.encounter.grove;
      return {version:GRIM_CONFIG.version,enabled:c.mothLure,hp:p.hp,gold:s.goldCollected,souls:s.soulCount,
        phase:b?.phase,boss:b?.hp,ms:b?.ms,cuts:b?.cuts,x:p.x,y:p.y,anchor:b?.anchor,
        rescued:p.rescues,used:p.lures,hits:p.lureHits,echo:p.echoHits,text:g.prompt?.text,title:g.caption?.text};
    });
    const heard=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&['moth-call','moth-crash'].includes(a.name)).map(a=>a.name));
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
      await h.touchApproach(page,620);
      const cue=control=>page.evaluate(control=>{
        const s=grimRun.scene.scenes[0];
        for(let i=0;i<150;i++){
          if(s.ui.lessonControl===control)return;
          s.update(0,1000/60);
        }
        throw Error('Missing '+control+' at '+s.distance);
      },control);
      await cue('attack');await frames(7);await tap('attack-btn');
      await cue('jump');await frames(9);await h.holdControl(page,'jump',25);
      assert.equal((await read()).rescued,1);
      await h.runForest(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.runForest(page);
      await h.checkArenaLayout(page);
      await h.untilBossPhase(page,'wind',150);
      const start=await read(),max=hard?9:7;
      console.log('First windup',start);
      assert.deepEqual([start.enabled,start.hp,start.rescued,start.boss],[true,3,1,max]);
      if(process.argv.includes('--timing'))await timing(page);
      await observe(page);
      if(hard){await page.keyboard.down('ArrowUp');await frames(16);await page.keyboard.up('ArrowUp');}
      else await h.holdControl(page,'jump',16);
      await shot('offer');
      assert.equal((await read()).text,'Tap Cut · Call a moth');
      if(hard)await page.keyboard.press('a');else await tap('attack-btn');
      await frames(12);await shot('ring');
      const ring=await read(),audio=await heard();
      console.log('Dive',ring);
      assert.deepEqual([ring.phase,ring.used,ring.boss,ring.text],['lure',1,max,'Move right · Clear the ring']);
      if(!hard){
        await tap('pause-btn');await page.close();
        page=await ctx.newPage();await h.boot(page);await h.restoreForest(page);await h.resume(page);await frames(0);
        assert.deepEqual(await read(),ring);
        await observe(page);
      }
      const steps=await page.evaluate(()=>Math.ceil(61*60/grimRun.scene.scenes[0].campaign.encounter.moveSpeed()));
      if(hard){await page.keyboard.down('ArrowRight');await frames(steps);await page.keyboard.up('ArrowRight');}
      else await h.holdControl(page,'right',steps);
      await frames(15);await shot('clear');
      assert.equal((await read()).text,'Stay outside the ring');
      await h.untilBossPhase(page,'open',60);await shot('hit');
      const hit=await read();
      console.log('Landed',hit);
      assert.deepEqual([hit.boss,hit.hits,hit.hp,hit.cuts,hit.title],[max-2,1,3,0,'MOTH LURE · −2']);
      assert.deepEqual(hard?await heard():audio.concat(await heard()),hard?[]:['moth-call','moth-crash']);
      await frames(23);await tap('attack-btn');await frames(25);
      const heart=await read();
      assert.deepEqual([heart.boss,heart.cuts,heart.echo],[max-3,1,undefined]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      console.log('Clear',hard,receipt);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert.match(await page.locator('#campaign-detail').innerText(),/Moth Lures 1\/1/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();
      assert.deepEqual([replay.used,replay.hits,replay.rescued],[undefined,undefined,undefined]);
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Moth Lure',viewport,errors,await read().catch(()=>null));throw e;}
    finally{await ctx.close();}
  }
};

// Branch the first windup reached on foot. Try moving both ways, standing
// still and blocking with a shell. Restore the live run before using touch.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,levels=s.powerManager.levels,old={...levels};
    const last=s.lastDamage,notice=s.healthNotice;
    const errors=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const fps of [30,60,90,120])for(const dir of [-1,1])for(const slow of [false,true])
        for(const age of [160,330,470])for(const escape of ['left','right','miss','guard']){
          s.applyRewindSnapshot(base);
          const b=c.guardian,p=s.player,hp=b.hp;
          b.dir=dir;b.anchor=dir<0?1:0;p.x=f.world(b,.5);
          levels.deathsDelay=slow?4:0;
          if(slow)p.slowMs=2200;
          if(escape==='guard')p.guardShell={};
          const dt=1000/fps,step=()=>s.update(0,dt);
          s.jump();
          for(let i=0;i<Math.ceil(age/dt);i++)step();
          s.jumpEnd();s.attack();
          if(b.phase!=='lure')throw Error('Missing dive at '+age+' ms');
          const mark=s.worldSnapshot(),clear=escape==='left'||escape==='right';
          if(clear)s.ui.pressHold(escape,'lure-test');
          for(let i=0;i<Math.ceil(fps*.29);i++)step();
          if(clear)s.ui.releaseHold(escape,'lure-test');
          if(b.hp!==hp||p.hp!==3)throw Error('Hit before touchdown');
          for(let i=0;i<fps*5&&b.phase==='lure';i++)step();
          trials++;
          if(b.phase!=='open'||b.hp!==hp-2*clear||p.hp!==(escape==='miss'?2:3)||
             p.guardShell||!!p.lureHits!==clear||p.lures!==1||f.trail.moths.available(b)!==0||
             mark.guardian.phase!=='lure'||mark.player.lureHits||base.player.lures){
            if(errors.length<4)errors.push({fps,dir,slow,age,escape,hp:p.hp,boss:b.hp,phase:b.phase,hits:p.lureHits});
          }
        }
    }finally{
      s.lastDamage=last;s.healthNotice=notice;
      Object.assign(levels,old);s.applyRewindSnapshot(base);c.save=save;
      GRIM_ACTION_AUDIO.play=play;s.drawScene=draw;s.drawScene();
    }
    return {trials,errors};
  });
  console.log('Dive timings',result);
  assert.equal(result.trials,192);
  assert.deepEqual(result.errors,[]);
}
