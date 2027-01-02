'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-dash');
  const rewind=process.argv.includes('--dash-rewind');
  for(const hard of rewind?[false]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {enabled:!!c.furnaceDash,hp:p.hp,m:s.distance,dash:p.slab?.dash,phase:b?.phase,boss:b?.hp,
        damage:p.dashDamage||0,earned:p.dashGold||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,
        mode:s.state,playback:s.rewindPlayback?.elapsedMs};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#lava-hard').check();
      await tap('campaign-lava');
    };
    const reload=async()=>{
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old,'Same speed, press and payout after resume');
    };
    async function launch(name){
      const down=await h.controlPoint(page,'slide'),bow=await h.controlPoint(page,'crossbow',2);
      const touch=hard?null:await ctx.newCDPSession(page);
      const send=touchPoints=>touch.send('Input.dispatchTouchEvent',{type:touchPoints.length?'touchStart':'touchEnd',touchPoints});
      try{
        if(hard)await page.keyboard.down('ArrowDown');else await send([down]);
        await frames(3);
        if(!before&&name==='first')await readable(page,'trail-result','Shoot before edge · Dash');
        await shot(name+'-approach');
        if(hard)await page.keyboard.press('f');else await send([down,bow]);
        await frames(2);
        if(hard)await page.keyboard.up('ArrowDown');else await send([]);
      }finally{await touch?.detach();}
      await frames(21);
    }
    async function boost(fn){
      if(hard){
        await page.keyboard.down('a');
        try{await fn();}finally{await page.keyboard.up('a');}
      }else await h.holdControl(page,'attack',fn);
    }
    const cue=()=>page.evaluate(()=>{
      const c=grimRun.scene.scenes[0].campaign;
      return c.guardian?c.encounter.art.label.text:document.getElementById('trail-warning').textContent;
    });
    async function run(name,n,late=false){
      const old=await read();
      await launch(name);
      assert.equal((await read()).dash.order.length,n);
      if(name==='first')await reload();
      await observe(page);
      if(name==='miss')await frames(184);
      else if(name==='partial')await boost(()=>frames(132));
      else if(late){
        assert.equal(await cue(),'RELEASE CUT · BRAKE');
        await frames(45);await shot(name+'-closed');
        if(name==='last'){
          const state=await read();
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),state);
          }
        }
        await frames(45);assert.equal(await cue(),'HOLD CUT · BOOST');
        await boost(async()=>{
          await frames(49);await shot(name+'-pair');await frames(53);
          assert.equal(await cue(),'KEEP HOLDING CUT');
          await frames(n===4?92:32);
        });
      }else{
        assert.equal(await cue(),'HOLD CUT · BOOST');
        await boost(async()=>{await frames(33);await shot(name+'-boost');await frames(40);});
        if(n>1){
          assert.equal(await cue(),'RELEASE CUT · BRAKE');
          await shot(name+'-brake');
          if(name==='second')await reload();
          await frames(85);
          assert.equal(await cue(),'HOLD CUT · BOOST');
          await boost(async()=>{await frames(35);await shot(name+'-through');if(n>2)await frames(35);});
          if(n>3){
            assert.equal(await cue(),'RELEASE CUT · BRAKE');
            await frames(80);await boost(()=>frames(34));
          }
        }
      }
      const amount=name==='miss'?0:name==='partial'?1:n;
      assert.equal((await read()).dash.hits,amount);
      await shot(name+'-ram');
      if(name==='first')assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='slab-ring'&&a.peak>0)),!hard);
      if(name==='fist')await reload();
      await frames(28);await shot(name+'-hit');
      const end=await read();
      assert.equal(end.hp,3);assert(!end.dash);
      if(old.boss){
        const damage=Math.min(amount,old.boss);
        assert.deepEqual([end.boss,end.damage,end.gold],[old.boss-damage,old.damage+damage,old.gold]);
      }else assert.deepEqual([end.earned-old.earned,end.gold-old.gold,end.coins-old.coins],[amount,amount,amount]);
      console.log(name,hard,JSON.stringify(end));
    }
    const fist=async(name,n,late=false)=>{await h.basaltPosition(page,'gap');await run(name,n,late);};
    const marks=hard?[50,166,4112]:[50,156,4239];
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.136.0':'0.150.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        ashlands:{cleared:true},lavaUnlocked:true,...(hard?{lava:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).waitFor();
      await shot('intro');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      if(rewind)await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
      await h.touchApproach(page,marks[0]);
      assert.equal((await read()).enabled,!before);
      if(before){
        await launch('first');assert(!(await read()).dash);
        await boost(()=>frames(73));await frames(28);
        const old=await read();assert.deepEqual([old.hp,old.earned],[2,0]);console.log('Before',hard,JSON.stringify(old));continue;
      }
      await run('first',1);
      if(rewind){
        await frames(250);const paid=await read();
        await tap('rewind-btn');await frames(14);
        const cut=await read();assert.equal(cut.mode,'rewinding');assert(cut.playback>0);
        await page.close();page=await ctx.newPage();await page.setViewportSize({width:390,height:844});
        await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
        assert.equal((await read()).playback,cut.playback);
        await h.resume(page);
        for(let i=0;i<120&&(await read()).mode==='rewinding';i++)await frames(1);
        const restored=await read();assert.equal(restored.mode,'playing');
        assert(restored.dash);assert.equal(restored.earned,0);
        await boost(()=>frames(79));
        const end=await read();
        assert.deepEqual([end.earned,end.gold,end.hp],[1,restored.gold+1,3]);
        // Pass the ordinary trail pickup again before comparing totals.
        await h.advance(page,'meters',paid.m);
        const caughtUp=await read();
        assert.deepEqual([caughtUp.earned,caughtUp.gold,caughtUp.coins],[1,paid.gold,paid.coins]);
        console.log('Rewind',JSON.stringify({restored,end}));assert.deepEqual(errors,[]);continue;
      }
      await h.touchApproach(page,marks[1]);await run('second',2);
      await h.touchApproach(page,marks[2]);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,marks[2]);await run('last',3,true);await h.touchApproach(page);
      const start=await read(),bank=(await h.wallet(page)).souls;
      console.log('Arrival',hard,JSON.stringify(start));
      assert.deepEqual([start.hp,start.boss,start.souls,start.earned],[3,hard?7:5,2,6]);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('basalt-causeway'));
      await fist('fist',hard?4:3);await fist('return',hard?4:3,true);
      const end=await read();
      assert.deepEqual([end.boss,end.phase,end.damage],[0,'fall',start.boss]);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Furnace Dash · 6 Gold · '+end.damage+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('clear');
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).finalRealmUnlocked));
      await page.getByRole('button',{name:/REPLAY LAVA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,marks[0]);await run('miss',1);
      await h.touchApproach(page,marks[1]);await run('partial',2);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-lava-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert.equal(JSON.parse(saved).world.player.dashGold,1);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=lava]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.causeway);
          await fist('rematch',strong?4:3);await fist('rematch-two',strong?4:3,true);
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        console.log('Both rematches preserved the wallet and suspended Hard run.');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};
