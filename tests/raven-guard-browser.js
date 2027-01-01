'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-ravens');
  const rewind=process.argv.includes('--raven-rewind');
  for(const hard of rewind?[false]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const press=key=>hard?page.keyboard.press({jump:'ArrowUp',attack:'a',crossbow:'f'}[key]):tap(key+'-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-ravens-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {on:!!c.ravenGuard,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?b.phase:p.ashPhase,
        ravens:p.ravens,earned:p.ravenGold||0,damage:p.ravenDamage||0,gold:s.goldCollected,coins:s.coinCount,
        souls:s.soulCount,mode:s.state,rewind:s.rewindPlayback?.elapsedMs,cycle:b?.cycle,cue:s.ui.trailWarning,control:s.ui.lessonControl,lock:s.bullets.find(v=>!v.dead)?.campaignTarget};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#ashlands-hard').check();
      await tap('campaign-ashlands');
    }
    async function reload(){
      const old=await read();
      if(old.mode==='playing')await tap('pause-btn');
      await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old,'Restore the same dive, cut and payout');
    }

    const carry=()=>h.untilBossPhase(page,'carry',135);
    async function swing(direction,expected){
      const key={left:'ArrowLeft',jump:'ArrowUp',right:'ArrowRight'}[direction];
      const touch=!hard&&await ctx.newCDPSession(page);
      try{
        if(hard)await page.keyboard.down(key);
        else await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[await h.controlPoint(page,direction)]});
        await frames(3);
        if(expected)await readable(page,'trail-warning','Cut now');
        if(hard)await press('attack');
        else await touch.send('Input.dispatchTouchEvent',{type:'touchStart',
          touchPoints:[await h.controlPoint(page,direction),await h.controlPoint(page,'attack',2)]});
      }finally{
        if(hard)await page.keyboard.up(key);
        else{
          await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          await touch.detach();
        }
      }
    }

    async function launch(name){
      await press('crossbow');
      if(name==='second'){
        await press('attack');await frames(1);await reload();await frames(25);
      }else{
        await frames(19);
        if(!before)await readable(page,'trail-warning','Cut · Call ravens');
        await shot(name+'-offer');await press('attack');await frames(2);
      }
      if(before){
        assert.equal((await read()).phase,null);assert(!(await read()).ravens);
        console.log('Previous standing shot and Cut',hard,await read());
        return;
      }
      assert.equal((await read()).phase,'ravens');
      assert(await page.locator('#arena-joystick').isVisible());
    }

    async function guard(name,n,mode='full'){
      const start=await read();
      await launch(name);
      if(before)return;
      const first=(await read()).ravens;
      assert.equal(first.count,n);
      const dirs=n===1?['right']:n===2?['jump','left']:!start.boss||start.cycle%2?
        ['left','jump','right','left']:['right','jump','left','right'];
      let hits=0;
      for(let i=0;i<n;i++){
        const a=(await read()).ravens;
        assert.equal(a.index,i);
        if(i===1&&n>=3){
          await frames(15);await readable(page,'trail-warning','Wait · Watch the turn');
          await shot(name+'-turn');
        }
        const at=(i===0?1050:i===1&&n>=3?1180:650);
        await frames(Math.ceil((at+105-(await read()).ravens.ms)*.06));
        const ready=await read();
        await shot(name+'-dive'+i);
        assert.equal(ready.control,'attack');
        if(name==='last'&&!i){
          for(const v of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(v);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,v.width);
            await frames(0);assert.deepEqual(await read(),ready);
          }
        }
        const hit=mode==='full'||mode==='partial'&&i>0;
        if(mode==='timeout'){await frames(52);continue;}
        await swing(hit?dirs[i]:dirs[i]==='right'?'left':'right',hit);await frames(5);
        const cut=await read();
        assert.equal(cut.ravens.hit,hit);
        assert.equal(cut.earned,start.earned+(start.boss?0:hits));
        if(start.boss)assert.equal(cut.boss,start.boss-hits);
        await shot(name+'-cut'+i);
        if((name==='first'||name==='boss')&&!i)await reload();
        if(hit)hits++;
        await frames(16);
        assert.equal((await read()).ravens.hits,hits);
        if(name==='last'&&!i){
          assert.equal(await page.evaluate(()=>cueAudit.starts.some(v=>v.name==='coal-smash'&&v.peak>0)),!hard);
          await reload();
        }
        await frames(10);
      }
      const end=await read();
      assert.equal(end.hp,3);assert(!end.ravens);
      if(start.boss){
        assert.deepEqual([end.boss,end.damage,end.gold],[start.boss-hits,start.damage+hits,start.gold]);
        assert.equal(end.phase,hits?end.boss?'struck':'fall':'stoke');
      }else{
        assert.equal(end.earned,start.earned+hits);assert.equal(end.phase,null);
        assert(end.gold>=start.gold+hits&&end.coins>=start.coins+hits);
      }
      console.log(name,hard,end.phase,end.hp,end.earned,end.gold,end.damage,end.boss);
    }

    async function road(m,i,name,count,mode){
      await h.touchApproach(page,m);await h.untilRoadEmber(page,i,250);
      await frames(0);await guard(name,count,mode);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.135.0':'0.144.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Supply the chapter prerequisites only. Enter and replay through the actual buttons.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        crystals:{cleared:true},ashlandsUnlocked:true,...(hard?{ashlands:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());

      assert.equal((await read()).on,!before);
      if(rewind){
        await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
        await h.touchApproach(page,52);await h.untilRoadEmber(page,1,250);
        await launch('rewind');await frames(68);await swing('right',true);
        await frames(307);assert.equal((await read()).earned,1);
        await tap('rewind-btn');await frames(14);
        assert.equal((await read()).mode,'rewinding');
        await reload();
        for(let i=0;i<120&&(await read()).mode==='rewinding';i++)await frames(1);
        const restored=await read();
        console.log('Interrupted Rewind',restored);
        assert(restored.ravens.hit&&!restored.ravens.paid);assert.equal(restored.earned,0);
        await frames(35);assert.equal((await read()).earned,1);
        assert.deepEqual(errors,[]);continue;
      }
      await road(52,1,'first',1);
      if(before)continue;
      const second=hard?240:168,i=hard?3:2,last=hard?4312:4355;
      await road(second,i,'second',2);
      await h.touchApproach(page,last);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await observe(page);
      await road(last,await page.evaluate(()=>grimRun.scene.scenes[0].forestRoute.embers.length),'last',3);
      await h.touchApproach(page);
      const a=await read(),hp=hard?8:6,bank=(await h.wallet(page)).souls;
      console.log('Keeper',hard,a);
      assert.deepEqual([a.hp,a.boss,a.earned,a.souls],[3,hp,6,2]);
      await carry();await guard('boss',hp/2);await carry();await guard('finish',hp/2);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Raven Guard · 6 Gold · '+hp+' Keeper damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).lavaUnlocked));
      await shot('clear');
      await page.getByRole('button',{name:/REPLAY ASHLANDS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');

      await road(52,1,'miss',1,'miss');await road(second,i,'partial',2,'partial');
      assert.equal((await read()).earned,1);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-ashlands-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert.equal(JSON.parse(saved).world.player.ravenGold,1);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=ashlands]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.hearthHunt);

          if(strong){
            await carry();await guard('timeout',4,'timeout');
            await h.untilBossPhase(page,'carry',250);await tap('crossbow-btn');await h.untilBossPhase(page,'open');
          }
          await carry();await guard('rematch',strong?4:3);
          await carry();await guard('rematch-finish',strong?4:3);
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        console.log('Rematches kept both the wallet and the suspended run.');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};
