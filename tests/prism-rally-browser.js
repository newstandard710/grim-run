'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','crystals');
  h.url.searchParams.set('session','rally');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const boss=(phase,ms)=>h.untilBossPhase(page,phase,ms);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player;
      return {version:GRIM_CONFIG.version,enabled:c.prismRally,b:c.guardian,hp:p.hp,damage:p.rallyDamage||0,
        gold:s.goldCollected,souls:s.soulCount,cue:s.ui.lessonControl};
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
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),before,'Reload preserves the shard, health and rally tally');
    };
    async function wick(twin=false){
      const before=await read();
      for(let i=0;i<1+Number(twin);i++){
        const b=await boss('align',100);
        const span=await page.evaluate(()=>{const c=grimRun.scene.scenes[0].campaign;return c.encounter.duration(c.guardian);});
        await boss('align',span-225);
        await h.holdControl(page,b.high?'slide':'jump',28);
        await boss('facet',405);
      }
      await tap('crossbow-btn');await boss('expose',525);await tap('attack-btn');
      const hit=await boss('struck',100);
      assert.equal(hit.hp,before.b.hp-(twin?2:1));assert(hit.serveShard);
      await boss('rally');
    }
    async function bounce(){
      const b=await boss('rally',790);
      assert.equal((await read()).cue,'attack');
      await shot('bounce');await tap('attack-btn');
      const smash=await boss('smash',100);assert.equal(smash.hp,b.hp);
      await shot('return');
    }
    async function lob(){
      const b=await boss('rally',510);
      assert(b.lob);assert.equal((await read()).cue,'jump');await shot('lob');
      const touch=await ctx.newCDPSession(page);
      try{
        const jump=await h.controlPoint(page,'jump'),cut=await h.controlPoint(page,'attack',2);
        const press=touchPoints=>touch.send('Input.dispatchTouchEvent',{type:touchPoints.length?'touchStart':'touchEnd',touchPoints});
        await press([jump]);await frames(13);await shot('air');
        assert.equal((await read()).cue,'attack');
        await press([jump,cut]);await frames(12);await press([]);
      }finally{await touch.detach();}
      const smash=await read();assert.equal(smash.b.phase,'smash');assert.equal(smash.b.hp,b.hp);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='crystals'||GRIM_META.testSave)throw Error('Expected isolated Crystals profile');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({crystals:{cleared:true,bonus:3,bonusTotal:3}}));
      },hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).waitFor();
      await shot('intro');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.locator('#mute-actions').evaluate(el=>el.click());
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await h.touchApproach(page);
      const start=await read(),health=hard?6:5,bank=(await h.wallet(page)).souls;
      assert.deepEqual([start.enabled,start.b.hp,start.hp,start.souls],[true,health,3,2]);
      console.log(viewport,start.version,'Arrival',start.gold,'Gold',start.souls,'Souls');
      await wick();await boss('rally',155);await tap('attack-btn');
      const miss=await boss('recover');
      assert.deepEqual([miss.hp,miss.playerHp,(await read()).damage],[health-1,3,0]);
      await wick(!hard);
      if(process.argv.includes('--timing'))await timing(page);
      await observe(page);await bounce();
      const audio=async()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.name.startsWith('rally-')&&a.peak>0).map(a=>a.name));
      assert.deepEqual(await audio(),hard?[]:['rally-bounce','rally-bat']);
      await reload();await observe(page);
      const high=await boss('rally',60);
      assert.equal(high.hp,hard?3:1);
      assert.deepEqual(await audio(),hard?[]:['rally-hit','rally-lob']);
      if(process.argv.includes('--timing'))await timing(page);
      await page.evaluate(()=>cueAudit.starts.length=0);
      await lob();await boss(hard?'struck':'fall',60);await shot('impact');
      assert.deepEqual(await audio(),hard?[]:['rally-bat','rally-finish']);
      if(hard){await wick();await bounce();await boss('fall');}
      const end=await read(),damage=hard?3:2;
      assert.deepEqual([end.hp,end.b.hp,end.damage,end.gold,end.souls],[3,0,damage,start.gold,start.souls]);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.getByText(hard?'CRYSTALS HARD CLEARED':'CRYSTALS CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Prism Rally · '+damage+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      await shot('clear');
      await page.getByRole('button',{name:/REPLAY CRYSTALS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();
      assert.deepEqual([replay.damage,replay.hp,replay.b,replay.enabled],[0,3,null,true]);
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','miss, returns, reload, audio, clear, rewards and replay passed');
    }catch(e){console.error('Last frame',await read(),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Replay the same incoming shard with the live animated blade sweep.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),levels=s.powerManager.levels;
    const draw=s.drawScene,save=c.save,old={...levels},errors=[];
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const slow of [false,true])for(const rank of [0,3])
        for(const timing of base.guardian.lob?[150,210,265]:[655,780,930]){
          s.applyRewindSnapshot(base);
          const b=c.guardian,dt=1000/hz;
          levels.soulCleave=rank;levels.deathsDelay=slow?4:0;
          if(slow)s.activateSlowTime();
          const until=check=>{
            for(let i=0;i<4*hz&&!check()&&b.phase==='rally';i++)s.update(0,dt);
            if(!check())throw Error(JSON.stringify({hz,slow,rank,timing,b}));
          };
          if(b.lob){
            until(()=>b.ms>=(slow?620:500));s.jump();until(()=>s.player.jumpAgeMs>=timing);
          }else until(()=>b.ms>=timing);
          s.attack();s.attackEnd();
          for(let i=0;i<.295*hz;i++)s.update(0,dt);
          if(b.phase!=='smash'||b.hp!==base.guardian.hp)errors.push({hz,slow,rank,timing,phase:b.phase,ms:b.ms});
          count++;
        }
    }finally{
      Object.assign(levels,old);s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {count,high:base.guardian.lob,failed:errors.length,examples:errors.slice(0,10)};
  });
  console.log('Timing',JSON.stringify(result));
  assert.equal(result.failed,0);
}
