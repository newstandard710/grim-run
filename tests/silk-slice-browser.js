'use strict';
const assert=require('node:assert/strict');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-slice');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(60000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    async function shot(name){
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-slice-'+name+'.png'});
    }
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {on:!!c.silkSlice,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?.phase,web:p.slice,
        earned:p.sliceGold||0,damage:p.sliceDamage||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,
        cue:b?c.encounter.art.title?.text:s.ui.trailWarning};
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
    async function trigger(name,m){
      if(m){
        await approach(m-15);await h.advance(page,'meters',m-8);
        await shot(name+'-approach');
        const pass=()=>h.advance(page,'meters',m+8);
        if(hard){
          await page.keyboard.down('ArrowDown');await pass();await page.keyboard.up('ArrowDown');
        }else await h.holdControl(page,'slide',pass);
        await frames(2);await shot(name+'-end');
        if(!before)assert.match((await read()).cue,/Cut now/);
        await cut();
      }else{
        await h.untilBossPhase(page,'stalk',140);
        if(hard){
          await page.keyboard.down('ArrowDown');await frames(5);await cut();await page.keyboard.up('ArrowDown');
        }else{
          const touch=await ctx.newCDPSession(page);
          const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
          try{
            const down=await h.controlPoint(page,'slide');
            await send('touchStart',down);await frames(5);await shot(name+'-stalk');
            await send('touchStart',down,await h.controlPoint(page,'attack',2));
          }finally{await send('touchEnd');await touch.detach();}
        }
      }
      await frames(9);
      const start=await read();
      if(before){assert(!start.web);return;}
      assert(start.web,JSON.stringify(start));
      await shot(name);
      if(process.argv.includes('--timing')&&['first','second','last','boss'].includes(name))await timing(page,name);
    }
    async function swipe(name,y,z,cancel=false){
      const touch=await ctx.newCDPSession(page);
      const f=await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.slice.frame());
      const point=(x,y)=>({x:f.x+x*f.scale,y:f.y+y*f.scale,id:1});
      const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
      try{
        await send('touchStart',point(-97,y));
        await send('touchMove',point(0,(y+z)/2));await send('touchMove',point(97,z));
        await frames(2);await shot(name+'-aim');
        await send(cancel?'touchCancel':'touchEnd');
      }finally{await touch.detach();}
    }
    async function play(name,m,miss=false){
      await trigger(name,m);
      if(before)return;
      const start=await read(),a=start.web;
      if(name==='first'){
        await swipe('cancel',0,0,true);await frames(1);
        assert.equal((await read()).web.shots,1);
      }
      const n=a.shape==='straight'?2:a.shape==='slope'?3:4;
      for(let i=0;i<a.shots;i++){
        const side=miss?0:n===2?0:(i?1:-1)*a.sign;
        if(hard||name==='recover'){
          const wait=k=>frames(k===0?3:k<0?40:100);
          await wait(side);await cut();await frames(1);await shot(name+'-pin');
          if(!i&&(name==='second'||name==='boss'))await reload();
          await wait(-side);await cut();
        }else await swipe(name,46*side,-46*side);
        await frames(9);await shot(name+'-hit');
        const state=await read();
        assert.equal(state.web.shots,a.shots-1-i,JSON.stringify(state));
        if(!i&&name==='last'){
          await reload();
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),state);
          }
        }
        if(i+1<a.shots)await frames(12);
      }
      await frames(28);
      const end=await read(),hits=miss?0:n;
      assert(!end.web);assert.equal(end.hp,3,JSON.stringify(end));
      if(!m)assert.deepEqual([end.damage,end.boss,end.gold],[start.damage+hits,start.boss-hits,start.gold]);
      else assert.deepEqual([end.earned,end.gold,end.coins],[start.earned+hits,start.gold+hits,start.coins+hits]);
      console.log(name,end.m,end.earned,end.boss,end.damage,end.phase);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.116.0':'0.132.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothills:{cleared:true},tundra:{cleared:true},cavesUnlocked:true,
        ...(hard?{caves:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      assert.equal((await read()).on,!before);
      await play('first',65);
      await play('second',hard?267:157);
      await play('last',hard?4020:4040);
      await approach();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('brood-ambush'));
      const arrival=await read(),health=hard?8:6;
      console.log('Nest',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,health,before?0:9,2]);
      if(before)continue;
      const bank=(await h.wallet(page)).souls;
      await play('boss');await play('finish');
      await frames(90);await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Silk Slice 9 Gold · '+health+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).crystalsUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY CAVES/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await play('recover',65);await play('thorn',hard?267:157,true);
      if(hard){
        await trigger('save',4020);await cut();await frames(3);
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-caves-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert.equal(JSON.parse(saved).world.player.slice.left,0);
        await tap('bosses-btn');
        for(const again of [false,true]){
          await page.locator('#boss-grid [data-chapter=caves]').tap();
          if(again)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.silkArena);
          if(!again){
            await play('miss',null,true);assert.equal((await read()).phase,'coil');
            await h.untilBossPhase(page,'coil',300);await tap('crossbow-btn');await h.untilBossPhase(page,'pinned');
          }
          await play('rematch');await play('return');
          await frames(80);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        await tap('boss-back');await tap('campaign-btn');await page.locator('#caves-hard').check();
        await tap('campaign-caves');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
        await h.resume(page);await frames(0);
        assert.deepEqual((await read()).web,JSON.parse(saved).world.player.slice);
      }
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear, replay and recovery passed');
    }finally{await ctx.close();}
  }
};

