'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-ceiling');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage(),rematch=false;
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const press=key=>hard?page.keyboard.press(key==='jump'?'Space':'a'):tap(key+'-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian,g=b||p.gate;
      return {on:!!c.ceilingRun,hp:p.hp,m:s.distance,boss:b?.hp,phase:g?.phase,ms:g?.ms,run:p.ceiling,
        earned:p.ceilingGold||0,hits:p.ceilingHits||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');
    };
    const reload=async()=>{
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old,'Restore gravity, velocity, track and unclaimed hits');
    };
    async function gate(m){
      await h.touchApproach(page,m);
      const sweeps=await page.evaluate(()=>grimRun.scene.scenes[0].player.gate.sweeps);
      for(let i=0;i<sweeps;i++){
        const high=await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0],g=()=>s.player.gate;
          for(let j=0;j<200;j++){
            if(g().phase==='warning'&&g().ms>=1030)return g().high;
            s.update(0,1000/60);
          }
          throw Error('No gate sweep');
        });
        await h.holdControl(page,high?'slide':'jump',25);await frames(20);
      }
      await frames(11);
      assert.equal((await read()).phase,'seal');
    }
    async function play(name,path,miss=-1){
      const start=await read();
      await shot(name+'-offer');
      if(!rematch&&process.argv.includes('--timing')&&(name==='second'||name==='first-lock'))await timing(page);
      await press('attack');await frames(23);
      if(before){
        assert.equal((await read()).phase,'seal');
        await tap('crossbow-btn');await frames(15);return;
      }
      const entry=await read();
      assert.equal(entry.run?.path,path,JSON.stringify(entry));
      if(name==='first')await observe(page);
      for(let i=0;i<path.length;i++){
        const state=await read(),a=state.run;
        assert.equal(a.count,i);
        const up=path[i]==='U';
        if((up!==a.up)!==(i===miss))await press('jump');
        await frames(12);
        if(!rematch&&((name==='second'&&i===1)||(name==='first-lock'&&!i)))await reload();
        const left=1580+i*a.interval-(await read()).ms;
        await frames(Math.floor((left-140)*.06));
        const at=await read();
        assert.equal(at.run.height,Number(i===miss?!up:up));
        if(up&&i!==miss)assert(await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0],view=s.motionArt.body[0];
          return view.visible&&view.scaleY<0&&Math.abs(view.y-s.player.y)<14;
        }),'Inverted runner on the ceiling');
        if(name==='last'&&!i){
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),at);await shot('rotate'+size.width);
          }
        }
        await shot(name+'-rail'+i);
        await frames(13);
        const hit=await read();
        assert.deepEqual([hit.earned,hit.gold,hit.boss],[start.earned,start.gold,start.boss]);
        if(i===miss)break;
        assert.equal(hit.run.count,i+1);
      }
      if(name==='last-lock'&&!rematch)await reload();
      await frames(38);
      const end=await read(),n=miss<0?path.length:miss;
      assert.equal(end.hp,3);assert.equal(end.run,undefined);
      if(start.boss)assert.deepEqual([end.boss,end.hits,end.gold],[start.boss-1,start.hits+1,start.gold]);
      else assert.deepEqual([end.earned,end.coins,end.gold],[start.earned+n,start.coins+n,start.gold+n]);
      if(name==='first')assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='seal-break'&&a.peak>0)),!hard);
      console.log(name,JSON.stringify(end));
    }
    async function keeper(){
      await h.untilBossPhase(page,'approach',2400);
      await play('first-lock','UDU');
      // Shield Turn is still available in the free-movement court.
      await h.untilBossPhase(page,'brace',230);
      await tap('attack-btn');await frames(16);
      assert.equal((await read()).phase,'bind');
      await h.holdControl(page,'right','lever');await h.holdControl(page,'left',8);
      await h.untilBossPhase(page,'approach',2400);
      await play('last-lock','UUDU');
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.113.0':'0.153.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Supply only the unlocks. Enter the chapter through the player buttons.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        lava:{cleared:true},...(hard?{finalRealm:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();const skip=page.getByRole('button',{name:'SKIP',exact:true});
      await skip.waitFor();await shot('lesson');await skip.tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await gate(155);assert.equal((await read()).on,!before);await play('first','U');
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await gate(2390);await play('second','UD');
      await gate(6230);await play('last','UDDU');
      await h.touchApproach(page);
      const arrival=await read(),bank=(await h.wallet(page)).souls;
      console.log('Arrival',hard,JSON.stringify(arrival));
      assert.deepEqual([arrival.earned,arrival.boss,arrival.hp],[before?0:7,3,3]);
      if(before)continue;
      await keeper();
      const end=await read();
      assert.deepEqual([end.hits,end.hp,end.boss,end.gold],[2,3,0,arrival.gold]);
      await frames(95);await tap('forest-story-skip');await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),/Ceiling Run · 7 Gold · 2 seals/);
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('receipt');
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert.deepEqual([replay.m,replay.earned,replay.hits],[0,0,0]);
      await gate(155);await play('miss','U',0);await h.touchApproach(page,180);
      const after=await read();assert.deepEqual([after.hp,after.earned],[3,0]);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-finalRealm-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.distance>=180);
        rematch=true;await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=finalRealm]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.gatehouse);
          await keeper();await frames(95);
          await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
      }
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard clear, replay, recovery and both rematches':'Normal clear, replay and recovery');
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Use only snapshots from the playable route. Rewind across the final
// crossing, then let the same diamonds settle a second time.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),boss=!!c.guardian;
    const save=c.save,draw=s.drawScene,play=GRIM_ACTION_AUDIO.play,feedback=c.pendingFeedback.length;
    const levels=s.powerManager.levels,old={...levels},failures=[];
    let trials=0;
    try{
      c.save=()=>true;s.drawScene=()=>{};GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const cleave of [0,3])
      for(const lead of [445,740])for(const miss of [-1,0,1]){
        s.applyRewindSnapshot(base);
        levels.deathsDelay=slow;levels.soulCleave=cleave;
        const dt=1000/hz,tick=()=>s.update(0,dt),track=()=>s.player.ceiling;
        const wait=fn=>{for(let i=0;i<hz*6;i++){if(fn())return;tick();}throw Error('Timeout');};
        trials++;
        try{
          draw.call(s);s.attack();wait(track);
          if(slow)s.player.slowMs=1300;
          const n=track().path.length;
          for(let i=0;i<n;i++){
            wait(()=>track().age>=1580+i*track().interval-lead);
            const flip=track().up!==(track().path[i]==='U');
            if(flip!==(miss===i))s.jump();
            wait(()=>track().done!=null||track().count>i);
            if(miss===i)break;
            if(track().count!==i+1)throw Error('Missed diamond '+i);
          }
          const snap=s.worldSnapshot(),gain=miss<0?n:miss;
          for(let run=0;run<2;run++){
            if(run)s.applyRewindSnapshot(snap);
            wait(()=>!track());
            const p=s.player,gold=boss?0:gain;
            if(p.hp!==base.player.hp||Math.abs(p.y-s.terrain.anchorAt(p.x))>1||
               s.goldCollected!==base.goldCollected+gold||s.coinCount!==base.coinCount+gold||
               (boss&&c.guardian.hp!==base.guardian.hp-Number(miss<0))||
               (miss===0&&!c.encounter.target()))throw Error('Settlement');
          }
        }catch(e){failures.push({hz,slow,cleave,lead,miss,reason:e.message,track:track()});}
      }
    }finally{
      Object.assign(levels,old);s.applyRewindSnapshot(base);
      c.save=save;s.drawScene=draw;GRIM_ACTION_AUDIO.play=play;c.pendingFeedback.length=feedback;s.drawScene();
    }
    return {boss,trials,failed:failures.length,examples:failures.slice(0,3)};
  });
  console.log('Timing',JSON.stringify(result));assert.equal(result.failed,0);
}
