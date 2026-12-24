'use strict';
const assert=require('node:assert/strict');
const {readable,observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-haul');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const photo=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {enabled:!!c.chainHaul,hp:p.hp,x:p.x,slab:p.slab,held:p.holdSlide,phase:b?.phase,boss:b?.hp,
        damage:p.haulDamage||0,earned:p.haulGold||0,quick:p.slabGold||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount};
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
      assert.deepEqual(await read(),old,'Resume at the same link with the same load and payout');
    };
    const wait=stage=>page.evaluate(stage=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign;
      for(let i=0;i<370;i++){
        const r=p.slab,w=r?.haul;
        const cue=c.guardian?c.encounter.art.label.text:document.querySelector('#trail-warning').textContent;
        if(stage==='board'?r&&cue==='RELEASE SLIDE':
           stage==='brace'?cue==='HOLD SLIDE TO BRACE':
           stage==='finish'?w?.finish!=null:
           stage==='land'?!r:w?.next===stage)return;
        s.update(0,1000/60);
      }
      throw Error('Missed '+stage+' at '+s.distance+' '+JSON.stringify(p.slab));
    },stage);
    async function hold(fn){
      if(hard){
        await page.keyboard.down('ArrowDown');await fn();await page.keyboard.up('ArrowDown');
      }else await h.holdControl(page,'slide',fn);
    }
    async function hook(name){
      if(hard)await page.keyboard.down('ArrowDown');
      const touch=hard?null:await ctx.newCDPSession(page);
      const down=await h.controlPoint(page,'slide'),bow=await h.controlPoint(page,'crossbow',2);
      const send=touchPoints=>touch.send('Input.dispatchTouchEvent',{type:touchPoints.length?'touchStart':'touchEnd',touchPoints});
      try{
        if(!hard)await send([down]);
        await wait('board');await frames(4);
        if(!before)await readable(page,'trail-result','Shoot to haul · Cut for wheel');
        await photo(name+'-board');
        if(hard)await page.keyboard.press('f');else await send([down,bow]);
        await frames(3);
        if(hard)await page.keyboard.up('ArrowDown');else await send([]);
      }finally{await touch?.detach();}
      if(before)assert.equal((await read()).slab.release,'hit');
      else assert.ok((await read()).slab.haul);
    }
    async function play(name,n,mode='full'){
      const old=await read();
      if(!before&&process.argv.includes('--timing')&&['first','last','fist','return'].includes(name))await timing(page,n);
      await hook(name);
      if(!before){
        assert.equal((await read()).slab.haul.capacity,n);
        for(let i=1;i<n;i++){
          await wait('brace');await frames(9);
          await photo(name+'-pull'+i);
          if(i===1){
            if(name==='first'||name==='fist')await reload();
            if(name==='second'){
              const snapshot=await read();
              for(const size of [{width:viewport.height,height:viewport.width},viewport]){
                await page.setViewportSize(size);
                await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
                await frames(0);assert.deepEqual(await read(),snapshot,'Rotation moved the load');
              }
            }
            if(mode==='cut'){
              await readable(page,'trail-result',old.boss?'Cut for 1 damage':'Cut for 1 Gold');
              if(hard)await page.keyboard.press('a');else await tap('attack-btn');
              await frames(5);assert.ok((await read()).slab.haul.finish!=null);break;
            }
            if(mode==='miss'){
              await wait(i);assert.equal((await read()).slab.haul.blocked,false);
              await readable(page,'trail-warning','SLIPPED · REELING');continue;
            }
          }
          if(old.boss===1)await readable(page,'trail-result','Cut for 1 damage');
          await hold(async()=>{await frames(6);await photo(name+'-block'+i);await wait(i);await frames(5);});
          assert.equal((await read()).slab.haul.blocked,true);
        }
        await wait('finish');await photo(name+'-rush');
        if(name==='last'||name==='return')await reload();
      }
      await wait('land');await frames(3);await photo(name+'-hit');
      const end=await read(),amount=before||mode==='cut'?1:n;
      assert.equal(end.hp,3);
      if(mode==='miss')assert(end.earned>old.earned&&end.earned<old.earned+n);
      else if(old.boss){
        const damage=Math.min(amount,old.boss);
        assert.deepEqual([end.boss,end.damage,end.gold],[old.boss-damage,before?0:old.damage+damage,old.gold]);
      }else assert.deepEqual([end.earned-old.earned,end.quick-old.quick,end.gold-old.gold,end.coins-old.coins],
        [before?0:amount,before?1:0,amount,amount]);
      console.log(name,hard,JSON.stringify(end));
    }
    const fist=async(name,mode)=>{await h.basaltPosition(page,'gap');await play(name,4,mode);};
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.105.0':'0.107.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        ashlands:{cleared:true},lavaUnlocked:true,...(hard?{lava:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).waitFor();
      await photo('intro');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,53);
      assert.equal((await read()).enabled,!before);
      await play('first',2);
      await h.touchApproach(page,hard?169:159);await observe(page);await play('second',3);
      if(!before)assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='slab-smash'&&a.peak>0)),!hard);
      const last=hard?4115:4242;
      await h.touchApproach(page,last);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,last);await play('last',4);await h.touchApproach(page);
      const start=await read(),bank=(await h.wallet(page)).souls;
      console.log('Arrival',hard,JSON.stringify(start));
      assert.deepEqual([start.hp,start.boss,start.souls,start.earned],[3,hard?7:5,2,before?0:9]);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('basalt-causeway'));
      await fist('fist');
      if(before)continue;
      await fist('return');
      const end=await read();
      assert.deepEqual([end.boss,end.phase,end.damage],[0,'fall',start.boss]);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Chain Haul · 9 Gold · '+end.damage+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await photo('clear');
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).finalRealmUnlocked));
      await page.getByRole('button',{name:/REPLAY LAVA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,53);await play('early',2,'cut');
      await h.touchApproach(page,hard?169:159);await play('recover',3,'miss');
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-lava-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.player.haulGold>1);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=lava]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.causeway);
          await fist('rematch',strong?'full':'cut');await fist('rematch-two');
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        console.log('Both rematches preserved the wallet and suspended Hard run.');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await photo('error');throw e;}
    finally{await ctx.close();}
  }
};

