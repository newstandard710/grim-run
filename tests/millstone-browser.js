'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-mill'),rewind=process.argv.includes('--mill-rewind');
  if(rewind){
    h.url.searchParams.set('playtest','foothills');
    h.url.searchParams.set('session','mill-rewind');
  }
  for(const hard of rewind?[false]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(60000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage(),rematch=false;
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    const jump=()=>hard?page.keyboard.press('ArrowUp'):tap('jump-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS&&!rematch)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,b=s.campaign.guardian;
      return {on:!!s.campaign.millstone,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?.phase,a:p.stone,
        height:Math.round(s.terrain.anchorAt(p.x)-p.y),gold:s.goldCollected,coins:s.coinCount,paid:p.millGold||0,hits:p.millDamage||0,souls:s.soulCount,
        mode:s.state,playback:s.rewindPlayback?.elapsedMs,cooldown:s.rewindCooldownMs};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#foothills-hard').check();
      await tap('campaign-secondary');
    };
    async function reload(){
      const previous=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);assert.deepEqual(await read(),previous);
    }
    const until=event=>page.evaluate(event=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<650&&s.state==='playing';i++){
          const a=s.player.stone;
          if(event==='end'&&!a)return;
          if(event==='hit'&&a?.hit!=null)return;
          if(event==='jump'&&a?.stage==='roll'&&s.ui.lessonControl==='jump')return;
          if(s.ui.trailWarning===event)return;
          s.update(0,1000/60);
        }
        throw Error('Missing '+event+' at '+s.distance+' / '+s.ui.trailWarning);
      }finally{s.drawScene=draw;s.drawScene();}
    },event);
    async function mount(name){
      await until('Cut to hook · or Slide');await cut();await frames(23);
      const start=await read();
      assert.equal(start.a?.phase,'aim');
      if(!start.boss&&!before)await readable(page,'trail-result','Jump · ride the wheel');
      if(name==='first'){
        await shot('hook');await observe(page);
      }
      await jump();await frames(10);
      const up=await read();
      assert(up.height>0);
      if(before){
        assert.equal(up.a.phase,'aim');
        console.log('Original Jump kept the Sling sight at',start.m);return;
      }
      assert.equal(up.a.phase,'mill');
      if(name==='first')assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='stone-lift'&&a.peak>0)),!hard);
      return start;
    }
    async function ride(name,path){
      const start=await mount(name);
      if(before)return;
      assert.equal((await read()).a.path,path);
      for(let i=0;i<path.length;i++){
        const pair=path[i]==='2';
        await until('jump');await frames(10);
        await readable(page,'trail-warning',pair?'Jump both · let it roll':'Jump now · then Cut');
        const ready=await read();
        assert.equal(ready.height,76);assert.equal(ready.a.paid,i);
        if(rewind){
          const {left,bottom}=await page.evaluate(()=>{
            const s=grimRun.scene.scenes[0],camera=s.cameras.main;
            return {left:s.player.x-camera.scrollX-58,bottom:s.player.y-camera.scrollY+76};
          });
          const button=await page.locator('#rewind-btn').boundingBox();
          assert(left>button.x+button.width||bottom<button.y,'The incoming tooth clears Rewind');
        }
        if(!i)await shot(name+'-jump');
        await jump();await frames(24);
        assert((await read()).height>120);
        if(name==='last'&&i===1){
          const air=await read();
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),air);await shot('turn-'+size.width);
          }
        }
        if(!pair){
          await until('Cut now · lock');await frames(8);
          await readable(page,'trail-warning','Cut now · lock');
          if(i===0)await shot(name+'-lock');
          await cut();await frames(5);
          const pinned=await read();assert.equal(pinned.a.pinned,true);
          if(!rematch&&!rewind&&(name==='first'||name==='boss'&&i===path.indexOf('1')))await reload();
          await frames(5);
          assert.equal((await read()).m,pinned.m,'Brake stops travel');
          if(name==='first')await shot('pinned');
        }else{
          await readable(page,'trail-warning','Let it roll');
          const at=(await read()).m;
          await frames(20);assert((await read()).m>at,'No brake on the second tooth');
          if(!i)await shot(name+'-coast');
        }
        if(!i){
          await until('hit');await frames(3);
          await shot(name+'-impact');
          if(!rematch&&!rewind&&name==='last')await reload();
        }
      }
      await until('end');
      const end=await read(),n=path.length;
      assert.deepEqual([end.hp,end.height,end.paid,end.hits,end.coins,end.gold],
        [3,0,start.paid+(start.boss?0:n),start.hits+(start.boss?n:0),
          start.coins+(start.boss?0:n),start.gold+(start.boss?0:n)]);
      if(start.boss)assert.equal(end.boss,start.boss-n);
      console.log(name,path,Math.round(start.m),'to',Math.round(end.m),'Gold',end.paid,'damage',end.hits);
    }
    async function guardian(strong=hard){
      for(let i=0;i<6&&(await read()).boss;i++){
        const b=await h.untilBossPhase(page,'wind');
        if(b.cast)await ride(b.pass===2?'boss':'return',strong?'21212':'1212');
        else{
          assert.equal(b.attack,'ridge');await h.untilBossPhase(page,'strike');
          await h.holdControl(page,'jump',25);await h.untilBossPhase(page,'open');
        }
      }
      const end=await read();assert.deepEqual([end.boss,end.hp,end.hits],[0,3,strong?10:8]);
      await frames(150);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.146.0':'0.152.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(!rewind)await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothillsUnlocked:true,...(hard?{foothills:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      if(rewind)await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
      await h.touchApproach(page,292);assert.equal((await read()).on,!before);
      await ride('first','1');
      if(before)continue;
      if(rewind){
        const after=await read();
        await tap('rewind-btn');await frames(14);
        const mid=await read();assert.equal(mid.mode,'rewinding');assert(mid.playback>0);
        await page.close();page=await ctx.newPage();await page.setViewportSize({width:390,height:844});
        await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
        assert.equal((await read()).playback,mid.playback);
        await h.resume(page);
        for(let i=0;i<150&&(await read()).mode==='rewinding';i++)await frames(1);
        const back=await read();assert.equal(back.mode,'playing');assert(back.cooldown>0);
        assert.equal(back.paid,0);
        await h.touchApproach(page,292);await ride('first','1');assert.equal((await read()).gold,after.gold);
        console.log('Interrupted Rewind paid once',back.m);return;
      }
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,1152);await ride('second','21');
      await h.touchApproach(page,3197);await ride('last','121');
      await h.touchApproach(page);
      const entry=await read(),balance=(await h.wallet(page)).souls;
      assert.deepEqual([entry.hp,entry.boss,entry.paid,entry.souls],[3,hard?10:8,6,2]);
      await guardian();
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Millstone 6 Gold · '+(hard?10:8)+' damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).tundraUnlocked));
      await shot('receipt');await page.getByRole('button',{name:/REPLAY FOOTHILLS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert.deepEqual([replay.paid,replay.hits,replay.m],[0,0,0]);
      await h.touchApproach(page,292);await mount('retry');
      await until('end');
      const miss=await read();
      assert.deepEqual([miss.hp,miss.paid,miss.height],[3,0,0]);
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,1152);await mount('partial');
      await until('jump');await frames(10);await jump();await until('hit');
      await until('jump');await jump();await frames(10);await cut();await until('end');
      const partial=await read();
      assert.deepEqual([partial.hp,partial.paid,partial.height],[3,1,0]);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-foothills-hard-attempt-v1'));
        const saved=await slot(),bank=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.distance>=1175);
        rematch=true;await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=foothills]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.ridgeVersion);
          await guardian(strong);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,bank);
          await tap('boss-back');
        }
      }
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard and both earned rematches':'Normal','passed');
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};