// Exercise the live approach, including the encounter clock and snapshot
// restoration, at four refresh rates without waiting for a screen refresh.
async function timing(page,name){
  const report=await page.evaluate(name=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),start=base.player.slice;
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    const n=start.shape==='straight'?2:start.shape==='slope'?3:4;
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const delay of [0,120,260])
      for(const mode of ['pin','swipe','thorn','time']){
        const tick=()=>s.update(0,1000/hz),a=()=>s.player.slice;
        const wait=fn=>{
          for(let i=0;i<10*hz;i++){if(fn())return;tick();}
          throw Error('Timeout at '+name+' '+mode);
        };
        const press=()=>{s.attack();s.attackEnd();};
        s.applyRewindSnapshot(base);
        for(let i=0;i<Math.round(hz*delay/1000);i++)tick();
        const aim=(y,z)=>c.encounter.slice.slash({x:100,y},{x:-100,y:z});
        const first=s.worldSnapshot();
        aim(n===2?0:46,-46);tick();s.applyRewindSnapshot(first);
        if(a().cut.length||a().shots!==start.shots)throw Error('Shared Rewind state');
        if(mode!=='time')for(let i=0;i<start.shots;i++){
          const side=(i?1:-1)*start.sign;
          const pin=k=>{
            wait(()=>a().age>=a().ready+(k===0?100:k<0?630:1670));
            press();
          };
          if(mode==='pin'){pin(n===2?0:side);pin(n===2?0:-side);}
          else if(mode==='thorn')aim(n===2?44:0,n===2?44:0);
          else {const y=n===2?0:46*side;aim(-y,y);}
          if(i+1<start.shots)wait(()=>a().age>=a().ready);
        }
        wait(()=>!a());
        const hits=['time','thorn'].includes(mode)?0:n;
        if(s.player.hp!==3)throw Error('Lost heart');
        if(s.player.x!==base.player.x)throw Error('Drift while slicing');
        if(base.guardian){
          if(c.guardian.hp!==base.guardian.hp-hits||s.goldCollected!==base.goldCollected)
            throw Error('Wrong damage');
          if(!hits&&c.guardian.phase!=='coil')throw Error('Missing warning');
        }else if(s.coinCount!==base.coinCount+hits||s.goldCollected!==base.goldCollected+hits)
          throw Error('Wrong payout at '+name+' '+hz+' Hz '+mode);
        trials++;
      }
    }finally{
      s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;c.pendingFeedback.length=pending;
      GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return {name,trials};
  },name);
  console.log('Timing',report);assert.equal(report.trials,48);
}
