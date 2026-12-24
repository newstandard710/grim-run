'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-wheel');
  h.url.searchParams.set('playtest','lava');
  h.url.searchParams.set('session','forge-wheel');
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
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {on:!!c.forgeWheel,hp:p.hp,x:p.x,ride:p.slab,held:p.holdSlide,boss:b?.hp,phase:b?.phase,
        damage:p.forgeDamage||0,earned:p.forgeGold||0,quick:p.slabGold||0,coins:s.coinCount,gold:s.goldCollected,souls:s.soulCount};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#lava-hard').check();
      await tap('campaign-lava');
    };
    const reload=async()=>{
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old,'Same slab, blade, incoming stone and payout');
    };
    // Advance to the actual rendered instruction before lifting the thumb.
    const wait=stage=>page.evaluate(stage=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign;
      for(let i=0;i<150;i++){
        const r=p.slab,w=r?.wheel;
        const cue=c.guardian?c.encounter.art.label.text:document.getElementById('trail-warning').textContent;
        if(stage==='board'?r&&cue==='RELEASE SLIDE':
           stage==='gold'?cue==='RELEASE ON GOLD':
           stage==='bank'?!r:w?.index===stage)return;
        s.update(0,1000/60);
      }
      throw Error('Missed '+stage+' at '+s.distance+' '+JSON.stringify(p.slab));
    },stage);
    async function turn(first,name,miss){
      const touch=hard?null:await ctx.newCDPSession(page);
      const down=await h.controlPoint(page,'slide'),cut=await h.controlPoint(page,'attack',2);
      const send=points=>touch.send('Input.dispatchTouchEvent',{type:points.length?'touchStart':'touchEnd',touchPoints:points});
      try{
        if(hard)await page.keyboard.down('ArrowDown');else await send([down]);
        if(first){
          await wait('board');
          await frames(5);await shot(name+'-board');
          if(!before)await readable(page,'trail-result','Shoot to haul · Cut for wheel');
          if(hard)await page.keyboard.press('a');else await send([down,cut]);
          await frames(4);
        }
        if(!before&&!miss){
          await wait('gold');await frames(8);
          await shot(name+'-gold');
        }
        if(hard)await page.keyboard.up('ArrowDown');else await send([]);
      }finally{await touch?.detach();}
      await frames(1);
      if(!before)assert.equal((await read()).ride.wheel.locked,!miss,name);
    }
    async function ride(name,n,skip=[]){
      const old=await read();
      for(let i=0;i<n;i++){
        if(!i||!skip.includes(i))await turn(i===0,name+i,skip.includes(i));
        if(before)break;
        if(i===0&&name==='first'){
          await shot('locked');await reload();
          await observe(page);
        }
        await wait(i+1);
        if(i===0&&name==='fist')await reload();
        if(i===0&&name==='second'){
          const old=await read();
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);
            await page.waitForFunction(width=>grimRun.scene.scenes[0].width===width,size.width);
            await frames(0);assert.deepEqual(await read(),old,'Rotation preserved the catch');
          }
        }
        if(i===n-1&&name==='last')await reload();
      }
      await wait('bank');await frames(3);await shot(name+'-impact');
      const end=await read(),amount=before?1:n-skip.length;
      assert.equal(end.hp,3);
      if(old.boss){
        const loss=Math.min(amount,old.boss);
        assert.deepEqual([end.boss,end.damage,end.gold],[old.boss-loss,before?0:old.damage+loss,old.gold]);
      }else{
        assert.deepEqual([end.earned-old.earned,end.quick-old.quick,end.coins-old.coins,end.gold-old.gold],
          [before?0:amount,before?1:0,amount,amount]);
      }
      console.log(name,JSON.stringify(end));
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.98.0':'0.109.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({lava:{cleared:true,bonus:3,bonusTotal:3}})));
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).waitFor();
      await shot('intro');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,53);
      assert.equal((await read()).on,!before);
      if(!before&&process.argv.includes('--timing'))await timing(page,false);
      await ride('first',2);
      if(!before)assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='slab-smash'&&a.peak>0)),!hard);
      await h.touchApproach(page,hard?169:159);await ride('second',3);
      const last=hard?4115:4242;
      await h.touchApproach(page,last);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,last);await ride('last',3);await h.touchApproach(page);
      const arrival=await read(),bank=(await h.wallet(page)).souls;
      console.log('Arrival',hard,JSON.stringify(arrival));
      assert.deepEqual([arrival.hp,arrival.souls,arrival.boss,arrival.earned],[3,2,hard?7:5,before?0:8]);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('basalt-causeway'));
      await h.basaltPosition(page,'gap');
      if(!before&&process.argv.includes('--timing'))await timing(page,true);
      await ride('fist',3);
      if(before)continue;
      if(hard){
        await h.basaltPosition(page,'hand');await h.holdControl(page,'jump',32);
        await h.basaltPosition(page,'aboard');await tap('attack-btn');
        assert.equal((await h.untilBossPhase(page,'struck')).hitPart,'elbow');
      }
      await h.basaltPosition(page,'gap');await ride('reverse',3);
      const end=await read();
      assert.deepEqual([end.boss,end.phase,end.damage],[0,'fall',hard?6:5]);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.getByText(hard?'LAVA HARD CLEARED':'LAVA CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Forge Wheel · 8 Gold · '+end.damage+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('clear');
      await page.getByRole('button',{name:/REPLAY LAVA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.deepEqual([(await read()).earned,(await read()).damage],[0,0]);
      await h.touchApproach(page,53);await ride('miss',2,[0,1]);
      await h.touchApproach(page,hard?169:159);await ride('recover',3,[1]);
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','cleared, replayed, recovered after a miss');
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Exercise the regular input handlers and replay the final flight from a
// Rewind frame. Restoring after impact must also roll back its award.
async function timing(page,boss){
  const report=await page.evaluate(boss=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,save=c.save,draw=s.drawScene;
    const base=s.worldSnapshot(),souls=s.soulCount,play=GRIM_ACTION_AUDIO.play,levels=s.powerManager.levels;
    const old={...levels},pending=c.pendingFeedback.length,failures=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])
      for(const cut of [70,285,565])for(const delay of [0,110,210]){
        s.applyRewindSnapshot(base);
        levels.deathsDelay=slow;levels.soulCleave=slow?3:0;
        const dt=1000/hz,tick=()=>s.update(0,dt),ride=()=>s.player.slab;
        const wait=fn=>{for(let i=0;i<hz*6;i++){if(fn())return;tick();}throw Error('No cue');};
        const steps=ms=>{for(let i=0;i<Math.round(ms/dt);i++)tick();};
        trials++;
        try{
          s.startSlide();wait(()=>ride());steps(cut);s.attack();
          const n=boss?3:2;
          for(let i=0;i<n;i++){
            if(i)s.startSlide();
            wait(()=>c.encounter.ride.cue()==='RELEASE ON GOLD');steps(delay);
            s.endSlide();
            if(!ride().wheel.locked)throw Error('Failed lock '+i);
            wait(()=>ride().wheel.index>i);
          }
          const snap=s.worldSnapshot();
          for(let run=0;run<2;run++){
            if(run)s.applyRewindSnapshot(snap);
            wait(()=>!ride());steps(100);
            if(s.player.hp!==3||s.soulCount!==souls||
              (boss?c.guardian.hp!==base.guardian.hp-n||s.player.forgeDamage!==n:
                s.player.forgeGold!==n||s.goldCollected!==base.goldCollected+n||s.coinCount!==base.coinCount+n))
              throw Error('Wrong settlement');
          }
        }catch(e){failures.push({hz,slow,cut,delay,reason:e.message,ride:ride()});}
      }
    }finally{
      Object.assign(levels,old);s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;
      c.pendingFeedback.length=pending;GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return {boss,trials,failed:failures.length,examples:failures.slice(0,2)};
  },boss);
  console.log('Timing',JSON.stringify(report));
  assert.equal(report.failed,0);
}
