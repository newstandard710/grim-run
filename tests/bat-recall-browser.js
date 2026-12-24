'use strict';
const assert=require('node:assert/strict');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-recall');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const press=k=>hard?page.keyboard.press(k==='CUT'?'a':'f'):tap(k==='CUT'?'attack-btn':'crossbow-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-recall-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {on:!!c.batRecall,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?.phase,recall:p.recall,
        earned:p.recallGold||0,damage:p.recallDamage||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,
        words:c.encounter.recall?.labels.filter(t=>t.visible).map(t=>t.text),
        cue:b?c.encounter.art.title?.text:s.ui.trailWarning,option:s.ui.trailResult};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#caves-hard').check();
      await tap('campaign-caves');
    }
    async function reload(){
      const old=await read();await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);assert.deepEqual(await read(),old);
    }
    async function approach(m){
      await h.touchApproach(page,m);
      if(await page.locator('#vendor-intro-skip').isVisible()){
        await tap('vendor-intro-skip');await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        await h.touchApproach(page,m);
      }
    }
    const wait=control=>page.evaluate(control=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<180;i++){
          if(s.ui.lessonControl===control)return;
          s.update(0,1000/60);
        }
        throw Error('Missing '+control+' at '+s.distance+' '+JSON.stringify(s.player.flock));
      }finally{s.drawScene=draw;s.drawScene();}
    },control);
    async function roost(row){
      const m=await page.evaluate(row=>{
        const s=grimRun.scene.scenes[0];
        return ([...s.forestRoute.roosts.keys()][row]-s.startX)/GRIM_CONFIG.pxPerMeter;
      },row);
      await approach(m-17);await h.advance(page,'meters',m-12);
      await press('CUT');await frames(13);
      if(row){
        await wait('jump');await frames(4);await h.holdControl(page,'jump',16);
      }
      await wait('crossbow');await frames(9);await shot('choice'+row);
      const a=await read();
      assert.equal(a.hp,3,JSON.stringify(a));
      console.log('Roost',m,a.option);
      if(!before)assert.match(a.option,/Cut for Bat Recall/);
    }
    async function play(name,count,miss=false){
      const start=await read();
      if(process.argv.includes('--timing')&&['first','rock','last','boss'].includes(name))await timing(page,name,count);
      await press('CUT');await frames(24);
      const a=await read();
      assert.equal(a.words.length,Math.min(count,start.boss??count),JSON.stringify(a));
      assert(a.words.every(k=>k==='CUT'||k==='SHOOT'));
      assert.match(a.cue,/remember/i);
      await shot(name+'-show');
      if(name==='rock')await reload();
      await frames(Math.ceil((a.recall.ready-a.recall.age)*.06)+5);
      assert.deepEqual((await read()).words,Array(a.words.length).fill('?'));
      await shot(name+'-hide');
      for(let i=0;i<a.words.length;i++){
        const wrong=miss&&i===1;
        await press(wrong?(a.words[i]==='CUT'?'SHOOT':'CUT'):a.words[i]);await frames(8);
        const state=await read();
        assert.equal(state.recall.hits,i+Number(!wrong),JSON.stringify(state));
        if(wrong){assert.match(state.cue,/missed/i);break;}
        if(!i){
          await shot(name+'-hit');
          if(name==='first'||name==='boss')await reload();
          if(name==='last'||name==='boss')for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),state);
          }
        }
        await frames(10);
      }
      await frames(27);
      const end=await read(),hits=miss?1:a.words.length;
      assert(!end.recall);assert.equal(end.hp,3);
      if(start.boss)assert.deepEqual([end.damage,end.boss,end.gold],[start.damage+hits,start.boss-hits,start.gold]);
      else assert.deepEqual([end.earned,end.gold,end.coins],[start.earned+hits,start.gold+hits,start.coins+hits]);
      console.log(name,a.words.join(' '),end.m,end.earned,end.boss,end.damage,end.phase);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.109.0':'0.111.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothills:{cleared:true},tundra:{cleared:true},cavesUnlocked:true,
        ...(hard?{caves:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      assert.equal((await read()).on,!before);
      for(const [row,name] of [[0,'first'],[2,'rock'],[4,'last']]){
        await roost(row);
        if(before){
          await press('CUT');await frames(52);
          assert.equal((await read()).recall,undefined);
        }else await play(name,2+row/2);
      }
      await approach();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('brood-ambush'));
      const arrival=await read(),health=hard?8:6;
      console.log('Nest',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,health,before?0:9,2]);
      if(before)continue;
      const bank=(await h.wallet(page)).souls;
      for(let i=0;i<2;i++){
        await h.untilBossPhase(page,'stalk',160);
        await play(i?'finish':'boss',hard||i?4:3);
      }
      await frames(90);await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Bat Recall 9 Gold · '+health+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).crystalsUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY CAVES/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await roost(0);await play('miss',2,true);
      await roost(2);await play('recover',3);
      if(hard){
        await roost(4);await press('CUT');await frames(26);
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-caves-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.player.recall);
        await tap('bosses-btn');
        for(const again of [false,true]){
          await page.locator('#boss-grid [data-chapter=caves]').tap();
          if(again)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.silkArena);
          await h.untilBossPhase(page,'stalk',180);await play('rematch',again?4:3,!again);
          if(!again){
            assert.equal((await read()).phase,'coil');
            await h.untilBossPhase(page,'coil',300);await press('SHOOT');await h.untilBossPhase(page,'pinned');
          }
          await h.untilBossPhase(page,'stalk',160);await play('return',4);
          if(!again){await h.untilBossPhase(page,'stalk',160);await play('final',4);}
          await frames(80);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        await tap('boss-back');await tap('campaign-btn');await page.locator('#caves-hard').check();
        await tap('campaign-caves');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
        await h.resume(page);await frames(0);
        assert.deepEqual((await read()).recall,JSON.parse(saved).world.player.recall);
        console.log('Rematches preserved wallet and interrupted flock.');
      }
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear, replay and recovery passed');
    }finally{await ctx.close();}
  }
};

