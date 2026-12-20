'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h,flare=false)=>{
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const errors=[];
    ctx.on('page',tab=>tab.on('pageerror',e=>errors.push(e.message)));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-sail-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {version:GRIM_CONFIG.version,enabled:s.campaign.leafSail,hp:p.hp,gold:s.goldCollected,souls:s.soulCount,
        x:p.x,y:p.y,m:s.distance,bonus:p.sailGold||0,sail:p.sail,ground:p.grounded,cue:s.ui.trailWarning,
        flares:p.sailFlares||0,log:p.timber?.m};
    });
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await page.close();
      page=await ctx.newPage();await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      const after=await read();
      for(const k of ['x','y','enabled','gold','souls','sail','bonus','flares'])assert.deepEqual(after[k],before[k],k);
    };
    const wait=text=>page.evaluate(text=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<100&&s.state==='playing';i++){
          if(s.ui.trailWarning===text)return;
          s.update(0,1000/60);
        }
        throw Error('No '+text+' at '+s.distance+' m');
      }finally{s.drawScene=draw;s.drawScene();}
    },text);
    const sounds=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('sail-')).map(a=>a.name));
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
      let bonus=0;
      for(const [i,m] of [70,683,1523].entries()){
        await h.touchApproach(page,m-16);
        if(await page.locator('#vendor-intro-skip').isVisible()){
          await tap('vendor-intro-skip');
          await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
          await h.touchApproach(page,m-16);
        }
        const before=await read();
        assert(before.enabled&&before.hp===3&&before.ground,JSON.stringify(before));
        if(process.argv.includes('--timing'))await timing(page,m);
        await observe(page);
        await wait(i?'Jump into the leaves':'Hold Jump now');
        await frames(7);await shot(m+'-jump');
        await h.holdControl(page,'jump',15);await wait('Hold Cut to sail');
        await shot(m+'-cut');await frames(4);
        const goal=i===2?(hard&&!flare?'Release · 2 Gold':'Release or hold for 2'):'Release Cut now';
        await h.holdControl(page,'attack',async()=>{
          if(flare&&i<2){await wait('Hold to glide');return;}
          await wait(goal);await frames(6);await shot(m+'-release');
          assert.equal((await read()).cue,goal);
        });
        const folded=await read();
        assert(folded.sail?.to>folded.x&&!folded.ground);
        await frames(6);await shot(m+'-fold');
        let audio=[];
        if(i===0&&(!flare||!hard)){audio=await sounds();await reload();await observe(page);}
        if(flare){
          const short=await read();
          assert.equal(short.cue,i===2?'Tap Cut for 2 Gold':'Tap Cut to flare');
          if(i===1)assert.equal(short.log,635);
          assert(await page.locator('#attack-btn.lesson-ready').isVisible());
          if(i===1&&!hard)await page.keyboard.press('a');
          else await tap('attack-btn');
          await frames(4);await shot(m+'-flare');
          const up=await read();
          assert(up.sail?.lift&&up.y<short.y&&up.sail.to>short.sail.to,JSON.stringify(up));
          assert.equal(up.gold,before.gold);
          if(i===0&&hard){audio=await sounds();await reload();await observe(page);}
          await tap('attack-btn');
          assert.deepEqual((await read()).sail,up.sail);
          await wait('Sail Flare · +'+(i===2?2:1)+' Gold');
          assert.equal((await read()).flares,i+1);
        }else await frames(14);
        await shot(m+'-land');
        const after=await read(),prize=i===2&&(hard||flare)?2:1;
        bonus+=prize;
        assert.deepEqual([after.ground,after.hp,after.bonus],[true,3,bonus]);
        assert.equal(after.gold,before.gold+prize);
        assert.deepEqual(audio.concat(await sounds()),hard?[]:
          ['sail-open','sail-fold',...(flare?['sail-flare']:[]),'sail-land']);
        console.log('Landing',hard,m,after);
        if(!i){
          await h.advance(page,'meters',96);
          assert.equal((await read()).souls,1);
          await reload();
        }
      }
      await h.touchApproach(page);
      const finish=await read();
      assert.deepEqual([finish.hp,finish.souls,finish.bonus],[3,2,bonus]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      assert((await page.locator('#campaign-detail').innerText()).includes('Leaf Sail · '+bonus+' Gold'));
      if(flare)assert((await page.locator('#campaign-detail').innerText()).includes('Sail Flares 3'));
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).bonus,0);
      assert.equal((await read()).flares,0);
      assert.deepEqual(errors,[]);
      console.log('Clear and replay',finish,receipt);
    }catch(e){console.error('Last frame',await read().catch(()=>null),errors);await shot('error').catch(()=>{});throw e;}
    finally{await ctx.close();}
  }
};

// Replay each actual approach. Keep the single-use opening Soul for the
// uninterrupted touch run instead of banking it hundreds of times.
async function timing(page,m){
  const report=await page.evaluate(m=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),draw=s.drawScene,save=c.save;
    const powers=s.powerManager.levels,old={...powers},rank=s.runLoadout.levels.deathsLeap;
    const book=structuredClone(c.recording),errors=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const leap of [0,3])for(const cleave of [0,3])
        for(const lag of [0,80,150])for(const mode of ['hit','slow','tap','hold','early','skip']){
          s.applyRewindSnapshot(base);
          const dt=1000/hz,p=s.player,initial=p.sailGold||0;
          p.openingGateX=-1;
          s.runLoadout.levels.deathsLeap=leap;powers.soulCleave=cleave;
          powers.deathsDelay=mode==='slow'?4:0;
          if(mode==='slow')p.slowMs=1550;
          const tick=()=>s.update(0,dt);
          const wait=()=>{for(let n=0;n<Math.round(lag/dt);n++)tick();};
          const release=()=>{s.ui.heldKeys.delete('KeyA');s.attackEnd();};
          const double=m===1523&&mode==='slow';
          const want=double?2:mode==='hit'||mode==='slow'?1:0;
          const goal=double?'Release · 2 Gold':m===1523?'Release or hold for 2':'Release Cut now';
          for(let i=0;i<hz*2&&s.ui.lessonControl!=='jump';i++)tick();
          wait();s.jump();
          let pressed=false;
          for(let i=0;i<hz*5&&!p.grounded;i++){
            if(mode!=='skip'&&!pressed&&s.ui.trailWarning==='Hold Cut to sail'){
              wait();s.ui.heldKeys.add('KeyA');s.attack();pressed=true;
              if(mode==='tap')release();
            }
            if(p.sail&&p.sail.to==null&&(mode==='early'||want&&s.ui.trailWarning===goal)){
              if(want)wait();
              release();
            }
            tick();
          }
          release();s.jumpEnd();
          const hits=(p.sailGold||0)-initial;
          const caught=p.lastDraft===m;
          if(hits!==want||!p.grounded||p.hp!==3||caught!==!['tap','skip'].includes(mode)||
             s.state!=='playing'||s.distance< m+6||s.distance>({70:96,683:712,1523:1562})[m])
            errors.push({hz,leap,cleave,lag,mode,caught,hits,want,hp:p.hp,m:s.distance});
          trials++;
        }
    }finally{
      s.ui.heldKeys.delete('KeyA');s.applyRewindSnapshot(base);Object.assign(powers,old);
      s.runLoadout.levels.deathsLeap=rank;c.recording=book;c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {trials,failed:errors.length,errors:errors.slice(0,8)};
  },m);
  console.log('Leaf Sail timing',m,JSON.stringify(report));
  assert.equal(report.failed,0);
}
