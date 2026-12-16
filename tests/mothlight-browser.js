'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

async function enter(page,h,hard){
  await h.boot(page);
  if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
    JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
  await h.openChapters(page);
  if(hard)await page.locator('#forest-hard').check();
  await page.locator('#campaign-primary').tap();
  if(!hard)await page.locator('#forest-story-skip').tap();
  await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
}
async function approach(page,h,m){
  await h.touchApproach(page,m-15);
  if(await page.locator('#vendor-intro-skip').isVisible()){
    await page.locator('#vendor-intro-skip').tap();
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
    await h.touchApproach(page,m-15);
  }
}
const read=page=>page.evaluate(()=>{
  const s=grimRun.scene.scenes[0],p=s.player,b=s.campaign.guardian;
  return {version:GRIM_CONFIG.version,hp:p.hp,gold:s.goldCollected,souls:s.soulCount,
    seconds:s.elapsed,m:s.distance,moth:p.moth,rescues:p.rescues||0,echoHits:p.echoHits||0,
    boss:b?.hp,phase:b?.phase,ms:b?.ms,echoMs:b?.echoMs};
});
const wait=(page,event)=>page.evaluate(event=>{
  const s=grimRun.scene.scenes[0],draw=s.drawScene;
  try{
    s.drawScene=()=>{};
    for(let i=0;i<300&&s.state==='playing';i++){
      const b=s.campaign.guardian,a=s.player.moth;
      if(event==='echo'&&b?.echoMs>0)return;
      if(event==='turn'&&a?.turned)return;
      if(event==='freed'&&a?.launch!=null)return;
      if(event===s.ui.lessonControl&&a)return;
      s.update(0,1000/60);
    }
    throw Error('Missing '+event+' at '+s.distance+' m, '+JSON.stringify(s.player.moth)+' '+JSON.stringify(s.campaign.guardian));
  }finally{s.drawScene=draw;s.drawScene();}
},event);

module.exports=async(browser,h)=>{
  const original=h.url.search;
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({hasTouch:true,viewport,reducedMotion:hard?'reduce':'no-preference',
      ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
    const page=await ctx.newPage(),errors=[],sounds=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=name=>page.locator('#'+name+'-btn').tap({timeout:4500});
    const frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-moth-'+name+'.png'});
    };
    const collect=async()=>sounds.push(...await page.evaluate(()=>cueAudit.starts.filter(c=>c.name.startsWith('moth-')&&c.peak>0).map(c=>c.name)));
    const restore=async()=>{
      const before=await read(page);
      await collect();await tap('pause');await h.boot(page);
      if(hard){
        await h.openChapters(page);await page.locator('#forest-hard').check();
        await page.getByRole('button',{name:'RESUME FOREST HARD'}).tap();
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      }else await h.restoreForest(page);
      await h.resume(page);
      assert.deepEqual(await read(page),before);
      await observe(page);
    };
    try{
      if(!hard){h.url.searchParams.set('playtest','forest');h.url.searchParams.set('session','moth-test');}
      await enter(page,h,hard);
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      for(const [i,m] of [635,1095,1760].entries()){
        await approach(page,h,m);
        assert.equal((await read(page)).moth?.meters,m);
        await wait(page,'attack');await frames(7);await shot(m+'-trap');await tap('attack');
        await wait(page,'freed');
        if(!i)await restore();
        if(i>0){
          await wait(page,'slide');await frames(8);await shot(m+'-low');
          await h.holdControl(page,'slide',i===2?()=>wait(page,'turn'):32);
        }
        if(i!==1){
          await wait(page,'jump');await frames(9);await shot(m+'-high');
          await h.holdControl(page,'jump',25);
        }
        const state=await read(page);
        assert.deepEqual([state.hp,state.rescues],[3,i+1],JSON.stringify(state));
        await shot(m+'-caught');
      }
      await h.runForest(page);
      const arrival=await read(page);
      console.log('Arrival',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.souls,arrival.gold,arrival.phase,arrival.rescues],[3,2,23,'arrival',3]);
      await h.checkArenaLayout(page);
      await h.untilBossPhase(page,'wind',220);
      const towardVine=await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],f=s.campaign.encounter;
        return Math.round((f.vinePoint(s.campaign.guardian,0).x-60-s.player.x)*60/f.moveSpeed());
      });
      if(towardVine)await h.holdControl(page,towardVine>0?'right':'left',Math.abs(towardVine));
      await frames(3);
      await tap('attack');
      await h.untilBossPhase(page,'open',300);
      assert.equal((await read(page)).hp,3);
      const move=await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],f=s.campaign.encounter,b=s.campaign.guardian;
        return Math.round((f.heart(b).x+b.dir*54-s.player.x)*60/f.moveSpeed());
      });
      if(move)await h.holdControl(page,move>0?'right':'left',Math.abs(move));
      await frames(3);await shot('open');await tap('attack');await wait(page,'echo');
      await frames(5);await shot('echo');const before=await read(page);
      assert.equal(before.echoHits,0);
      await restore();await frames(14);await shot('impact');
      const after=await read(page);
      assert.deepEqual([after.echoHits,after.boss],[1,before.boss-1]);
      await h.defeatGuardian(page);
      const result=await read(page);console.log('Guardian',hard,result);
      assert.equal(result.hp,3);
      assert(result.echoHits>=2&&result.echoHits<=3);
      await collect();
      if(hard)assert.deepEqual(sounds,[]);
      else for(const cue of ['free','catch','rise','echo'])assert(sounds.includes('moth-'+cue),JSON.stringify(sounds));
      await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await page.locator('#forest-story-skip').tap();
      await shot('clear');
      assert.match(await page.locator('#campaign-detail').innerText(),/Moths saved 3\/3 · Echo hits [23]/);
      if(!hard){
        assert.equal((await h.soulResult(page)).Wallet,'5');
        const progress=await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)));
        assert(progress.foothillsUnlocked);
        assert.deepEqual(progress.forestStudy[0].choices.filter(c=>c.action==='Moth caught').map(c=>c.at),[635,1095,1760]);
        await page.getByRole('button',{name:'REPLAY FOREST'}).tap();
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
        assert.deepEqual([(await read(page)).rescues,(await read(page)).echoHits],[0,0]);
        await h.touchApproach(page,673);
        const miss=await read(page);
        assert.deepEqual([miss.hp,miss.rescues,miss.moth?.done],[3,0,'miss']);
      }
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
    }finally{h.url.search=original;await ctx.close();}
  }
};