// Replay actual approaches with short and long reaction times. Rewind a
// correct first command and make sure only one bat gets paid on each branch.
async function timing(page,name,count){
  const report=await page.evaluate(({name,count})=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),boss=!!c.guardian;
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,errors=[];
    const pending=c.pendingFeedback.length;
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const delay of [0,90,175])
      for(const pace of [125,410])for(const mode of ['win','miss','timeout','bolt']){
        if(boss&&mode==='bolt')continue;
        const dt=1000/hz,tick=()=>s.update(0,dt),p=()=>s.player;
        const wait=fn=>{for(let i=0;i<hz*8;i++){if(fn())return;tick();}throw Error('Timeout');};
        const press=k=>{if(k==='C'){s.attack();s.attackEnd();}else s.fireCrossbow();};
        trials++;
        try{
          s.applyRewindSnapshot(base);
          for(let i=0;i<Math.round(delay/dt);i++)tick();
          if(mode==='bolt'){
            press('S');press('C');if(p().recall)throw Error('Stole a shot');
            wait(()=>p().echoHits===(base.player.echoHits||0)+1);continue;
          }
          press('C');
          if(p().recall?.code.length!==count)throw Error('Did not call');
          const {code,ready}=p().recall;
          wait(()=>p().recall.age>=ready+220);
          const first=s.worldSnapshot();
          press(code[0]);tick();s.applyRewindSnapshot(first);
          if(p().recall.hits!==0)throw Error('Mutated snapshot');
          const hits=mode==='win'?count:1;
          for(let i=0;i<hits;i++){
            press(code[i]);
            for(let j=0;j<Math.round(pace/dt);j++)tick();
          }
          if(mode==='miss')press(code[1]==='C'?'S':'C');
          wait(()=>!p().recall);
          if(p().hp!==3)throw Error('Lost heart');
          if(boss){
            if(c.guardian.hp!==base.guardian.hp-hits||s.goldCollected!==base.goldCollected)
              throw Error('Wrong damage');
            if(mode!=='win'&&c.guardian.phase!=='coil')throw Error('Missing dive');
          }else if(p().recallGold!==(base.player.recallGold||0)+hits||
            s.goldCollected!==first.goldCollected+hits||s.coinCount!==first.coinCount+hits)
            throw Error('Wrong payout');
        }catch(e){errors.push({hz,delay,pace,mode,reason:e.message,m:s.distance});}
      }
    }finally{
      s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;c.pendingFeedback.length=pending;
      GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return {name,trials,failed:errors.length,examples:errors.slice(0,4)};
  },{name,count});
  console.log('Timing',JSON.stringify(report));assert.equal(report.failed,0);
}