// The entry point above uses touch/keyboard. Explore timing through the
// game's own handlers, restoring a live snapshot before and after impact.
async function timing(page,n){
  const report=await page.evaluate(n=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,save=c.save,draw=s.drawScene,play=GRIM_ACTION_AUDIO.play;
    const base=s.worldSnapshot(),souls=s.soulCount,boss=base.guardian,pending=c.pendingFeedback.length,levels=s.powerManager.levels;
    const old={...levels},failures=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])
      for(const shoot of [65,320,610])for(const delay of [0,125,240]){
        s.applyRewindSnapshot(base);levels.deathsDelay=slow;levels.rapidFire=slow?3:0;
        const dt=1000/hz,tick=()=>s.update(0,dt),ride=()=>s.player.slab;
        const wait=fn=>{for(let i=0;i<hz*8;i++){if(fn())return;tick();}throw Error('No cue');};
        const steps=ms=>{for(let i=0;i<Math.round(ms/dt);i++)tick();};
        trials++;
        try{
          s.startSlide();wait(()=>ride());steps(shoot);
          if(!s.fireCrossbow()||s.fireCrossbow()||!ride().haul)throw Error('Cast');
          s.endSlide();
          for(let i=1;i<n;i++){
            wait(()=>c.encounter.ride.cue()==='HOLD SLIDE TO BRACE');
            steps(delay);s.startSlide();
            wait(()=>ride().haul.next===i);
            if(!ride().haul.blocked)throw Error('Pull '+i);
            steps(90);s.endSlide();
          }
          wait(()=>ride().haul.finish!=null);
          const snap=s.worldSnapshot();
          for(let run=0;run<2;run++){
            if(run)s.applyRewindSnapshot(snap);
            wait(()=>!ride());steps(100);
            const damage=boss&&Math.min(boss.hp,n);
            if(s.player.hp!==3||s.soulCount!==souls||
              (boss?c.guardian.hp!==boss.hp-damage||s.player.haulDamage!==(base.player.haulDamage||0)+damage:
                s.player.haulGold!==(base.player.haulGold||0)+n||s.goldCollected!==base.goldCollected+n||s.coinCount!==base.coinCount+n))
              throw Error('Payout');
          }
        }catch(e){failures.push({hz,slow,shoot,delay,reason:e.message,ride:ride()});}
      }
    }finally{
      Object.assign(levels,old);s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;
      c.pendingFeedback.length=pending;GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return {n,boss:boss?.hp,trials,failed:failures.length,examples:failures.slice(0,2)};
  },n);
  console.log('Timing',JSON.stringify(report));
  assert.equal(report.failed,0);
}
