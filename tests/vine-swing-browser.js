'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const lash=process.argv.includes('--vine-lash');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({hasTouch:true,viewport,reducedMotion:hard?'reduce':'no-preference',
      ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const frames=n=>h.advance(page,'frames',n);
    const tap=id=>page.locator('#'+id).tap();
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+(lash?'-lash-':'-vine-')+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {version:GRIM_CONFIG.version,enabled:s.campaign.vineSwing,hp:p.hp,gold:s.goldCollected,souls:s.soulCount,
        loose:s.coins.filter(q=>q.interval!=null&&!q.taken).map(q=>q.x),
        lashes:p.vineLashes||0,lash:p.lash,count:p.vineCatches||0,best:p.vineBest||0,ground:p.grounded,fall:s.fallCount,
        x:p.x,y:p.y,time:s.elapsed,m:s.distance,v:p.vine,cue:s.ui.trailWarning,control:s.ui.lessonControl};
    });
    async function reload(){
      const before=await read();
      await tap('pause-btn');await h.boot(page);
      if(!hard)await h.restoreForest(page);
      else{
        await h.openChapters(page);await page.locator('#forest-hard').check();
        await page.getByRole('button',{name:'RESUME FOREST HARD'}).tap();
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      }
      await h.resume(page);
      const after=await read();
      for(const k of ['x','y','time','v','lash','lashes','count','best','gold','enabled'])assert.deepEqual(after[k],before[k],k);
    }
    const wait=control=>page.evaluate(control=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<95;i++){
          if(control==='land'?s.player.grounded:s.ui.lessonControl===control)return;
          s.update(0,1000/60);
        }
        throw Error('Missing '+control+' cue at '+s.distance);
      }finally{s.drawScene=draw;s.drawScene();}
    },control);
    try{
      await h.boot(page);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      let count=0;
      for(const [i,m] of [257,789,2251].entries()){
        await h.touchApproach(page,m-25);
        if(await page.locator('#vendor-intro-skip').isVisible()){
          await tap('vendor-intro-skip');
          await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
          await h.touchApproach(page,m-25);
        }
        const before=await read();
        console.log('Approach',hard,m,JSON.stringify(before));
        assert(before.enabled&&before.hp===3&&before.ground);
        if(!lash&&process.argv.includes('--timing'))await timing(page,i);
        if(!i)await observe(page);
        await wait('jump');await frames(5);await shot(m+'-jump');
        await h.holdControl(page,'jump',14);
        for(let j=0;j<=i;j++){
          await wait('attack');await frames(4);
          await shot(m+'-cut-'+j);
          await tap('attack-btn');await frames(13);
          const hook=await read();
          assert.equal(hook.count,++count,JSON.stringify(hook));
          assert.equal(hook.v.index,j);
          await shot(m+'-hook-'+j);
          if(!lash&&(i===1&&j===0||i===2&&j===2))await reload();
        }
        if(lash){
          if(process.argv.includes('--timing'))await require('./vine-lash-browser.js')(page,i);
          await wait('attack');await frames(5);await shot(i+'-ready');
          assert.match((await read()).cue,/Lash the hornet/);
          if(hard)await page.keyboard.press('a');else await tap('attack-btn');
          await frames(13);await shot(i+'-pull');
          const pull=await read();
          assert(pull.v?.pull!=null&&!pull.v.released,JSON.stringify(pull));
          assert.equal(pull.lashes,i);
          if(i===1)await reload();
        }
        await wait('land');
        const landed=await read();
        console.log('Landing',hard,m,JSON.stringify(landed));
        // A loose pickup near the landing can also enter the ordinary wallet.
        const loose=before.loose.filter(x=>x>before.x-34&&!landed.loose.includes(x)).length;
        assert.deepEqual([landed.best,landed.hp,landed.fall,landed.gold-before.gold-loose],[i+1,3,0,i+1+Number(lash)]);
        assert.equal(landed.lashes,lash?i+1:0);
        if(!i)assert.equal(await page.evaluate(()=>cueAudit.starts.filter(a=>a.name==='vine-1'&&a.peak>0).length),hard?0:1);
        if(lash&&!i){
          const sounds=await page.evaluate(()=>cueAudit.starts.filter(a=>a.name.startsWith('lash-')&&a.peak>0).map(a=>a.name));
          assert.deepEqual(sounds,hard?[]:['lash-snap','lash-hit']);
        }
        if(lash&&i===2){
          await reload();await frames(17);await shot('branch');
          const impact=await read();
          assert(impact.lash?.burst!=null,JSON.stringify(impact));
          assert.notEqual(impact.control,'slide','no Slide cue after the branch breaks');
          assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].obstacles.some(o=>o.type==='branch'&&!o.destroyed)),false);
        }
      }
      await h.runForest(page);
      const arrival=await read();console.log('Guardian',JSON.stringify(arrival));
      assert.deepEqual([arrival.hp,arrival.count,arrival.best,arrival.souls],[3,6,3,2]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      await shot('clear');
      if(lash)assert.match(await page.locator('#campaign-detail').innerText(),/Vine Lash · 3 Gold/);
      assert.match(await page.locator('#campaign-detail').innerText(),/Vine Swings 6 · Best chain 3/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(!hard)assert.equal((await h.soulResult(page)).Wallet,'5');
      else assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).count,0);
      assert.equal((await read()).lashes,0);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
    }finally{await ctx.close();}
  }
};

