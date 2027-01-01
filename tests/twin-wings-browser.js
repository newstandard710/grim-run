'use strict';
const assert=require('node:assert/strict');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-wings');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const errors=[];
    ctx.on('weberror',err=>errors.push(err.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shoot=()=>hard?page.keyboard.press('f'):tap('crossbow-btn');
    async function hold(action){
      if(!hard)return h.holdControl(page,'attack',action);
      await page.keyboard.down('a');
      try{await action();}finally{await page.keyboard.up('a');}
    }
    async function shot(name){
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-wings-'+name+'.png'});
    }
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {on:!!c.twinWings,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?.phase,w:p.wings,
        earned:p.wingGold||0,damage:p.wingDamage||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,
        lock:s.bullets.find(v=>!v.dead)?.campaignTarget};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#caves-hard').check();
      await tap('campaign-caves');
    }
    async function reload(){
      const old=await read();await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);assert.deepEqual(await read(),old);
    }
    async function approach(m){
      await h.touchApproach(page,m);
      if(await page.locator('#vendor-intro-skip').isVisible()){
        await tap('vendor-intro-skip');await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        await h.touchApproach(page,m);
      }
    }
    async function play(name,m,miss=false){
      if(m)await approach(m-16);
      else await h.untilBossPhase(page,'stalk',160);
      await frames(1);await shot(name+'-aim');
      await shoot();
      const start=await read();
      if(before){
        assert(!start.lock&&!start.on);await approach(m+15);return;
      }
      assert.match(start.lock||'',/^wings-/,JSON.stringify(start));
      if(name==='opening'&&!hard)await reload();
      await frames(19);
      const a=(await read()).w;
      assert(a,JSON.stringify(await read()));
      await shot(name+'-flight');
      if(process.argv.includes('--timing')&&['opening','fourth','last','queen','return'].includes(name))await timing(page);
      if(miss){
        await frames(Math.ceil((2050+(a.pattern.length-1)*a.interval-a.age)*.06));
      }else for(const [i,key] of [...a.pattern].entries()){
        const time=1520+i*a.interval,until=async t=>frames(Math.max(0,Math.ceil((t-(await read()).w.age)*.06)));
        const fly=async()=>{await until(time-130);await shot(name+i);await until(time+55);};
        if(key==='W')await hold(fly);
        if(key==='C')await fly();
        if(key==='M'){
          await until(time-400);
          if(a.pattern[i-1]==='W')await fly();else await hold(fly);
        }
        const state=await read();
        assert.equal(state.w.hits,i+1,JSON.stringify(state));
        if(!i&&['fourth','queen'].includes(name))await reload();
        if(!i&&name==='last'){
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),state);
          }
        }
        if(a.pattern[i+1]==='M'&&key==='W')await hold(()=>until(time+a.interval-400));
      }
      if(!miss)await frames(32);
      const end=await read(),hits=miss?0:a.pattern.length;
      assert(!end.w&&end.hp===3,JSON.stringify(end));
      if(m)assert.deepEqual([end.earned,end.gold,end.coins],[start.earned+hits,start.gold+hits,start.coins+hits]);
      else assert.deepEqual([end.damage,end.boss,end.gold],[start.damage+hits,start.boss-hits,start.gold]);
      console.log(name,end.m,end.earned,end.boss,end.damage,end.phase);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.125.0':'0.137.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothills:{cleared:true},tundra:{cleared:true},cavesUnlocked:true,
        ...(hard?{caves:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await play('opening',65);
      await play('fourth',hard?724:861);
      await play('last',hard?4020:4040);
      await approach();
      const arrival=await read(),health=hard?8:6;
      console.log('Nest',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,health,before?0:6,2]);
      if(before)continue;
      const bank=(await h.wallet(page)).souls;
      await play('queen');await play('return');
      await frames(90);await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Twin Wings 6 Gold · '+health+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).crystalsUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY CAVES/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await play('miss',65,true);await play('recover',hard?724:861);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-caves-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert.equal(JSON.parse(saved).world.player.wingGold,2);
        await tap('bosses-btn');
        for(const again of [false,true]){
          await page.locator('#boss-grid [data-chapter=caves]').tap();
          if(again)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.silkArena);
          if(!again){
            await play('dodge',null,true);
            assert.equal((await read()).phase,'coil');
            await h.untilBossPhase(page,'coil',300);await shoot();await h.untilBossPhase(page,'pinned');
          }
          await play('rematch');await play('finish');
          await frames(85);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        await tap('boss-back');await tap('campaign-btn');await page.locator('#caves-hard').check();
        await tap('campaign-caves');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
        await h.resume(page);await frames(0);assert.equal((await read()).earned,2);
      }
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear, replay and recovery passed');
    }finally{await ctx.close();}
  }
};

// Repeat the actual flight from its opening snapshot. Restore mid-flight
// after a scored gate to catch duplicate payments and shared player records.
async function timing(page){
  const trials=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,sound=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    const original=JSON.stringify(base.player.wings);
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const offset of [-115,0,115])
      for(const mode of ['all','idle','wide','late']){
        s.applyRewindSnapshot(base);
        const a=base.player.wings;
        const tick=()=>s.update(0,1000/hz);
        const hold=down=>down?s.ui.heldKeys.add('KeyA'):s.ui.heldKeys.delete('KeyA');
        const until=(ms,down)=>{
          hold(down);
          for(let i=0;s.player.wings&&s.player.wings.age<ms;i++){
            if(i>6*hz)throw Error('Stalled in flight');
            tick();
          }
        };
        for(const [i,key] of [...a.pattern].entries()){
          const at=1520+i*a.interval;
          if(mode==='idle'||mode==='wide')until(at+60,mode==='wide');
          else if(key==='M'){
            const wide=a.pattern[i-1]==='W';
            until(at-400+offset,wide);
            until(at+60,!wide);
          }else{
            if(mode==='late'&&!i)until(at-235,false);
            until(at+60,key==='W');
          }
          if(!i){
            const mid=s.worldSnapshot(),prior=JSON.stringify(mid.player.wings);
            until(at+180,false);
            s.applyRewindSnapshot(mid);
            if(JSON.stringify(s.player.wings)!==prior)throw Error('Changed Rewind frame');
          }
        }
        until(6000,false);
        const hits=mode==='idle'?0:mode==='wide'?[...a.pattern].filter(k=>k==='W').length:a.pattern.length-Number(mode==='late');
        const boss=base.guardian;
        if(s.player.wings||s.player.hp!==3||s.coinCount!==base.coinCount+(boss?0:hits)||
          s.goldCollected!==base.goldCollected+(boss?0:hits)||
          boss&&(c.guardian.hp!==boss.hp-hits||hits<a.pattern.length&&c.guardian.phase!=='coil'))
          throw Error(JSON.stringify({mode,hz,offset,hits,a,hp:c.guardian?.hp,coins:s.coinCount,base:base.coinCount,gold:s.goldCollected,old:base.goldCollected}));
        if(JSON.stringify(base.player.wings)!==original)throw Error('Shared flight');
        count++;
      }
    }finally{
      s.ui.heldKeys.delete('KeyA');s.applyRewindSnapshot(base);c.pendingFeedback.length=pending;
      s.drawScene=draw;c.save=save;GRIM_ACTION_AUDIO.play=sound;s.drawScene();
    }
    return count;
  });
  assert.equal(trials,48);
  console.log('Twin Wings timing and Rewind',trials);
}
