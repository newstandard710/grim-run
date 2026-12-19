'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','lava');
  h.url.searchParams.set('session','knell');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-knell-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {version:GRIM_CONFIG.version,on:c.deathKnell,hp:p.hp,m:s.distance,gold:s.goldCollected,
        coins:s.coinCount,earned:p.knellGold||0,damage:p.knellDamage||0,souls:s.soulCount,
        phase:b?.phase,boss:b?.hp,part:b?.hitPart,window:p.knell,wave:p.knellWave};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#lava-hard').check();
      await tap('campaign-lava');
    };
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);await observe(page);
      assert.deepEqual(await read(),before);
    };
    const audio=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.name.startsWith('knell-')&&a.peak>0).map(a=>a.name));
    // Read the rendered instruction, then use the actual Cut button. The
    // first press is airborne, the others straddle touchdown on either side.
    async function leap(name,n,after=0,checkpoint=''){
      const before=await read();
      await shot(name+'-edge');
      await h.holdControl(page,'jump',29);
      await shot(name+'-air');
      await page.evaluate(double=>{
        const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter;
        const expected=double?'Cut now · double':'Cut now';
        for(let i=0;i<40;i++){
          s.update(0,1000/60);
          const cue=c.guardian?f.art.label.text:
            document.getElementById(s.player.trailWarning?'trail-result':'trail-warning').textContent;
          if(cue.toLowerCase()===expected.toLowerCase())return;
        }
        throw Error('Missing '+expected+' at '+s.distance+' in '+JSON.stringify(s.player.knell));
      },n===2);
      if(hard&&name==='second')assert.equal(await page.locator('#trail-warning').innerText(),'Chasm ahead');
      await frames(after);await shot(name+'-cue');
      if(checkpoint==='land')await reload();
      await tap('attack-btn');await frames(2);
      if(checkpoint==='air'){
        assert((await read()).window.cut>0);
        await reload();
      }
      await frames(after?4:11);
      const end=await read();
      assert.equal(end.hp,3);
      assert.equal(end.wave?.n,n,JSON.stringify(end));
      if(before.boss){
        const d=Math.min(before.boss,n);
        assert.deepEqual([end.damage-before.damage,end.boss,end.gold],[d,before.boss-d,before.gold]);
      }else{
        assert.deepEqual([end.earned-before.earned,end.gold-before.gold,end.coins-before.coins],[n,n,n]);
      }
      await shot(name+'-hit');
      if(checkpoint==='hit')await reload();
    }
    try{
      await h.boot(page);
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='lava'||GRIM_META.testSave)throw Error('Expected isolated save');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({lava:{cleared:true,bonus:3,bonusTotal:3}}));
      },hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).waitFor();await shot('intro');
      await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      await h.touchApproach(page,53);
      assert((await read()).on);
      await leap('first',1,0,'air');
      assert.deepEqual(await audio(),hard?[]:['knell-hit']);
      await h.touchApproach(page,hard?169:159);
      if(process.argv.includes('--timing'))await timing(page);
      await leap('second',2,8,'land');
      assert.deepEqual(await audio(),hard?[]:['knell-double']);
      const last=hard?4553:4477;
      await h.touchApproach(page,last);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,last);await leap('last',2,0,'hit');
      await h.touchApproach(page);
      const start=await read();
      console.log('Arrival',start);
      assert.deepEqual([start.hp,start.boss,start.phase,start.earned,start.souls],[3,hard?7:5,'arrival',5,2]);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('basalt-causeway'));
      // Ring, then board the hand and strike a conventional elbow pin.
      for(let i=0;i<(hard?3:2);i++){
        const b=await h.basaltPosition(page,'gap');
        if(b.double){
          await h.holdControl(page,'jump',32);
          assert.equal((await h.basaltPosition(page,'gap')).slab,1);
          assert.equal((await read()).damage,4);
        }
        await leap('fist'+i,2,i===1?8:0,i===0?'air':i===1?'hit':'');
        if((await read()).boss===0)break;
        if(i===0){
          await h.basaltPosition(page,'hand');await h.holdControl(page,'jump',32);
          await h.basaltPosition(page,'aboard');await tap('attack-btn');
          const hit=await h.untilBossPhase(page,'struck');
          assert.equal(hit.hitPart,'elbow');assert.equal(hit.hp,start.boss-3);
        }
      }
      const end=await read(),bank=(await h.wallet(page)).souls;
      assert.deepEqual([end.phase,end.part,end.boss,end.damage,end.hp,end.gold],['fall','knell',0,hard?6:4,3,start.gold]);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.getByText(hard?'LAVA HARD CLEARED':'LAVA CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Death Knell · 5 Gold · '+end.damage+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('receipt');
      await page.getByRole('button',{name:hard?'REPLAY LAVA HARD':'REPLAY LAVA'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,53);await h.holdControl(page,'jump',27);
      await tap('attack-btn');await frames(43);
      const retry=await read();
      assert.deepEqual([retry.hp,retry.damage,retry.earned,retry.window],[3,0,0,undefined]);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
      console.log(end.version,hard?'Hard':'Normal','clear, receipt and early miss on replay',end);
    }catch(e){console.error('Last frame',await read(),errors);await shot('failure');throw e;}
    finally{await ctx.close();}
  }
};

async function timing(page){
  const report=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),save=c.save,draw=s.drawScene;
    const load=s.runLoadout,levels=s.powerManager.levels,old={...levels};
    const counts=[0,0,0],failures=[];
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const rank of [0,1,2,3])for(const cleave of [0,3])
      for(const [delay,n] of [[-310,0],[-155,1],[-55,2],[45,2],[184,1],[300,0],['cue',2]]){
        s.applyRewindSnapshot(base);levels.soulCleave=cleave;
        s.runLoadout={...load,levels:{...load.levels,deathsLeap:rank}};
        const p=s.player,dt=1000/hz;
        const flight=-2000*GRIM_META.jumpVelocity(GRIM_CONFIG.jumpVelocity,s.runLoadout)/GRIM_CONFIG.gravity;
        let pressed=false;
        s.jump();
        for(let i=0;i<hz*1.6;i++){
          if(!pressed&&(delay==='cue'?c.encounter.knell.cue()?.control==='attack':i*dt>=flight+delay)){s.attack();pressed=true;}
          s.update(0,dt);
        }
        if(p.hp!==3||s.goldCollected-base.goldCollected!==n||s.coinCount-base.coinCount!==n||
           p.knellGold-base.player.knellGold!==n||n&&p.cleaveOutcome)
          failures.push({hz,rank,cleave,delay,n,gold:p.knellGold,health:p.hp,cleaveResult:p.cleaveOutcome});
        else counts[n]++;
      }
    }finally{
      s.runLoadout=load;Object.assign(levels,old);s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;s.drawScene();
    }
    return {counts,failed:failures.length,examples:failures.slice(0,4)};
  });
  console.log('Timing',JSON.stringify(report));
  assert.equal(report.failed,0);
}
