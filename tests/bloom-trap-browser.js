'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('page',tab=>tab.on('pageerror',e=>errors.push(e.message)));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const wait=(phase,ms)=>h.untilBossPhase(page,phase,ms);
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-bloom-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,b=c.guardian,p=s.player;
      return {hp:p.hp,x:p.x,phase:b?.phase,ms:b?.ms,boss:b?.hp,plates:b?.bark.length,
        gold:s.goldCollected,souls:s.soulCount,damage:p.bloomDamage,charge:b?.bloomMs,
        cue:c.encounter.grove.prompt?.text};
    });
    const heard=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&['bridge-sprout','burr-catch','root-burst'].includes(a.name)).map(a=>a.name));
    const reopen=async()=>{
      const before=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);await observe(page);
      assert.deepEqual(await read(),before);
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),'0.108.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard&&await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.runForest(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.runForest(page);await h.checkArenaLayout(page);
      await wait('wind',100);
      if(!hard)await h.holdControl(page,'right',5);
      await frames(3);await cut();await wait('open',410);
      await cut();await frames(47);await cut();await wait('rise',60);
      await shot('rise');
      await h.holdControl(page,'right',hard?20:19);
      await shot('plant');await observe(page);
      const start=await read(),hp=hard?5:3;
      console.log('Flower',hard,start);
      assert.deepEqual([start.boss,start.hp,start.plates,start.cue],[hp,3,4,'Hold Down · Bloom Trap']);
      assert.deepEqual(await page.evaluate(()=>[
        grimRun.scene.scenes[0].ui.joystick.pad.dataset.dodge,
        document.getElementById('controls').dataset.forestAim,
        getComputedStyle(document.querySelector('.stick-slide')).outlineStyle
      ]),[undefined,'plant','solid'],'an optional plant must not signal a dodge');
      if(process.argv.includes('--timing'))await timing(page);
      if(hard){
        await page.keyboard.down('ArrowDown');await frames(22);await page.keyboard.up('ArrowDown');
      }else await h.holdControl(page,'slide',22);
      await wait('hoof',80);await shot('ready');
      assert.equal((await read()).cue,'Bloom Trap ready');
      const sounds=hard?await heard():[];
      if(hard)await reopen();
      await wait('bloom',70);await shot('catch');
      assert.equal((await read()).boss,hp);
      await wait('bloom',300);await shot('root');
      if(!hard){sounds.push(...await heard());await reopen();}
      await wait('bloom',550);await shot('strike');
      const hit=await read();
      console.log('Strike',hard,hit);
      assert.deepEqual([hit.boss,hit.plates,hit.hp,hit.damage,hit.gold,hit.souls,hit.cue],
        [hp-1,5,3,1,start.gold,start.souls,'Bloom Trap · −1']);
      assert.deepEqual(sounds.concat(await heard()),hard?[]:['bridge-sprout','burr-catch','root-burst']);
      await wait('wind');await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert.match(await page.locator('#campaign-detail').innerText(),/Bloom Trap · 1 damage/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(hard)assert(await page.locator('#shadow-race').isVisible());
      console.log('Clear',hard,receipt);
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();
      assert(!replay.damage&&!replay.charge&&replay.hp===3);
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Bloom Trap',errors,await read().catch(()=>null));throw e;}
    finally{await ctx.close();}
  }
};

async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    let hits=0,misses=0,rewinds=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120]){
        const tick=()=>s.update(0,1000/hz);
        const until=phase=>{
          for(let i=0;i<hz*4&&c.guardian.phase!==phase;i++)tick();
          if(c.guardian.phase!==phase)throw Error('Expected '+phase+' at '+hz+' Hz');
        };
        const required=Math.ceil(.24*hz);
        for(const hold of [3,required-1,required,Math.ceil(.5*hz)]){
          s.applyRewindSnapshot(base);s.startSlide();
          for(let i=0;i<hold;i++)tick();
          s.endSlide();
          if(hold<required){
            until('burr');
            for(let i=0;i<hz&&s.player.hp===3;i++)tick();
            if(s.player.hp!==2||s.player.bloomDamage)throw Error('Short hold blocked the thorn');
            misses++;
          }else{
            until('burr');
            const ready=s.worldSnapshot();
            until('bloom');
            for(let i=0;i<hz*.2;i++)tick();
            const root=s.worldSnapshot();
            for(const snapshot of [root,ready]){
              s.applyRewindSnapshot(snapshot);
              until('wind');
              if(s.player.bloomDamage!==1||s.player.hp!==3||c.guardian.hp!==base.guardian.hp-1||
                snapshot.guardian.hp!==base.guardian.hp||snapshot.player.bloomDamage)
                throw Error('Wrong damage after Rewind at '+hz+' Hz');
              hits++;rewinds++;
            }
          }
        }
      }
    }finally{
      s.applyRewindSnapshot(base);c.pendingFeedback.length=pending;
      GRIM_ACTION_AUDIO.play=play;s.drawScene=draw;c.save=save;s.drawScene();
    }
    return {hits,misses,rewinds};
  });
  console.log('Bloom Trap timing',result);
  assert.deepEqual(result,{hits:16,misses:8,rewinds:16});
}
