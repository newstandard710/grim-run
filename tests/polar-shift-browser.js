'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const rewind=process.argv.includes('--polar-rewind');
  const before=process.argv.includes('--before-polar');
  const comparison=process.argv.includes('--polar-comparison');
  if(rewind||comparison){
    h.url.searchParams.set('playtest','tundra');
    h.url.searchParams.set('session',rewind?'polar-rewind':'before-polar');
    if(comparison)h.url.searchParams.set('route','line');
  }
  for(const hard of rewind||comparison?[false]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const storageState=process.env.GRIM_RESUME?JSON.parse(require('node:fs').readFileSync(
      process.env.GRIM_RESUME+hard+'.json','utf8')):undefined;
    if(storageState)storageState.origins[0].origin=h.url.origin;
    const ctx=await browser.newContext({viewport,storageState,hasTouch:true,
      ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(60000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shoot=()=>hard?page.keyboard.press('f'):tap('crossbow-btn');
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    const press=sign=>sign===1?cut():shoot();
    const phase=(name,ms)=>h.untilBossPhase(page,name,ms);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-polar-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {enabled:!!s.campaign.polarShift,b:s.campaign.guardian,hp:p.hp,m:s.distance,gold:s.goldCollected,
        souls:s.soulCount,damage:p.polarDamage||0,state:s.state,cue:s.ui.trailWarning,
        playback:s.rewindPlayback?.elapsedMs,cooldown:s.rewindCooldownMs};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#tundra-hard').check();
      await tap('campaign-tundra');
    }
    async function restore(){
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
    }
    async function reload(){
      const old=await read();await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await restore();assert.deepEqual(await read(),old);
    }
    async function reflect(){
      const b=await phase('gather',570);
      await shoot();
      return b;
    }
    async function baseline(){
      if(!storageState){
        await reflect();await phase('return',110);
        if(process.env.GRIM_OLD){
          await tap('pause-btn');await ctx.storageState({path:process.env.GRIM_OLD+hard+'.json'});await restore();
        }
      }
      const old=await read();assert.equal(old.b.phase,'return');assert(!old.enabled);
      await shoot();await phase('recover');
      const after=await read();assert.equal(after.b.hp,old.b.hp-1);assert.equal(after.damage,0);
      console.log('Second tap still reloads',after.b.hp,'HP left',storageState?'resumed':'fresh');
      assert.deepEqual(errors,[]);
    }
    const until=event=>page.evaluate(event=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<620&&s.state==='playing';i++){
          const b=s.campaign.guardian,a=b?.polar;
          if(event==='end'&&!a)return;
          if(event==='pair'&&a?.pair)return;
          if(event==='hit'&&a?.pair&&a.shards[0].hit)return;
          if(event==='paid'&&a?.end!=null)return;
          s.update(0,1000/60);
        }
        throw Error('Expected '+event+' at '+JSON.stringify(s.campaign.guardian));
      }finally{s.drawScene=draw;s.drawScene();}
    },event);
    async function counter(strong,mode,check=false){
      const old=await read(),b=await reflect();
      if(b.hp===1){await phase('fall');return;}
      if(!hard||!check)await phase('return',130);
      await readable(page,'trail-warning','Shoot again · Polar Shift');
      if(check)await shot('offer');
      await shoot();
      if(check&&hard){await frames(3);await reload();await observe(page);}
      await phase('polar',rewind?1650:700);
      const first=await read(),sign=b.fractured?-1:1;
      assert.equal(first.b.hp,b.hp-1);
      await readable(page,'trail-warning',sign>0?'Cut pushes +':'Shoot pushes −');
      if(check)await shot('single');
      if(mode==='idle')await until('end');
      else{
        await press(sign);await frames(6);
        assert.equal((await read()).b.polar.field,sign);
        if(check)assert.equal(await page.evaluate(()=>cueAudit.starts.some(v=>v.name==='twins-turn'&&v.peak>0)),!hard);
        await until('pair');await phase('polar',750);
        if(check)await shot('pair');
        await press(mode==='far'?sign:-sign);
        await frames(18);
        if(check){
          await readable(page,'trail-warning','Wait for impact');await shot('pull');
          const twin=await read();
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),twin);await shot('turn-'+size.width);
          }
          await reload();
        }
        if(mode==='both'){
          await until('hit');await frames(9);
          if(check)await shot('switch');
          const hit=await read();assert.equal(hit.b.polar.paid,1);
          if(hit.b.hp){
            await readable(page,'trail-warning',sign>0?'Cut pushes +':'Shoot pushes −');
            await press(sign);await frames(8);
            if(check){await reload();await shot('last');}
          }
        }
        await until('paid');
        if(rewind)return;
        await until('end');
      }
      const end=await read(),want=Math.min(b.hp-1,mode==='idle'?0:1+Number(mode!=='far')+(strong?2:1));
      assert.deepEqual([end.b.hp,end.damage,end.hp,end.gold,end.souls,end.m],
        [b.hp-1-want,old.damage+want,3,old.gold,old.souls,first.m]);
      console.log(strong?'Hard':'Normal',mode,'wisp +',want,'damage,',end.b.hp,'HP left');
    }
    async function rematch(strong){
      await page.locator('#boss-grid [data-chapter=tundra]').tap();
      if(strong)await page.locator('#boss-hard').check();
      await tap('boss-battle');await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.wispDuel);
      for(const mode of ['idle','far','both','both'])if((await read()).b.hp)await counter(strong,mode);
      assert.equal((await read()).b.hp,0);
      await frames(100);await page.locator('#boss-result').getByText(/Victory/).waitFor();
      await tap('boss-back');
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.156.0':'0.157.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(!storageState&&!rewind&&!comparison)await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothills:{cleared:true},tundraUnlocked:true,
        ...(hard?{tundra:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();
      if(storageState){await restore();await baseline();continue;}
      await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.locator('#mute-actions').evaluate(el=>el.click());
      await h.touchApproach(page);
      if(await page.evaluate(()=>grimRun.scene.scenes[0].state==='vendorIntro'))await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await h.touchApproach(page);
      const entry=await read(),balance=(await h.wallet(page)).souls;
      console.log(hard?'Hard':'Normal','Crown',entry.m,entry.gold,'Gold',entry.souls,'Souls');
      assert.deepEqual([entry.enabled,entry.b.hp,entry.hp,entry.souls],[!before&&!comparison,hard?9:7,3,2]);
      if(before||comparison){await baseline();continue;}
      if(rewind){
        await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
        await counter(false,'both');
        const paid=await read();assert.equal(paid.damage,3);
        await tap('rewind-btn');await frames(14);
        const mid=await read();assert(mid.playback>0);await page.close();page=await ctx.newPage();
        await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
        assert.equal((await read()).playback,mid.playback);await h.resume(page);
        for(let i=0;i<150&&(await read()).state==='rewinding';i++)await frames(1);
        const back=await read();
        assert.equal(back.state,'playing');assert(back.cooldown>0);assert.equal(back.damage,0);
        assert(back.b.polar&&!back.b.polar.pair);assert.equal(back.b.hp,6);
        await cut();await until('pair');await phase('polar',750);await shoot();await until('hit');await cut();await until('end');
        const again=await read();
        assert.deepEqual([again.damage,again.b.hp,again.hp,again.gold],[3,3,3,entry.gold]);
        console.log('Interrupted Rewind returned to',back.b.ms,'ms and paid once');assert.deepEqual(errors,[]);continue;
      }
      await observe(page);
      await counter(hard,'both',true);
      await counter(hard,'both');
      const end=await read();
      assert.deepEqual([end.b.hp,end.hp,end.damage],[0,3,hard?7:5]);
      await frames(110);await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Polar Shift · '+end.damage+' damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).cavesUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY TUNDRA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).damage,0);
      if(hard){
        await frames(8);await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-tundra-hard-attempt-v1'));
        const saved=await slot(),bank=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).polarShift);await tap('bosses-btn');
        for(const strong of [false,true]){
          await rematch(strong);
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,bank);
        }
      }
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard, both rematches':'Normal','passed');
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};