// Compare the full chain, a missed final cut and the untouched route.
// Restore the same approach and let real physics resolve every landing.
async function timing(page,row){
  const report=await page.evaluate(row=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),draw=s.drawScene,save=c.save;
    const powers=s.powerManager.levels,old={...powers},rank=s.runLoadout.levels.deathsLeap;
    const book=structuredClone(c.recording),errors=[];
    let chains=0,misses=0,skips=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const leap of [0,3])for(const cleave of [0,3])
        for(const lag of [0,75,140])for(const mode of ['chain','delay','miss','skip']){
          s.applyRewindSnapshot(base);
          const dt=1000/hz,p=s.player;
          s.runLoadout.levels.deathsLeap=leap;powers.soulCleave=cleave;
          powers.deathsDelay=mode==='delay'?4:0;
          if(mode==='delay'){p.slowMs=1550;s.update(0,dt);}
          const initial=p.vineCatches||0;
          const tick=()=>s.update(0,dt);
          const wait=()=>{for(let n=0;n<Math.round(lag/dt);n++)tick();};
          const count=()=>(p.vineCatches||0)-initial;
          const full=mode==='chain'||mode==='delay';
          const want=full?row+1:mode==='skip'?0:row;
          const fail=why=>errors.push({why,hz,leap,cleave,lag,mode,count:count(),m:s.distance,hp:p.hp,
            gold:s.goldCollected-base.goldCollected});
          if(mode==='skip'){
            for(let n=0;n<hz*2&&s.distance<base.distance+27;n++)tick();
          }else{
            for(let i=0;i<hz&&s.ui.lessonControl!=='jump';i++)tick();
            wait();s.jump();
            for(let i=0;i<hz*4&&!p.grounded;i++){
              if(s.ui.lessonControl==='attack'&&count()<want){
                wait();s.attack();
              }
              tick();
            }
            s.jumpEnd();
          }
          const loose=base.coins.filter(o=>o.interval!=null&&!o.taken&&o.x>base.player.x-34&&
            !s.coins.some(q=>q.x===o.x&&!q.taken)).length;
          if(count()!==want||!p.grounded||p.hp!==3||s.goldCollected-base.goldCollected-loose!==(full?row+1:0)){
            fail('landing');continue;
          }
          const obstacle=row===1?823:2318;
          if(row&&!full){
            const lead=row===1 ? .17 : .29;
            for(let n=0;n<hz*6&&(obstacle-s.distance)*12>s.speed*lead;n++)tick();
            if(s.distance>obstacle-3)fail('no recovery');
            s.jump();
            for(let n=0;n<hz*2&&!p.grounded;n++)tick();
            s.jumpEnd();
          }
          if(p.hp!==3||s.fallCount||row&&s.distance<obstacle+7)fail('crossing');
          if(full)chains++;
          else if(mode==='miss')misses++;
          else skips++;
        }
    }finally{
      s.applyRewindSnapshot(base);Object.assign(powers,old);s.runLoadout.levels.deathsLeap=rank;
      c.recording=book;c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {chains,misses,skips,failed:errors.length,errors:errors.slice(0,8)};
  },row);
  console.log('Timing',row,JSON.stringify(report));
  assert.equal(report.failed,0);
}
