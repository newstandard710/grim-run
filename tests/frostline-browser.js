'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const rewind=process.argv.includes('--line-rewind');
  const baseline=process.argv.includes('--before-line');
  const comparison=process.argv.includes('--line-comparison');
  if(comparison){
    h.url.searchParams.set('playtest','tundra');
    h.url.searchParams.set('session','before-line');
    h.url.searchParams.set('route','icefall');
  }
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const storageState=process.env.GRIM_RESUME?JSON.parse(require('node:fs').readFileSync(process.env.GRIM_RESUME+hard+'.json','utf8')):undefined;
    // Baseline and candidate are hosted on different ephemeral test ports.
    if(storageState)storageState.origins[0].origin=h.url.origin;
    const ctx=await browser.newContext({viewport,storageState,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(50000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {m:s.distance,enabled:!!c.frostline,hp:p.hp,phase:b?.phase,boss:b?.hp,wisp:p.wispMs,
        a:p.frostline,gold:s.goldCollected,paid:p.frostlineGold||0,damage:p.frostlineDamage||0,
        coins:s.coinCount,souls:s.soulCount,cue:s.ui.trailWarning,option:s.ui.trailResult};
    });
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#tundra-hard').check();
      await tap('campaign-tundra');
    }
    async function restore(){
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
    }
    async function reload(){
      const old=await read();await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await restore();assert.deepEqual(await read(),old);
    }
    async function start(){
      if(hard){
        await page.keyboard.down('ArrowDown');await page.keyboard.press('f');await page.keyboard.up('ArrowDown');
      }else{
        const touch=await ctx.newCDPSession(page);
        const low=await h.controlPoint(page,'slide'),bow=await h.controlPoint(page,'crossbow',2);
        try{
          for(const touchPoints of [[low],[low,bow]])await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});
          await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        }finally{await touch.detach();}
      }
      await frames(12);
    }
    async function trace(path,cancel=false){
      const points=await page.evaluate(path=>{
        const s=grimRun.scene.scenes[0],a=s.player.frostline,rail=s.campaign.encounter.frostline;
        const rect=s.game.canvas.getBoundingClientRect();
        return [...path].map((lane,i)=>{
          const at=rail.point(a,i+1,lane==='H'?126:62);
          const x=rect.left+(at.x-s.cameraX)*rect.width/s.width;
          const y=rect.top+(at.y-s.renderCameraY)*rect.height/s.height;
          const el=document.elementFromPoint(x,y);
          if(el!==s.game.canvas)throw Error('Control obscures ring '+i+' '+x+','+y+' '+el?.id);
          return {x,y,id:3};
        });
      },path);
      const touch=await ctx.newCDPSession(page);
      try{
        for(const [i,p] of points.entries()){
          if(i){
            const q=points[i-1];
            for(let t=.2;t<1;t+=.2){
              const mid={x:q.x+(p.x-q.x)*t,y:q.y+(p.y-q.y)*t,id:3};
              await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[mid]});
            }
          }
          await touch.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[p]});
        }
        await frames(2);
        if(!cancel)await readable(page,'trail-warning','Lift to ride');
        await touch.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
      }finally{await touch.detach();}
    }
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    async function ride(path,guard,name,expected=path.length,draw=!hard){
      const old=await read();
      await start();
      const plan=await read();assert(plan.a&&!plan.a.path);assert.equal(plan.gold,old.gold);
      if(name)await shot(name+'-plan');
      if(name==='first'){
        assert.equal(await page.evaluate(()=>cueAudit.starts.some(v=>v.name==='twins-rise'&&v.peak>0)),!hard);
        await trace('L',true);
        assert.equal((await read()).a.path,'');
      }
      if(draw)await trace(path);
      else{
        if(name==='last'){
          await page.keyboard.press('ArrowDown');await cut();
          assert.equal((await read()).a.path,'');
        }
        for(const [i,lane] of [...path].entries()){
          if(hard)await page.keyboard.press(lane==='H'?'ArrowUp':'ArrowDown');
          else await tap(lane==='H'?'jump-btn':'slide-btn');
          if(!i&&name==='last')await reload();
        }
      }
      assert.equal((await read()).a.path,path);
      await frames(23);
      assert.equal((await read()).paid,old.paid);
      if(name)await shot(name+'-ride');
      if(name==='first')await reload();
      if(guard===-1)await cut();
      if(guard>0){
        await frames(Math.floor(guard*46.8)-38);
        await readable(page,'trail-warning','Cut now · break red');
        if(name)await shot(name+'-cut');
        if(name==='second'){
          const mid=await read();
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),mid);await shot(name+'-rotate-'+size.width);
          }
        }
        await cut();await frames(5);
        if(name)await shot(name+'-slash');
        if(name==='second'||name==='crown')await reload();
      }
      const state=await read();
      await frames(Math.ceil(((path.length+1)*780-state.a.ride)/1000*60)+2);
      const end=await read();
      assert(!end.a);assert.equal(end.hp,3);
      if(old.boss){
        const n=Math.min(old.boss,expected);
        assert.deepEqual([end.boss,end.damage,end.gold],[old.boss-n,old.damage+n,old.gold]);
      }else assert.deepEqual([end.paid,end.gold,end.coins],[old.paid+expected,old.gold+expected,old.coins+expected]);
      console.log(name||'Crown',hard,end.m.toFixed(1),'earned',end.paid,'boss',end.boss,'damage',end.damage);
    }
    async function shop(){
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
    }
    async function fight(strong,rematch=false){
      for(let i=0;i<2;i++){
        const b=await h.untilBossPhase(page,'gather',560);
        assert.equal(b.fractured,i===1);
        const path=strong?(i?'HLLH':'LHHL'):(i?'LLH':'HHL');
        await ride(path,2,rematch?'':i?'fracture':'crown',path.length+1,rematch||!hard);
      }
      await frames(83);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),baseline?'0.147.0':'0.153.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(!storageState)await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothills:{cleared:true},tundraUnlocked:true,
        ...(hard?{tundra:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();
      if(storageState)await restore();
      else{
        await page.getByRole('button',{name:'SKIP',exact:true}).tap();
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
        if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
        await h.touchApproach(page,45);await frames(10);
      }
      const entry=await read();
      console.log('Entry',hard,entry.m,entry.cue,entry.option);await shot('entry');
      if(baseline||storageState||comparison){
        assert(!entry.enabled);assert(entry.wisp>0);
        if(process.env.GRIM_OLD){
          await tap('pause-btn');await ctx.storageState({path:process.env.GRIM_OLD+hard+'.json'});await restore();
        }
        await start();await frames(12);
        const end=await read();assert(!end.a);assert.equal(end.wisp,null);assert(end.m>entry.m);
        console.log('Ordinary shot',hard,end.m,end.paid);assert.deepEqual(errors,[]);continue;
      }
      assert(entry.enabled);assert.match(entry.option,/Slide . Shoot for Frostline/);await observe(page);
      if(rewind){
        // Rewind into planning, closing the page while the ride runs backward.
        await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
        await start();await frames(255);await trace('H');await frames(106);
        const paid=await read();assert.equal(paid.paid,1);
        await tap('rewind-btn');await frames(14);
        const time=()=>page.evaluate(()=>grimRun.scene.scenes[0].rewindPlayback?.elapsedMs);
        const ms=await time();assert(ms>0);
        await page.close();page=await ctx.newPage();await page.setViewportSize({width:390,height:844});
        await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
        assert.equal(await time(),ms);await h.resume(page);await frames(95);
        const back=await read();
        assert(back.a&&!back.a.path);assert.equal(back.paid,0);assert.equal(back.gold,entry.gold);
        await trace('H');await frames(106);
        const replay=await read();
        assert.deepEqual([replay.gold,replay.coins,replay.paid,replay.hp],[paid.gold,paid.coins,1,3]);
        assert.deepEqual(errors,[]);console.log('Interrupted Rewind',ms,paid.gold,back.gold,replay.gold);return;
      }
      await ride('H',0,'first');
      await shop();await h.touchApproach(page,1330);
      await ride('LH',2,'second');
      await h.touchApproach(page,2875);await ride('HLL',3,'last');
      await h.touchApproach(page);
      const end=await read(),bank=(await h.wallet(page)).souls;
      assert.deepEqual([end.hp,end.souls,end.paid,end.boss],[3,2,6,hard?9:7]);
      await fight(hard);
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Frostline 6 Gold, '+(hard?9:7)+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).cavesUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY TUNDRA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,45);assert.equal((await read()).paid,0);await ride('L',0,'miss',0);
      await shop();await h.touchApproach(page,1330);await ride('LH',-1,'early',1);
      await h.touchApproach(page,2875);await ride('HHL',2,'spent',2);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-tundra-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).frostline);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=tundra]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.wispDuel);
          await fight(strong,true);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
      }
      assert.deepEqual(errors,[]);console.log(hard?'Hard and both rematches':'Normal','passed');
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};
