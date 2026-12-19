'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

async function timing(page){
  const report=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),draw=s.drawScene,save=c.save;
    const levels=s.powerManager.levels,old={...levels};
    const failures=[];
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const wait of [0,60,120,180,240])for(const rank of [0,1,2,3,4]){
        s.applyRewindSnapshot(base);
        const p=s.player,b=c.guardian,high=(b||p).glassHigh;
        levels.deathsDelay=rank;levels.soulCleave=rank;
        const dt=1000/hz;
        if(high)s.jump();else s.startSlide();
        for(let i=0;i*dt<wait;i++)s.update(0,dt);
        s.attack();
        for(let i=0;i*dt<244;i++)s.update(0,dt);
        count++;
        if((b?b.phase:p.prismPhase)!=='converge')failures.push({high,hz,wait,rank});
      }
    }finally{
      Object.assign(levels,old);s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {count,failures};
  });
  assert.deepEqual(report,{count:75,failures:[]});
  console.log(report.count,'two-thumb swings passed.');
}

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','crystals');
  h.url.searchParams.set('session','twin');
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
      return {version:GRIM_CONFIG.version,on:c.glassTwin,hp:p.hp,boss:b?.hp,m:s.distance,
        phase:b?.phase??p.prismPhase,ms:b?.ms??p.prismMs,count:(b||p).glassCount,high:b?.high??p.prismHigh,
        coins:s.coinCount,gold:s.goldCollected,earned:p.glassGold||0,damage:p.glassDamage||0};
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
    const road=(phase,ms)=>page.evaluate(({phase,ms})=>{
      const s=grimRun.scene.scenes[0],p=s.player,draw=s.drawScene;
      s.drawScene=()=>{};
      try{
        for(let i=0;i<300;i++){
          if(p.prismPhase===phase&&p.prismMs>=ms)return p.prismHigh;
          s.update(0,1000/60);
        }
        throw Error('Missed '+phase+' at '+s.distance);
      }finally{s.drawScene=draw;s.drawScene();}
    },{phase,ms});
    const boss=(phase,ms)=>h.untilBossPhase(page,phase,ms);
    const dodge=async duel=>{
      let high;
      if(duel){
        const b=await boss('align',100);
        const span=await page.evaluate(()=>{const c=grimRun.scene.scenes[0].campaign;return c.encounter.duration(c.guardian);});
        await boss('align',span-230);high=b.high;
      }else high=await road('warning',1020);
      await h.holdControl(page,high?'slide':'jump',28);
    };
    const split=async(name,n)=>{
      const before=await read();
      assert.deepEqual([before.hp,before.count],[3,n]);
      await shot(name);
      if(process.argv.includes('--timing'))await timing(page);
      const touch=await ctx.newCDPSession(page);
      try{
        const pose=await h.controlPoint(page,before.high?'jump':'slide'),cut=await h.controlPoint(page,'attack',2);
        const press=touchPoints=>touch.send('Input.dispatchTouchEvent',{type:touchPoints.length?'touchStart':'touchEnd',touchPoints});
        await press([pose]);await frames(5);await shot(name+'-ready');
        await press([pose,cut]);await frames(11);await press([]);
      }finally{await touch.detach();}
      await shot(name+'-strike');
      const flight=await read();
      assert.deepEqual([flight.phase,flight.boss,flight.gold],['converge',before.boss,before.gold]);
    };
    try{
      await h.boot(page);
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='crystals'||GRIM_META.testSave)throw Error('Expected isolated Crystals profile');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({crystals:{cleared:true,bonus:3,bonusTotal:3}}));
      },hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).waitFor();
      await shot('intro');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      for(let i=0;i<2;i++){
        await h.touchApproach(page,i?(hard?284:210):54);
        await dodge(false);if(hard)await dodge(false);
        await road('open',550);
        if(!i&&!hard)await reload();
        const before=await read(),n=hard?2:1;
        assert(before.on);
        await split('road'+i,n);
        if(!i&&hard)await reload();
        await frames(20);
        const after=await read();
        assert.deepEqual([after.earned,after.gold-before.gold,after.coins-before.coins,after.phase],[(i+1)*n,n,n,null]);
        console.log('Gallery',after);
      }
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await h.touchApproach(page);
      const start=await read();
      assert.deepEqual([start.boss,start.hp,start.phase],[hard?6:5,3,'arrival']);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('prism-duel'));
      for(let i=0;i<2;i++){
        const n=hard||i?2:1;
        await dodge(true);if(n===2)await dodge(true);
        const b=await boss('facet',525);
        await split('duel'+i,n);
        if(i===0)await reload();
        const exposed=await boss('expose',110);
        assert.equal(exposed.hp,b.hp-n);await shot('burst'+i);
        await boss('expose',670);await shot('wick'+i);await tap('attack-btn');
        const hit=await boss(i?'fall':'struck',80);
        assert.equal(hit.hp,b.hp-n-1);
      }
      const end=await read(),bank=(await h.wallet(page)).souls;
      assert.deepEqual([end.hp,end.boss,end.damage,end.gold],[3,0,hard?4:3,start.gold]);
      const audio=await page.evaluate(()=>[...new Set(cueAudit.starts.filter(a=>a.name.startsWith('glass-')&&a.peak>0).map(a=>a.name))].sort());
      assert.deepEqual(audio,hard?[]:['glass-link','glass-split']);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.getByText(hard?'CRYSTALS HARD CLEARED':'CRYSTALS CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),
        new RegExp('Glass Twin · '+end.earned+' Gold · '+end.damage+' shell damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      await shot('receipt');
      await page.getByRole('button',{name:hard?'REPLAY CRYSTALS HARD':'REPLAY CRYSTALS'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();
      assert.deepEqual([replay.m,replay.earned,replay.damage],[0,0,0]);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear and replay',end);
    }finally{await ctx.close();}
  }
};
