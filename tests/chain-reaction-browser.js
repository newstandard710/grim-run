'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-reaction'),comparison=process.argv.includes('--reaction-comparison');
  const rewind=process.argv.includes('--reaction-rewind'),resume=process.env.GRIM_RESUME;
  if(comparison||rewind){
    h.url.searchParams.set('playtest','crystals');
    h.url.searchParams.set('session',comparison?'before-reaction':'reaction-rewind');
    if(comparison)h.url.searchParams.set('route','glassfall');
  }
  for(const hard of rewind||comparison?[false]:process.argv.includes('--reaction-hard')?[true]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const storageState=resume?JSON.parse(require('node:fs').readFileSync(resume+hard+'.json','utf8')):undefined;
    if(storageState)storageState.origins[0].origin=h.url.origin;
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
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-chain-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {on:!!c.chainReaction,boss:b?.hp,hp:p.hp,m:s.distance,phase:b?.phase??p.prismPhase,
        a:p.reaction,spark:p.facetSpark,earned:p.reactionGold||0,damage:p.reactionDamage||0,
        coins:s.coinCount,gold:s.goldCollected,souls:s.soulCount,mode:s.state};
    });
    const cue=()=>page.locator('#trail-warning').textContent();
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#crystals-hard').check();
      await tap('campaign-crystals');
    }
    async function restore(){
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);await observe(page);
    }
    async function reopen(){
      const old=await read();
      if(old.mode==='playing')await tap('pause-btn');
      await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await restore();
      assert.deepEqual(await read(),old);
    }
    async function dodge(){
      const boss=!!(await read()).boss;
      for(let i=0;i<(hard&&!boss?2:1);i++){
        if(boss)await h.untilBossPhase(page,'align',65);
        const high=await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0],p=s.player,b=s.campaign.guardian;
          const target=b?s.campaign.encounter.duration(b)-230:1020;
          for(let i=0;i<110;i++){
            if(b?b.phase==='align'&&b.ms>=target:p.prismPhase==='warning'&&p.prismMs>=target){
              s.drawScene();return b?b.high:p.prismHigh;
            }
            s.update(0,1000/60);
          }
          throw Error('Missed beam at '+s.distance);
        });
        if(hard){
          const key=high?'ArrowDown':'ArrowUp';
          await page.keyboard.down(key);await frames(28);await page.keyboard.up(key);
        }else await h.holdControl(page,high?'slide':'jump',28);
      }
      await frames(26);
      const d=await read();
      assert.equal(d.phase,boss?'facet':'open');assert.equal(d.hp,3);
    }
    const until=(stage,hits=0,min=0)=>page.evaluate(({stage,hits,min})=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<490&&s.state==='playing';i++){
          const a=s.player.reaction;
          if(stage==='end'?!a:a?.stage===stage&&a.hits===hits&&a.ms>=min)return;
          s.update(0,1000/60);
        }
        throw Error('Missed '+stage+' at '+s.distance+' '+JSON.stringify(s.player.reaction));
      }finally{s.drawScene=draw;s.drawScene();}
    },{stage,hits,min});
    async function play(name,n,mode='clear'){
      await dodge();
      const old=await read();
      await shot(name+'-opening');
      if(old.on)assert.match(await cue(),/Shoot twice/);
      await shoot();
      if(name!=='second'){
        await frames(16);
        if(old.on)assert.match(await cue(),/Shoot again/);
        await shot(name+'-spark');
      }
      if(before&&old.boss&&process.env.GRIM_CAPTURE){
        await tap('pause-btn');await ctx.storageState({path:process.env.GRIM_CAPTURE+hard+'.json'});
        await h.resume(page);
      }
      await shoot();await frames(12);
      if(before||comparison){
        const plain=await read();
        assert(!plain.on&&!plain.a&&!plain.damage&&!plain.earned);
        assert.equal(plain.boss,old.boss);return;
      }
      await until('aim',0,hard?595:695);
      const start=await read();
      assert(start.on);assert.equal(start.a.count,n);
      await shot(name+'-aim');
      if(mode==='miss')await until('aim',0,1400);
      if(mode!=='timeout'){
        if(mode==='clear')assert.match(await cue(),/Cut now/);
        await cut();await frames(10);
        await shot(name+'-wave');
        if(!rewind&&name==='first')await reopen();
        if(mode==='clear'&&(n>=3||old.boss===2)){
          const stop=n>=3?2:1;
          if(hard)await until('wave',stop-1);
          else await until('fuse',stop);
          await frames(5);
          assert.match(await cue(),/Shoot to hold/);
          await shot(name+'-catch');
          await shoot();await until('held',stop);
          const stored=await read();
          assert.equal(stored.a.catchAt,stop);
          if(name==='last'){
            for(const size of [{width:viewport.height,height:viewport.width},viewport]){
              await page.setViewportSize(size);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
              await frames(0);await shot('turn-'+size.width);assert.deepEqual(await read(),stored);
            }
          }
          if(name==='boss'||name==='last')await reopen();
          await frames(hard?84:91);
          await shot(name+'-release');
          assert.match(await cue(),/Cut to release/);
          await cut();await frames(8);
          await shoot();await cut();
        }
      }
      await until('end');
      const result=await read(),hits=mode==='partial'?2:mode==='clear'?n:0;
      assert.equal(result.hp,3);
      if(old.boss)assert.deepEqual([result.boss,result.damage,result.gold],[old.boss-hits,old.damage+hits,old.gold]);
      else assert.deepEqual([result.earned,result.coins,result.gold],[old.earned+hits,old.coins+hits,old.gold+hits]);
      console.log(name,mode,hits,'hits',result.earned,'Gold',result.damage,'damage',result.phase||result.m);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.158.0':'0.160.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(!resume&&!comparison&&!rewind)await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        caves:{cleared:true},crystalsUnlocked:true,...(hard?{crystals:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();
      if(resume){
        await restore();await shoot();await frames(18);
        const old=await read();
        assert(!old.on&&!old.a);assert.equal(old.phase,'return');assert.equal(old.boss,hard?6:5);
        console.log('Suspended reflection intact',old);assert.deepEqual(errors,[]);continue;
      }
      await page.waitForFunction(()=>{const s=grimRun.scene.scenes[0];return s.state==='playing'&&s.campaign.active&&!s.campaign.frozen;});
      if(hard)await page.locator('#mute-actions').evaluate(el=>el.click());
      if(rewind)await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
      await observe(page);await h.touchApproach(page,54);
      await play('first',1);
      if(!before&&!comparison)assert.equal(await page.evaluate(()=>cueAudit.starts.some(x=>x.name==='glass-split'&&x.peak>0)),!hard);
      await h.touchApproach(page,hard?284:210);await play('second',2);
      if(rewind){
        const paid=await read();
        await frames(161);await tap('rewind-btn');await frames(12);assert.equal((await read()).mode,'rewinding');
        await reopen();
        for(let i=0;i<160&&(await read()).mode==='rewinding';i++)await frames(1);
        const back=await read();console.log('Rewind',back);
        assert.equal(back.mode,'playing');assert(back.a);assert(back.earned<3);
        if(back.a.stage==='aim'){await until('aim',0,690);await cut();}
        await until('end');assert.deepEqual(await read(),paid);assert.deepEqual(errors,[]);continue;
      }
      const last=await page.evaluate(()=>{const s=grimRun.scene.scenes[0];return (s.forestRoute.prisms.at(-1).x-s.startX)/GRIM_CONFIG.pxPerMeter;});
      await h.touchApproach(page,last+2);
      if(await page.locator('#vendor-intro-skip').isVisible()){
        await tap('vendor-intro-skip');await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await h.touchApproach(page,last+2);
      }
      console.log('Last lantern',last);
      await play('last',3);
      await h.touchApproach(page);
      const arrival=await read(),bank=(await h.wallet(page)).souls,hp=hard?6:5;
      console.log('Sentinel',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,hp,before||comparison?0:6,2]);
      await play('boss',hp-2);
      if(before||comparison){assert.deepEqual(errors,[]);continue;}
      await play('finish',2);await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Chain Reaction · 6 Gold · '+hp+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).ashlandsUnlocked));
      await shot('clear');
      await page.getByRole('button',{name:/REPLAY CRYSTALS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).earned,0);
      await h.touchApproach(page,54);await play('timeout',1,'timeout');
      await h.touchApproach(page,hard?284:210);await play('miss',2,'miss');
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-crystals-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(saved);await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=crystals]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.mirrorDuel);
          if(!strong){
            await play('rematch-partial',3,'partial');await play('rematch',3);
          }else{
            await play('rematch',4);await play('rematch-finish',2);
          }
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
