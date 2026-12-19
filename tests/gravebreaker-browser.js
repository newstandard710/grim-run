'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','foothills');
  h.url.searchParams.set('session','breaker');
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
      const s=grimRun.scene.scenes[0],p=s.player;
      return {m:s.distance,hp:p.hp,coins:s.coinCount,gold:s.goldCollected,souls:s.soulCount,
        rocks:p.rocksSplit||0,damage:p.breakerDamage||0,a:p.breaker,b:s.campaign.guardian??null,
        enabled:s.campaign.gravebreaker,state:s.state,warning:s.ui.trailWarning,control:s.ui.lessonControl};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#foothills-hard').check();
      await tap('campaign-secondary');
    };
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      const after=await read();
      for(const k of ['a','b','hp','coins','m','rocks','damage','enabled'])assert.deepEqual(after[k],before[k],k);
    };
    const charge=async(name,lag=6)=>{
      await h.holdControl(page,'attack',async()=>{
        const n=await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0];
          for(let i=0;i<100;i++){
            if(s.ui.trailWarning==='Release Cut now')return i;
            s.update(0,1000/60);
          }
          throw Error('No release at '+s.distance+' / '+s.ui.trailWarning);
        });
        assert(n>=14);
        await frames(lag);
        const a=await read();
        assert(a.a?.lit&&a.control==='attack'&&a.warning==='Release Cut now',JSON.stringify(a));
        if(name)await shot(name+'-release');
      });
      const queued=await read();
      assert(queued.a?.queued);
      assert(!queued.control);
      if(name==='first'||name==='fist')await reload();
      await frames(20);
      if(name)await shot(name+'-impact');
      assert.equal((await read()).hp,3);
    };
    try{
      await h.boot(page);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({foothills:{cleared:true,bonus:3,bonusTotal:3}})));
      await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      const rocks=[58,482,1138,1910,3110];
      for(const [i,m] of rocks.entries()){
        await h.touchApproach(page,m-24);
        if(await page.locator('#vendor-intro-skip').isVisible()){
          await tap('vendor-intro-skip');await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
          await h.touchApproach(page,m-24);
        }
        const before=await read();
        console.log('Approach',before.m,before.hp,before.warning);
        assert(before.enabled&&before.hp===3&&before.control==='attack',JSON.stringify(before));
        if(process.argv.includes('--timing'))await timing(page);
        if(i===1)await observe(page);
        if(i===0)await shot('approach');
        await charge(i===0?'first':i===1?'second':null);
        const after=await read();
        assert.deepEqual([after.rocks,after.gold,after.coins],[i+1,before.gold+1,before.coins+1]);
        if(i===1){
          const cues=await page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('breaker-')).map(a=>a.name));
          assert.deepEqual(cues,hard?[]:['breaker-ready','breaker-split']);
        }
      }
      await h.touchApproach(page);
      const entry=await read(),hp=hard?10:8;
      console.log('Arrival',entry);
      assert.deepEqual([entry.hp,entry.rocks,entry.b.hp],[3,5,hp]);
      const balance=(await h.wallet(page)).souls;
      let blows=0;
      while((await read()).b.hp&&blows++<12){
        const b=await h.untilBossPhase(page,'wind');
        if(b.attack==='ridge'){
          await frames(5);
          if(b.pass===1&&process.argv.includes('--timing'))await timing(page);
          await charge(blows===1?'fist':null);
          const hit=await read();
          assert.equal(hit.b.phase,'stagger');
          assert.equal(hit.b.hp,Math.max(0,b.hp-2));
          assert(!hit.b.follow);
          if(!hit.b.hp)break;
          if(hit.b.hp<=2&&!hit.b.split){
            await h.untilBossPhase(page,'fracture');continue;
          }
        }else{
          await h.untilBossPhase(page,'strike');
          await h.holdControl(page,'slide',b.follow?'link':'open');
          if(b.follow)continue;
        }
        await h.untilBossPhase(page,'open',210);
        for(let i=0;i<(b.attack==='ridge'?2:1)&&(await read()).b.phase==='open';i++){
          await tap('attack-btn');await frames(26);
        }
      }
      const finish=await read();
      assert.equal(finish.b.hp,0);assert.equal(finish.hp,3);assert(finish.damage>=2);
      await frames(145);
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Gravebreaker · 5 rocks · '+finish.damage+' damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      await shot('clear');
      await page.getByRole('button',{name:/REPLAY FOOTHILLS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.advance(page,'meters',34);
      await h.holdControl(page,'attack',6);
      await h.advance(page,'meters',51);
      await h.holdControl(page,'jump',26);
      await h.advance(page,'meters',67);
      const retry=await read();
      assert.deepEqual([retry.hp,retry.gold,retry.rocks,retry.damage,retry.a],[3,0,0,0,undefined]);
      assert.deepEqual(errors,[]);
      console.log('Passed',viewport,'5 breaks,',finish.damage,'damage, reloads, reward, replay and early release into jump.');
    }catch(e){console.error('Last frame',await read(),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Exercise the real collision sweep, including both edges of the highlighted
// release and the ordinary jump after an early let-go. Restore the approach
// from world snapshots so each trial begins on the same terrain.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,draw=s.drawScene,save=c.save;
    const base=s.worldSnapshot(),powers=s.powerManager.levels,old={...powers};
    const boss=!!c.guardian,errors=[];
    let runs=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const rank of [0,3])for(const slow of [false,true])
        for(const lag of [0,125,255,'edge','early']){
          s.applyRewindSnapshot(base);
          const p=s.player,dt=1000/hz,step=()=>s.update(0,dt);
          powers.soulCleave=rank;powers.deathsDelay=slow?4:0;
          if(slow)s.activateSlowTime();
          const gold=s.goldCollected,count=p.rocksSplit||0,before=c.guardian?.hp;
          s.attack();
          const t=()=>c.encounter.breaker.target();
          for(let i=0;i<4*hz&&!p.breaker?.lit;i++)step();
          if(!p.breaker?.lit)throw Error('Missing gold at '+s.distance);
          if(lag==='edge'){
            const rate=()=>p.slowMs>0?s.powerManager.slowEffect().multiplier:1;
            while((boss?c.encounter.duration(c.guardian)-c.guardian.ms-135:
              (t().id-p.x-82)*1000/s.speed)>dt*rate()+.001)step();
          }else if(lag==='early'){
            s.applyRewindSnapshot(base);
            if(slow)s.activateSlowTime();
            s.attack();step();
          }else for(let i=0;i<Math.round(lag/dt);i++)step();
          const at=t()?.id,release=s.distance,lit=s.player.breaker?.lit;
          s.attackEnd();
          if(lag==='early'){
            for(let i=0;i<hz*5&&
              (boss?c.guardian.phase==='wind':at-s.player.x>s.speed*.28);i++)step();
            s.jump();
          }
          for(let i=0;i<hz*1.3;i++)step();
          const d=lag==='early'?0:1;
          const ok=boss?before-c.guardian.hp===2*d:
            (s.player.rocksSplit||0)-count===d&&s.goldCollected-gold===d;
          if(!ok||s.player.hp!==3||s.player.breaker)
            errors.push({hz,rank,slow,lag,release,lit,hp:s.player.hp,gold:s.goldCollected-gold,b:c.guardian});
          runs++;
        }
    }finally{
      Object.assign(powers,old);s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {runs,failed:errors.length,examples:errors.slice(0,5)};
  });
  console.log('Timing',JSON.stringify(result));
  assert.equal(result.failed,0);
}
