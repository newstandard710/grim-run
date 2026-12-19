'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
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
      return {version:GRIM_CONFIG.version,hp:p.hp,m:s.distance,on:c.shieldTurn,phase:b?.phase,ms:b?.ms,
        boss:b?.hp,force:b?.force,keeper:b?.keeper,x:p.x,turns:p.shieldTurns||0,gold:s.goldCollected};
    });
    const audio=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('turn-')).map(a=>a.name));
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');
    };
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),before);
    };
    const lock=async label=>{
      const b=await h.untilBossPhase(page,'brace',250);
      assert(!b.rung);
      assert.match(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.art.label.text),/^CUT RING OR/);
      await shot('ring'+label);
      if(process.argv.includes('--timing')&&label!=='retry')await timing(page);
      await observe(page);await tap('attack-btn');await frames(16);
      const r=await read();assert.equal(r.phase,'bind',JSON.stringify(r));
      assert.deepEqual(await audio(),hard?[]:['turn-lock']);
      await shot('bind'+label);
    };
    const turn=async court=>{
      const touch=await ctx.newCDPSession(page);
      const send=async(type,control)=>{
        const touchPoints=control?[await h.controlPoint(page,control)]:[];
        await touch.send('Input.dispatchTouchEvent',{type,touchPoints});
        if(type==='touchMove')await page.evaluate(()=>new Promise(requestAnimationFrame));
      };
      try{
        if(court===2){
          await h.holdControl(page,'right',11);
          const {force}=await read();assert(force>0&&force<1);
          await reload();await observe(page);
        }
        await send('touchStart','right');await h.untilBossPhase(page,'lever',120);
        await shot('gold'+court);
        await send('touchMove','left');await frames(13);
        assert.equal((await read()).phase,'turn');await shot('throw'+court);
      }finally{await send('touchEnd');await touch.detach();}
      if(court===2){
        assert.deepEqual(await audio(),hard?[]:['turn-gold','turn-fling']);
        await reload();await observe(page);
      }
      await h.untilBossPhase(page,court===2?'struck':'fall',100);await shot('slam'+court);
      const r=await read();assert.deepEqual([r.hp,r.boss,r.turns],[3,3-court,court-1]);
      assert.deepEqual(await audio(),hard?[]:court===2?['turn-impact']:['turn-lock','turn-gold','turn-fling','turn-impact']);
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Supply only the unlocks. Start a fresh, ordinary Campaign from Home.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        lava:{cleared:true},...(hard?{finalRealm:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();const skip=page.getByRole('button',{name:'SKIP',exact:true});
      await skip.waitFor();await shot('lesson');await skip.tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await h.touchApproach(page);
      const arrival=await read();console.log('Arrival',arrival);
      assert.deepEqual([arrival.on,arrival.hp,arrival.boss],[true,3,3]);
      await h.breachGate(page,1);await tap('attack-btn');await h.untilBossPhase(page,'struck');
      await lock(2);await turn(2);
      await h.breachGate(page,3);await lock(3);
      // Holding forward through gold loses the lock. The next guard changes height.
      await h.holdControl(page,'right','slip');await shot('slip');
      const miss=await read();assert.deepEqual([miss.boss,miss.turns,miss.hp],[1,1,3]);
      await lock('retry');await turn(3);
      const end=await read(),bank=(await h.wallet(page)).souls;
      assert.equal(end.gold,arrival.gold);await frames(90);
      await tap('forest-story-skip');await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),/Shield Turns 2/);
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('receipt');
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const retry=await read();assert.deepEqual([retry.m,retry.turns],[0,0]);
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear and replay',end);
    }catch(e){console.error('Last frame',await read(),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Replay the live brace with the ordinary Scythe and movement update. The
// clocks, art contacts, player and boss all start on the same frame.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),save=c.save,draw=s.drawScene;
    const levels=s.powerManager.levels,old={...levels},failures=[],ui=s.ui;
    let wins=0,misses=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const slow of [0,4])for(const cleave of [0,3])
      for(const dir of [-1,1])for(const delay of [80,265,480,'early','late']){
        s.applyRewindSnapshot(base);
        const b=c.guardian,p=s.player,f=c.encounter,dt=1000/hz;
        if(dir>0){
          b.keeper=b.from=1-b.keeper;b.dir=dir;b.facing=-dir;b.stop=1-b.stop;
          p.x=f.world(b,.68);
        }
        levels.soulCleave=cleave;levels.deathsDelay=slow;
        if(slow)p.slowMs=1300;
        draw.call(s);s.attack();
        let axis=0;
        Object.defineProperty(ui,'arenaDirection',{configurable:true,get:()=>axis});
        for(let i=0;i<hz*6;i++){
          axis=b.phase==='bind'?(delay==='early'?dir:-dir):
            b.phase==='lever'&&b.ms>=delay?dir:0;
          if(['slip','struck','fall','rush'].includes(b.phase))break;
          s.update(0,dt);
        }
        const expected=Number(typeof delay==='number');
        if(b.hp!==base.guardian.hp-expected||p.hp!==3||
          (p.shieldTurns||0)!==(base.player.shieldTurns||0)+expected||
          b.phase!==(expected?(b.hp?'struck':'fall'):'slip')){
          failures.push({hz,slow,cleave,dir,delay,hp:b.hp,phase:b.phase});
        }else if(expected)wins++;else misses++;
      }
    }finally{
      delete ui.arenaDirection;
      Object.assign(levels,old);s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;s.drawScene();
    }
    return {high:base.guardian.high,wins,misses,failed:failures.length,examples:failures.slice(0,5)};
  });
  console.log('Timing',JSON.stringify(result));assert.equal(result.failed,0);
}
