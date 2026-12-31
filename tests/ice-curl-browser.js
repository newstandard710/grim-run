'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-curl');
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
      return {enabled:!!c.iceCurl,m:s.distance,hp:p.hp,boss:b?.hp,phase:b?.phase,stone:p.curl,
        gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,earned:p.curlGold||0,damage:p.curlDamage||0};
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
    const until=event=>page.evaluate(event=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<180&&s.state==='playing';i++){
          const a=s.player.curl;
          if(event==='end'&&!a)return;
          if(event==='gold'&&a&&s.ui.trailWarning.startsWith('Release Cut')&&s.campaign.encounter.curl.forecast().value>1)return;
          if(event==='air'&&a?.flight>50)return;
          s.update(0,1000/60);
        }
        throw Error('Missing '+event+' at '+s.distance+' / '+s.ui.trailWarning);
      }finally{s.drawScene=draw;s.drawScene();}
    },event);
    async function curl(name,lane,mode='gold'){
      const start=await read();
      if(process.argv.includes('--timing')&&!before&&['first','third','crown'].includes(name))await timing(page,lane);
      if(name==='third')await observe(page);
      const touch=await ctx.newCDPSession(page),held=new Map();
      async function press(id,down){
        if(hard)return page.keyboard[down?'down':'up'](id==='slide'?'ArrowDown':'a');
        const finger=await h.controlPoint(page,id,id==='slide'?1:2);
        if(down)held.set(id,finger);else held.delete(id);
        await touch.send('Input.dispatchTouchEvent',{type:down?'touchStart':'touchEnd',
          touchPoints:down?[...held.values()]:held.size?[finger]:[]});
      }
      try{
        await shot(name+'-entry');await press('slide',true);await frames(4);
        if(!before)assert.match(await page.locator('#trail-warning').textContent(),/Hold Cut to curl/);
        await press('attack',true);await frames(5);await press('slide',false);
        if(before){
          await frames(7);await press('attack',false);await tap('crossbow-btn');await frames(22);
          assert.equal((await read()).stone,undefined);return;
        }
        assert.equal((await read()).stone.lane,lane);
        await shot(name+'-start');
        if(mode==='gold'){
          await until('gold');await frames(9);
          assert.match(await page.locator('#trail-warning').textContent(),/Release Cut/);
        }else if(mode==='long')await until('end');
        await shot(name+'-aim');
        await press('attack',false);
      }finally{await touch.detach();}
      if(mode==='gold'){
        await frames(4);
        const mid=await read();
        assert.equal(mid.gold,start.gold);assert.equal(mid.boss,start.boss);
        if(name==='first')await reload();
        if(name==='second')for(const size of [{width:viewport.height,height:viewport.width},viewport]){
          await page.setViewportSize(size);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
          await frames(0);assert.deepEqual(await read(),mid);await shot('rotate-'+size.width);
        }
        if(name==='crown'){await until('air');await shot('impact');await reload();}
      }
      await until('end');await frames(1);
      const end=await read(),value=mode==='gold'?lane+2:mode==='near'?1:0;
      assert.equal(end.hp,3);assert.equal(end.stone,undefined);
      if(start.boss){
        const hits=Math.min(start.boss,value);
        assert.deepEqual([end.damage,end.boss,end.gold],[start.damage+hits,start.boss-hits,start.gold]);
      }else assert.deepEqual([end.earned,end.gold,end.coins],[start.earned+value,start.gold+value,start.coins+value]);
      if(name==='third'){
        const sounds=await page.evaluate(()=>cueAudit.starts.filter(x=>x.peak>0).map(x=>x.name));
        if(hard)assert.deepEqual(sounds,[]);
        else assert(sounds.includes('twins-crack')&&sounds.includes('twins-latch'),sounds.join());
      }
      await shot(name+'-hit');
      console.log(name,hard,end.m.toFixed(1),end.gold,end.earned,end.boss,end.damage,end.phase);
    }
    async function counter(name,strong=hard,mode='gold'){
      await h.untilBossPhase(page,'flight',80);
      await curl(name,strong?2:1,mode);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.115.0':'0.128.0');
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
      await curl('first',0);
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,1330);await frames(12);await curl('second',1);
      await h.touchApproach(page,2875);await frames(12);await curl('third',2);
      await h.touchApproach(page);
      const arrival=await read(),hp=hard?9:7;
      console.log('Arrival',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,hp,before?0:9,2]);
      if(before)continue;
      const bank=(await h.wallet(page)).souls;
      await counter('crown');await counter('again');await counter('finish',hard,'near');
      await frames(90);await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Ice Curl 9 Gold, '+hp+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).cavesUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY TUNDRA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,45);await frames(13);await curl('miss',0,'long');
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,1330);await frames(12);await curl('blue',1,'near');
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-tundra-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).iceCurl);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=tundra]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.wispDuel);
          await counter('over',strong,'long');
          assert.equal((await read()).phase,'gather');
          await h.untilBossPhase(page,'gather',620);await tap('crossbow-btn');await h.untilBossPhase(page,'return');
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

