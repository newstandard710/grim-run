'use strict';
const assert=require('node:assert/strict');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-cairn');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-cairn-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,b=s.campaign.guardian;
      return {on:!!s.campaign.cairnBreak,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?.phase,stone:p.stone,
        earned:p.cairnGold||0,damage:p.cairnDamage||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#foothills-hard').check();
      await tap('campaign-secondary');
    }
    async function reload(){
      const old=await read();await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old);
    }
    const until=event=>page.evaluate(event=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<240&&s.state==='playing';i++){
          const a=s.player.stone,cue=s.ui.trailWarning;
          if(event==='approach'&&a?.phase==='glide'&&s.campaign.encounter.pass.remaining()<=530)return;
          if(event==='block'&&/Crack · Cut|Arrows · tap Slide/.test(cue))return cue.startsWith('Crack')?'C':'S';
          if(event==='done'&&!a)return;
          s.update(0,1000/60);
        }
        throw Error('Missing '+event+' at '+s.distance+' / '+s.ui.trailWarning);
      }finally{s.drawScene=draw;s.drawScene();}
    },event);

    async function split(name){
      await until('approach');
      if(hard){
        await page.keyboard.down('ArrowDown');await frames(7);await shot(name+'-tab');
        await page.keyboard.press('a');await frames(12);await page.keyboard.up('ArrowDown');
      }else{
        const touch=await ctx.newCDPSession(page);
        const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
        try{
          const slide=await h.controlPoint(page,'slide');
          await send('touchStart',slide);await frames(7);await shot(name+'-tab');
          await send('touchStart',slide,await h.controlPoint(page,'attack',2));await frames(12);
        }finally{await send('touchEnd');await touch.detach();}
      }
      assert.equal((await read()).stone?.phase,'cairn');
    }
    async function stack(name,n){
      const start=await read();await split(name);
      for(let i=0;i<n;i++){
        let block=await until('block');
        if(i===0)await shot(name);
        if(name==='first'&&!i)await reload();
        if(name==='second'&&i===1)for(const size of [{width:viewport.height,height:viewport.width},viewport]){
          const old=await read();await page.setViewportSize(size);
          await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
          await frames(0);assert.deepEqual(await read(),old);
        }
        if(name==='miss'&&i===1)block=block==='C'?'S':'C';
        await frames(11);
        if(hard)await page.keyboard.press(block==='C'?'a':'ArrowDown');
        else await tap(block==='C'?'attack-btn':'slide-btn');
        await frames(12);
        if(name==='miss'&&i===1)break;
        const hit=await read();
        assert(hit.stone.flying&&hit.stone.removed===i+1,JSON.stringify(hit));
        if(!i)await shot(name+'-flight');
        if(name==='boss'&&i===n-1)await reload();
      }
      await until('done');
      const end=await read(),count=name==='miss'?1:n;
      assert.equal(end.hp,3);
      if(start.boss){
        assert.deepEqual([end.damage,end.boss,end.gold],[start.damage+count,start.boss-count,start.gold]);
      }else assert.equal(end.earned,start.earned+count);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.100.0':'0.101.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // A regular Campaign save with just the wins needed to unlock this difficulty.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothillsUnlocked:true,...(hard?{foothills:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,89);assert.equal((await read()).on,!before);
      if(!before){
        if(process.argv.includes('--timing'))await timing(page,false);
        await stack('first',2);await h.touchApproach(page,592);await stack('second',3);
      }
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      if(!before){await h.touchApproach(page,2837);await stack('last',4);}
      await h.touchApproach(page);
      const arrival=await read(),health=hard?10:8;
      console.log(viewport,'Arrival',JSON.stringify(arrival));
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,health,before?0:9,2]);
      if(before)continue;
      const balance=(await h.wallet(page)).souls;
      for(let i=0;i<6&&(await read()).boss;i++){
        const b=await h.untilBossPhase(page,'wind');
        if(b.cast){
          if(!b.cairns&&process.argv.includes('--timing'))await timing(page,true);
          await stack(b.cairns?'return':'boss',Math.min(b.hp,4));
        }else{
          assert.equal(b.attack,'ridge');await h.untilBossPhase(page,'strike');
          await h.holdControl(page,'jump',25);await h.untilBossPhase(page,'open');
        }
      }
      const end=await read();
      assert.deepEqual([end.damage,end.hp,end.boss,end.gold],[health,3,0,arrival.gold]);
      await frames(150);await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Cairn Break 9 Gold · '+health+' damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).tundraUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY FOOTHILLS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert.deepEqual([replay.earned,replay.damage,replay.m],[0,0,0]);
      await h.touchApproach(page,89);await stack('miss',2);
      await h.touchApproach(page,592);await split('timeout');await until('done');
      await h.touchApproach(page,780);
      const after=await read();assert.deepEqual([after.hp,after.earned],[3,1]);
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','three stacks, Guardian, saves, clear, replay, wrong input and timeout passed');
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Branch off the real approach, hit either edge of the low Cut cue, then
// restore a frame with the last stone in flight across its single payout.
async function timing(page,boss){
  const result=await page.evaluate(boss=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,levels=s.powerManager.levels,old={...levels};
    const pending=c.pendingFeedback.length,play=GRIM_ACTION_AUDIO.play,errors=[];
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const reach of [0,3])
      for(const lead of [505,380,240])for(const late of [false,true]){
        s.applyRewindSnapshot(base);levels.deathsDelay=slow;levels.soulCleave=reach;
        const dt=1000/hz,tick=()=>s.update(0,dt),a=()=>s.player.stone;
        const wait=fn=>{for(let i=0;i<hz*5;i++){if(fn())return;tick();}throw Error('Missed window');};
        count++;
        try{
          wait(()=>a()?.phase==='glide'&&f.pass.remaining()<=580);
          s.startSlide();wait(()=>f.pass.remaining()<=lead+(lead===240?dt*(slow?.45:1):0));
          draw.call(s);
          if(!f.cairn.ready())throw Error('No tab');
          s.attack();wait(()=>a()?.blocks);s.attackEnd();s.endSlide();
          const blocks=a().blocks;
          for(let i=0;i<blocks.length;i++){
            wait(()=>f.cairn.readyBlock()&&!s.player.attackCooldownMs);
            if(late&&i===blocks.length-1)wait(()=>a().age+dt>=a().limit-.00001);
            draw.call(s);
            if(blocks[i]==='C'){s.attack();s.attackEnd();}else{s.startSlide();s.endSlide();}
            wait(()=>a()?.flying&&a().removed===i+1);
          }
          const snap=s.worldSnapshot();
          for(let j=0;j<2;j++){
            if(j)s.applyRewindSnapshot(snap);
            wait(()=>!a());
            // The 163 m road pickup can be collected during a late kick.
            const n=blocks.length+(boss?0:base.coins.length-s.coins.length);
            if(s.player.hp!==3||(boss?c.guardian.hp!==base.guardian.hp-n||s.player.cairnDamage!==n:
              s.goldCollected!==base.goldCollected+n||s.coinCount!==base.coinCount+n||s.player.cairnGold!==blocks.length))
              throw Error('Incorrect settlement '+JSON.stringify([s.player.cairnGold,s.coinCount,s.goldCollected,s.distance,c.guardian?.hp]));
          }
        }catch(e){errors.push({hz,slow,reach,lead,late,reason:e.message,phase:a()?.phase,hp:s.player.hp});}
      }
    }finally{
      Object.assign(levels,old);s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;
      c.pendingFeedback.length=pending;GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return {boss,count,failed:errors.length,examples:errors.slice(0,5)};
  },boss);
  console.log('Timing',JSON.stringify(result));assert.equal(result.failed,0);
}
