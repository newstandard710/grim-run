'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');
module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-duel');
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
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian,g=b||p.gate;
      return {on:!!c.shadowDuel,hp:p.hp,m:s.distance,boss:b?.hp,phase:g?.phase,ms:g?.ms,tape:g?.duel,
        stroke:g?.stroke,intervals:g?.intervals,contact:g?.contact,earned:p.duelGold||0,hits:p.duelHits||0,
        gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');
    };
    const reload=async()=>{
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old,'Keep the recorded strokes, interval, dodge time and credit');
    };
    async function cut(low){
      if(!low){await tap('attack-btn');await frames(14);return;}
      if(hard){
        await page.keyboard.down('ArrowDown');await frames(5);
        await page.keyboard.press('a');await frames(14);await page.keyboard.up('ArrowDown');
        return;
      }
      const touch=await ctx.newCDPSession(page);
      const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
      try{
        const down=await h.controlPoint(page,'slide');
        await send('touchStart',down);await frames(5);
        await send('touchStart',down,await h.controlPoint(page,'attack',2));await frames(14);
      }finally{await send('touchEnd');await touch.detach();}
    }
    async function dodge(low){
      if(!hard)return h.holdControl(page,low?'jump':'slide',22);
      const key=low?'Space':'ArrowDown';
      await page.keyboard.down(key);await frames(22);await page.keyboard.up(key);
    }
    async function play(name,pattern,miss=false){
      const start=await read();
      await shot(name+'-start');
      for(let i=0;i<pattern.length;i++){
        if(i)await frames(i===1?22:69);
        await cut(pattern[i]==='L');
        const state=await read();
        assert.equal(state.phase,i+1===pattern.length?'echo':'record',JSON.stringify(state));
        if(name==='second'&&!i)await reload();
        await shot(name+'-cast'+i);
      }
      const tape=name==='finish'?[...pattern].reverse().join(''):pattern;
      assert.equal((await read()).tape,tape);
      if(name==='last'){
        const old=await read();
        for(const size of [{width:viewport.height,height:viewport.width},viewport]){
          await page.setViewportSize(size);
          await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
          await frames(0);assert.deepEqual(await read(),old);
        }
      }
      for(let i=0;i<tape.length;i++){
        const state=await read(),low=tape[i]==='L';
        assert.equal(state.stroke,i);
        await frames(Math.floor((state.contact-state.ms-260)*.06));
        if(!rematch&&(name==='first'||name==='duel'&&i===1))await reload();
        if(name==='first')await observe(page);
        const cue=await page.evaluate(()=>{
          const c=grimRun.scene.scenes[0].campaign;
          return (c.guardian?c.encounter.art:c.encounter).label.text;
        });
        assert.equal(cue,low?'JUMP OVER YOUR CUT':'SLIDE UNDER YOUR CUT');
        await shot(name+'-cue'+i);
        await dodge(miss?!low:low);
        const contact=await read();
        assert.equal(contact.phase,miss?'caught':'pierce',JSON.stringify(contact));
        assert.deepEqual([contact.hits,contact.earned,contact.gold],[start.hits,start.earned,start.gold]);
        await shot(name+'-cross'+i);
        if(miss){
          await frames(83);
          assert.equal((await read()).phase,'warning');
          return;
        }
        if(!rematch&&name==='finish'&&i===2)await reload();
        await frames(18);
      }
      const end=await read();
      assert.equal(end.hp,3);
      if(start.boss)assert.deepEqual([end.boss,end.hits,end.gold],[start.boss-1,start.hits+1,start.gold]);
      else assert.deepEqual([end.earned,end.coins,end.gold],[start.earned+pattern.length,start.coins+pattern.length,start.gold+pattern.length]);
      if(name==='first')assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='seal-break'&&a.peak>0)),!hard);
      console.log(name,pattern,JSON.stringify(end));
    }
    async function keeper(){
      await h.breachGate(page,1,hard);await tap('attack-btn');await h.untilBossPhase(page,'struck');
      await h.untilBossPhase(page,'doors',230);
      if(!rematch&&process.argv.includes('--timing'))await timing(page,true);
      await play('duel','LH');
      await h.breachGate(page,3,hard);await h.untilBossPhase(page,'doors',230);
      await play('finish','LLH');
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.106.0':'0.109.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Seed only the chapter unlocks. Enter the actual first run from Home.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        lava:{cleared:true},...(hard?{finalRealm:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();const skip=page.getByRole('button',{name:'SKIP',exact:true});
      await skip.waitFor();await shot('lesson');await skip.tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,155);
      assert.equal((await read()).on,!before);
      if(!before){
        await play('first','L');
        await h.touchApproach(page,868);
        if(process.argv.includes('--timing'))await timing(page,false);
        await play('second','LH');
      }
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      if(!before){await h.touchApproach(page,4250);await play('last','LHL');}
      await h.touchApproach(page);
      const arrival=await read(),bank=(await h.wallet(page)).souls;
      console.log('Arrival',hard,JSON.stringify(arrival));
      assert.deepEqual([arrival.earned,arrival.boss,arrival.hp],[before?0:6,3,3]);
      if(before)continue;
      await keeper();
      const end=await read();
      assert.deepEqual([end.hits,end.hp,end.boss,end.gold],[2,3,0,arrival.gold]);
      await frames(95);await tap('forest-story-skip');await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),/Shadow Duel · 6 Gold · 2 seals/);
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('receipt');
      if(hard)await page.locator('#finalRealm-hard').check();
      await tap('campaign-final');await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert.deepEqual([replay.m,replay.earned,replay.hits],[0,0,0]);
      await h.touchApproach(page,155);await play('miss','L',true);await h.touchApproach(page,180);
      const after=await read();assert.deepEqual([after.hp,after.earned],[3,0]);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-finalRealm-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert(JSON.parse(saved).world.distance>=180);
        rematch=true;await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=finalRealm]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.gatehouse);
          await keeper();await frames(95);
          await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
      }
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard clear, replay, recovery and both rematches':'Normal clear, replay and recovery');
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Fork only after the player has reached the second gate or the first arena.
// Replay across the final impact from a real snapshot to catch double credit.
async function timing(page,boss){
  const report=await page.evaluate(boss=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,souls=s.soulCount,base=s.worldSnapshot(),save=c.save,draw=s.drawScene;
    const kit=s.runLoadout.levels,levels=s.powerManager.levels,prior={...kit},old={...levels};
    const pending=c.pendingFeedback.length,play=GRIM_ACTION_AUDIO.play,failures=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const jump of [0,3])
      for(const high of [false,true])for(const late of [false,true]){
        s.applyRewindSnapshot(base);
        kit.deathsLeap=jump;levels.deathsDelay=slow;levels.soulCleave=slow?3:0;
        const dt=1000/hz,tick=()=>s.update(0,dt),gate=()=>c.guardian||s.player.gate;
        const wait=fn=>{for(let i=0;i<hz*7;i++){if(fn())return;tick();}throw Error('Missed phase');};
        const steps=ms=>{for(let i=0;i<Math.round(ms/dt);i++)tick();};
        trials++;
        try{
          s.startSlide();steps(80);draw.call(s);s.attack();steps(230);s.endSlide();
          if(gate().phase!=='record')throw Error('Opener');
          steps(300);
          if(!high)s.startSlide();
          steps(80);draw.call(s);s.attack();steps(230);
          if(!high)s.endSlide();
          if(gate().duel!==(high?'LH':'LL'))throw Error('Record height');
          for(let i=0;i<2;i++){
            const jump=i===0||!high;
            // Death's Delay can activate on the dodge itself. A 400 ms
            // world-time lead can be longer than the entire slide.
            wait(()=>{
              if(gate().phase!=='echo'||gate().contact-gate().ms>(late===(i===0)?145:450))return false;
              draw.call(s);
              return (boss?c.encounter.art:c.encounter).label.text===(jump?'JUMP OVER YOUR CUT':'SLIDE UNDER YOUR CUT');
            });
            if(jump)s.jump();else s.startSlide();
            wait(()=>gate().phase!=='echo');
            if(gate().phase!=='pierce')throw Error('Dodge '+i);
            if(jump)s.jumpEnd();else s.endSlide();
          }
          const snap=s.worldSnapshot();
          for(let run=0;run<2;run++){
            if(run)s.applyRewindSnapshot(snap);
            wait(()=>!gate().duel);
            const n=high?2:1;
            if(s.player.hp!==base.player.hp||s.soulCount!==souls||
              (boss?c.guardian.hp!==base.guardian.hp-1||s.player.duelHits!==1:
                s.goldCollected!==base.goldCollected+n||s.coinCount!==base.coinCount+n))
              throw Error('Wrong payout');
          }
        }catch(e){failures.push({hz,slow,jump,high,late,reason:e.message,phase:gate()?.phase,ms:gate()?.ms});}
      }
    }finally{
      Object.assign(levels,old);Object.assign(kit,prior);s.applyRewindSnapshot(base);
      s.drawScene=draw;c.save=save;c.pendingFeedback.length=pending;GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return {boss,trials,failed:failures.length,examples:failures.slice(0,5)};
  },boss);
  console.log('Timing',JSON.stringify(report));assert.equal(report.failed,0);
}
