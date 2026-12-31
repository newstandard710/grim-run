'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-burrow');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const photo=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {enabled:!!c.ashBurrow,hp:p.hp,m:s.distance,phase:b?.phase??p.ashPhase,ms:b?.ms??p.ashMs,
        r:p.burrow,cue:s.ui.trailWarning,boss:b?.hp,damage:p.burrowDamage||0,earned:p.burrowGold||0,
        gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,height:p.y-s.terrain.anchorAt(p.x)};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#ashlands-hard').check();
      await tap('campaign-ashlands');
    };
    const reload=async()=>{
      await frames(1);const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old);
    };
    const hold=async n=>{
      if(hard){
        await page.keyboard.down('ArrowDown');await frames(n);await page.keyboard.up('ArrowDown');
      }else{
        const touch=await ctx.newCDPSession(page);
        try{
          await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[await h.controlPoint(page,'slide')]});
          await frames(n);
          await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        }finally{await touch.detach();}
      }
    };
    const road=async i=>{
      const m=await page.evaluate(i=>{
        const s=grimRun.scene.scenes[0];
        return (s.forestRoute.embers[i-1]-s.startX)/GRIM_CONFIG.pxPerMeter;
      },i);
      await h.touchApproach(page,m-.5);await h.untilRoadEmber(page,i,410);await frames(0);
      console.log('Vent',i,m);
    };
    const stoke=async()=>{await h.untilBossPhase(page,'stoke',125);await frames(0);};
    const dig=async(name,n,choice='air')=>{
      const start=await read();
      await photo(name+'-entry');
      if(!before)await readable(page,'trail-warning','Cut · Ash Burrow');
      if(!before&&process.argv.includes('--timing')&&['first','second','last','keeper'].includes(name))
        await timing(page,n);
      if(hard)await page.keyboard.press('a');else await tap('attack-btn');
      await frames(14);
      if(before){
        assert.equal((await read()).phase,'travel');
        await tap('crossbow-btn');await frames(22);assert.equal((await read()).phase,null);
        return;
      }
      const r=(await read()).r;
      assert(r&&r.ms<220);
      await readable(page,'trail-warning','Hold Slide to dive');
      if(choice==='miss'){
        await frames(205);
        assert.deepEqual([(await read()).phase,(await read()).boss],['stoke',start.boss]);
        return;
      }
      await hold(Math.ceil(([1100,1100,1380,1030,1280][r.index]-r.ms)*.06));
      const mid=await read();
      assert.equal(mid.height,88);assert(mid.r.hits>0);await photo(name+'-deep');
      if(name==='first'||name==='keeper')await reload();
      if(!r.index)await hold(23);
      else{
        if(choice==='air'){
          const at=[0,1810,2020,1650,1890][r.index];
          await frames(Math.ceil((at+80-mid.r.ms)*.06));
          assert.equal((await read()).r.refilled,true);
          await photo(name+'-air');
          if(name==='last'){
            await reload();
            await page.setViewportSize({width:viewport.height,height:viewport.width});
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,viewport.height);
            await frames(2);await photo('turned');
            await page.setViewportSize(viewport);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,viewport.width);
          }
          await hold(Math.ceil(([0,3110,3170,2870,2930][r.index]-(await read()).r.ms)*.06));
        }else await hold(85);
      }
      await photo(name+'-burst');
      await frames(31);
      const end=await read();
      assert.equal(end.r,undefined);assert.equal(end.height,0);assert.equal(end.hp,3);
      if(start.boss){
        assert.deepEqual([end.damage-start.damage,start.boss-end.boss,end.gold],[n,n,start.gold]);
      }else{
        assert.equal(end.earned-start.earned,n);
        assert(end.coins>=start.coins+n&&end.gold>=start.gold+n);
      }
      console.log(name,hard,end.phase,end.earned,end.gold,end.damage,end.boss);
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.111.0':'0.129.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        crystals:{cleared:true},ashlandsUnlocked:true,...(hard?{ashlands:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await photo('intro');
      await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      assert.equal((await read()).enabled,!before);
      const first=hard?5:3,second=hard?9:6;
      await road(first);await dig('first',2);
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await road(second);await dig('second',3);
      await road(hard?23:15);await dig('last',4);
      await h.touchApproach(page);
      const start=await read(),bank=(await h.wallet(page)).souls;
      console.log('Arrival',hard,JSON.stringify(start));
      assert.deepEqual([start.hp,start.boss,start.souls,start.earned],[3,hard?8:6,2,before?0:9]);
      if(before)continue;
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('cinder-hearth'));
      await stoke();await dig('keeper',start.boss/2);
      await stoke();await observe(page);await dig('return',start.boss/2);
      const end=await read();
      assert.deepEqual([end.boss,end.damage,end.souls],[0,start.boss,2]);
      assert.equal(await page.evaluate(()=>cueAudit.starts.some(v=>v.name==='coal-smash'&&v.peak>0)),!hard);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Ash Burrow · 9 Gold · '+end.damage+' Keeper damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await photo('clear');
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).lavaUnlocked));
      await page.getByRole('button',{name:/REPLAY ASHLANDS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await road(first);await dig('replay',2);
      await h.touchApproach(page);await tap('vendor-intro-skip');await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await road(second);await dig('stay',2,'deep');
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-ashlands-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert.equal(JSON.parse(saved).world.player.burrowGold,4);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=ashlands]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.hearthHunt);
          await stoke();
          if(strong){
            await dig('miss',0,'miss');await h.untilBossPhase(page,'carry',250);
            await tap('crossbow-btn');await h.untilBossPhase(page,'open');await stoke();
          }
          await dig('rematch',strong?4:3);await stoke();await dig('last-hit',strong?4:3);
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        console.log('Both rematches preserved the wallet and suspended run.');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await photo('error');throw e;}
    finally{await ctx.close();}
  }
};

