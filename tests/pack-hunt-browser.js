'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-pack');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    async function shot(name){
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    }
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {enabled:!!c.packHunt,m:s.distance,hp:p.hp,boss:b?.hp,phase:b?.phase,pack:p.pack,warning:s.ui.trailWarning,option:s.ui.trailResult,
        gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,earned:p.packGold||0,damage:p.packDamage||0};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#tundra-hard').check();
      await tap('campaign-tundra');
    }
    async function reload(){
      const old=await read();await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);assert.deepEqual(await read(),old);
    }
    const press=key=>hard?page.keyboard.press(key==='jump'?'Space':'a'):tap(key+'-btn');
    const until=(event,index=0)=>page.evaluate(({event,index})=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<270&&s.state==='playing';i++){
          const a=s.player.pack;
          if(event==='end'&&!a)return;
          if(event==='first'&&a?.index===index&&a.ms>=150)return;
          if(event==='gold'&&s.ui.trailWarning.endsWith(' now!'))return;
          if(event==='hit'&&a?.result!=null)return;
          s.update(0,1000/60);
        }
        throw Error('Missing '+event+' at '+s.distance+' / '+s.ui.trailWarning);
      }finally{s.drawScene=draw;s.drawScene();}
    },{event,index});
    async function hunt(name,n,miss=-1){
      const start=await read();
      if(name==='third')await observe(page);
      if(name==='first'||name==='crown')await shot(name+'-entry');
      await press('jump');await frames(6);
      if(!before){
        const cue=await read();
        assert.match(cue.warning+' '+cue.option,/Call the wolf/);
      }
      await press('attack');await frames(6);
      if(before){
        assert.equal((await read()).pack,undefined);
        await tap('crossbow-btn');await frames(22);return;
      }
      if(process.argv.includes('--timing')&&['first','third','crown'].includes(name))await timing(page);
      for(let i=0;i<n;i++){
        await until('first',i);
        const state=await read(),wolf=state.warning.startsWith('Jump');
        const one=wolf?'jump':'attack',two=wolf?'attack':'jump';
        assert.match(state.warning,/Send (wolf|blade) first/);
        await shot(name+i+'-start');
        await press(one);await frames(8);
        assert.match((await read()).warning,/Wait/);
        if(name==='first')await reload();
        if(i!==miss){
          await until('gold');await frames(8);
          assert.equal((await read()).warning,(wolf?'Cut':'Jump')+' now!');
          await shot(name+i+'-gold');
        }
        await press(two);await frames(5);
        const mid=await read();
        if(name==='second'&&!i)for(const size of [{width:viewport.height,height:viewport.width},viewport]){
          await page.setViewportSize(size);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
          await frames(0);assert.deepEqual(await read(),mid);await shot('rotate-'+size.width);
        }
        await until('hit');await frames(4);
        const hit=await read();
        assert.equal(hit.pack.result,i!==miss);assert.equal(mid.gold,hit.gold);assert.equal(hit.boss,mid.boss);
        if(name==='crown'&&!i){await shot('impact');await reload();}
        await frames(20);
      }
      await until('end');await frames(1);
      const end=await read(),value=n-Number(miss>=0);
      assert.equal(end.hp,3);
      if(start.boss)
        assert.deepEqual([end.damage,end.boss,end.gold],[start.damage+value,start.boss-value,start.gold]);
      else assert.deepEqual([end.earned,end.gold,end.coins],[start.earned+value,start.gold+value,start.coins+value]);
      if(name==='third'){
        const sounds=await page.evaluate(()=>cueAudit.starts.filter(x=>x.peak>0).map(x=>x.name));
        if(hard)assert.deepEqual(sounds,[]);
        else assert(sounds.includes('twins-latch')&&sounds.includes('wheel-hit'),sounds.join());
      }
      console.log(name,hard,end.m.toFixed(1),end.gold,end.earned,end.boss,end.damage,end.phase);
    }
    async function counter(name,strong=hard){
      await h.untilBossPhase(page,'flight',50);
      await hunt(name,Math.min((await read()).boss,strong?4:3));
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.123.0':'0.144.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothills:{cleared:true},tundraUnlocked:true,
        ...(hard?{tundra:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,45);await frames(13);
      assert.equal((await read()).enabled,!before);
      await hunt('first',1);
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,1330);await frames(12);await hunt('second',2);
      await h.touchApproach(page,2875);await frames(12);await hunt('third',3);
      await h.touchApproach(page);
      const arrival=await read(),hp=hard?9:7;
      console.log('Arrival',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,hp,before?0:6,2]);
      if(before)continue;
      const bank=(await h.wallet(page)).souls;
      await counter('crown');await counter('again');await counter('finish');
      await frames(90);await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Pack Hunt 6 Gold, '+hp+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).cavesUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY TUNDRA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,45);await frames(13);await hunt('miss',1,0);
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,1330);await frames(12);await hunt('retry',2,1);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-tundra-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).packHunt);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=tundra]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.wispDuel);
          await counter('battle',strong);
          await counter('rematch',strong);await counter('last',strong);
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
      }
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','passed');
    }catch(e){
      console.error('Last frame',await read().catch(()=>null),errors);
      await shot('error').catch(()=>{});throw e;
    }
    finally{await ctx.close();}
  }
};

// Replay the first pincer from a real approach. Check both the launch
// window and restoring a committed pair before the impact is paid out.
async function timing(page){
  const trials=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),levels=s.powerManager.levels;
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,old=levels.deathsDelay;
    const pending=c.pendingFeedback.length;
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const wait of [0,250])
      for(const mode of ['early','first','middle','late']){
        s.applyRewindSnapshot(base);levels.deathsDelay=slow;s.player.slowMs=slow?1600:0;
        const a=()=>s.player.pack,tick=()=>s.update(0,1000/hz);
        const until=fn=>{for(let i=0;i<hz*6;i++){if(fn())return;tick();}throw Error('Missed '+mode);};
        const wolf=()=>s.jump(),blade=()=>s.attack();
        until(()=>a().ms>=wait);
        const left=a().track!==3;
        (left?wolf:blade)();
        if(mode!=='early')until(()=>c.encounter.pack.cue().text.endsWith(' now!'));
        const delay=mode==='late'?600:mode==='middle'?180:0;
        for(let i=0;i<Math.round(hz*delay/1000);i++)tick();
        (left?blade:wolf)();
        const snap=s.worldSnapshot(),expect=Number(mode==='first'||mode==='middle');
        for(let j=0;j<2;j++){
          if(j)s.applyRewindSnapshot(snap);
          if(s.fireCrossbow()||s.startGraveRush())throw Error('Double input');
          until(()=>a()?.result!=null);
          if(Number(a().result)!==expect)throw Error(JSON.stringify({hz,slow,wait,mode,a:a()}));
          until(()=>!a()||a().index===1);
          const gain=base.guardian?0:expect;
          if(s.goldCollected!==base.goldCollected+gain||s.coinCount!==base.coinCount+gain||
             s.player.hp!==3||base.guardian&&c.guardian.hp!==base.guardian.hp-expect)
            throw Error(JSON.stringify({hz,slow,wait,mode,hp:s.player.hp,b:c.guardian}));
          count++;
        }
      }
    }finally{
      if(old===undefined)delete levels.deathsDelay;else levels.deathsDelay=old;
      s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;c.pendingFeedback.length=pending;
      GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return count;
  });
  assert.equal(trials,128);console.log('Pack Hunt timing and Rewind',trials);
}
