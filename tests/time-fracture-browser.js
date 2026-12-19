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
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian,g=b||p.gate;
      return {on:c.timeFracture,hp:p.hp,m:s.distance,boss:b?.hp,phase:g?.phase,ms:g?.ms,
        cuts:g?.cuts,required:g?.required,earned:p.fractureGold||0,hits:p.fractureHits||0,
        gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount};
    });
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
    async function cut(bit){
      if(bit===1){await tap('attack-btn');await frames(13);return;}
      const touch=await ctx.newCDPSession(page);
      const event=(type,touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
      try{
        const move=await h.controlPoint(page,bit===2?'slide':'jump');
        await event('touchStart',[move]);await frames(bit===2?5:10);
        await event('touchStart',[move,await h.controlPoint(page,'attack',2)]);
        await frames(13);
      }finally{await event('touchEnd',[]);await touch.detach();}
    }
    async function freeze(name,bits){
      const before=await read();
      await shot(name+'-aim');await observe(page);
      await tap('crossbow-btn');await frames(16);
      const stopped=await read();
      assert.equal(stopped.phase,'fracture',JSON.stringify(stopped));
      assert.equal(stopped.required,bits.reduce((mask,b)=>mask|b,0));
      await shot(name+'-stop');
      if(name==='last'&&process.argv.includes('--timing'))await timing(page);
      let mask=0;
      for(const bit of bits){
        await cut(bit);mask|=bit;
        const now=await read();
        assert.deepEqual([now.cuts,now.earned,now.hits,now.boss],[mask,before.earned,before.hits,before.boss],JSON.stringify(now));
        await shot(name+'-'+mask);
        if(name==='second'&&bit===bits[0]||name==='arena3'&&mask===7)await reload();
        if(now.phase!=='shatter')await frames(bit===4?32:17);
      }
      assert.equal((await read()).phase,'shatter');
      await frames(19);
      const after=await read();
      assert.equal(after.hp,3);
      if(before.boss){
        assert.deepEqual([after.boss,after.hits,after.gold],[before.boss-1,before.hits+1,before.gold]);
      }else{
        const gain=mask===7?2:1;
        assert.deepEqual([after.earned,after.coins,after.gold],[before.earned+gain,before.coins+gain,before.gold+gain]);
      }
      if(name==='first'){
        const sounds=await page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('fracture-')).map(a=>a.name));
        assert.deepEqual(sounds,hard?[]:['fracture-stop','fracture-release','fracture-break']);
      }
      await shot(name+'-result');
      console.log(name,mask,after.hp,after.earned,after.hits);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Seed only previous wins. Enter on the regular Campaign buttons.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        lava:{cleared:true},...(hard?{finalRealm:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();const skip=page.getByRole('button',{name:'SKIP',exact:true});
      await skip.waitFor();await shot('lesson');await skip.tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,155);assert((await read()).on);
      await freeze('first',[1]);
      await h.touchApproach(page,868);await freeze('second',hard?[2,1]:[1,2]);
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,2390);await freeze('third',hard?[4,2]:[2,4]);
      await h.touchApproach(page,6230);await freeze('last',hard?[4,1,2]:[1,2,4]);
      await h.touchApproach(page);
      const arrival=await read();console.log('Arrival',arrival);
      assert.deepEqual([arrival.earned,arrival.boss,arrival.hp],[5,3,3]);
      await h.breachGate(page,1);await tap('attack-btn');await h.untilBossPhase(page,'struck');
      await h.untilBossPhase(page,'brace',145);
      await freeze('arena2',hard?[1,2]:[4,1]);
      await h.breachGate(page,3);await h.untilBossPhase(page,'brace',145);
      await freeze('arena3',hard?[2,4,1]:[4,2,1]);
      const end=await read(),bank=(await h.wallet(page)).souls;
      assert.deepEqual([end.hits,end.hp,end.boss,end.gold],[2,3,0,arrival.gold]);
      await frames(95);await tap('forest-story-skip');await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),/Time Fracture · 5 Gold · 2 Keeper hits/);
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('receipt');
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert.deepEqual([replay.m,replay.earned,replay.hits],[0,0,0]);
      await h.touchApproach(page,155);await tap('crossbow-btn');await frames(125);
      const miss=await read();assert.deepEqual([miss.phase,miss.hp,miss.earned],['warning',3,0]);
      await h.touchApproach(page,180);
      const recovered=await read();assert.deepEqual([recovered.hp,recovered.earned],[3,0]);
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear, replay and recovery',end);
    }catch(e){console.error('Last frame',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Branch from a real stop. Exercise all six orders with the registered
// weapons, including taking off immediately after letting go of Slide.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),save=c.save,draw=s.drawScene;
    const levels=s.powerManager.levels,old={...levels},kit=s.runLoadout.levels,prior={...kit};
    const failures=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const jump of [0,1,2,3])for(const cleave of [0,3])
      for(const order of ['124','142','214','241','412','421']){
        s.applyRewindSnapshot(base);
        const p=s.player,dt=1000/hz;
        const wait=ms=>{for(let i=0;i<Math.round(ms/dt);i++)s.update(0,dt);};
        kit.deathsLeap=jump;levels.soulCleave=cleave;
        let mask=0;
        for(const bit of Array.from(order,Number)){
          if(bit===2){s.startSlide();wait(80);}
          if(bit===4){s.jump();wait(150);}
          draw.call(s);s.attack();wait(220);
          mask|=bit;
          if(bit===2)s.endSlide();
          if(bit===4)s.jumpEnd();
          if(p.gate?.cuts!==mask){
            failures.push({hz,jump,cleave,order,mask,cuts:p.gate?.cuts,phase:p.gate?.phase});
            break;
          }
          if(mask!==7)wait(bit===4?680:260);
        }
        wait(460);
        if(p.fractureGold!==base.player.fractureGold+2||p.hp!==base.player.hp)
          failures.push({hz,jump,cleave,order,gold:p.fractureGold});
        trials++;
      }
    }finally{
      Object.assign(levels,old);Object.assign(kit,prior);
      s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {trials,failed:failures.length,examples:failures.slice(0,6)};
  });
  console.log('Timing',JSON.stringify(result));
  assert.deepEqual([result.trials,result.failed],[144,0]);
}
