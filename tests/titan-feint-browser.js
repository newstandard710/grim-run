'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const rewind=process.argv.includes('--titan-rewind');
  const previous=process.argv.includes('--before-titan');
  for(const hard of rewind?[false]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL),
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    let page=await ctx.newPage();
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {enabled:!!c.titanFeint,hp:p.hp,souls:s.soulCount,gold:s.goldCollected,coins:s.coinCount,x:p.x,
        b,damage:p.titanDamage||0,mode:s.state,playback:s.rewindPlayback?.elapsedMs,action:s.ui.lessonControl};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#lava-hard').check();
      await tap('campaign-lava');
    }
    async function reopen(){
      await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    }
    async function reload(){
      const saved=await read();
      await tap('pause-btn');await reopen();await h.resume(page);await frames(0);
      assert.deepEqual(await read(),saved);
    }
    async function board(){
      const jump=async()=>{
        if(!hard)return h.holdControl(page,'jump',32);
        await page.keyboard.down('ArrowUp');await frames(32);await page.keyboard.up('ArrowUp');
      };
      const gap=await h.basaltPosition(page,'gap');await jump();
      if(gap.double){
        assert.equal((await h.basaltPosition(page,'gap')).slab,1);await jump();
      }
      await h.basaltPosition(page,'hand');await jump();
      await h.basaltPosition(page,'aboard');await frames(0);
      const start=await read();
      assert.equal(start.hp,3);assert.equal(start.enabled,!previous);
      await shot('hand');
      if(!previous)assert.equal(start.action,'crossbow');
      if(hard)await page.keyboard.press('f');else await tap('crossbow-btn');
      await frames(36);
      if(previous){
        await frames(80);
        const old=await read();assert.equal(old.b.phase,'recover');
        assert.equal(old.b.hp,start.b.hp);console.log('Earlier shot',hard,old.b.hp);return;
      }
      const ready=await read();
      assert.equal(ready.b.feint.stage,'open');
      assert.equal(ready.b.feint.up,!(gap.pass%2));
      assert.equal(ready.action,'attack');await shot('opening');
    }
    const press=name=>hard?page.keyboard.press(name==='attack'?'a':'ArrowUp'):tap(name+'-btn');
    async function exchange(strong,check=false){
      const start=await read(),count=start.b.hp;
      await observe(page);
      for(let i=0;i<3;i++){
        if(i){
          const aim=await read();assert.equal(aim.b.feint.stage,'track');
          // Feint early, then let the second sight lock by itself.
          if(i===1){await press('attack');await frames(8);}
          else await frames(strong?48:60);
          const locked=await read(),stay=i===2&&strong;
          assert.equal(locked.b.feint.stage,'open');
          assert.equal(locked.action,stay?'attack':'jump');
          await shot(stay?'cross':'lock');
          if(check&&i===1){
            for(const size of [{width:viewport.height,height:viewport.width},viewport]){
              await page.setViewportSize(size);
              await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
              await frames(0);assert.deepEqual(await read(),locked);
            }
          }
          if(!stay){
            await press('jump');await frames(i===1?18:3);
            if(i===1)await shot('evade');
          }
        }
        await press('attack');await frames(i===2&&!strong?20:12);
        if(check&&i===0){await reload();await observe(page);}
        await shot('drive'+i);
        await frames(7);const hit=await read();
        assert.equal(hit.b.feint.stage,'impact');
        assert.equal(hit.b.hp,Math.max(0,count-[1,2,4][i]));
        assert.equal(hit.damage,start.damage+count-hit.b.hp);
        if(check&&i===0){
          const heard=await page.evaluate(()=>cueAudit.starts.some(v=>v.name==='anvil-strike'&&v.peak>0));
          assert.equal(heard,!hard);
        }
        if(check&&i===1)await reload();
        if(!hit.b.hp||i===2)break;
        await frames(32);
      }
      await frames(55);
      const end=await read();
      assert.equal(end.b.phase,end.b.hp?'recover':'fall');
      assert.deepEqual([end.hp,end.souls,end.gold,end.coins],[3,start.souls,start.gold,start.coins]);
      console.log('Fist',strong,count,'→',end.b.hp,'total damage',end.damage);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),previous?'0.144.0':'0.145.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        ashlands:{cleared:true},lavaUnlocked:true,...(hard?{lava:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).waitFor();
      await shot('intro');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await h.touchApproach(page);
      const start=await read(),bank=(await h.wallet(page)).souls;
      assert.deepEqual([start.b.hp,start.hp,start.souls],[hard?7:5,3,2]);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('basalt-causeway'));
      console.log('Arrival',hard,start.hp,'HP',start.gold,'Gold',start.souls,'Souls');
      if(rewind)await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
      await board();
      if(previous)continue;
      if(rewind){
        await frames(56);await press('attack');await frames(261);
        const first=await read();assert.equal(first.damage,1);
        await tap('rewind-btn');await frames(14);
        const cut=await read();assert.equal(cut.mode,'rewinding');assert(cut.playback>0);
        await reopen();assert.equal((await read()).playback,cut.playback);
        await h.resume(page);
        for(let i=0;i<120&&(await read()).mode==='rewinding';i++)await frames(1);
        const restored=await read();
        assert.equal(restored.b.feint.stage,'open');assert.equal(restored.damage,0);
        await press('attack');await frames(20);const again=await read();
        assert.deepEqual([again.damage,again.b.hp,again.gold],[1,4,first.gold]);
        console.log('Interrupted Rewind to opening at',restored.b.ms,'ms. One hit after replay.');
        assert.deepEqual(errors,[]);continue;
      }
      await exchange(hard,true);await board();await exchange(hard);
      assert.equal((await read()).damage,start.b.hp);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Titan Feint · '+start.b.hp+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).finalRealmUnlocked));
      await shot('clear');
      await page.getByRole('button',{name:/REPLAY LAVA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await frames(30);
      assert.equal((await read()).damage,0);
      console.log('Clear, wallet, replay and reloads passed',hard);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-lava-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).titanFeint);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=lava]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.causeway);
          await board();
          if(strong)await frames(210);
          else{
            await press('jump');await frames(17);await press('attack');await frames(80);
          }
          const miss=await read();assert.equal(miss.b.phase,'recover');
          assert.deepEqual([miss.damage,miss.hp,miss.b.hp],[0,3,strong?7:5]);
          for(let i=0;i<2;i++){await board();await exchange(strong);}
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        console.log('Blocked, timed out and recovered. Both rematches preserved the wallet and saved run.');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last frame',await read().catch(()=>null),errors);await shot('error').catch(()=>{});throw e;}
    finally{await ctx.close();}
  }
};
