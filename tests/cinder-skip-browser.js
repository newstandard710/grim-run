'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-skip');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const photo=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {enabled:!!c.cinderSkip,hp:p.hp,m:s.distance,phase:b?.phase??p.ashPhase,ms:b?.ms??p.ashMs,
        r:p.skipChain,cue:s.ui.trailWarning,boss:b?.hp,damage:p.skipDamage||0,earned:p.skipGold||0,
        gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,height:p.y-s.terrain.anchorAt(p.x)};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#ashlands-hard').check();
      await tap('campaign-ashlands');
    };
    const reload=async()=>{
      await frames(1);const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old);
    };
    const road=async i=>{
      const m=await page.evaluate(i=>{
        const s=grimRun.scene.scenes[0];
        return (s.forestRoute.embers[i-1]-s.startX)/GRIM_CONFIG.pxPerMeter;
      },i);
      await h.touchApproach(page,m-.5);await h.untilRoadEmber(page,i,410);await frames(0);
      console.log('Vent',i,m);
    };
    const stoke=async()=>{await h.untilBossPhase(page,'stoke',125);await frames(0);};
    const jump=async hold=>{
      if(hard){
        await page.keyboard.down('ArrowUp');await frames(hold);await page.keyboard.up('ArrowUp');
      }else await h.holdControl(page,'jump',hold);
    };
    const skip=async(name,n,choice='all')=>{
      const start=await read();
      if(start.boss){await jump(0);await frames(5);}
      await photo(name+'-entry');
      if(!before)await readable(page,'trail-warning','Cut · Cinder Skip');
      if(!before&&process.argv.includes('--timing')&&['first','second','last','keeper'].includes(name))
        await timing(page,n);
      if(hard)await page.keyboard.press('a');else await tap('attack-btn');
      await frames(15);
      if(before){
        assert.equal((await read()).phase,'travel');
        await tap('crossbow-btn');await frames(22);assert.equal((await read()).phase,null);
        return;
      }
      const r=(await read()).r;
      assert(r&&r.ms<220);
      const wait=async ms=>frames(Math.ceil((ms-(await read()).r.ms)*.06));
      const sequence=[
        [[1150,0]],[[1150,1]],[[1150,0],[2240,1]],[[1300,0],[2390,1]],[[1300,1],[2680,0],[3880,0]]
      ][r.index];
      for(const [at,double] of sequence){
        await wait(at-310);
        const prompt=double?'Hold Jump · double':r.index?'Tap Jump · low bar':'Jump now';
        await readable(page,'trail-warning',prompt);await photo(name+'-'+at);
        if(name==='first'||name==='keeper'&&at===1300)await reload();
        if(name==='last'&&double){
          await page.setViewportSize({width:viewport.height,height:viewport.width});
          await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,viewport.height);
          await frames(1);await photo('turned');
          await page.setViewportSize(viewport);
          await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,viewport.width);
        }
        await wait(at-210);
        if(choice!=='miss')await jump(double&&choice!=='short'?16:0);
        await wait(at+72);await photo(name+'-over-'+at);
        if(name==='second')await reload();
        if(start.boss)assert.equal((await read()).boss,start.boss);
      }
      await wait(sequence.at(-1)[0]+(sequence.at(-1)[1]?865:460));
      const end=await read();
      assert.equal(end.r,undefined);assert.equal(end.hp,3);
      if(start.boss){
        assert.deepEqual([end.damage-start.damage,start.boss-end.boss,end.gold],[n,n,start.gold]);
        assert.equal(end.phase,n?end.boss?'struck':'fall':'stoke');
      }else{
        assert.equal(end.earned-start.earned,n);
        assert(end.coins>=start.coins+n&&end.gold>=start.gold+n);
      }
      console.log(name,hard,end.phase,end.earned,end.gold,end.damage,end.boss);
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.119.0':'0.138.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        crystals:{cleared:true},ashlandsUnlocked:true,...(hard?{ashlands:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await photo('intro');
      await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      assert.equal((await read()).enabled,!before);
      const first=4,second=hard?13:8;
      await road(first);await skip('first',1);
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await road(second);await skip('second',2);
      await road(hard?24:14);await skip('last',3);
      await h.touchApproach(page);
      const start=await read(),bank=(await h.wallet(page)).souls;
      console.log('Arrival',hard,JSON.stringify(start));
      assert.deepEqual([start.hp,start.boss,start.souls,start.earned],[3,hard?8:6,2,before?0:6]);
      if(before)continue;
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('cinder-hearth'));
      await stoke();await skip('keeper',start.boss/2);
      await stoke();await observe(page);await skip('return',start.boss/2);
      const end=await read();
      assert.deepEqual([end.boss,end.damage,end.souls],[0,start.boss,2]);
      assert.equal(await page.evaluate(()=>cueAudit.starts.some(v=>v.name==='coal-smash'&&v.peak>0)),!hard);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Cinder Skip · 6 Gold · '+end.damage+' Keeper damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await photo('clear');
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).lavaUnlocked));
      await page.getByRole('button',{name:/REPLAY ASHLANDS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await road(first);await skip('replay',0,'miss');
      await h.touchApproach(page);await tap('vendor-intro-skip');await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await road(second);await skip('short',1,'short');
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-ashlands-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert.equal(JSON.parse(saved).world.player.skipGold,1);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=ashlands]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.hearthHunt);
          await stoke();
          if(strong){
            await skip('miss',0,'miss');await h.untilBossPhase(page,'carry',250);
            await tap('crossbow-btn');await h.untilBossPhase(page,'open');await stoke();
          }
          await skip('rematch',strong?4:3);await stoke();await skip('last-hit',strong?4:3);
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        console.log('Both rematches preserved the wallet and suspended run.');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await photo('error');throw e;}
    finally{await ctx.close();}
  }
};

