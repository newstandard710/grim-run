'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

async function timing(page){
  const report=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,levels=s.powerManager.levels,level=levels.deathsDelay;
    const health=s.healthNotice,last=s.lastDamage;
    let caught=0,early=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const rank of [0,1,2,3,4])for(const lead of [450,340,190,40]){
        s.applyRewindSnapshot(base);
        const dt=1000/hz,step=()=>s.update(0,dt);
        levels.deathsDelay=rank;
        if(rank)s.activateSlowTime();
        const p=s.player;
        for(let i=0;i<6*hz&&p.prismMs<1250-lead;i++)step();
        if(p.prismPhase!=='warning')throw Error('Missed beam approach');
        s.attack();
        for(let i=0;i<hz*2&&p.prismPhase==='warning';i++)step();
        const hit=lead>360;
        if(p.hp!==(hit?2:3)||(p.stolenLight||0)!==Number(!hit))
          throw Error('Wrong catch '+JSON.stringify({hz,rank,lead,hp:p.hp,n:p.stolenLight}));
        if(hit)early++;else caught++;
      }
    }finally{
      s.healthNotice=health;s.lastDamage=last;s.ui.showHealthNotice(health?.message);
      levels.deathsDelay=level;s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {caught,early};
  });
  assert.deepEqual(report,{caught:45,early:15});
  console.log('First beam at 30/60/120 Hz',report);
}

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','crystals');
  h.url.searchParams.set('session','light');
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
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian,m=b||p;
      return {version:GRIM_CONFIG.version,hp:p.hp,m:s.distance,route:c.routeVersion,phase:b?.phase??p.prismPhase,
        boss:b?.hp,guard:m.lightGuard,light:m.stolenLight,stolen:p.lightGold||0,damage:p.lightDamage||0,
        lock:s.bullets.at(-1)?.campaignTarget,coins:s.coinCount,gold:s.goldCollected};
    });
    const audio=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('light-')).map(a=>a.name));
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#crystals-hard').check();
      await tap('campaign-crystals');
    };
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await observe(page);
      assert.deepEqual(await read(),before);
    };
    const road=async(phase,ms)=>page.evaluate(({phase,ms})=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      for(let i=0;i<300;i++){
        if(p.prismPhase===phase&&p.prismMs>=ms){s.drawScene();return s.campaign.encounter.label.text;}
        s.update(0,1000/60);
      }
      throw Error('Expected '+phase+' at '+ms+' ms, saw '+p.prismPhase+' at '+s.distance);
    },{phase,ms});
    const boss=(phase,ms)=>h.untilBossPhase(page,phase,ms);
    const catchBoss=async(twin,fast=false)=>{
      const b=await boss('align',100);
      assert.equal(b.twin,twin);
      const duration=await page.evaluate(()=>{const c=grimRun.scene.scenes[0].campaign;return c.encounter.duration(c.guardian);});
      await boss('align',duration-220);await shot(twin?'twin':'sentinel');
      await tap('attack-btn');
      const pulse=await boss('pulse',38);
      assert.equal(pulse.stolenLight,twin?2:1);assert.equal(pulse.playerHp,3);
      await shot('shield');
      if(!fast){await boss('facet',120);await shot(twin?'paired':'offer');}
      return b.hp;
    };
    try{
      await h.boot(page);
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='crystals'||GRIM_META.testSave)throw Error('Expected isolated Crystals profile');
        localStorage.setItem('grim-run-crystals-attempt-v1','untouched');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({crystals:{cleared:true,bonus:3,bonusTotal:3}}));
      },hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,54);
      if(process.argv.includes('--timing'))await timing(page);
      await observe(page);
      assert.equal(await road('warning',1020),'JUMP OR CUT');await shot('low');
      await tap('attack-btn');await frames(5);
      assert.equal((await read()).guard,true);await shot('mirror');
      if(!hard)await reload();
      await road('beam',40);await shot('caught');
      if(!hard){assert.match(await road('open',100),/SHOOT/);await shot('choice');}
      const first=await read();assert.equal(first.light,1);assert.equal(first.hp,3);
      await tap('crossbow-btn');
      if(hard){
        assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.lightShot),true);
        await road('open',0);
      }else await frames(1);
      assert.match((await read()).lock,/light-1/);
      if(hard)await reload();
      await frames(12);
      const paid=await read();
      assert.deepEqual([paid.stolen,paid.coins-first.coins,paid.gold-first.gold],[1,1,1]);
      assert.deepEqual(await audio(),hard?[]:['light-catch','light-break']);
      await h.touchApproach(page,hard?284:210);
      assert.equal(await road('warning',1030),'SLIDE OR CUT');await shot('high');
      await tap('attack-btn');
      assert.match(await road('open',180),/WAIT/);
      await shot('wait');
      assert.equal(await road('warning',1030),'JUMP OR CUT');
      await tap('attack-btn');
      assert.match(await road('open',80),/2 GOLD/);await shot('double');
      assert.equal((await read()).light,2);
      await reload();
      await tap('crossbow-btn');await frames(16);
      assert.equal((await read()).stolen,3);
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page);
      const arrival=await read();console.log(viewport,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.phase],[3,hard?6:5,'arrival']);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('prism-duel'));
      for(let i=0;i<2;i++){
        const before=await catchBoss(false);
        const double=hard||i===0;
        if(double)await catchBoss(true,hard&&!i);
        await tap('crossbow-btn');
        if(hard&&!i){
          assert.equal((await boss('pulse',55)).lightShot,true);
          await reload();
        }
        const ray=await boss('return',178);
        assert.equal(ray.hp,before);await shot('ray');
        if(!i)await reload();
        const exposure=await boss('expose',490);await shot('wick');
        assert.equal(exposure.hp,before-(double?2:1));
        await tap('attack-btn');
        const result=await boss(i?'fall':'struck',80);
        assert.equal(result.hp,exposure.hp-1);assert.equal(result.playerHp,3);
      }
      const end=await read(),balance=(await h.wallet(page)).souls;
      assert.equal(end.damage,hard?4:3);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.getByText(hard?'CRYSTALS HARD CLEARED':'CRYSTALS CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('3 Gold · '+end.damage+' shell damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      await shot('receipt');
      await page.getByRole('button',{name:hard?'REPLAY CRYSTALS HARD':'REPLAY CRYSTALS'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const retry=await read();
      assert.deepEqual([retry.m,retry.stolen,retry.damage],[0,0,0]);
      assert.equal(await page.evaluate(()=>localStorage.getItem('grim-run-crystals-attempt-v1')),'untouched');
      assert.deepEqual(errors,[]);
      console.log(end.version,hard?'Hard':'Normal','clear, receipt and replay passed',end);
    }finally{await ctx.close();}
  }
};
