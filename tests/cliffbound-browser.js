'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-cliffbound');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage(),rematch=false;
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {on:!!c.cliffbound,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?.phase,stone:p.stone,
        earned:p.cliffGold||0,damage:p.cliffDamage||0,hits:p.stoneHits||0,skips:p.skips||0,
        gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#foothills-hard').check();
      await tap('campaign-secondary');
    }
    async function reload(){
      const old=await read();await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);assert.deepEqual(await read(),old);
    }
    const until=event=>page.evaluate(event=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<370&&s.state==='playing';i++){
          const a=s.player.stone;
          if(event==='jump'&&a?.phase==='glide'&&s.ui.trailWarning?.includes('Hold Jump now'))return;
          if(event==='bounce'&&a?.phase==='bounce')return;
          if(event==='gold'&&a?.mode==='grip'&&s.ui.trailWarning==='Jump now · kick through')return;
          if(event==='wall'&&a?.mode==='grip')return;
          if(event==='end'&&!a)return;
          s.update(0,1000/60);
        }
        throw Error('Missing '+event+' at '+s.distance+' / '+s.ui.trailWarning);
      }finally{s.drawScene=draw;s.drawScene();}
    },event);
    const jump=()=>hard?page.keyboard.press('Space'):tap('jump-btn');
    async function climb(name,n,miss=false){
      const start=await read();
      await until('jump');await frames(5);
      if(hard){
        await page.keyboard.down('Space');await until('bounce');await page.keyboard.up('Space');
      }else await h.holdControl(page,'jump',()=>until('bounce'));
      await frames(12);
      const bounce=await read();assert.equal(bounce.stone.phase,'bounce');
      if(name==='first'||name==='boss')await shot(name+'-bounce');
      if(before){await jump();await until('end');return;}
      if(!rematch&&(name==='last'||name==='boss')&&process.argv.includes('--timing'))await timing(page);
      if(name==='first')await observe(page);
      await jump();await until('wall');
      const wall=await read();assert.equal(wall.stone.count,n);
      if(!rematch)await shot(name+'-wall');
      for(let i=0;i<n;i++){
        await until('wall');
        if(miss&&i===n-1){
          if(name==='miss')await jump();
          break;
        }
        await until('gold');await frames(10);
        const prior=await read();assert.equal(prior.stone.paid,i);
        if(!rematch)await shot(name+'-gold'+i);
        if(name==='last'&&i===1){
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),prior);
          }
        }
        await jump();await frames(11);
        assert.equal((await read()).stone.mode,'kick');
        if(name==='second'&&i===0)await reload();
        await frames(10);
        if(!rematch&&name==='boss'&&i===1){await shot('shard');await reload();}
        const cross=await read();assert.equal(cross.stone.hit,true);
        assert.equal(cross.stone.paid,start.boss?i:i+1);
        assert.equal(cross.m,wall.m);
      }
      await until('end');
      const end=await read(),paid=miss?n-1:n;
      assert.equal(end.hp,3);
      if(start.boss){
        assert.deepEqual([end.damage,end.hits,end.boss,end.gold],[start.damage+paid,start.hits+1,start.boss-paid-1,start.gold]);
      }else{
        assert.deepEqual([end.earned,end.skips],[start.earned+paid,start.skips+1]);
        if(name==='first')assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='wall-kick'&&a.peak>0)),!hard);
      }
      console.log(name,JSON.stringify(end));
    }
    async function guardian(strong=hard){
      for(let i=0;i<6&&(await read()).boss;i++){
        const b=await h.untilBossPhase(page,'wind');
        if(b.cast)await climb(b.hp>5?'boss':'return',Math.min(b.hp-1,strong?4:3));
        else{
          assert.equal(b.attack,'ridge');await h.untilBossPhase(page,'strike');
          await h.holdControl(page,'jump',25);await h.untilBossPhase(page,'open');
        }
      }
      const end=await read();
      assert.deepEqual([end.damage,end.hits,end.hp,end.boss],[strong?8:6,2,3,0]);
      await frames(150);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.122.0':'0.126.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Give the profile only the prerequisite clears. Use the ordinary Home and Campaign buttons.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothillsUnlocked:true,...(hard?{foothills:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,88);assert.equal((await read()).on,!before);
      await climb('first',1);
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,1486);await climb('second',2);
      await h.touchApproach(page,3196);await climb('last',3);
      await h.touchApproach(page);
      const arrival=await read(),balance=(await h.wallet(page)).souls;
      console.log(viewport,'Arrival',JSON.stringify(arrival));
      assert.deepEqual([arrival.hp,arrival.boss,arrival.skips,arrival.earned,arrival.souls],[3,hard?10:8,3,before?0:6,2]);
      if(before)continue;
      await guardian();
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Cliffbound 6 Gold · '+(hard?8:6)+' damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).tundraUnlocked));
      await shot('receipt');await page.getByRole('button',{name:/REPLAY FOOTHILLS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert.deepEqual([replay.earned,replay.damage,replay.m],[0,0,0]);
      await h.touchApproach(page,88);await climb('miss',1,true);
      await h.touchApproach(page,180);assert.equal((await read()).earned,0);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-foothills-hard-attempt-v1'));
        const saved=await slot(),bank=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.distance>=180);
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

// Replay one real approach at several frame rates. Rewind both before
// reaching the crystal and after it breaks, while its shard is travelling.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),boss=!!base.guardian;
    const save=c.save,draw=s.drawScene,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    const errors=[];let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [false,true])for(const late of [false,true])
      for(const delay of [0,110,230])for(const when of [220,365]){
        s.applyRewindSnapshot(base);
        const dt=1000/hz,tick=()=>s.update(0,dt),a=()=>s.player.stone;
        const wait=fn=>{for(let i=0;i<hz*6;i++){if(fn())return;tick();}throw Error('No cue');};
        const jump=()=>{s.jump();s.jumpEnd();};
        count++;
        try{
          if(slow)s.player.slowMs=1800;
          if(late)wait(()=>a().age+dt>480);
          jump();
          if(a().phase!=='cliff')throw Error('No wall');
          const n=a().count,launchX=s.player.x;
          for(let i=0;i<n;i++){
            wait(()=>a()?.mode==='grip'&&s.ui.lessonControl==='jump');
            for(let j=0;j<delay/dt;j++)tick();
            jump();jump();
            if(a().mode!=='kick')throw Error('Missed kick');
          }
          wait(()=>a().age>=when);
          const saved=s.worldSnapshot();
          for(let pass=0;pass<2;pass++){
            if(pass)s.applyRewindSnapshot(saved);
            wait(()=>!a());
            if(s.player.hp!==base.player.hp||s.goldCollected!==base.goldCollected+(boss?0:n)||
              s.coinCount!==base.coinCount+(boss?0:n)||boss&&c.guardian.hp!==base.guardian.hp-n||
              Math.abs(s.player.x-launchX)>.01)throw Error('Wrong settlement');
          }
        }catch(e){errors.push({hz,slow,late,delay,when,error:e.message,mode:a()?.mode,paid:a()?.paid});}
      }
    }finally{
      s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;GRIM_ACTION_AUDIO.play=play;
      c.pendingFeedback.length=pending;s.drawScene();
    }
    return {boss,count,failed:errors.length,examples:errors.slice(0,5)};
  });
  console.log('Timing',JSON.stringify(result));assert.equal(result.failed,0);
}
