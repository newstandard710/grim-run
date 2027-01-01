'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-lodestone');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage(),rematch=false;
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS&&!rematch)
        await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {on:!!c.lodestone,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?.phase,stone:p.stone,
        earned:p.lodeGold||0,damage:p.lodeDamage||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#foothills-hard').check();
      await tap('campaign-secondary');
    }
    async function reload(){
      const old=await read();await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);assert.deepEqual(await read(),old);
    }
    const until=event=>page.evaluate(event=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<390&&s.state==='playing';i++){
          const a=s.player.stone,cue=s.ui.trailWarning;
          if(event==='slide'&&cue?.includes('Hold Slide now'))return;
          if(event==='center'&&a?.phase==='glide'&&s.campaign.encounter.pass.remaining()<=35)return cue;
          if(event==='pull'&&a?.phase==='lode')return;
          if(event==='release'&&(a.stop!=null||cue?.includes('Release Cut')))return a.stop!=null;
          if(event==='safe'&&cue?.includes('Hold Cut to pull'))return;
          if(event==='end'&&!a)return;
          s.update(0,1000/60);
        }
        throw Error('Missing '+event+' at '+s.distance+' / '+s.ui.trailWarning);
      }finally{s.drawScene=draw;s.drawScene();}
    },event);
    async function pull(name,n){
      const start=await read();
      if(process.argv.includes('--timing')&&!rematch&&(name==='third'||name==='boss'))await timing(page);
      await until('slide');
      if(name==='first'){await observe(page);await shot('approach');}
      let touch=await ctx.newCDPSession(page);
      const held=new Map();
      async function press(id,down){
        if(hard)return page.keyboard[down?'down':'up'](id==='slide'?'ArrowDown':'a');
        const finger=await h.controlPoint(page,id,id==='slide'?1:2);
        if(down)held.set(id,finger);else held.delete(id);
        await touch.send('Input.dispatchTouchEvent',{type:down?'touchStart':'touchEnd',
          touchPoints:down?[...held.values()]:held.size?[finger]:[]});
      }
      try{
        await frames(5);await press('slide',true);
        const cue=await until('center');
        if(!before)assert.match(cue,/Stay low · hold Cut/);
        await shot(name+'-under');await press('attack',true);
        if(before){
          await frames(19);await press('slide',false);await frames(35);await press('attack',false);
          assert.equal((await read()).stone,undefined);return;
        }
        await until('pull');await press('slide',false);await frames(10);
        assert.equal((await read()).stone.count,n);
        await shot(name+'-pull');
        if(name==='jam'){
          await frames(60);assert((await read()).stone.jam);
          await shot('jam');
        }else if(name!=='timeout'){
          let release=0;
          while(!await until('release')){
            await frames(10);if((await read()).stone.stop!=null)break;
            await press('attack',false);
            if(!release++)await shot(name+'-release');
            if(name==='second'&&release===1){await touch.detach();await reload();touch=await ctx.newCDPSession(page);}
            if(name==='third'&&release===1){
              const old=await read();
              for(const size of [{width:viewport.height,height:viewport.width},viewport]){
                await page.setViewportSize(size);
                await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
                await frames(0);assert.deepEqual(await read(),old);
              }
            }
            await until('safe');await frames(6);
            await press('attack',true);
          }
        }
        await press('attack',false);
        if(name==='boss'&&!rematch){await frames(6);await shot('flight');await reload();}
        await until('end');
        const end=await read(),paid=name==='jam'?1:name==='timeout'?0:n;
        assert.equal(end.hp,3);
        if(start.boss)assert.deepEqual([end.damage,end.boss,end.gold],[start.damage+paid,start.boss-paid,start.gold]);
        else assert.equal(end.earned,start.earned+paid);
        if(name==='first')
          assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='sling-hook'&&a.peak>0)),!hard);
        console.log(name,JSON.stringify(end));
      }finally{await touch.detach().catch(()=>{});}
    }
    async function fight(strong){
      const hp=strong?10:8;
      for(let i=0;i<10&&(await read()).boss;i++){
        const b=await h.untilBossPhase(page,'wind');
        if(b.cast)await pull(b.hp===hp?'boss':'return',Math.min(strong?4:3,b.hp));
        else{
          assert.equal(b.attack,'ridge');await h.untilBossPhase(page,'strike');
          await h.holdControl(page,'jump',25);await h.untilBossPhase(page,'open');
        }
      }
      const end=await read();
      assert.deepEqual([end.damage,end.hp,end.boss],[hp,3,0]);
      await frames(150);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.114.0':'0.142.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Give a normal profile the prerequisite wins, then use Home and Campaign.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothillsUnlocked:true,...(hard?{foothills:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,290);assert.equal((await read()).on,!before);await pull('first',1);
      await h.touchApproach(page,590);await pull('second',2);
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,2836);await pull('third',3);
      await h.touchApproach(page);
      const arrival=await read(),balance=(await h.wallet(page)).souls;
      console.log(viewport,'Arrival',JSON.stringify(arrival));
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,hard?10:8,before?0:6,2]);
      if(before)continue;
      await fight(hard);
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Lodestone 6 Gold · '+(hard?10:8)+' damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).tundraUnlocked));
      await shot('receipt');await page.getByRole('button',{name:/REPLAY FOOTHILLS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert.deepEqual([replay.earned,replay.damage,replay.m],[0,0,0]);
      await h.touchApproach(page,290);await pull('timeout',1);
      await h.touchApproach(page,590);await pull('jam',2);
      await h.touchApproach(page,780);assert.equal((await read()).earned,1);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-foothills-hard-attempt-v1'));
        const saved=await slot(),bank=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.distance>=780);
        rematch=true;await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=foothills]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.ridgeVersion);
          await fight(strong);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,bank);await tap('boss-back');
        }
      }
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard and both earned rematches':'Normal','passed');
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Fork a real approach. Run the last pull twice from one Rewind frame,
// including the case where the last shard is travelling to the fist.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,base=s.worldSnapshot(),boss=!!c.guardian;
    const draw=s.drawScene,save=c.save,levels=s.powerManager.levels,old={...levels};
    const pending=c.pendingFeedback.length,play=GRIM_ACTION_AUDIO.play,errors=[];
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const lead of [200,60,-130])
      for(const delay of [0,100,205,290]){
        s.ui.heldKeys.delete('KeyA');s.applyRewindSnapshot(base);
        levels.deathsDelay=slow;
        const dt=1000/hz,tick=()=>s.update(0,dt),a=()=>s.player.stone;
        const wait=fn=>{for(let i=0;i<hz*6;i++){if(fn())return;tick();}throw Error('Missed window');};
        const hold=()=>{s.ui.heldKeys.add('KeyA');s.attack();};
        const lift=()=>{s.ui.heldKeys.delete('KeyA');s.attackEnd();};
        count++;
        try{
          wait(()=>a()?.phase==='glide'&&f.pass.remaining()<=335);
          s.startSlide();wait(()=>f.pass.remaining()<=lead);
          if(!f.lode.ready())throw Error('No grip');
          hold();wait(()=>a()?.phase==='lode');s.endSlide();
          // The ordinary low coin is collected under the cap before the field opens.
          const n=a().count,gold=s.goldCollected,coins=s.coinCount;
          if(!boss&&gold!==base.goldCollected+1)throw Error('Missing low coin');
          while(!f.lode.cue().text.includes('Keep holding')){
            wait(()=>f.lode.cue().text.includes('Release Cut'));
            for(let i=0;i<delay/dt;i++)tick();
            lift();wait(()=>f.lode.cue().control==='attack');hold();
          }
          if(boss)wait(()=>a().caught===n);
          const saved=s.worldSnapshot();
          for(let pass=0;pass<2;pass++){
            if(pass){s.applyRewindSnapshot(saved);hold();}
            wait(()=>!a());lift();
            if(s.player.hp!==base.player.hp||s.goldCollected!==gold+(boss?0:n)||
              s.coinCount!==coins+(boss?0:n)||boss&&c.guardian.hp!==base.guardian.hp-n)
              throw Error('Wrong settlement '+[pass,s.player.hp,s.goldCollected,gold,s.coinCount,coins,c.guardian?.hp,n]);
          }
        }catch(e){errors.push({hz,slow,lead,delay,error:e.message,phase:a()?.phase,caught:a()?.caught});}
      }
    }finally{
      s.ui.heldKeys.delete('KeyA');Object.assign(levels,old);
      s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;GRIM_ACTION_AUDIO.play=play;
      c.pendingFeedback.length=pending;s.drawScene();
    }
    return {boss,count,failed:errors.length,examples:errors.slice(0,5)};
  });
  console.log('Timing',JSON.stringify(result));assert.equal(result.failed,0);
}
