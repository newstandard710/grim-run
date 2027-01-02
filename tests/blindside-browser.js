'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-blindside'),rewind=process.argv.includes('--blindside-rewind');
  let storageState;
  for(const hard of rewind?[false]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,storageState,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(75000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const wait=(phase,ms)=>h.untilBossPhase(page,phase,ms);
    const action=name=>hard?page.keyboard.press(name==='attack'?'a':'f'):tap(name+'-btn');
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {on:!!c.blindside,phase:b?.phase,ms:b?.ms,u:b?.huntU,dir:b?.huntDir,exposure:b?.exposure,
        hp:p.hp,boss:b?.hp,gold:s.goldCollected,souls:s.soulCount,damage:p.blindsideDamage||0,
        mode:s.state,rewind:s.rewindPlayback?.elapsedMs};
    });
    const cue=()=>page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.art.title.text);
    async function shot(name){
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-blindside-'+name+'.png'});
    }
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#caves-hard').check();
      await tap('campaign-caves');
    }
    async function reopen(){
      const old=await read();
      if(!old.rewind)await tap('pause-btn');
      await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);assert.deepEqual(await read(),old);
    }
    async function move(u){
      const x=await page.evaluate(u=>{
        const c=grimRun.scene.scenes[0].campaign;
        return c.encounter.world(c.guardian,u);
      },u);
      await h.moveInArena(page,x,hard);
    }
    async function run(dir,n){
      if(!hard)return h.holdControl(page,dir>0?'right':'left',n);
      const key=dir>0?'ArrowRight':'ArrowLeft';
      await page.keyboard.down(key);await frames(n);await page.keyboard.up(key);
    }
    async function dodge(reverse=false){
      const b=await wait('stalk');
      if(b.pass)await move(reverse?.55:.40);
      await wait('coil',200);
      await move(reverse?.31:.64);
      if(b.molted&&b.pass%2===0){
        await wait('vault');await wait('coil',200);await move(reverse?.64:.31);
      }
      await wait('pinned',120);await shot('pinned');
      const old=await read();
      assert.equal(old.hp,3,JSON.stringify(old));
      if(!before)assert.match(await cue(),/SHOOT FOR BLINDSIDE/);
      await action('crossbow');await frames(25);
      const a=await read();
      console.log('After pinned shot',a);
      assert.equal(a.on,!before);
      assert.equal(a.phase,before?'pinned':'blindside');
      assert.equal(a.boss,old.boss);
      assert.deepEqual([a.gold,a.souls],[old.gold,old.souls]);
      return a;
    }
    async function sneak(front=false,inspect=false){
      const start=await read(),dir=start.dir;
      const rate=await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.scanRate);
      await wait('blindside',520+(.94-start.u)*1600/rate);await shot('freeze');
      assert.match(await cue(),/FREEZE/);
      if(inspect){
        await reopen();
        for(const size of [{width:viewport.height,height:viewport.width},viewport]){
          await page.setViewportSize(size);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
          await frames(0);await shot('turn-'+size.width);
          const after=await read();
          assert(Math.abs(after.u-start.u)<1e-7);
          assert.equal(after.exposure,0);
        }
      }
      await wait('blindside',520+(1.105-start.u)*1600/rate);
      await run(dir,Math.round(((front?.66:.94)-start.u)*60/.34));
      const ready=await read();
      await shot(front?'front':'back');
      assert.equal(ready.phase,'blindside',JSON.stringify(ready));
      assert.match(await cue(),front?/CUT FOR 2/:/CUT NOW/);
      await action('attack');await frames(2);
      if(inspect)await reopen();
      await frames(14);await shot('impact');
      const hit=await read(),damage=Math.min(start.boss,front?2:hard?4:3);
      assert.deepEqual([hit.phase,hit.hp,hit.boss,hit.damage],['ambushCut',3,start.boss-damage,start.damage+damage],JSON.stringify(hit));
      assert.equal(hit.gold,start.gold);assert.equal(hit.souls,start.souls);
      console.log('Scythe contact',hit);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.149.0':'0.160.0');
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
      if(rewind)await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
      await dodge();
      if(before)continue;
      await sneak(false,!rewind);
      if(rewind){
        await frames(30);await tap('rewind-btn');await frames(12);assert((await read()).rewind>0);await reopen();
        for(let i=0;i<160&&(await read()).mode==='rewinding';i++)await frames(1);
        const back=await read();console.log('Rewind',back);
        assert.deepEqual([back.damage,back.boss],[0,health]);
        await wait('pinned',120);await action('crossbow');await frames(25);await sneak();
      }
      await observe(page);
      await dodge(true);await sneak();
      const heard=await page.evaluate(()=>cueAudit.starts.filter(v=>v.peak>0).map(v=>v.name));
      assert.equal(heard.includes('stitch-impact'),!hard,JSON.stringify(heard));
      await frames(100);await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Blindside '+health+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).crystalsUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY CAVES/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).damage,0);
      await tap('pause-btn');await tap('campaign-save-menu');
      const slot=()=>page.evaluate(hard=>localStorage.getItem('grim-run-caves-'+(hard?'hard-':'')+'attempt-v1'),hard);
      const saved=await slot(),balance=(await h.wallet(page)).souls;
      assert(JSON.parse(saved).blindside);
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
        const a=await dodge();await run(a.dir,62);
        await shot('caught');
        assert.match(await cue(),/SPOTTED/);
        await dodge();await wait('ambushCut',90);
        assert.match(await cue(),/ESCAPED/);
        assert.equal((await read()).boss,max);
        await dodge();await sneak(true);
        await dodge();await sneak(true);
        await dodge();await sneak(false);
        await frames(100);await page.locator('#boss-result').getByText(/Victory/).waitFor();
        assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
        await tap('boss-back');
      }
      assert.deepEqual(errors,[]);
      console.log('Hard clear, replay, detection, timeout and both rematches passed');
    }finally{await ctx.close();}
  }
};
