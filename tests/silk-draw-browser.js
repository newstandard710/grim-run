'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

// Replay the same first spider from its incoming warning. An unarmed slide
// must still clear both fangs, even if that slide triggers Death's Delay.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,levels=s.powerManager.levels,original=levels.deathsDelay;
    let dodges=0,shots=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const fps of [30,60,120])for(const rank of [0,1,2,3,4])for(const wait of [null,0,150,300]){
        levels.deathsDelay=rank;
        s.applyRewindSnapshot(base);
        const dt=1000/fps,step=()=>s.update(0,dt);
        for(let i=0;i<fps*2&&c.encounter.silk.cue()?.control!=='slide';i++)step();
        if(c.encounter.silk.cue()?.control!=='slide')throw Error('No Slide cue at rank '+rank);
        s.startSlide();
        if(wait!==null){
          for(let i=0;i<Math.round(wait/dt);i++)step();
          if(!s.fireCrossbow()||s.bullets.at(-1)?.campaignTarget!=='silk-1')
            throw Error('Missed lock '+[fps,rank,wait,s.distance]);
          shots++;
        }else dodges++;
        for(let i=0;i<fps;i++)step();
        s.endSlide();
        if(s.player.hp!==3||(s.player.silkDraws||0)!==Number(wait!==null))
          throw Error('Wrong outcome '+[fps,rank,wait,s.player.hp,s.player.silkDraws]);
      }
    }finally{
      levels.deathsDelay=original;s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {shots,dodges};
  });
  assert.deepEqual(result,{shots:45,dodges:15});
  console.log('First spider timing',result);
}

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','caves');
  h.url.searchParams.set('session','silk');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL),
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap();
    const frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {hp:p.hp,m:s.distance,draws:p.silkDraws||0,rocks:p.silkSmashes||0,crush:p.silkCrushes||0,
        phase:b?.phase,boss:b?.hp,drawn:b?.drawn,land:b?.landing,eggs:b?.clutch,
        wrap:p.silkWrap,lock:s.bullets.at(-1)?.campaignTarget,enabled:c.silkDraw,
        cue:s.ui.trailWarning,gold:s.goldCollected,souls:s.soulCount,version:GRIM_CONFIG.version};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#caves-hard').check();
      await tap('campaign-caves');
    };
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await observe(page);
      assert.deepEqual(await read(),before);
    };
    const lowShot=async name=>{
      const touch=await ctx.newCDPSession(page);
      const event=(type,touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
      try{
        const slide=await h.controlPoint(page,'slide');
        await event('touchStart',[slide]);await frames(5);
        await shot(name);
        const ready=await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0],c=s.campaign;
          return c.guardian?c.encounter.art.title.text:s.ui.trailWarning;
        });
        assert.match(ready,/shoot/i);
        await event('touchStart',[slide,await h.controlPoint(page,'crossbow',2)]);
      }finally{await event('touchEnd',[]);await touch.detach();}
    };
    const audio=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&['silk-reel','silk-crash'].includes(a.name)).map(a=>a.name));
    try{
      await h.boot(page);
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='caves'||GRIM_META.testSave)throw Error('Expected isolated Caves profile');
        localStorage.setItem('grim-run-caves-attempt-v1','untouched');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({caves:{cleared:true,bonus:3,bonusTotal:3}}));
      },hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      if(process.argv.includes('--timing')){
        await h.touchApproach(page,40);
        await timing(page);
      }
      await observe(page);
      await h.touchApproach(page,54.5);
      assert.equal((await read()).cue,'Slide then Shoot');
      await shot('approach');
      await lowShot('wrap');
      assert.equal((await read()).lock,'silk-1');
      if(!hard)await reload();
      await frames(17);await shot('roll');
      assert.equal((await read()).draws,1);
      if(hard)await reload();
      await frames(95);
      assert.equal((await read()).rocks,Number(hard));
      if(!hard){
        await h.touchApproach(page,387.5);
        await lowShot('second');
        await frames(25);await shot('aim');
        await reload();
      }
      await h.advance(page,'meters',hard?120:425);
      const result=await read();
      assert.deepEqual([result.enabled,result.hp,result.rocks,result.draws],[true,3,1,hard?1:2]);
      assert.deepEqual(await audio(),hard?[]:['silk-crash']);
      await shot('impact');
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page);
      const arrival=await read();
      console.log('Caves arrival',viewport,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.phase],[3,hard?8:6,'arrival']);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('brood-ambush'));
      for(let i=0;i<6;i++){
        const before=await h.untilBossPhase(page,'coil',270);
        await shot('coil');await lowShot('pull');
        assert.match((await read()).lock,/^brood-draw-/);
        if(i===0)await reload();
        const dive=await h.untilBossPhase(page,'dive',226);await shot('dive');
        assert(dive.drawn&&dive.severed&&dive.landing===dive.clutch);
        if(hard&&i===1)await reload();
        const after=await h.untilBossPhase(page,before.hp===1?'fall':'pinned',60);
        assert.equal(after.hp,before.hp-1);
        assert.equal((await read()).crush,i+1);
        if(!i)assert.deepEqual(await audio(),hard?[]:['silk-reel','silk-crash']);
        if(!after.hp)break;
        await shot('pinned');
        const x=await page.evaluate(()=>{
          const c=grimRun.scene.scenes[0].campaign;
          return c.encounter.world(c.guardian,c.guardian.landing);
        });
        const side=after.landing>.5?-1:1;
        await h.moveInArena(page,x+side*43);
        for(let j=0;j<Math.min(2,after.hp);j++){
          const pos=await page.evaluate(()=>grimRun.scene.scenes[0].player.x);
          await h.moveInArena(page,pos-side,false,'attack');
          await frames(25);
          assert.equal((await read()).boss,after.hp-j-1);
        }
        if(!(await read()).boss)break;
      }
      const end=await read(),balance=(await h.wallet(page)).souls;
      assert.deepEqual([end.hp,end.phase,end.boss,end.crush],[3,'fall',0,hard?3:2]);
      await frames(74);
      await page.getByText(hard?'CAVES HARD CLEARED':'CAVES CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Rocks smashed 1 · Egg hits '+end.crush));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      await shot('receipt');
      await page.getByRole('button',{name:hard?'REPLAY CAVES HARD':'REPLAY CAVES'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const retry=await read();
      assert.deepEqual([retry.m,retry.draws,retry.rocks,retry.crush],[0,0,0,0]);
      assert.equal(await page.evaluate(()=>localStorage.getItem('grim-run-caves-attempt-v1')),'untouched');
      assert.deepEqual(errors,[]);
      console.log(end.version,hard?'Hard':'Normal','clear, receipt and replay passed',end.crush,'clutches.');
    }finally{await ctx.close();}
  }
};
