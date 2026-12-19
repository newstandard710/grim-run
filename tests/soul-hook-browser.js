'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','crystals');
  h.url.searchParams.set('session','hook');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {version:GRIM_CONFIG.version,on:c.soulHook,hp:p.hp,boss:b?.hp,m:s.distance,
        phase:b?b.phase:p.prismPhase,ms:b?b.ms:p.prismMs,high:b?b.high:p.prismHigh,
        lock:s.bullets[0]?.campaignTarget,coins:s.coinCount,gold:s.goldCollected,
        earned:p.hookGold||0,damage:p.hookDamage||0,souls:s.soulCount};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#crystals-hard').check();
      await tap('campaign-crystals');
    };
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);await observe(page);
      assert.deepEqual(await read(),before);
    };
    const wait=async(phase,ms)=>page.evaluate(({phase,ms})=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      s.drawScene=()=>{};
      try{
        for(let i=0;i<240;i++){
          const p=s.player,b=s.campaign.guardian;
          if((b?b.phase:p.prismPhase)===phase&&(b?b.ms:p.prismMs)>=ms)return;
          s.update(0,1000/60);
        }
        throw Error('Missed '+phase+' at '+s.distance);
      }finally{s.drawScene=draw;s.drawScene();}
    },{phase,ms});
    const cue=async control=>assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].ui.lessonControl),control);
    const air=async name=>{
      const touch=await ctx.newCDPSession(page);
      try{
        const jump=await h.controlPoint(page,'jump'),cut=await h.controlPoint(page,'attack',2);
        const press=touchPoints=>touch.send('Input.dispatchTouchEvent',{type:touchPoints.length?'touchStart':'touchEnd',touchPoints});
        await cue('jump');await shot(name+'-jump');
        await press([jump]);await frames(14);
        await shot(name+'-air');await cue('attack');
        await press([jump,cut]);await frames(12);await press([]);
      }finally{await touch.detach();}
    };
    const hook=async(name,quick,save)=>{
      const start=await read();
      assert(start.on&&start.hp===3);
      await cue('crossbow');await shot(name+'-offer');
      if(process.argv.includes('--timing')&&name!=='last')await timing(page);
      await tap('crossbow-btn');
      assert.match((await read()).lock,/^(hook|wick)-/);
      if(save==='bolt')await reload();
      await wait('reel',320);await shot(name+'-chain');
      if(save==='chain')await reload();
      if(quick){
        await cue('attack');await tap('attack-btn');await frames(14);
      }else{
        if(!start.high)await wait('reel',605);
        await air(name);
      }
      await shot(name+'-impact');
      const end=await read(),n=quick?1:2;
      if(start.boss){
        assert.deepEqual([end.damage-start.damage,start.boss-end.boss,end.phase,end.gold],
          [n,n,end.boss?'struck':'fall',start.gold],JSON.stringify(end));
      }else{
        assert.deepEqual([end.phase,end.earned-start.earned,end.coins-start.coins,end.gold-start.gold],
          [null,n,n,n],JSON.stringify(end));
      }
      console.log(name,JSON.stringify(end));
    };
    try{
      await h.boot(page);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({crystals:{cleared:true,bonus:3,bonusTotal:3}})));
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).waitFor();
      await shot('intro');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      await h.touchApproach(page,59);await hook('low',true,'bolt');
      await h.touchApproach(page,hard?289:215);await hook('high',false);
      const sounds=await page.evaluate(()=>[...new Set(cueAudit.starts.filter(a=>a.name.startsWith('hook-')&&a.peak>0).map(a=>a.name))].sort());
      assert.deepEqual(sounds,hard?[]:['hook-catch','hook-cut','hook-rise']);
      const last=await page.evaluate(()=>{const s=grimRun.scene.scenes[0];return (s.forestRoute.prisms.at(-1).x-s.startX)/GRIM_CONFIG.pxPerMeter;});
      await h.touchApproach(page,last+7);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await h.touchApproach(page,last+7);
      await hook('last',false,'chain');
      await h.touchApproach(page);
      const start=await read();
      assert.deepEqual([start.boss,start.hp,start.earned,start.phase,start.souls],[hard?6:5,3,5,'arrival',2]);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('prism-duel'));
      for(let i=0;i<3;i++){
        await h.untilBossPhase(page,'align',295);
        await hook('wick'+i,!hard&&!i,i===1?'chain':null);
      }
      const end=await read(),bank=(await h.wallet(page)).souls;
      assert.deepEqual([end.hp,end.boss,end.damage,end.gold],[3,0,hard?6:5,start.gold]);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.getByText(hard?'CRYSTALS HARD CLEARED':'CRYSTALS CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Soul Hook · 5 Gold · '+end.damage+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      await shot('receipt');
      await page.getByRole('button',{name:hard?'REPLAY CRYSTALS HARD':'REPLAY CRYSTALS'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,59);await tap('crossbow-btn');await wait('reel',1150);
      await wait('warning',1005);await shot('escape');
      assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.target()),null);
      await page.keyboard.down('ArrowUp');await frames(26);await page.keyboard.up('ArrowUp');
      if(hard){await wait('warning',1010);await page.keyboard.down('ArrowDown');await frames(28);await page.keyboard.up('ArrowDown');}
      await tap('crossbow-btn');await frames(14);
      const retry=await read();assert.deepEqual([retry.hp,retry.phase,retry.damage,retry.earned],[3,null,0,0]);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear, replay and missed hook recovery passed');
    }finally{await ctx.close();}
  }
};

// Repeat the real bolt flight and animated blade sweep from the same warning.
// Cover the last advertised shot as well as varying the two-thumb delay.
async function timing(page){
  const report=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),draw=s.drawScene,save=c.save;
    const levels=s.powerManager.levels,old={...levels},load=s.runLoadout;
    const failures=[];
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      const high=base.guardian?base.guardian.high:base.player.prismHigh;
      for(const hz of [30,60,120])for(const late of [false,true])for(const rank of [0,1,2,3])
      for(const delay of high?[90,185,300]:[90,185,300,'ground']){
        s.applyRewindSnapshot(base);
        const p=s.player,b=c.guardian,e=c.encounter,dt=1000/hz;
        levels.soulCleave=rank;levels.deathsDelay=rank;levels.powerShot=rank;
        s.runLoadout={...load,levels:{...load.levels,deathsLeap:rank}};
        const ms=()=>b?b.ms:p.prismMs,step=()=>s.update(0,dt);
        if(late)for(let i=0;i<hz*2&&(b?e.duration(b):e.warningMs)-ms()>=610+dt;i++)step();
        if(rank)p.slowMs=650;
        s.fireCrossbow();
        const reeling=()=>(b?b.phase:p.prismPhase)==='reel';
        for(let i=0;i<hz&&!reeling();i++)step();
        if(!reeling())throw Error('Missed bolt '+JSON.stringify({hz,late,rank,ms:ms()}));
        const ground=delay==='ground';
        for(let i=0;i<hz*2&&ms()<(ground||high?310:615);i++)step();
        if(!ground){
          s.jump();
          for(let i=0;i*dt<delay;i++)step();
        }
        s.attack();
        for(let i=0;i*dt<240;i++)step();
        const earned=b?base.guardian.hp-b.hp:(p.hookGold||0)-(base.player.hookGold||0);
        count++;
        if(earned!==(ground?1:2))failures.push({high,hz,late,rank,delay,earned});
      }
    }finally{
      Object.assign(levels,old);s.runLoadout=load;s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {count,failures};
  });
  console.log(report.count,'hook timing trials, misses',report.failures.length);
  assert.deepEqual(report.failures,[]);
}