// Branch at the first impact. A restored frame must carry the original depth,
// air and reward totals even after an uninterrupted dive ran out of breath.
async function timing(page,n){
  const trials=await page.evaluate(n=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),boss=!!c.guardian;
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    let runs=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const lag of [70,160,260]){
        s.applyRewindSnapshot(base);
        const dt=1000/hz,tick=()=>s.update(0,dt),r=()=>s.player.burrow;
        const until=fn=>{
          for(let i=0;i<hz*5;i++){if(fn())return;tick();}
          throw Error('Missed cue '+JSON.stringify([hz,lag,r(),s.ui.trailWarning]));
        };
        const wait=()=>{for(let t=0;t<lag;t+=dt)tick();};
        s.attack();s.attackEnd();
        if(lag===70){s.startSlide();until(r);}
        else{until(r);wait();s.startSlide();}
        until(()=>r()?.hits===1);
        const contact=s.worldSnapshot();
        for(const air of [false,true]){
          if(air){
            s.applyRewindSnapshot(contact);
            if(r().hits!==1||r().depth!==1||r().refilled)throw Error('Earlier depth changed');
            s.startSlide();
            if(n>2){
              until(()=>s.ui.trailWarning.startsWith('Release for air'));
              wait();s.endSlide();until(()=>r()?.refilled);wait();s.startSlide();
            }
          }
          until(()=>!r());s.endSlide();
          const gained=boss?base.guardian.hp-c.guardian.hp:(s.player.burrowGold||0)-(base.player.burrowGold||0);
          const expected=air||n===2?n:n-1;
          if(gained!==expected||s.player.hp!==3||boss&&s.goldCollected!==base.goldCollected)
            throw Error(JSON.stringify({hz,lag,n,air,gained,expected,hp:s.player.hp}));
          runs++;
        }
      }
    }finally{
      s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;GRIM_ACTION_AUDIO.play=play;
      c.pendingFeedback.length=pending;s.drawScene();
    }
    return runs;
  },n);
  assert.equal(trials,24);console.log('Timing and Rewind',trials);
}
