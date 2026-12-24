'use strict';
const assert=require('node:assert/strict');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-flip');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shoot=()=>hard?page.keyboard.press('f'):tap('crossbow-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {enabled:!!c.frostFlip,hp:p.hp,last:s.lastDamage,m:s.distance,boss:b?.hp,phase:b?.phase,flip:p.flip,
        earned:p.flipGold||0,damage:p.flipDamage||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,
        landed:p.grounded,twins:p.twins,finishes:p.twinFinishes,cue:s.ui.trailWarning,option:s.ui.trailResult};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#tundra-hard').check();
      await tap('campaign-tundra');
    }
    async function reload(){
      const old=await read();await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);assert.deepEqual(await read(),old);
    }
    const until=(event,n=0)=>page.evaluate(({event,n})=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<330&&s.state==='playing';i++){
          const p=s.player,a=p.twins;
          if(event==='turn'&&p.flip?.turn>=n)return;
          if(event==='land'&&!p.flip&&p.grounded)return;
          if(event==='choose'&&a?.phase==='choose'&&p.grounded&&a.ms>=n)return;
          if(event==='slide'&&a?.phase==='dive'&&a.ms>=510)return;
          if(event==='return'&&a?.phase==='return')return;
          s.update(0,1000/60);
        }
        throw Error('Missing '+event+' at '+s.distance+' / '+s.ui.trailWarning);
      }finally{s.drawScene=draw;s.drawScene();}
    },{event,n});
    async function rebound(m){
      if(m===3101){
        await h.touchApproach(page,3096);
        await h.holdControl(page,'slide',32);
      }else await h.touchApproach(page,m-2);
      await until('choose',400);
      await shoot();await until('slide');
      await h.holdControl(page,'slide',()=>until('return'));
      await frames(6);
    }
    async function stunt(n,name,miss=false){
      const start=await read();
      if(name==='first'||name==='crown')await shot(name+'-entry');
      if(before){await shoot();await frames(21);return;}
      if(!start.boss)assert.match(start.option,/hold Cut/);
      if(process.argv.includes('--timing')&&['first','triple','crown'].includes(name))await timing(page,n);
      const spin=async()=>{
        await until('turn',.46);
        const up=await read();
        assert.equal(up.landed,false);
        assert.equal(up.flip.max,n);
        const pose=await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0];
          return {ring:s.campaign.encounter.flipInk.visible,rotates:Math.abs(s.motionArt.body[0].rotation)>2,
            reduced:s.reducedMotion};
        });
        assert(pose.ring);assert.equal(pose.rotates,!pose.reduced);
        await shot(name+'-air');
        if(miss)return;
        await until('turn',n-.04);
        assert.match((await read()).cue,/Release Cut/);
        await shot(name+'-gold');
      };
      if(hard){await page.keyboard.down('a');await spin();await page.keyboard.up('a');}
      else await h.holdControl(page,'attack',spin);
      await frames(3);
      const mid=await read();
      assert.equal(mid.flip.lock,miss?undefined:n);
      assert.equal(mid.gold,start.gold);
      if(name==='first'||name==='crown')await reload();
      if(name==='double')for(const size of [{width:viewport.height,height:viewport.width},viewport]){
        await page.setViewportSize(size);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
        await frames(0);assert.deepEqual(await read(),mid);
      }
      await until('land');await frames(3);
      const result=await read();
      assert.equal(result.hp,3);assert.equal(result.landed,true);
      if(start.boss){
        const bonus=miss?0:Math.min(n,start.boss-1);
        assert.deepEqual([result.damage,result.boss,result.gold],[start.damage+bonus,start.boss-1-bonus,start.gold]);
      }else{
        const gain=miss?0:mid.flip.base+n;
        assert.deepEqual([result.earned,result.gold,result.coins],[start.earned+(miss?0:n),start.gold+gain,start.coins+gain]);
      }
      await shot(name+'-land');
      console.log(name,hard,result.m.toFixed(2),result.hp,result.gold,result.earned,result.boss,result.damage);
    }
    async function volley(name,miss=false){
      const b=await h.untilBossPhase(page,'gather',525);
      await shoot();await h.untilBossPhase(page,'return',115);
      if(b.hp===1){await h.untilBossPhase(page,'fall');return;}
      const strong=await page.evaluate(()=>grimRun.scene.scenes[0].campaign.hard);
      await stunt(b.fractured||strong?3:2,name,miss);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.108.0':'0.110.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothills:{cleared:true},tundraUnlocked:true,
        ...(hard?{tundra:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      const first=hard?126:108;
      await rebound(first);
      assert.equal((await read()).enabled,!before);
      await stunt(1,'first');
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await rebound(1756);await stunt(2,'double');
      await rebound(3101);await stunt(3,'triple');
      await h.touchApproach(page);
      const arrival=await read(),hp=hard?9:7;
      console.log('Crown',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls,arrival.finishes],[3,hp,before?0:6,2,10]);
      if(before)continue;
      const bank=(await h.wallet(page)).souls;
      await volley('crown');await volley('second');await volley('last');
      await frames(90);await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Frost Flip \\+6 bonus Gold, '+(hp-3)+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).cavesUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY TUNDRA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await rebound(first);await stunt(1,'miss',true);
      assert.equal((await read()).earned,0);
      // The second Campaign win earns Battle. Try both options there.
      if(!hard){assert.deepEqual(errors,[]);continue;}
      await tap('pause-btn');await tap('campaign-save-menu');
      const slot=()=>page.evaluate(hard=>localStorage.getItem('grim-run-tundra'+(hard?'-hard':'')+'-attempt-v1'),hard);
      const saved=await slot(),balance=(await h.wallet(page)).souls;
      assert(JSON.parse(saved).frostFlip);
      await tap('bosses-btn');
      for(const strong of [false,true]){
        await page.locator('#boss-grid [data-chapter=tundra]').tap();
        if(strong)await page.locator('#boss-hard').check();
        await tap('boss-battle');
        await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.wispDuel);
        await volley('missed-counter',true);
        for(let i=0;i<4&&(await read()).boss;i++)await volley('rematch');
        await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
        assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
        await tap('boss-back');
      }
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear, reload, replay, miss and rematch passed');
    }catch(e){console.error('Last frame',await read(),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Exercise both edges of the release window, leaving a real takeoff frame
// untouched. Restore mid-flight, then require the same single landing payout.
async function timing(page,n){
  const trials=await page.evaluate(n=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play;
    const pending=c.pendingFeedback.length,levels=s.powerManager.levels,old=levels.deathsDelay;
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const last of [false,true])
      for(const mode of ['early','late','miss','fix','over']){
        s.applyRewindSnapshot(base);levels.deathsDelay=slow;s.player.slowMs=slow?1600:0;
        const tick=()=>s.update(0,1000/hz),a=()=>s.player.flip;
        const until=fn=>{for(let i=0;i<hz*6;i++){if(fn())return;tick();}throw Error('Missed event '+mode);};
        const turns=last?n:1;
        if(last)for(let i=0;i<Math.round(hz*.08);i++)tick();
        s.ui.heldKeys.add('KeyA');s.attack();
        if(a()?.max!==n)throw Error('Expected takeoff at '+s.distance);
        until(()=>a().turn>=.35);
        if(mode==='fix'||mode==='miss'){
          s.ui.heldKeys.delete('KeyA');s.attackEnd();tick();tick();
          if(a().lock)throw Error('Sideways lock');
          if(mode==='fix'){s.ui.heldKeys.add('KeyA');s.attack();}
        }
        if(mode!=='over'&&mode!=='miss'){
          until(()=>a().turn>=turns+(mode==='early'?-.18:mode==='late'?.12:0));
          s.ui.heldKeys.delete('KeyA');s.attackEnd();
          if(a().lock!==turns)throw Error(JSON.stringify({hz,mode,turns,slow,a:a()}));
        }
        const snap=s.worldSnapshot(),boss=base.guardian;
        const bonus=mode==='miss'||mode==='over'?0:turns;
        const gain=boss||!bonus?0:bonus+a().base;
        for(let i=0;i<2;i++){
          if(i)s.applyRewindSnapshot(snap);
          if(s.fireCrossbow())throw Error('Second shot during flip');
          until(()=>!a());tick();
          if(s.goldCollected!==base.goldCollected+gain||s.coinCount!==base.coinCount+gain||
            !s.player.grounded||s.player.hp!==3||(boss&&c.guardian.hp!==boss.hp-1-bonus))
            throw Error(JSON.stringify({n,hz,mode,turns,slow,i,gain,hp:s.player.hp,at:s.distance}));
          count++;
        }
        s.ui.heldKeys.delete('KeyA');
      }
    }finally{
      s.ui.heldKeys.delete('KeyA');
      if(old===undefined)delete levels.deathsDelay;else levels.deathsDelay=old;
      s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;c.pendingFeedback.length=pending;
      GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return count;
  },n);
  assert.equal(trials,160);console.log('Landing and Rewind checks',n,trials);
}
