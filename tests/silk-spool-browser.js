'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-spool');
  const rewind=process.argv.includes('--spool-rewind');
  let storageState;
  for(const hard of rewind?[false]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,storageState,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const wait=(phase,ms=0)=>h.untilBossPhase(page,phase,ms);
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    async function shot(name){
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-spool-'+name+'.png'});
    }
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {on:!!c.silkSpool,phase:b?.phase,ms:b?.ms,bands:b?.bands,turns:b?.turns,angle:b?.spoolAngle,
        hp:p.hp,boss:b?.hp,gold:s.goldCollected,souls:s.soulCount,damage:p.spoolDamage||0,
        mode:s.state,rewind:s.rewindPlayback?.elapsedMs};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#caves-hard').check();
      await tap('campaign-caves');
    }
    async function reopen(){
      const state=await read();
      if(!state.rewind)await tap('pause-btn');
      await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);assert.deepEqual(await read(),state);
    }
    async function hook(){
      await wait('coil',180);await shot('loop');
      if(!before)assert.match(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.art.title.text),
        /CUT WEB .*UP \+ CUT TO WRAP/);
      if(hard){
        await page.keyboard.down('ArrowUp');await frames(6);await cut();await frames(17);await page.keyboard.up('ArrowUp');
      }else{
        const touch=await ctx.newCDPSession(page);
        const up=await h.controlPoint(page,'jump'),axe=await h.controlPoint(page,'attack',2);
        const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
        try{
          await send('touchStart',up);await frames(6);await send('touchStart',up,axe);await frames(17);
          await send('touchEnd');
        }finally{await touch.detach();}
      }
      const a=await read();
      console.log('Air Cut',a);
      assert.equal(a.phase,before?'coil':'spool');
      assert.equal(a.on,!before);assert.equal(a.hp,3);
      if(!before)await wait('spool',480);
    }
    async function circle(n,reverse){
      const touch=hard?null:await ctx.newCDPSession(page);
      const dirs=reverse?['jump','left','slide','right']:['jump','right','slide','left'];
      const keys={jump:'ArrowUp',slide:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'};
      try{
        for(let i=0;i<=2*n;i++){
          const move=dirs[i%4];
          if(hard){
            await page.keyboard.down(keys[move]);await frames(8);await page.keyboard.up(keys[move]);
          }else{
            const point=await h.controlPoint(page,move);
            await touch.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[point]});
            // The touch move arrives on a browser frame. Advance the game
            // clock only when the requested direction has reached the pad.
            await page.waitForFunction(move=>{
              const j=grimRun.scene.scenes[0].ui.joystick;
              return j.horizontal===move||j.vertical===move;
            },move);
            await frames(8);
          }
        }
        if(touch)await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      }finally{await touch?.detach();}
    }
    async function slam(count,setup=false){
      const start=await read();
      await hook();
      if(setup){
        await circle(2,false);await shot('wind');
        assert.equal((await read()).bands,2);
        await reopen();
        for(const size of [{width:viewport.height,height:viewport.width},viewport]){
          await page.setViewportSize(size);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
          await frames(0);assert.equal((await read()).bands,2);
        }
        await observe(page);
      }
      await circle(count-(setup?2:0),!setup);
      const spun=await read();
      assert.equal(spun.bands,count,JSON.stringify(spun));assert.equal(spun.boss,start.boss);
      await shot('loaded');await cut();await frames(8);await shot('drop');
      if(setup){
        const sounds=await page.evaluate(()=>cueAudit.starts.filter(v=>v.peak>0).map(v=>v.name));
        assert.equal(sounds.includes('stitch-cross'),!hard,JSON.stringify(sounds));
        await reopen();
      }
      await frames(16);await shot('hit');
      const end=await read(),hit=Math.min(count,start.boss);
      assert.deepEqual([end.phase,end.hp,end.boss,end.damage],['spoolDrop',3,start.boss-hit,start.damage+hit]);
      assert.equal(end.gold,start.gold);assert.equal(end.souls,start.souls);
      console.log('Slam',end);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.133.0':'0.137.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(!hard||before)await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothills:{cleared:true},tundra:{cleared:true},cavesUnlocked:true,
        ...(hard?{caves:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();
      if(!hard||before)await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page);await h.checkArenaLayout(page);
      const bank=(await h.wallet(page)).souls,health=hard?8:6;
      if(before){await hook();continue;}
      if(rewind)await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
      await slam(health/2,!rewind);
      if(rewind){
        // Let five seconds of arena history accumulate before rewinding.
        await frames(65);await tap('rewind-btn');await frames(12);assert((await read()).rewind>0);await reopen();
        for(let i=0;i<160&&(await read()).mode==='rewinding';i++)await frames(1);
        const back=await read();console.log('Rewind',back);
        assert.deepEqual([back.damage,back.boss],[0,health]);
        await slam(health/2);
      }
      await slam(health/2);
      await frames(100);await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Silk Spool '+health+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).crystalsUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY CAVES/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).damage,0);
      await tap('pause-btn');await tap('campaign-save-menu');
      const slot=()=>page.evaluate(hard=>localStorage.getItem('grim-run-caves-'+(hard?'hard-':'')+'attempt-v1'),hard);
      const saved=await slot(),balance=(await h.wallet(page)).souls;
      assert(JSON.parse(saved).silkSpool);
      if(!hard){
        storageState=await ctx.storageState();
        assert.deepEqual(errors,[]);
        console.log('Normal clear and replay passed');
        continue;
      }
      await tap('bosses-btn');
      for(const strong of [false,true]){
        const max=strong?8:6;
        await page.locator('#boss-grid [data-chapter=caves]').tap();
        if(strong)await page.locator('#boss-hard').check();
        await tap('boss-battle');
        await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.silkArena);
        await hook();await circle(1,false);await wait('coil',220);
        assert.equal((await read()).boss,max);
        await tap('crossbow-btn');await wait('pinned');
        await slam(1);await slam(max/2);await slam(max/2);
        await frames(100);await page.locator('#boss-result').getByText(/Victory/).waitFor();
        assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
        await tap('boss-back');
      }
      assert.deepEqual(errors,[]);
      console.log('Hard clear, replay, missed wraps and both rematches passed');
    }finally{await ctx.close();}
  }
};
