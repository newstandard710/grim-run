'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-glassfall');
  const rewind=process.argv.includes('--glassfall-rewind');
  let storageState;
  for(const hard of rewind?[false]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,storageState,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shoot=()=>hard?page.keyboard.press('f'):tap('crossbow-btn');
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-glassfall-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {on:!!c.glassfall,boss:b?.hp,hp:p.hp,m:s.distance,phase:b?.phase??p.prismPhase,
        a:p.glassfall,earned:p.glassfallGold||0,damage:p.glassfallDamage||0,coins:s.coinCount,
        gold:s.goldCollected,souls:s.soulCount,mode:s.state};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#crystals-hard').check();
      await tap('campaign-crystals');
    }
    async function reopen(){
      const old=await read();
      if(old.mode==='playing')await tap('pause-btn');
      await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);await observe(page);
      assert.deepEqual(await read(),old);
    }
    async function dodge(name){
      const duel=!!(await read()).boss;
      for(let i=0;i<(hard&&!duel?2:1);i++){
        if(duel)await h.untilBossPhase(page,'align',65);
        const high=await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0],p=s.player,b=s.campaign.guardian;
          const target=b?s.campaign.encounter.duration(b)-230:1020;
          for(let i=0;i<110;i++){
            if(b?b.phase==='align'&&b.ms>=target:p.prismPhase==='warning'&&p.prismMs>=target){
              s.drawScene();return b?b.high:p.prismHigh;
            }
            s.update(0,1000/60);
          }
          throw Error('Missed beam '+s.distance);
        });
        await h.holdControl(page,high?'slide':'jump',28);
      }
      await frames(28);
      await shot(name+'-chain');
      const start=await read();
      assert.equal(start.phase,duel?'facet':'open');
      assert.equal(start.hp,3);
      await cut();await frames(25);
      const ready=await read();
      assert.equal(ready.on,!before);
      assert.equal(ready.phase,before?start.phase:'glassfall');
      await shot(name+'-ready');
      console.log(name,'standing Cut at',start.m,ready.phase,ready.gold,ready.boss);
      return ready;
    }
    async function clear(name,n){
      const old=await dodge(name);
      if(before)return;
      assert.equal(old.a.n,n);
      if(name==='second'){
        await cut();await frames(30);
        assert.equal((await read()).a.side,1);
        await shoot();await frames(1);
        assert.equal((await read()).a.side,0);
      }
      const right=old.a.sign>0;
      await (right?cut():shoot());await frames(20);
      if(name==='first'||name==='boss')await reopen();
      if(name==='last'){
        const swinging=await read();
        for(const size of [{width:viewport.height,height:viewport.width},viewport]){
          await page.setViewportSize(size);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
          await frames(0);assert.deepEqual(await read(),swinging);
        }
      }
      await frames(n>=3?106:21);
      await shot(name+'-aim');
      assert.match(await page.locator('#trail-warning').textContent(),new RegExp('Cut now · ×'+n));
      await cut();await frames(13);
      assert.equal((await read()).a.hits,0);
      await cut();await shoot();await frames(24);
      if(n>=3){
        const partial=await read();
        assert(partial.a.hits>0&&partial.a.hits<n);
        await shot(name+'-impact');
        if(name==='boss'||name==='last')await reopen();
      }
      await frames(54);
      const end=await read();
      assert(!end.a);assert.equal(end.hp,3);
      if(old.boss)assert.deepEqual([end.boss,end.damage,end.gold],[old.boss-n,old.damage+n,old.gold]);
      else assert.deepEqual([end.earned,end.coins,end.gold],[old.earned+n,old.coins+n,old.gold+n]);
      console.log(name,hard?'Hard':'Normal',end);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.150.0':'0.160.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Supply only the chapter unlock. Hard and the rematches use the actual clear.
      if(!storageState)await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        caves:{cleared:true},crystalsUnlocked:true,...(hard?{crystals:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();
      await page.waitForFunction(()=>{const s=grimRun.scene.scenes[0];return s.state==='playing'&&s.campaign.active&&!s.campaign.frozen;});
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      if(rewind)await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
      await observe(page);
      await h.touchApproach(page,54);
      await clear('first',1);
      if(before)continue;
      assert.equal(await page.evaluate(()=>cueAudit.starts.some(x=>x.name==='glass-split'&&x.peak>0)),!hard);
      if(rewind){
        await frames(225);
        await tap('rewind-btn');await frames(12);assert.equal((await read()).mode,'rewinding');
        await reopen();
        for(let i=0;i<160&&(await read()).mode==='rewinding';i++)await frames(1);
        const back=await read();
        console.log('Restored',back);
        assert(back.a);assert.equal(back.earned,0);
        await frames(140);assert.equal((await read()).earned,1);
        assert.deepEqual(errors,[]);continue;
      }
      await h.touchApproach(page,hard?284:210);await clear('second',2);
      const last=await page.evaluate(()=>{const s=grimRun.scene.scenes[0];return (s.forestRoute.prisms.at(-1).x-s.startX)/GRIM_CONFIG.pxPerMeter;});
      await h.touchApproach(page,last+2);
      if(await page.locator('#vendor-intro-skip').isVisible()){
        await tap('vendor-intro-skip');await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await h.touchApproach(page,last+2);
      }
      console.log('Last lantern',last);
      await clear('last',3);
      await h.touchApproach(page);
      const arrival=await read(),bank=(await h.wallet(page)).souls,hp=hard?6:5;
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,hp,6,2]);
      await clear('boss',hp-2);await clear('finish',2);await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Glassfall · 6 Gold · '+hp+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).ashlandsUnlocked));
      await shot('clear');storageState=await ctx.storageState();
      await page.getByRole('button',{name:/REPLAY CRYSTALS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,54);
      await dodge('timeout');await frames(450);
      const timeout=await read();
      assert.deepEqual([timeout.hp,timeout.earned,timeout.damage,timeout.phase],[3,0,0,null]);
      await h.touchApproach(page,hard?284:210);
      await dodge('miss');await cut();await frames(40);await cut();await frames(97);
      const miss=await read();
      assert.deepEqual([miss.hp,miss.earned,miss.phase],[3,0,null]);
      console.log('Replay, timeout and miss passed',hard);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-crystals-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(saved);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=crystals]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.mirrorDuel);
          await clear('rematch',strong?4:3);await clear('rematch-finish',2);
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};
