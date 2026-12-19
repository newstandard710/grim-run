'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','finalRealm');
  h.url.searchParams.set('session','bells');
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
      const s=grimRun.scene.scenes[0],p=s.player,b=s.campaign.guardian;
      return {m:s.distance,hp:p.hp,gate:p.gate,earned:p.bellGold||0,hits:p.bellHits||0,
        coins:s.coinCount,gold:s.goldCollected,boss:b?.hp,phase:b?.phase,enabled:s.campaign.bellDrop};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');
    };
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);
      assert.deepEqual(await read(),before);
    };
    const warning=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];
      for(let i=0;i<220;i++){
        const g=s.player.gate;
        if(g?.phase==='warning'&&g.ms>=915)return g;
        s.update(0,1000/60);
      }
      throw Error('Expected sweep at '+s.distance);
    });
    async function combo(high,name){
      const touch=await ctx.newCDPSession(page);
      const event=(type,touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
      try{
        const dodge=await h.controlPoint(page,high?'slide':'jump');
        await event('touchStart',[dodge]);
        await frames(high?5:9);
        await shot(name+'-link');
        await event('touchStart',[dodge,await h.controlPoint(page,'attack',2)]);
        await frames(12);
        await shot(name+'-cut');
      }finally{await event('touchEnd',[]);await touch.detach();}
    }
    async function gate(m){
      await h.touchApproach(page,m);
      const before=await read();
      for(let i=0;i<before.gate.sweeps;i++){
        const g=await warning();
        assert.equal(g.sweepIndex,i);
        if(process.argv.includes('--timing')&&i===0&&m<1000)await timing(page);
        if(m===155)await observe(page);
        await combo(g.high,m+'-'+i);
        const cut=await read();
        assert.equal(cut.gate.links,i+1);
        assert.equal(cut.earned,before.earned);
      }
      assert.equal((await read()).gate.phase,'drop');
      if(m===155){
        const starts=await page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('bell-')).map(a=>a.name));
        assert.deepEqual(starts,hard?[]:['bell-snap']);
        await reload();
      }
      await frames(20);
      const after=await read();
      assert.deepEqual([after.hp,after.earned,after.gold,after.coins],[3,before.earned+1,before.gold+1,before.coins+1]);
      await shot(m+'-impact');
    }
    async function trap(court){
      await h.untilBossPhase(page,'doors');
      await h.untilBossPhase(page,'measure',80);
      await tap('crossbow-btn');
      const b=await h.untilBossPhase(page,'brace',160);
      assert(b.rung&&b.post);
      if(process.argv.includes('--timing')){
        await timing(page);
        if(!hard&&court===2){
          // A wide arena used to put the upper link beyond the painted edge.
          await page.setViewportSize({width:1280,height:720});
          await page.waitForFunction(()=>grimRun.scene.scenes[0].width===1280);
          await timing(page);
          await page.setViewportSize(viewport);
          await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,viewport.width);
        }
      }
      await shot('bell-'+court);
      await combo(b.high,'boss-'+court);
      assert.equal((await read()).phase,'haul');
      if(court===2)await reload();
      await h.untilBossPhase(page,'haul',480);
      await shot('pull-'+court);
      const hit=await h.untilBossPhase(page,court===2?'struck':'fall');
      assert.deepEqual([hit.hp,hit.playerHp,(await read()).hits],[3-court,3,court-1]);
      await shot('crash-'+court);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas'),
        process.env.GRIM_RENDERER||'canvas');
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='finalRealm'||GRIM_META.testSave)throw Error('Expected isolated save');
        localStorage.setItem('grim-run-finalRealm-attempt-v1','untouched');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({finalRealm:{cleared:true,bonus:3,bonusTotal:3}}));
      },hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await gate(155);await gate(868);
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      for(const m of [2150,2390,4250,4510,6230])await gate(m);
      await h.touchApproach(page);
      const arrival=await read();console.log(viewport,arrival);
      assert.deepEqual([arrival.earned,arrival.boss,arrival.hp],[7,3,3]);
      await h.breachGate(page,1);await tap('attack-btn');
      await h.untilBossPhase(page,'struck');
      await trap(2);await h.breachGate(page,3);await trap(3);
      const balance=(await h.wallet(page)).souls;
      await frames(95);
      await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),/Bell Drop · 7 Gold · 2 Keeper hits/);
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      await shot('receipt');
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();
      assert.deepEqual([replay.m,replay.earned,replay.hits],[0,0,0]);
      assert.equal(await page.evaluate(()=>localStorage.getItem('grim-run-finalRealm-attempt-v1')),'untouched');
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','seven gates, both bell strikes, ending and replay passed');
    }catch(e){console.error('Last frame',await read(),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Repeat a real warning with the same contacts and clocks as the player.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),high=(base.guardian||base.player.gate).high;
    const draw=s.drawScene,save=c.save,levels=s.powerManager.levels,prior={...levels};
    const loadout=s.runLoadout.levels,kit={...loadout},failures=[];
    let hits=0,skips=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const rank of [0,1,2,3])for(const slow of [0,4])
      for(const cleave of [0,3])for(const tap of [90,150,225,'stand','old']){
        s.applyRewindSnapshot(base);
        const p=s.player,dt=1000/hz;
        const wait=ms=>{for(let i=0;i<Math.round(ms/dt);i++)s.update(0,dt);};
        loadout.deathsLeap=loadout.graveGlide=rank;levels.deathsDelay=slow;
        levels.soulCleave=cleave;c.bellDrop=tap!=='old';
        if(slow)p.slowMs=1200;
        if(tap!=='stand'){if(high)s.startSlide();else s.jump();}
        wait(typeof tap==='number'?tap:70);
        // Paint takeoff so the registered aerial edge owns the swing.
        draw.call(s);s.attack();wait(245);
        const scored=base.guardian?c.guardian.phase==='haul':p.gate?.phase==='drop',expected=typeof tap==='number';
        if(scored!==expected)failures.push({high,hz,rank,cleave,slow,tap,phase:(c.guardian||p.gate)?.phase});
        if(scored)hits++;else skips++;
      }
    }finally{
      c.bellDrop=true;Object.assign(levels,prior);Object.assign(loadout,kit);
      s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {high,hits,skips,failures:failures.slice(0,8)};
  });
  console.log('30/60/120 Hz',result);
  assert.deepEqual(result.failures,[]);
  assert.deepEqual([result.hits,result.skips],[144,96]);
}
