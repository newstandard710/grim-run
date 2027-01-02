'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const rewind=process.argv.includes('--quake-rewind');
  const before=process.argv.includes('--before-quake');
  if(rewind){
    h.url.searchParams.set('playtest','foothills');
    h.url.searchParams.set('session','quake-rewind');
  }
  for(const hard of rewind?[false]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    const slide=()=>hard?page.keyboard.press('ArrowDown'):tap('slide-btn');
    const phase=(name,ms)=>h.untilBossPhase(page,name,ms);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-quake-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {on:!!s.campaign.quakeClash,b:s.campaign.guardian,hp:p.hp,m:s.distance,slide:p.sliding,
        gold:s.goldCollected,souls:s.soulCount,damage:p.quakeDamage||0,state:s.state,
        playback:s.rewindPlayback?.elapsedMs,cooldown:s.rewindCooldownMs};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#foothills-hard').check();
      await tap('campaign-secondary');
    }
    async function reload(){
      const saved=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);assert.deepEqual(await read(),saved);
    }
    const until=event=>page.evaluate(event=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<400&&s.state==='playing';i++){
          const b=s.campaign.guardian,q=b?.clash;
          if(event==='end'&&!q)return;
          if(event==='impact'&&q?.end!=null)return;
          if(event==='fork'&&q?.second)return;
          s.update(0,1000/60);
        }
        throw Error('Expected '+event+' at '+JSON.stringify(s.campaign.guardian));
      }finally{s.drawScene=draw;s.drawScene();}
    },event);

    async function wrist(){
      for(let i=0;i<8;i++){
        const b=await phase('strike');
        if(b.attack==='sweep'){
          await h.holdControl(page,'slide',b.follow?'link':'open');continue;
        }
        await h.holdControl(page,'jump',25);
        if(b.follow){await phase('link');continue;}
        await phase('open',235);
        if(!before)await readable(page,'trail-warning','Cut the wrist');
        await cut();await frames(15);
        const hit=await read();
        assert.deepEqual([hit.b.hp,hit.hp],[b.hp-1,3]);
        if(hit.b.phase!=='open')return false;
        if(!before)await readable(page,'trail-warning','Slide · Quake Clash');
        await slide();await frames(8);
        const start=await read();
        if(before){
          assert(!start.on&&start.slide);await phase('recover');
          assert.equal((await read()).b.hp,b.hp-1);return false;
        }
        assert.equal(start.b.phase,'clash');
        return true;
      }
      throw Error('Expected a closing ridge');
    }

    async function counter(strong,mode,check=false){
      const start=await read();
      if(!await wrist())return;
      const planted=await read();
      if(mode!=='timeout'){
        await phase('clash',mode==='miss'?406:1280);
        if(mode!=='miss')await readable(page,'trail-warning','Cut now · ×1');
        if(check)await shot('sight');
        await cut();await frames(21);
        const launch=await read();
        assert(launch.b.clash.connected);
        if(check){
          assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='sling-cast'&&a.peak>0)),!hard);
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),launch);await shot('turn-'+size.width);
          }
          if(!hard)await reload();
        }
      }
      await until('impact');
      const first=await read(),gain=['timeout','miss'].includes(mode)?0:1;
      assert.equal(first.damage,start.damage+gain);
      if(check)await shot('impact');
      if(first.b.hp){
        await until('fork');
        if(mode!=='timeout'){
          const late=mode==='wait';
          await phase('clash',late?2180:830);
          await readable(page,'trail-warning',late?'Cut now · ×2':'Cut now · ×1');
          if(check)await shot('fork');
          await cut();await frames(37);
          if(mode==='pin'){
            await readable(page,'trail-warning','Slide · pin ×'+(strong?3:2));
            await slide();await frames(3);
            const pin=await read();assert(pin.b.clash.pin>.15&&pin.b.clash.pin<.25);
            if(check){await shot('pin');if(hard)await reload();}
            await slide();await cut();await frames(5);
            assert.equal((await read()).b.clash.pin,pin.b.clash.pin);
          }
          await until('impact');
        }
      }
      const next=mode==='timeout'?0:mode==='miss'?1:mode==='pin'&&strong?3:2;
      const damage=Math.min(start.b.hp-1,gain+next);
      if(rewind)return;
      await until('end');
      const end=await read();
      assert.deepEqual([end.hp,end.b.hp,end.damage,end.gold,end.souls,end.m],
        [3,start.b.hp-1-damage,start.damage+damage,start.gold,start.souls,planted.m]);
      console.log(mode,'wrist +',damage,'damage,',end.b.hp,'HP left');
    }
    async function rematch(strong){
      await page.locator('#boss-grid [data-chapter=foothills]').tap();
      if(strong)await page.locator('#boss-hard').check();
      await tap('boss-battle');await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.ridgeVersion);
      await counter(strong,'timeout');
      await counter(strong,'miss');
      for(let i=0;i<5&&(await read()).b.hp;i++)await counter(strong,strong?'pin':'wait');
      assert.equal((await read()).b.hp,0);
      await frames(150);await page.locator('#boss-result').getByText(/Victory/).waitFor();
      await tap('boss-back');
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.155.0':'0.160.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(!rewind)await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothillsUnlocked:true,...(hard?{foothills:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.locator('#mute-actions').evaluate(el=>el.click());
      await h.touchApproach(page);
      if(await page.evaluate(()=>grimRun.scene.scenes[0].state==='vendorIntro'))await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page);
      const entry=await read(),balance=(await h.wallet(page)).souls;
      assert.deepEqual([entry.on,entry.b.hp,entry.hp,entry.gold,entry.souls],[!before,hard?10:8,3,15,2]);
      console.log(hard?'Hard':'Normal','Guardian',entry.m,entry.gold,'Gold',entry.souls,'Souls');
      if(before){await wrist();console.log('Slide after Cut',await read());continue;}
      if(rewind){
        await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
        await counter(false,'pin');
        const paid=await read();assert.equal(paid.damage,3);
        await tap('rewind-btn');await frames(14);
        const mid=await read();assert(mid.playback>0);await page.close();page=await ctx.newPage();
        await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
        assert.equal((await read()).playback,mid.playback);await h.resume(page);
        for(let i=0;i<150&&(await read()).state==='rewinding';i++)await frames(1);
        const back=await read();
        assert.equal(back.state,'playing');assert(back.cooldown>0);assert.equal(back.damage,0);
        assert(back.b.clash&&!back.b.clash.launch);assert.equal(back.b.hp,7);
        await phase('clash',1350);await cut();await frames(20);await until('fork');
        await phase('clash',2180);await cut();await until('end');
        const again=await read();
        assert.deepEqual([again.damage,again.b.hp,again.hp,again.gold],[3,4,3,15]);
        console.log('Interrupted Rewind returned to',back.b.ms,'ms and paid once');continue;
      }
      await observe(page);
      await counter(hard,hard?'pin':'wait',true);
      await counter(hard,'pin');
      const end=await read();
      assert.deepEqual([end.b.hp,end.hp,end.damage],[0,3,hard?8:6]);
      await frames(150);await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Quake Clash · '+end.damage+' damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).tundraUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY FOOTHILLS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert.deepEqual([replay.damage,replay.b,replay.m],[0,null,0]);
      if(hard){
        await frames(8);await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-foothills-hard-attempt-v1'));
        const saved=await slot(),bank=(await h.wallet(page)).souls;
        assert(saved);await tap('bosses-btn');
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
