'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-sweep');
  h.url.searchParams.set('playtest','crystals');
  h.url.searchParams.set('session','sweep');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian,j=b||p;
      return {hp:p.hp,on:!!c.prismSweep,phase:b?b.phase:p.prismPhase,ms:b?b.ms:p.prismMs,
        bits:j.sweepHits,count:j.sweepCount,heat:j.sweepHeat,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,
        earned:p.sweepGold||0,damage:p.sweepDamage||0,boss:b?.hp,bolt:s.bullets[0]?.campaignTarget};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#crystals-hard').check();
      await tap('campaign-crystals');
    };
    const reload=async()=>{
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old,'Resume the exact bolt, pattern, hits and rewards');
    };
    const move=async(name,n)=>{
      if(!hard)return h.holdControl(page,name,n);
      const key=name==='jump'?'ArrowUp':'ArrowDown';
      await page.keyboard.down(key);await frames(n);await page.keyboard.up(key);
    };
    const shoot=async()=>{
      if(hard){
        await page.keyboard.down('ArrowDown');await frames(2);await page.keyboard.press('KeyF');
        await page.keyboard.up('ArrowDown');
      }else{
        const touch=await ctx.newCDPSession(page);
        try{
          const slide=await h.controlPoint(page,'slide'),bolt=await h.controlPoint(page,'crossbow',2);
          const press=touchPoints=>touch.send('Input.dispatchTouchEvent',{type:touchPoints.length?'touchStart':'touchEnd',touchPoints});
          await press([slide]);await frames(2);await press([slide,bolt]);await press([]);
        }finally{await touch.detach();}
      }
      assert.match((await read()).bolt,before?/^(hook|wick)-/:/^sweep-(hook|wick)-/);
    };
    const span=hard?950:1050;
    async function sweep(name,pattern){
      const start=await read();
      if(name==='reverse')await observe(page);
      await shot(name+'-offer');await shoot();
      if(name==='first')await reload();
      await frames(14);
      if(before){
        assert.equal((await read()).phase,'reel');
        await frames(24);await move('jump',14);await tap('attack-btn');await frames(14);
        return;
      }
      assert.equal((await read()).count,pattern.length);
      if(name==='boss'&&process.argv.includes('--timing'))await timing(page);
      for(let i=0;i<pattern.length;i++){
        const current=await read(),high=pattern[i]==='H';
        const wait=Math.ceil((span*i+200-current.ms)*.06);
        if(wait>0)await frames(wait);
        const control=high?'jump':'slide';
        assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].ui.lessonControl),control);
        if(viewport.height<=430){
          const box=await page.locator('#trail-warning').boundingBox();
          assert(box&&box.y>viewport.height*.75&&box.y+box.height<=viewport.height,
            'Keep the prompt below the crystals and away from Pause');
          assert.equal(await page.evaluate(()=>{
            const c=grimRun.scene.scenes[0].campaign;
            return (c.guardian?c.encounter.art.caption:c.encounter.label).visible;
          }),false,'A second caption would collide with Pause');
        }
        await shot(name+'-'+i);
        await move(control,26);
        const hit=await read();
        await shot(name+'-'+i+'-impact');
        const n=Math.min(i+1,start.boss??Infinity);
        if(start.boss){
          assert.deepEqual([hit.boss,hit.damage,hit.gold],[start.boss-n,start.damage+n,start.gold],JSON.stringify(hit));
          if(!hit.boss)break;
        }else{
          assert.equal(hit.earned,start.earned+n,JSON.stringify(hit));
          assert(hit.coins>=start.coins+n&&hit.gold>=start.gold+n,'Also collect any ordinary road Gold');
        }
        assert.equal(hit.bits,(1<<(i+1))-1);
        if((name==='last'||name==='boss')&&i===1)await reload();
      }
      if((await read()).phase==='sweep')await frames(Math.ceil((span*pattern.length-(await read()).ms)*.06)+2);
      const end=await read();
      assert.equal(end.hp,3);
      assert.equal(end.phase,start.boss?end.boss?'struck':'fall':null);
      console.log(name,JSON.stringify(end));
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.96.0':'0.103.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='crystals'||GRIM_META.testSave)throw Error('Expected separate Crystals profile');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({crystals:{cleared:true,bonus:3,bonusTotal:3}}));
      },hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,59);
      assert.equal((await read()).on,!before);
      await sweep('first','H');
      await h.touchApproach(page,hard?289:215);await sweep('second','HL');
      const last=await page.evaluate(()=>{const s=grimRun.scene.scenes[0];return (s.forestRoute.prisms.at(-1).x-s.startX)/GRIM_CONFIG.pxPerMeter;});
      await h.touchApproach(page,last+7);
      if(await page.locator('#vendor-intro-skip').isVisible()){
        await tap('vendor-intro-skip');await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        await h.touchApproach(page,last+7);
      }
      await sweep('last','HLH');await h.touchApproach(page);
      const start=await read(),bank=(await h.wallet(page)).souls;
      console.log('Sentinel',hard,JSON.stringify(start));
      assert.deepEqual([start.boss,start.hp,start.earned,start.souls],[hard?6:5,3,before?0:6,2]);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('prism-duel'));
      await h.untilBossPhase(page,'align',255);await sweep('boss','HLH');
      if(before){console.log('Before',await read());continue;}
      await h.untilBossPhase(page,'align',255);await sweep('reverse','LHL');
      const end=await read();
      const heard=await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='glass-link'&&a.peak>0));
      assert.equal(heard,!hard);
      assert.deepEqual([end.boss,end.damage,end.souls],[0,hard?6:5,2]);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.getByText(hard?'CRYSTALS HARD CLEARED':'CRYSTALS CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Prism Sweep · 6 Gold · '+end.damage+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      await shot('clear');
      await page.getByRole('button',{name:/REPLAY CRYSTALS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,59);await shoot();await frames(78);
      const miss=await read();
      assert.deepEqual([miss.earned,miss.damage,miss.hp,miss.phase],[0,0,3,'warning']);
      await h.touchApproach(page,hard?289:215);
      assert.equal((await read()).hp,3);
      await tap('crossbow-btn');await frames(12);assert.equal((await read()).phase,'reel');
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear, reward, replay, missed sweep, dodge and standing hook passed.');
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Start on the actual first tether in a full run. Replay the moving ray
// against the live jump physics, including a restore inside each pattern.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),span=c.hard?950:1050;
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    const levels=s.powerManager.levels,old={...levels},failures=[];
    let trials=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,1700])
        for(const lag of [180,245,310])for(const mask of [0,1,2,3,4,5,6,7]){
          s.applyRewindSnapshot(base);
          levels.deathsDelay=slow?4:0;s.player.slowMs=slow;
          const tick=()=>s.update(0,1000/hz);
          for(let i=0;i<3;i++){
            const start=i*span+lag;
            for(let j=0;j<4*hz&&c.guardian.ms<start&&c.guardian.phase==='sweep';j++)tick();
            const hit=mask&(1<<i);
            if(hit)i===1?s.startSlide():s.jump();
            for(let j=0;j<.48*hz;j++)tick();
            s.jumpEnd();s.endSlide();
            if(i===1){
              const snap=s.worldSnapshot();
              tick();tick();s.applyRewindSnapshot(snap);
            }
          }
          for(let j=0;j<hz*2&&c.guardian.phase==='sweep';j++)tick();
          const n=(mask&1)+((mask>>1)&1)+(mask>>2);
          if(c.guardian.hp!==base.guardian.hp-n||(s.player.sweepDamage||0)!==n||s.player.hp!==3||
            c.guardian.phase!==(n?'struck':'align'))failures.push({hz,slow,lag,mask,n,b:c.guardian});
          trials++;
        }
    }finally{
      Object.assign(levels,old);s.applyRewindSnapshot(base);c.pendingFeedback.length=pending;
      s.drawScene=draw;c.save=save;GRIM_ACTION_AUDIO.play=play;s.drawScene();
    }
    return {trials,failed:failures.length,examples:failures.slice(0,3)};
  });
  console.log('Prism Sweep timing',JSON.stringify(result));
  assert.equal(result.failed,0);
}
