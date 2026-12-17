'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','ashlands');
  h.url.searchParams.set('session','backdraft');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL),
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {version:GRIM_CONFIG.version,hp:p.hp,m:s.distance,draft:c.backdraft,phase:b?.phase??p.ashPhase,
        ms:b?.ms??p.ashMs,boss:b?.hp,vent:p.ashVent,earned:p.ashGold||0,damage:p.ashDamage||0,
        lock:s.bullets.at(-1)?.campaignTarget,coins:s.coinCount,gold:s.goldCollected,
        height:Math.round(s.terrain.anchorAt(p.x)-p.y),speed:Math.round(p.velocityY)};
    });
    const cue=()=>page.evaluate(()=>{
      const c=grimRun.scene.scenes[0].campaign;
      return (c.guardian?c.encounter.art.caption:c.encounter.label).text;
    });
    const audio=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('draft-')).map(a=>a.name));
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#ashlands-hard').check();
      await tap('campaign-ashlands');
    };
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await observe(page);
      assert.deepEqual(await read(),before);
    };
    const boss=(phase,ms)=>h.untilBossPhase(page,phase,ms);
    const jumpShot=async name=>{
      await h.holdControl(page,'jump',18);
      await shot(name+'-fire');
      assert.equal(await cue(),'SHOOT ↓');
      await tap('crossbow-btn');await frames(1);
      assert.match((await read()).lock,/^(draft|furnace)-/);
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas'),
        process.env.GRIM_RENDERER||'canvas');
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='ashlands'||GRIM_META.testSave)throw Error('Expected isolated save');
        localStorage.setItem('grim-run-ashlands-attempt-v1','untouched');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({ashlands:{cleared:true,bonus:3,bonusTotal:3}}));
      },hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,54);
      if(process.argv.includes('--timing'))await timing(page);
      await observe(page);
      for(const n of [1,2]){
        if(n===2)await h.touchApproach(page,hard?236:164);
        await h.untilRoadEmber(page,n===2&&hard?3:n,1150);
        const before=await read();assert.equal(before.vent,n);
        await shot(n+'-jump');await jumpShot(n);
        if(!hard&&n===1)await reload();
        await frames(12);
        const lift=await read();
        assert.equal(lift.phase,'lift');assert(lift.speed<0);await shot(n+'-lift');
        if(n===2){await reload();await frames(6);}
        assert.match(await cue(),/CUT/);
        await tap('attack-btn');await frames(11);await shot(n+'-split');
        const after=await read();
        assert.deepEqual([after.hp,after.earned-before.earned,after.gold-before.gold,after.coins-before.coins],
          [3,n,n,n]);
        if(n===1)assert.deepEqual(await audio(),hard?[]:['draft-lift','draft-split']);
        await frames(45);
        assert.equal((await read()).earned,after.earned);
      }
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page);
      const arrival=await read();console.log(viewport,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned],[3,hard?8:6,3]);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('cinder-hearth'));
      for(let i=0;i<(hard?3:2);i++){
        const stoke=await boss('stoke');
        const dest=await page.evaluate(()=>{
          const c=grimRun.scene.scenes[0].campaign,b=c.guardian;
          return c.encounter.hearth(b,b.destination);
        });
        await h.moveInArena(page,dest);
        await boss('latch',(hard?700:890)-220);
        await jumpShot('keeper'+i);
        if(hard&&!i)await reload();
        const lift=await boss('lift',140);
        assert.equal(lift.hp,stoke.hp-1);assert.equal(lift.playerHp,3);
        if(!hard&&!i)await reload();
        await shot('keeper'+i+'-lift');
        await tap('attack-btn');
        const result=await boss(stoke.hp<=3?'fall':'struck',96);
        assert.equal(result.hp,Math.max(0,stoke.hp-3));assert.equal(result.playerHp,3);
        await shot('keeper'+i+'-hit');
      }
      const end=await read(),balance=(await h.wallet(page)).souls;
      assert.equal(end.damage,hard?8:6);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.getByText(hard?'ASHLANDS HARD CLEARED':'ASHLANDS CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('3 Gold · '+end.damage+' Keeper damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      await shot('receipt');
      await page.getByRole('button',{name:hard?'REPLAY ASHLANDS HARD':'REPLAY ASHLANDS'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const retry=await read();
      assert.deepEqual([retry.m,retry.earned,retry.damage],[0,0,0]);
      await h.touchApproach(page,54);
      await h.untilRoadEmber(page,1,1150);await jumpShot('miss');
      await frames(13);assert.equal((await read()).phase,'lift');
      await frames(48);
      const miss=await read();
      assert.deepEqual([miss.hp,miss.earned,miss.height],[3,0,0]);
      assert.equal(await page.evaluate(()=>localStorage.getItem('grim-run-ashlands-attempt-v1')),'untouched');
      assert.deepEqual(errors,[]);
      console.log(end.version,hard?'Hard':'Normal','clear, receipt and replay passed',end);
    }catch(e){console.error('Last frame',await read(),errors);throw e;}
    finally{await ctx.close();}
  }
};

async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,levels=s.powerManager.levels,levelsBefore={...levels};
    const kit=s.runLoadout.levels,leap=kit.deathsLeap;
    let hits=0,skips=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const jump of [0,1,2,3])for(const slow of [0,1,2,3,4])
      for(const shot of [50,185,285,null]){
        s.applyRewindSnapshot(base);
        const p=s.player,dt=1000/hz,step=()=>s.update(0,dt);
        const until=test=>{
          for(let i=0;i<4*hz;i++){if(test())return;step();}
          throw Error(JSON.stringify({hz,jump,slow,shot,phase:p.ashPhase,ms:p.ashMs,hp:p.hp}));
        };
        kit.deathsLeap=jump;levels.deathsDelay=slow;
        until(()=>p.ashMs>=1150);s.jump();
        until(()=>p.ashPhase==='erupt');s.jumpEnd();
        if(shot!=null){
          until(()=>p.ashMs>=shot);s.fireCrossbow();
          until(()=>p.ashPhase==='lift');
          if(slow)s.activateSlowTime();
          for(let i=0;i<.155*hz;i++)step();
          s.attack();
        }
        until(()=>p.grounded);
        const gold=shot==null?0:1;
        if(p.hp!==3||(p.ashGold||0)!==gold||s.goldCollected!==base.goldCollected+gold)
          throw Error(JSON.stringify({hz,jump,slow,shot,hp:p.hp,earned:p.ashGold,gold:s.goldCollected}));
        if(shot==null)skips++;else hits++;
      }
    }finally{
      Object.assign(levels,levelsBefore);kit.deathsLeap=leap;
      s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {hits,skips};
  });
  assert.deepEqual(result,{hits:180,skips:60});
  console.log('30/60/120 Hz, all jump and slowdown ranks',result);
}