// Replay a real approach at different refresh rates and restore each
// moving stone twice. Marker, remaining speed and payout must agree.
async function timing(page,lane){
  const n=await page.evaluate(lane=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,levels=s.powerManager.levels;
    const pending=c.pendingFeedback.length,old=levels.deathsDelay;
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const delay of [0,120])
      for(const mode of ['short','gold','coast','long']){
        s.applyRewindSnapshot(base);levels.deathsDelay=slow;s.player.slowMs=slow?1600:0;
        const a=()=>s.player.curl,tick=()=>s.update(0,1000/hz),forecast=()=>c.encounter.curl.forecast();
        const until=fn=>{for(let i=0;i<hz*7;i++){if(fn())return;tick();}throw Error('Missed '+mode);};
        const cut=on=>{
          if(on){s.ui.heldKeys.add('KeyA');s.attack();}
          else{s.ui.heldKeys.delete('KeyA');s.attackEnd();}
        };
        s.startSlide();
        for(let i=0;i<Math.round(hz*delay/1000);i++)tick();
        cut(true);s.endSlide();
        if(a()?.lane!==lane)throw Error('Expected lane '+lane+' at '+s.distance);
        if(mode==='coast'){
          until(()=>a().x>.18);cut(false);
          for(let i=0;i<Math.round(hz*.08);i++)tick();
          cut(true);
        }
        if(mode==='gold'||mode==='coast')until(()=>forecast().value===lane+2);
        if(mode==='long')until(()=>forecast().x>[.76,.9,.95][lane]);
        cut(false);
        const expected=mode==='long'?0:mode==='short'?Number(lane>0):lane+2;
        const stop=forecast();
        if(stop.value!==expected)throw Error('Wrong prediction '+JSON.stringify({stop,lane,mode,hz}));
        const snap=s.worldSnapshot(),boss=base.guardian;
        for(let i=0;i<2;i++){
          if(i)s.applyRewindSnapshot(snap);
          if(s.fireCrossbow()||s.startGraveRush())throw Error('Double input');
          until(()=>!a());
          const gain=boss?0:expected;
          if(s.goldCollected!==base.goldCollected+gain||s.coinCount!==base.coinCount+gain||
             s.player.hp!==3||boss&&c.guardian.hp!==boss.hp-expected)
            throw Error(JSON.stringify({hz,slow,delay,mode,lane,expected,stop,hp:s.player.hp,b:c.guardian}));
          count++;
        }
      }
    }finally{
      s.ui.heldKeys.delete('KeyA');s.endSlide();
      if(old===undefined)delete levels.deathsDelay;else levels.deathsDelay=old;
      s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;c.pendingFeedback.length=pending;
      GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return count;
  },lane);
  assert.equal(n,128);console.log('Ice Curl timing and Rewind',lane,n);
}
