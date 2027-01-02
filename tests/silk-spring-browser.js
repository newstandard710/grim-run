'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-spring'),rewind=process.argv.includes('--spring-rewind');
  const comparison=process.argv.includes('--spring-comparison');
  if(comparison||rewind){
    h.url.searchParams.set('playtest','caves');
    h.url.searchParams.set('session',comparison?'before-spring':'spring-rewind');
    if(comparison)h.url.searchParams.set('route','blindside');
  }
  for(const hard of rewind||comparison?[false]:process.argv.includes('--spring-hard')?[true]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const storageState=process.env.GRIM_RESUME?JSON.parse(require('node:fs').readFileSync(
      process.env.GRIM_RESUME+hard+'.json','utf8')):undefined;
    if(storageState)storageState.origins[0].origin=h.url.origin;
    const ctx=await browser.newContext({viewport,storageState,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(60000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shoot=()=>hard?page.keyboard.press('f'):tap('crossbow-btn');
    async function jump(){
      if(!hard)return h.holdControl(page,'jump',1);
      // The arena caption is painted on the next frame after the key event.
      await page.keyboard.press('ArrowUp');await frames(1);
    }
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    const wait=(phase,ms)=>h.untilBossPhase(page,phase,ms);
    const shot=async label=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-spring-'+label+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {on:!!c.silkSpring,m:s.distance,hp:p.hp,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,
        phase:b?.phase,boss:b?.hp,web:p.silkSpring,earned:p.springGold||0,damage:p.springDamage||0,
        mode:s.state,playback:s.rewindPlayback?.elapsedMs,ground:p.grounded,
        cue:b?c.encounter.art.title?.text:s.ui.trailWarning,option:s.ui.trailResult};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#caves-hard').check();
      await tap('campaign-caves');
    }
    async function restore(){
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
    }
    async function reload(){
      const old=await read();
      if(old.mode==='playing')await tap('pause-btn');
      await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await restore();
      assert.deepEqual(await read(),old);
    }
    async function slide(m){
      await h.touchApproach(page,m-15);await h.advance(page,'meters',m-8);
      const pass=()=>h.advance(page,'meters',m+8);
      if(hard){
        await page.keyboard.down('ArrowDown');await pass();await page.keyboard.up('ArrowDown');
      }else await h.holdControl(page,'slide',pass);
      await frames(2);await shot('loose-'+m);
    }
    async function pin(){
      await wait('coil',320);await shoot();
      const b=await wait('pinned',650);
      assert(b.severed&&!b.drawn&&!b.cuts);
      await shot('pin');
    }
    const until=(phase,index=0,ms=0)=>page.evaluate(({phase,index,ms})=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<440&&s.state==='playing';i++){
          const a=s.player.silkSpring;
          if(phase==='end'?!a:a?.phase===phase&&a.index===index&&a.ms>=ms)return;
          s.update(0,1000/60);
        }
        throw Error('Stopped before '+phase+' '+index+' at '+JSON.stringify(s.player.silkSpring));
      }finally{s.drawScene=draw;s.drawScene();}
    },{phase,index,ms});
    async function play(label,line,mode='clean'){
      const start=await read();
      assert.match(start.cue+' '+start.option,/Silk Spring/i,JSON.stringify(start));
      await shoot();await frames(4);
      assert.equal((await read()).web?.line,line,JSON.stringify(await read()));
      for(let i=0;i<line.length;i++){
        await until('dip',i,206);
        const a=await read();
        if(i===0||label==='third')await shot(label+'-dip-'+i);
        assert(!a.ground);
        assert.equal(a.m,start.m);
        if(mode==='miss')continue;
        assert.match(a.cue,line[i]>line[i-1]||!i?/jump now|up now/i:/let it bounce/i);
        const dive=mode==='dive'&&i===2;
        if(dive||!i||line[i]>line[i-1])await jump();
        if(!rewind&&(label==='first'||label==='queen'&&!i))await reload();
        await until('fly',i,dive?402:166);
        if(label==='third'&&i===1){
          const old=await read();
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);await shot('turn-'+size.width);assert.deepEqual(await read(),old);
          }
        }
        if(dive){
          await shot(label+'-dive');assert.match((await read()).cue,/cut to dive/i);
          await cut();await frames(2);await reload();
        }
        await until('fly',i,dive?536:[270,440,560][line[i]]);
        const hit=await read();
        assert.equal(hit.web.hits,i+1,JSON.stringify(hit));
        if(label==='third'||label==='queen'||label==='first')await shot(label+'-hit-'+i);
      }
      await until('end');
      const end=await read(),n=mode==='miss'?0:line.length;
      assert.equal(end.hp,3);assert(end.ground);assert.equal(end.m,start.m);
      if(start.boss){
        assert.deepEqual([end.boss,end.damage,end.gold],[start.boss-n,start.damage+n,start.gold]);
      }else assert.deepEqual([end.earned,end.coins,end.gold],[start.earned+n,start.coins+n,start.gold+n]);
      console.log(label,line,mode,end.earned,'Gold',end.damage,'damage',end.phase||end.m);
    }
    async function baseline(){
      const prior=await read();assert(!prior.on);assert.equal(prior.phase,'pinned');
      await shoot();await frames(38);
      const old=await read();
      assert(!old.web);assert.equal(old.boss,prior.boss);assert.equal(old.damage,0);
      console.log('Old pin',hard,old.boss,'HP left',storageState?'resumed':'fresh');
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.157.0':'0.158.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(!storageState&&!rewind&&!comparison)await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothills:{cleared:true},tundra:{cleared:true},cavesUnlocked:true,
        ...(hard?{caves:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();
      if(storageState){await restore();await baseline();assert.deepEqual(errors,[]);continue;}
      // Let the chapter introduction finish on its own, including on a slow renderer.
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.locator('#mute-actions').evaluate(el=>el.click());
      const legacy=before||comparison;
      if(rewind)await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
      for(const [i,m] of (hard?[65,267,390]:[65,157,398]).entries()){
        await slide(m);
        if(legacy){
          await shoot();await frames(30);assert(!(await read()).web);continue;
        }
        if(i===2)await observe(page);
        await play(['first','second','third'][i],['1','12','121'][i],i===2&&hard?'dive':'clean');
        if(rewind&&i===1)break;
      }
      if(rewind){
        const paid=await read();
        await tap('rewind-btn');await frames(12);
        assert((await read()).playback>0);await reload();
        for(let i=0;i<150&&(await read()).mode==='rewinding';i++)await frames(1);
        const back=await read();
        console.log('Rewind restored',back);
        assert.equal(back.mode,'playing');assert.equal(back.earned,1);
        await slide(157);await play('again','12');assert.equal((await read()).gold,paid.gold);
        assert.deepEqual(errors,[]);continue;
      }
      if(!legacy&&!hard)assert(await page.evaluate(()=>cueAudit.starts.some(v=>v.peak>0&&v.name==='silk-crash')));
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page);await h.checkArenaLayout(page);
      const arrival=await read(),balance=(await h.wallet(page)).souls,health=hard?8:6;
      console.log('Nest',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,health,legacy?0:6,2]);
      await pin();
      if(legacy){
        if(process.env.GRIM_OLD){
          await tap('pause-btn');await ctx.storageState({path:process.env.GRIM_OLD+hard+'.json'});await restore();
        }
        await baseline();assert.deepEqual(errors,[]);continue;
      }
      await play('queen',hard?'1212':'121');
      await observe(page);await pin();await play('molt',hard?'1012':'101');
      const heard=await page.evaluate(()=>cueAudit.starts.filter(v=>v.peak>0).map(v=>v.name));
      assert.equal(heard.includes('stitch-impact'),!hard,JSON.stringify(heard));
      await frames(100);await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Silk Spring 6 Gold · '+health+' damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).crystalsUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY CAVES/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await slide(65);await play('escape','1','miss');
      await slide(hard?267:157);await play('retry','12');
      if(hard){
        await slide(390);await shoot();await frames(48);
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-caves-hard-attempt-v1'));
        const saved=await slot(),bank=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.player.silkSpring);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=caves]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.silkArena);
          await pin();await play('miss',strong?'1212':'121','miss');
          await pin();await play('rematch',strong?'1212':'121');
          await pin();await play('finish',strong?'1012':'101');
          await frames(100);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,bank);
          await tap('boss-back');
        }
      }
      assert.deepEqual(errors,[]);
    }finally{await ctx.close();}
  }
};
