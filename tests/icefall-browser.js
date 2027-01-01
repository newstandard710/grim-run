'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  if(process.argv.includes('--icefall-rewind'))return rewind(browser,h);
  const before=process.argv.includes('--before-icefall');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(60000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {m:s.distance,enabled:!!c.icefall,hp:p.hp,phase:b?.phase,boss:b?.hp,wisp:p.wispMs,
        a:p.icefall,gold:s.goldCollected,paid:p.icefallGold||0,damage:p.icefallDamage||0,
        coins:s.coinCount,souls:s.soulCount,cue:s.ui.trailWarning,option:s.ui.trailResult};
    });
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#tundra-hard').check();
      await tap('campaign-tundra');
    }
    async function reload(){
      const old=await read();await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);assert.deepEqual(await read(),old);
    }
    // Keep both thumbs on the glass to start the first spire at the Crown.
    async function grow(slide,act){
      if(hard){
        if(slide)await page.keyboard.down('ArrowDown');
        await page.keyboard.down('a');await act();await page.keyboard.up('a');
        if(slide)await page.keyboard.up('ArrowDown');
      }else if(!slide)await h.holdControl(page,'attack',act);
      else{
        const touch=await ctx.newCDPSession(page);
        const down=await h.controlPoint(page,'slide'),cut=await h.controlPoint(page,'attack',2);
        try{
          for(const touchPoints of [[down],[down,cut]])await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});
          await act();
          await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        }finally{await touch.detach();}
      }
    }
    async function chain(lengths,name,expected=lengths.length){
      const start=await read();
      if(name)await shot(name+'-entry');
      for(const [i,length] of lengths.entries()){
        const label=name&&name+'-'+i;
        await grow(start.boss&&i===0,async()=>{
          const n=Math.round(length*60/98);
          if(name==='last'&&i===1){
            await frames(35);await readable(page,'trail-warning','Keep holding');
            await shot('shield');await frames(n-35);
          }else await frames(n);
          if(length>10)await readable(page,'trail-warning','Release Cut now');
          if(label)await shot(label+'-aim');
          if(name==='second'&&!i){
            const active=await page.evaluate(()=>cueAudit.starts.some(v=>v.name==='twins-latch'&&v.peak>0));
            assert.equal(active,!hard);
          }
        });
        await frames(12);
        const falling=await read();
        assert(falling.a.fall>0);assert.equal(falling.a.paid,i);
        if(label)await shot(label+'-fall');
        if(i===0&&(name==='first'||name==='heart'))await reload();
        if(i===1&&name==='last'){
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),falling);await shot('rotation-'+size.width);
          }
        }
        await frames(10);
        const impact=await read();
        assert.equal(impact.a.hit,length>10);
        if(label)await shot(label+'-hit');
        if(name==='second'&&i===1)await reload();
        await frames(14);
        if(i===lengths.length-2&&lengths.length>=3)assert.equal((await read()).a.dir,-1);
      }
      const end=await read();
      assert(!end.a);assert.equal(end.hp,3);
      if(start.boss)assert.deepEqual([end.boss,end.damage,end.gold],[start.boss-expected,start.damage+expected,start.gold]);
      else assert.deepEqual([end.paid,end.gold,end.coins],[start.paid+expected,start.gold+expected,start.coins+expected]);
      console.log(name||'Crown',hard,end.m.toFixed(1),'paid',end.paid,'boss',end.boss,'damage',end.damage);
    }
    async function approach(){
      await h.touchApproach(page,hard?246:238);await frames(10);
    }
    async function shop(){
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
    }
    async function fight(strong,rematch=false){
      for(let i=0;i<2;i++){
        let b;
        do{
          b=await h.untilBossPhase(page,'flight',155);
          await h.holdControl(page,b.kind==='halo'?'slide':'jump',29);
        }while(b.paired&&!b.follow);
        await h.untilBossPhase(page,'open',360);
        const {boss}=await read();
        const row=strong?[40,41,82,41]:[68,93,49];
        await chain(row,!i&&!rematch?'heart':'',Math.min(boss,row.length+1));
      }
      await frames(83);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.139.0':'0.141.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothills:{cleared:true},tundraUnlocked:true,
        ...(hard?{tundra:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      assert.equal((await read()).enabled,!before);
      await approach();
      if(before){
        await grow(false,()=>frames(59));
        const old=await read();assert(!old.a&&old.wisp>900);
        await tap('pause-btn');
        if(process.env.GRIM_OLD)require('node:fs').writeFileSync(process.env.GRIM_OLD+hard+'.json',JSON.stringify(await ctx.storageState()));
        console.log('Previous build',hard,old);continue;
      }
      await chain([97],'first');
      await shop();
      await h.touchApproach(page,2340);await observe(page);await chain([159,99],'second');
      await h.touchApproach(page,3350);await chain([47,116,58],'last');
      await h.touchApproach(page);
      const end=await read(),bank=(await h.wallet(page)).souls;
      assert.deepEqual([end.hp,end.souls,end.paid,end.boss],[3,2,6,hard?9:7]);
      await fight(hard);
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Icefall 6 Gold, '+(hard?9:7)+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).cavesUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY TUNDRA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await approach();await chain([4],'miss',0);
      assert.equal((await read()).wisp,null);
      await shop();await h.touchApproach(page,2340);await chain([60,4],'partial',1);
      await h.touchApproach(page,3350);await chain([4],'late miss',0);
      assert((await read()).wisp>0);await tap('crossbow-btn');await frames(20);
      assert.equal((await read()).wisp,null);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-tundra-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).icefall);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=tundra]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.wispDuel);
          await fight(strong,true);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
      }
      assert.deepEqual(errors,[]);console.log(hard?'Hard and both rematches':'Normal','passed');
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

async function rewind(browser,h){
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,
    ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
  const search=h.url.search;
  try{
    h.url.searchParams.set('playtest','tundra');h.url.searchParams.set('session','icefall-rewind');
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const open=async()=>{await h.boot(page);await h.openChapters(page);await tap('campaign-tundra');};
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {mode:s.state,m:s.distance,gold:s.goldCollected,paid:p.icefallGold||0,
        hp:p.hp,cooldown:s.rewindCooldownMs,playback:s.rewindPlayback?.elapsedMs};
    });
    async function earn(){
      await h.touchApproach(page,238);await frames(10);
      await h.holdControl(page,'attack',59);await frames(36);
      const end=await read();assert.deepEqual([end.paid,end.hp],[1,3]);return end;
    }
    await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await h.touchApproach(page,170);
    await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
    const paid=await earn();
    await frames(98);await tap('rewind-btn');await frames(14);
    const cut=await read();assert.equal(cut.mode,'rewinding');assert(cut.playback>0);
    await page.close();page=await ctx.newPage();await page.setViewportSize({width:390,height:844});
    await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.equal((await read()).playback,cut.playback);
    await h.resume(page);
    for(let i=0;i<140&&(await read()).mode==='rewinding';i++)await frames(1);
    const back=await read();
    assert.equal(back.mode,'playing');assert(back.cooldown>0);
    assert.equal(back.paid,0);assert(back.m<238);
    const again=await earn();
    assert.equal(paid.gold,again.gold);
    console.log('Interrupted Rewind',back.m,'Gold',paid.gold,back.gold,again.gold);
  }finally{h.url.search=search;await ctx.close();}
}