// Rewind to the moment before takeoff, then let the same coals cross
// under a short hop, a held jump and a missed jump.
async function timing(page,n){
  const trials=await page.evaluate(n=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),boss=!!c.guardian;
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    let runs=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const lag of [75,155,235]){
        s.applyRewindSnapshot(base);
        const dt=1000/hz,tick=()=>s.update(0,dt),r=()=>s.player.skipChain;
        const until=fn=>{
          for(let i=0;i<hz*5;i++){if(fn())return;tick();}
          throw Error('Missed cue '+JSON.stringify([hz,lag,r(),s.ui.trailWarning]));
        };
        const wait=ms=>{for(let t=0;t<ms;t+=dt)tick();};
        s.attack();s.attackEnd();until(r);
        const entry=s.worldSnapshot();
        for(const choice of ['miss','short','long','all']){
          s.applyRewindSnapshot(entry);
          let expected=0,contact;
          for(let frames=0;r()&&frames<hz*5;frames++){
            const cue=s.ui.trailWarning;
            if(choice==='miss'||!(/^(Jump now|Tap Jump|Hold Jump)/.test(cue))){tick();continue;}
            const double=cue.startsWith('Hold'),low=cue.startsWith('Tap');
            const hold=choice==='long'||choice==='all'&&double;
            const index=r().next;
            wait(lag);s.jump();
            if(hold)wait(220);
            s.jumpEnd();until(()=>!r()||r().next>index);
            if(!r())throw Error(JSON.stringify({hz,lag,n,choice,index,cue}));
            if(!contact)contact=s.worldSnapshot();
            // A full swing started very late may slip below a low bar.
            if(!low||!hold)expected++;
            else if(lag===235)expected++;
            if(double&&hold)expected++;
          }
          if(r())throw Error('Unfinished rope');
          const gained=boss?base.guardian.hp-c.guardian.hp:(s.player.skipGold||0)-(base.player.skipGold||0);
          if(gained!==expected||choice==='all'&&gained!==n||s.player.hp!==3||boss&&s.goldCollected!==base.goldCollected)
            throw Error(JSON.stringify({hz,lag,n,choice,gained,expected,hp:s.player.hp,boss}));
          if(contact){
            s.applyRewindSnapshot(contact);
            if(r().next!==1||r().hits!==Number(r().hit))throw Error('Earlier turn mutated');
            until(()=>!r());
            const again=boss?base.guardian.hp-c.guardian.hp:(s.player.skipGold||0)-(base.player.skipGold||0);
            if(again>gained||again<contact.player.skipChain.hits)throw Error('Rewind changed an earned hit');
          }
          runs++;
        }
      }
    }finally{
      s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;GRIM_ACTION_AUDIO.play=play;
      c.pendingFeedback.length=pending;s.drawScene();
    }
    return runs;
  },n);
  assert.equal(trials,48);console.log('Timing and Rewind',trials);
}
