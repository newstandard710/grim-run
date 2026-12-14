'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async function skystone(browser,h){
  h.url.searchParams.set('playtest','foothills');
  h.url.searchParams.set('session','pass');
  for(const [width,height] of [[844,390],[344,882],[680,320]]){
    const muted=width===344,ctx=await browser.newContext({viewport:{width,height},hasTouch:true,
      reducedMotion:muted?'reduce':'no-preference',ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    const page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap();
    const frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {stone:p.stone,boss:s.campaign.guardian??null,hp:p.hp,skips:p.skips||0,dives:p.dives||0,hits:p.stoneHits||0,
        m:s.distance,coins:s.coinCount,elapsed:s.elapsed,souls:s.runSoulsAvailable,source:s.lastDamage?.source,
        cue:s.ui.trailWarning,result:s.ui.trailResult,ground:p.grounded};
    });
    const until=async event=>page.evaluate(event=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<260&&s.state==='playing';i++){
          const a=s.player.stone;
          if(a?.phase===event||s.ui.trailWarning?.includes(event))return;
          s.update(0,1000/60);
        }
        throw Error('No '+event+' at '+s.distance+' / '+JSON.stringify(s.player.stone)+' / '+s.ui.trailWarning);
      }finally{s.drawScene=draw;s.drawScene();}
    },event);
    const restore=async()=>{
      await tap('pause-btn');
      const before=await read();
      await h.boot(page);await h.openChapters(page);await tap('campaign-secondary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      const after=await read();
      for(const name of ['stone','boss','coins','hp','skips','dives','hits'])assert.deepEqual(after[name],before[name],name);
      await h.resume(page);await observe(page);
    };
    const land=async (name,reload=false)=>{
      await until('Hold Jump now');await frames(5);
      if(name)await shot(name+'-jump');
      await h.holdControl(page,'jump',async()=>{
        await frames(19);if(name)await shot(name+'-air');
        await until('bounce');
      });
      if(reload)await restore();
      await frames(13);if(name)await shot(name+'-bounce');
    };
    const dive=async name=>{
      await tap('slide-btn');await frames(6);if(name)await shot(name+'-dive');
      await until('seal');await frames(6);if(name)await shot(name+'-seal');
    };
    try{
      await h.boot(page);
      const renderer=await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas');
      assert.equal(renderer,process.env.GRIM_RENDERER||'canvas');
      await page.evaluate(()=>{
        localStorage.setItem('grim-run-foothills-attempt-v1','untouched');
        if(GRIM_META.testSave||GRIM_META.chapterPlaytest!=='foothills')throw Error('Expected isolated profile');
      });
      await h.openChapters(page);await tap('campaign-secondary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(muted)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      await h.advance(page,'meters',49);
      assert.equal((await read()).stone,undefined,'Keep the opening jump clear of stone prompts');
      await h.touchApproach(page,76);
      if(width===680){
        await frames(125);
        assert.equal((await read()).hp,3,'The first missed cap is safe');
        await h.touchApproach(page,285);
        await until('Hold Jump now');await h.holdControl(page,'jump',3);await frames(55);
        const miss=await read();
        assert.deepEqual([miss.source,miss.hp,miss.skips],['Skystone',2,0]);
        await h.touchApproach(page,586);
        await page.evaluate(()=>{grimRun.scene.scenes[0].player.hp=1;});
        await frames(240);
        if(await page.locator('#revive-no-btn').isVisible())await tap('revive-no-btn');
        await tap('retry-btn');
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
        const retry=await read();
        assert.deepEqual([retry.m,retry.hp,retry.skips,retry.dives],[0,3,0,0]);
        console.log('Practice miss, short hop, lethal miss and retry passed.');
        continue;
      }
      await shot('choice');await land('first');
      assert.equal((await read()).skips,1);
      await h.touchApproach(page,284);
      await until('Hold Slide now');await shot('low');
      await h.holdControl(page,'slide',async()=>{await frames(22);await shot('under');await frames(18);});
      assert.equal((await read()).hp,3);
      await h.touchApproach(page,586);
      const before=await read();
      await land('pair');await dive('pair');
      const after=await read();
      assert.deepEqual([after.hp,after.skips,after.dives,after.coins-before.coins],[3,2,1,2],JSON.stringify(after));
      const audio=await page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0).map(a=>a.name));
      if(muted)assert.deepEqual(audio,[]);
      else for(const cue of ['lift','leap','skim','spring','plunge','seal'])assert(audio.includes('stone-'+cue),cue+' in '+audio);
      await restore();await frames(25);assert.equal((await read()).coins,after.coins);
      await h.touchApproach(page,825);await land('shelf',true);
      if(muted){await frames(43);assert.equal((await read()).dives,1);continue;}
      await dive();
      const shops=async()=>{await tap('vendor-intro-skip');await page.getByRole('button',{name:'CONTINUE RUN'}).tap();};
      await h.touchApproach(page);await shops();
      const meters=await page.evaluate(()=>{const s=grimRun.scene.scenes[0];return s.forestRoute.stones.slice(4).map(k=>(k.x-s.startX)/12);});
      for(const m of meters){
        await h.touchApproach(page,m-26);await land();await dive();
      }
      await h.touchApproach(page);
      const entry=await read();
      assert.deepEqual([entry.hp,entry.skips,entry.dives,entry.souls],[3,11,10,2],JSON.stringify(entry));
      console.log('Guardian arrival',entry.m,entry.elapsed,entry.hp,entry.souls,entry.coins);
      await h.untilBossPhase(page,'strike');await h.holdControl(page,'jump',25);
      await h.untilBossPhase(page,'open');await h.untilBossPhase(page,'wind');
      await land('boss',true);await dive('boss');
      const returned=await read();
      assert.deepEqual([returned.hp,returned.hits,returned.boss.hp],[3,2,6],JSON.stringify(returned));
      await h.untilBossPhase(page,'recover');
      await h.defeatStoneGuardian(page);await frames(75);
      await page.getByText('FOOTHILLS CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),/Stones 11 \/ 12 · Dives 10 · Guardian counters 2/);
      assert.equal(await page.evaluate(()=>localStorage.getItem('grim-run-foothills-attempt-v1')),'untouched');
      console.log('Rebound, dive, cast, restore, victory receipt and isolation passed.');
    }finally{await ctx.close();assert.deepEqual(errors,[]);}
  }
};
