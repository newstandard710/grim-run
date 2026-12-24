'use strict';
const assert=require('node:assert/strict');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-quiver');
  h.url.searchParams.set('playtest','tundra');
  h.url.searchParams.set('session','quiver');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap();
    const press=id=>hard?page.keyboard.press(id==='crossbow'?'KeyF':'KeyA'):tap(id+'-btn');
    const frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-quiver-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {m:s.distance,state:s.state,hp:p.hp,last:s.lastDamage??null,gold:s.goldCollected,souls:s.soulCount,
        stock:p.iceStock||0,damage:p.iceDamage||0,twins:p.twins,b:s.campaign.guardian??null,
        enabled:!!s.campaign.iceQuiver,cue:s.ui.trailWarning,option:s.ui.trailResult};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#tundra-hard').check();
      await tap('campaign-tundra');
    };
    const reload=async()=>{
      const state=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),state);
    };
    const twin=async(phase,ms=0)=>page.evaluate(({phase,ms})=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      s.drawScene=()=>{};
      try{
        for(let i=0;i<160&&s.state==='playing';i++){
          const a=s.player.twins;
          if(a?.phase===phase&&a.ms>=ms)return;
          s.update(0,1000/60);
        }
        throw Error('Expected '+phase+' at '+s.distance+' / '+s.ui.trailWarning);
      }finally{s.drawScene=draw;s.drawScene();}
    },{phase,ms});
    const expose=async()=>{
      let b;
      do{
        b=await h.untilBossPhase(page,'flight',155);
        await h.holdControl(page,b.kind==='halo'?'slide':'jump',29);
      }while(b.paired&&!b.follow);
      await h.untilBossPhase(page,'open',180);
    };
    const first=hard?126:108;
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.94.0':'0.103.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='tundra'||GRIM_META.testSave)throw Error('Expected isolated save');
        localStorage.setItem('grim-run-tundra-attempt-v1','untouched');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({tundra:{cleared:true,bonus:1,bonusTotal:4}}));
      },hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      for(const [i,m] of [first,hard?562:561,1102].entries()){
        if(i===2){
          await h.touchApproach(page);await tap('vendor-intro-skip');
          await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        }
        await h.touchApproach(page,m-2);
        await twin('choose',i===1?175:585);
        if(i===1&&!hard)await h.holdControl(page,'jump',30);
        await press('crossbow');
        if(!before&&process.argv.includes('--timing')){
          await twin('dive',225);
          await timing(page);
        }
        await twin('dive',before?505:380);
        const start=await read();
        assert.equal(start.twins.high,i!==1);
        if(!before){
          assert.equal(start.option,'Or Cut now for ice');
          if(i<2)await shot(i?'low':'high');
        }
        if(!before){await press('attack');await frames(12);}
        const after=await read();
        if(before){
          await h.holdControl(page,i===1?'jump':'slide',41);
          await twin('return');await press('crossbow');await frames(20);
        }else{
          assert.deepEqual([after.twins.phase,after.stock,after.hp,after.gold],['caught',i+1,3,start.gold]);
          if(i===0)await reload();
          await frames(17);
          if(i===2)await shot('full');
        }
      }
      await h.touchApproach(page);
      const arrival=await read(),health=hard?9:7;
      assert.deepEqual([arrival.enabled,arrival.hp,arrival.b.hp,arrival.stock],[!before,3,health,before?0:3]);
      const balance=(await h.wallet(page)).souls;
      await expose();await shot('heart');await press('crossbow');
      if(!before){
        await h.untilBossPhase(page,'quiver',372);await shot('volley');
        const mid=await read();
        assert.deepEqual([mid.b.hp,mid.damage,mid.stock],[health-3,1,0]);
        if(process.argv.includes('--timing'))await volleyTiming(page);
        await reload();await press('crossbow');
      }
      await h.untilBossPhase(page,'struck');
      const hit=await read();
      console.log(hard?'Hard':'Normal',arrival.gold,'Gold',arrival.souls,'Souls',hit.hp,'hearts, first shot dealt',health-hit.b.hp);
      assert.deepEqual([hit.b.hp,hit.damage,hit.hp],[health-(before?2:5),before?0:3,3]);
      if(before)continue;
      for(let i=0;i<(hard?2:1);i++){
        await expose();await press('crossbow');await frames(19);
      }
      const end=await read();
      assert.deepEqual([end.b.phase,end.hp,end.damage,end.gold],['fall',3,3,arrival.gold]);
      await frames(90);
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),/Twin finishes 10 \/ 10 .*Ice Quiver 3 damage/);
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      await shot('clear');
      await page.getByRole('button',{name:/REPLAY TUNDRA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,first-2);await twin('choose',585);
      await press('crossbow');await twin('dive',70);await press('attack');
      await twin('dive',500);await h.holdControl(page,'slide',40);
      await twin('return');await press('crossbow');await frames(18);
      const retry=await read();
      assert.deepEqual([retry.stock,retry.damage,retry.hp,retry.twins.phase],[0,0,3,'won']);
      assert.equal(await page.evaluate(()=>localStorage.getItem('grim-run-tundra-attempt-v1')),'untouched');
      assert.deepEqual(errors,[]);
      console.log('Cleared, reloaded during capture and volley, replayed early Cut and rebound shot.');
    }catch(e){console.error('Last frame',await read(),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Replay from the real approach. Find both edges of the advertised input
// window, then rewind to a committed swing before its blade crosses the ice.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    const levels=s.powerManager.levels,original={...levels};
    let catches=0,misses=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const reach of [0,3])for(const slow of [0,1700]){
        levels.soulCleave=reach;levels.deathsDelay=slow?4:0;
        const tick=()=>s.update(0,1000/hz);
        s.applyRewindSnapshot(base);s.player.slowMs=slow;
        const gold=[],stock=base.player.iceStock||0;
        for(let i=0;i<hz*2&&s.player.twins?.ms<=620;i++){
          if(c.encounter.twins.cue()?.option==='Or Cut now for ice')gold.push(s.worldSnapshot());
          tick();
        }
        if(gold.length<hz*.20)throw Error('Short gold window '+gold.length+' at '+hz);
        for(const cut of [gold[0],gold.at(-1),base]){
          s.applyRewindSnapshot(cut);s.attack();
          const pending=s.worldSnapshot();
          for(let repeat=0;repeat<2;repeat++){
            if(repeat)s.applyRewindSnapshot(pending);
            for(let i=0;i<Math.ceil(hz*.25);i++)tick();
            const expected=stock+Number(cut!==base);
            if((s.player.iceStock||0)!==expected||s.player.hp!==3||s.goldCollected!==cut.goldCollected)
              throw Error(JSON.stringify({hz,reach,slow,repeat,expected,cut:cut.player.twins,actual:s.player.twins,stock:s.player.iceStock}));
            if(cut===base)misses++;else catches++;
          }
        }
      }
    }finally{
      Object.assign(levels,original);s.applyRewindSnapshot(base);c.pendingFeedback.length=pending;
      s.drawScene=draw;c.save=save;GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return {catches,misses};
  });
  assert.deepEqual(result,{catches:64,misses:32});
  console.log('Timing',result);
}

async function volleyTiming(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),draw=s.drawScene,save=c.save;
    const pending=c.pendingFeedback.length,play=GRIM_ACTION_AUDIO.play;
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,1400]){
        s.applyRewindSnapshot(base);s.player.slowMs=slow;
        for(let i=0;i<hz*2&&c.guardian.phase==='quiver';i++)s.update(0,1000/hz);
        if(c.guardian.phase!=='struck'||c.guardian.hp!==base.guardian.hp-2||
          s.player.iceDamage!==3||base.guardian.landed!==1)throw Error('Rewind changed the volley');
        count++;
      }
    }finally{
      s.applyRewindSnapshot(base);c.pendingFeedback.length=pending;
      s.drawScene=draw;c.save=save;GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return count;
  });
  assert.equal(result,8);
}
