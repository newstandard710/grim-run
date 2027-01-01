'use strict';
const assert=require('node:assert/strict');
const {readable,observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-stack');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(60000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {enabled:!!c.basaltStack,hp:p.hp,m:s.distance,slab:p.slab,armed:p.stackEdge,phase:b?.phase,boss:b?.hp,
        damage:p.stackDamage||0,earned:p.stackGold||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount};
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
      assert.deepEqual(await read(),old,'Same width, layers, travel and payout after resume');
    };
    const wait=stage=>page.evaluate(stage=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign;
      for(let i=0;i<330;i++){
        const r=p.slab,t=r?.stack;
        const cue=c.guardian?c.encounter.art.label.text:document.querySelector('#trail-warning').textContent;
        if(stage==='board'?r:stage==='land'?!r:stage==='launch'?t?.launch!=null:
           stage==='trim'?cue==='CUT · TRIM':/^CUT · (GOLD|RESTORE WIDTH)$/.test(cue))return;
        s.update(0,1000/60);
      }
      throw Error('Missed '+stage+' at '+s.distance+' '+JSON.stringify(p.slab));
    },stage);
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    async function enter(name,onboard){
      const touch=hard?null:await ctx.newCDPSession(page);
      const down=await h.controlPoint(page,'slide'),blade=await h.controlPoint(page,'attack',2);
      const send=touchPoints=>touch.send('Input.dispatchTouchEvent',{type:touchPoints.length?'touchStart':'touchEnd',touchPoints});
      try{
        if(hard)await page.keyboard.down('ArrowDown');else await send([down]);
        if(onboard)await wait('board');
        await frames(3);await shot(name+'-approach');
        if(!before)await readable(page,'trail-result',onboard?'Or Cut to stack':'Cut now to stack');
        if(hard)await cut();else await send([down,blade]);
        await frames(2);
        if(!onboard)await wait('board');
        if(hard)await page.keyboard.up('ArrowDown');else await send([]);
      }finally{await touch?.detach();}
      await frames(2);
    }
    async function stack(name,n,mode='full'){
      const old=await read();
      if(!before&&process.argv.includes('--timing')&&['first','last','fist'].includes(name))await timing(page,n);
      await enter(name,name==='second');
      if(!before){
        assert.equal((await read()).slab.stack.limit,n);
        for(let i=0;i<n;i++){
          if(mode==='miss'||mode==='partial'&&i===1)break;
          const trim=!i&&name!=='first';
          await wait(trim?'trim':'center');await frames(trim?10:5);
          await shot(name+'-'+i);
          await cut();await frames(6);
          const t=(await read()).slab.stack;
          assert.equal(t.layers.length,i+1);
          if(trim)assert(t.layers[i].width<80);
          else assert.equal(t.layers[i].width,80);
          if(!i&&name==='second'){
            await reload();
            for(const size of [{width:viewport.height,height:viewport.width},viewport]){
              await page.setViewportSize(size);await frames(0);
              assert.deepEqual((await read()).slab.stack,t);
            }
          }
        }
        await wait('launch');await shot(name+'-launch');
        if(name==='fist')await reload();
      }
      await wait('land');await frames(3);await shot(name+'-hit');
      const end=await read(),amount=before||mode==='miss'?0:mode==='partial'?1:n;
      assert.equal(end.hp,3);
      if(old.boss){
        const damage=Math.min(amount,old.boss);
        assert.deepEqual([end.boss,end.damage,end.gold],[old.boss-damage,old.damage+damage,old.gold]);
      }else assert.deepEqual([end.earned-old.earned,end.gold-old.gold,end.coins-old.coins],[amount,amount,amount]);
      console.log(name,hard,JSON.stringify(end));
    }
    const fist=async(name,n)=>{await h.basaltPosition(page,'gap');await stack(name,n);};
    const marks=hard?[1169,2187,3101]:[1168,2109,3149];
    const approach=async()=>{
      await h.touchApproach(page,marks[0]-8);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,marks[0]-8);
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.112.0':'0.140.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        ashlands:{cleared:true},lavaUnlocked:true,...(hard?{lava:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).waitFor();
      await shot('intro');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await approach();await observe(page);
      assert.equal((await read()).enabled,!before);
      await stack('first',2);
      if(!before)assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='slab-smash'&&a.peak>0)),!hard);
      await h.touchApproach(page,marks[1]-8);await stack('second',3);
      await h.touchApproach(page,marks[2]-8);await stack('last',4);await h.touchApproach(page);
      const start=await read(),bank=(await h.wallet(page)).souls;
      console.log('Arrival',hard,JSON.stringify(start));
      assert.deepEqual([start.hp,start.boss,start.souls,start.earned],[3,hard?7:5,2,before?0:9]);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('basalt-causeway'));
      await fist('fist',hard?4:3);
      if(before)continue;
      await fist('return',hard?4:3);
      const end=await read();
      assert.deepEqual([end.boss,end.phase,end.damage],[0,'fall',start.boss]);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Basalt Stack · 9 Gold · '+end.damage+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('clear');
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).finalRealmUnlocked));
      await page.getByRole('button',{name:/REPLAY LAVA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await approach();await stack('miss',2,'miss');
      await h.touchApproach(page,marks[1]-8);await stack('partial',3,'partial');
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-lava-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert.equal(JSON.parse(saved).world.player.stackGold,1);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=lava]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.causeway);
          await fist('rematch',strong?4:3);await fist('rematch-two',strong?4:3);
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        console.log('Both rematches preserved the wallet and suspended Hard run.');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Repeat from actual approach frames. Only the clock and power rank change.
// Score both the live landing and a Rewind replay of its final flight.
async function timing(page,n){
  const report=await page.evaluate(n=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,save=c.save,draw=s.drawScene,play=GRIM_ACTION_AUDIO.play;
    const base=s.worldSnapshot(),souls=s.soulCount,boss=base.guardian,pending=c.pendingFeedback.length,levels=s.powerManager.levels;
    const old={...levels},failures=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])
      for(const late of [false,true])for(const delay of [0,80,150]){
        s.applyRewindSnapshot(base);levels.deathsDelay=slow;
        const dt=1000/hz,tick=()=>s.update(0,dt),ride=()=>s.player.slab;
        const wait=fn=>{for(let i=0;i<hz*8;i++){if(fn())return;tick();}throw Error('No cue');};
        const steps=ms=>{for(let i=0;i<Math.floor(ms/dt);i++)tick();};
        trials++;
        try{
          s.startSlide();
          if(late&&!boss){wait(()=>ride());steps(580);}
          else if(late)steps(120);
          s.attack();s.endSlide();
          wait(()=>ride()?.stack);
          for(let i=0;i<n;i++){
            wait(()=>c.encounter.ride.cue()==='CUT · GOLD');
            steps(delay);s.attack();
            if(ride().stack.layers[i]?.width!==80)throw Error('Join '+i);
          }
          const snap=s.worldSnapshot();
          for(let run=0;run<2;run++){
            if(run)s.applyRewindSnapshot(snap);
            wait(()=>!ride());steps(100);
            const damage=boss&&Math.min(boss.hp,n);
            if(s.player.hp!==3||s.soulCount!==souls||
              (boss?c.guardian.hp!==boss.hp-damage||s.player.stackDamage!==(base.player.stackDamage||0)+damage:
                s.player.stackGold!==(base.player.stackGold||0)+n||s.goldCollected!==base.goldCollected+n||s.coinCount!==base.coinCount+n))
              throw Error('Payout');
          }
        }catch(e){failures.push({hz,slow,late,delay,reason:e.message,ride:ride()});}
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