// Branch the actual run at each marked tree. The same snapshot must support
// a catch, a skipped chase, and a slide that misses the last jump.
module.exports.timing=async(browser,h)=>{
  let failures=0;
  for(const hard of [false,true]){
    const ctx=await browser.newContext({hasTouch:true,viewport:{width:680,height:320}});
    const page=await ctx.newPage();
    try{
      await enter(page,h,hard);
      await page.evaluate(()=>document.getElementById('mute-actions').click());
      for(const m of [635,1095,1760]){
        await approach(page,h,m);
        const result=await page.evaluate(m=>{
          const s=grimRun.scene.scenes[0],snapshot=s.worldSnapshot(),draw=s.drawScene;
          const loadout=s.runLoadout.levels,powers=s.powerManager.levels;
          const rank=loadout.deathsLeap,slow=powers.deathsDelay;
          const errors=[],stats={caught:0,skipped:0};
          let recovery=Infinity;
          try{
            s.drawScene=()=>{};
            for(const fps of [30,60,120])for(const leap of [0,1,2,3])for(const delay of [0,1,2,3,4])
              for(const reaction of [0,120,220,null,...(m===1760?['low']:[])]){
                s.applyRewindSnapshot(snapshot);
                loadout.deathsLeap=leap;powers.deathsDelay=delay;
                const p=s.player,dt=1000/fps;
                const frame=()=>s.update(0,dt);
                const fail=reason=>errors.push({m,fps,leap,delay,reaction,reason,distance:s.distance,moth:p.moth});
                const until=fn=>{
                  for(let i=0;i<fps*5&&s.state==='playing';i++){
                    if(fn())return true;
                    if(p.moth?.done||!p.moth)return false;
                    frame();
                  }
                  return false;
                };
                const respond=control=>{
                  if(!until(()=>s.ui.lessonControl===control))return false;
                  const ms=typeof reaction==='number'?reaction:120;
                  for(let i=0;i<Math.round(ms/dt);i++)frame();
                  return true;
                };
                if(respond('attack'))s.attack();
                if(!until(()=>p.moth?.launch!=null)){fail('cut');continue;}
                if(reaction!==null){
                  if(m!==635&&respond('slide')){
                    s.startSlide();
                    until(()=>p.moth.turned||p.moth.done);
                    s.endSlide();
                  }
                  if(m!==1095&&reaction!=='low'&&respond('jump'))s.jump();
                }
                until(()=>p.moth.done);
                const catchIt=typeof reaction==='number';
                if(p.hp!==3||p.moth?.done!==(catchIt?'caught':'miss')||
                   (p.rescues||0)!==Number(catchIt)){fail('catch');continue;}
                if(catchIt)stats.caught++;else stats.skipped++;
                for(let i=0;i<fps*2&&!p.grounded;i++)frame();
                if(m===1760)recovery=Math.min(recovery,(s.startX+1830*GRIM_CONFIG.pxPerMeter-p.x)/s.speed);
              }
          }finally{
            loadout.deathsLeap=rank;powers.deathsDelay=slow;
            s.applyRewindSnapshot(snapshot);s.drawScene=draw;s.drawScene();
          }
          return {stats,recovery,count:errors.length,examples:errors.slice(0,3)};
        },m);
        console.log(JSON.stringify({hard,m,...result}));failures+=result.count;
      }
    }finally{await ctx.close();}
  }
  assert.equal(failures,0);
};
