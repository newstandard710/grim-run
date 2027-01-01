'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-lock'),rewind=process.argv.includes('--lock-rewind');
  let storageState;
  for(const hard of rewind?[false]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,storageState,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(60000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const wait=(phase,ms)=>h.untilBossPhase(page,phase,ms);
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,b=c.guardian,p=s.player,g=c.encounter.grove;
      return {phase:b?.phase,ms:b?.ms,boss:b?.hp,hp:p.hp,damage:p.antlerDamage||0,lock:b?.lock,
        enabled:!!c.antlerLock,ready:p.focusReady,plates:b?.bark?.length,gold:s.goldCollected,souls:s.soulCount,
        control:g.promptControl,text:g.prompt?.text,mode:s.state,rewind:s.rewindPlayback?.elapsedMs};
    });
    async function shot(name){
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-lock-'+name+'.png'});
    }
    async function reopen(){
      const state=await read();
      if(!state.rewind)await tap('pause-btn');
      await page.close();page=await ctx.newPage();await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),state);
    }
    async function hold(action,until){
      if(!hard)return h.holdControl(page,action,until);
      const key=action==='attack'?'KeyA':'ArrowRight';
      await page.keyboard.down(key);await until();await page.keyboard.up(key);
    }
    async function catchCharge(){
      await wait('bound');
      await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],f=s.campaign.encounter,b=s.campaign.guardian;
        while(b.phase==='bound'&&!f.chargeGuide(b))s.update(0,1000/60);
        if(b.phase!=='bound')throw Error('No charge counter');
      });
      await frames(4);await shot('charge');
      if(!before)assert.match((await read()).text,/hold Cut/i);
      await hold('attack',()=>frames(18));
      const hit=await read();
      console.log('Contact',hard,hit);
      assert.deepEqual([hit.phase,hit.hp,hit.damage,hit.ready],[before?'snag':'lock',3,0,true]);
      if(!before)assert.equal(hit.control,'right');
    }
    async function push(strong){
      const hp=strong?9:7;
      await observe(page);
      await hold('right',async()=>{
        await wait('lock',680);await shot('push');
        assert(await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0];
          return s.motionArt.weapon.visible&&s.motionArt.body[0].visible&&!s.player.attackMs;
        }),'The planted Scythe stays visible after the attack ends');
        await wait('lock',strong?1220:1390);
        const q=await read();
        assert.equal(q.boss,hp-3);assert.equal(q.plates,3);
        assert.equal(q.text,'Let go to brace');await shot('brace');
      });
      await wait('lock',strong?1630:1880);
      assert.equal((await read()).text,'Braced');
      const sound=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&
        ['anvil-strike','wall-plant','pendulum-tick'].includes(a.name)).map(a=>a.name));
      assert.deepEqual(await sound(),hard?[]:['anvil-strike','pendulum-tick','wall-plant']);
      await reopen();
      if(!strong){
        await page.setViewportSize({width:390,height:844});await frames(1);await shot('rotate');
        await page.setViewportSize(viewport);await frames(1);
      }
      await wait('lock',strong?1850:2060);
      await hold('right',()=>wait('lock',strong?2610:2950));
      assert.equal((await read()).damage,2);
      await wait('lock',strong?3190:3650);
      await hold('right',()=>wait('lock',strong?3770:4250));
      const end=await read();await shot('third');
      assert.deepEqual([end.damage,end.boss,end.plates,end.hp,end.ready],[3,hp-5,5,3,true]);
      await wait('open',410);
      await shot('open');
      assert.equal((await read()).text,'Tap Cut · heartwood');
      await tap('attack-btn');await frames(22);
      assert.equal((await read()).boss,hp-6);
      await h.defeatGuardian(page);await frames(90);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.132.0':'0.145.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard&&before)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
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
      if(rewind)await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
      await catchCharge();
      if(before)continue;
      if(rewind){
        await hold('right',()=>wait('lock',1060));
        assert.equal((await read()).damage,1);
        await tap('rewind-btn');await frames(14);
        assert((await read()).rewind>0);await reopen();
        for(let i=0;i<130&&(await read()).mode==='rewinding';i++)await frames(1);
        const back=await read();console.log('Rewind',back);
        assert.deepEqual([back.boss,back.plates,back.damage],[7,0,0]);
        await catchCharge();
      }
      await push(hard);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      console.log('Clear',hard,receipt);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert.match(await page.locator('#campaign-detail').innerText(),/Antler Lock · 3 damage/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert(!replay.damage&&replay.hp===3&&!replay.lock);
      await tap('pause-btn');await tap('campaign-save-menu');
      const slot=()=>page.evaluate(hard=>localStorage.getItem('grim-run-forest-'+(hard?'hard-':'')+'attempt-v1'),hard);
      const saved=await slot(),bank=(await h.wallet(page)).souls;
      assert(JSON.parse(saved).antlerLock);
      if(!hard){
        storageState=await ctx.storageState();
        assert.deepEqual(errors,[]);continue;
      }
      await tap('bosses-btn');
      for(const strong of [false,true]){
        await page.locator('#boss-grid [data-chapter=forest]').tap();
        if(strong)await page.locator('#boss-hard').check();
        await tap('boss-battle');await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.overhaul===2);
        await catchCharge();
        // Keep pushing through both blows. Losing ground never refunds armor.
        await hold('right',async()=>{
          await wait('lock',strong?1770:1960);
          const kick=await read();
          assert(kick.lock.repelled&&kick.lock.travel<.3&&kick.damage===1);
          await wait('open');
        });
        const missed=await read();console.log('Lost ground',strong,missed);
        assert.equal(missed.damage,strong?1:2);
        await h.defeatGuardian(page);await frames(90);
        await page.locator('#boss-result').getByText(/Victory/).waitFor();
        assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,bank);
        await tap('boss-back');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};
