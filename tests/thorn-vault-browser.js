'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

// Restore the same approach before every input. Use the registered blade,
// real landing and pickup checks, and the actual sprint recorder.
async function timing(page){
  return page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,rank=s.runLoadout.levels.deathsLeap;
    const old=c.thornVault,levels=s.powerManager.levels,delay=levels.deathsDelay;
    // A loose Gold at 1,017.5 m can be collected during the same vault.
    // Count actual snare pickups separately, without changing their handling.
    const trail=c.encounter.trail,collect=trail.collect;
    let high=0,low=0;
    const errors=[];
    let vaults=0,skips=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      trail.collect=function(coin){
        if(coin.lane==='high')high++;else low++;
        return collect.call(this,coin);
      };
      for(const fps of [30,60,120])for(const leap of [0,3])for(const slow of ['ordinary','stored','delay'])
        for(const tap of ['early',0,100,200,'late','old','low']){
          high=low=0;
          const dt=1000/fps;
          s.applyRewindSnapshot(base);
          const p=s.player,a=p.thorn;
          c.thornVault=tap!=='old';
          s.runLoadout.levels.deathsLeap=leap;
          levels.deathsDelay=slow==='delay'?4:0;
          if(slow==='delay')p.slowMs=1230;
          if(slow==='stored')p.focusMs=1200;
          const tick=()=>s.update(0,dt);
          const wait=ms=>{for(let i=0;i<Math.round(ms/dt);i++)tick();};
          const fail=why=>errors.push({why,fps,leap,slow,tap,ground:p.grounded,path:a.path,
            x:Math.round(p.x-a.x),gold:s.goldCollected-base.goldCollected,hp:p.hp});
          s.attack();
          if(tap==='early'){wait(66);s.jump();s.jumpEnd();}
          for(let i=0;i<fps*.3&&!a.action;i++)tick();
          if(a.action!=='cut'){fail('blade');continue;}
          if(tap!=='early'&&tap!=='low'){
            wait(tap==='late'?267:tap==='old'?100:tap);s.jump();s.jumpEnd();
          }
          const expected=!['late','old','low'].includes(tap);
          for(let i=0;i<fps*1.35;i++){
            tick();
            if(expected ? a.landedAt!=null : p.grounded&&i>fps*.45)break;
          }
          if(p.hp!==base.player.hp||!!a.vaultAt!==expected||
            (p.vaults||0)!==(base.player.vaults||0)+Number(expected))fail('state');
          if(expected){
            if(!p.grounded||low||high!==(a.fork?1:2)||(a.fork&&a.path!=='high'))fail('reward');
            if(a.paired&&a.burr!=='broken')fail('roller');
            vaults++;
          }else{
            if(a.path==='high'||high||low>1)fail('skip');
            skips++;
          }
        }
    }finally{
      s.applyRewindSnapshot(base);s.runLoadout.levels.deathsLeap=rank;
      c.thornVault=old;levels.deathsDelay=delay;delete trail.collect;
      c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {vaults,skips,errors:errors.slice(0,5),failed:errors.length};
  });
}

module.exports=async(browser,h)=>{
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL),
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-vault-'+name+'.png'});
    };
    const frames=n=>h.advance(page,'frames',n);
    const tap=id=>page.locator('#'+id+'-btn').tap();
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,a=p.thorn;
      return {loose:s.coins.filter(o=>o.interval!=null&&!o.taken).map(o=>o.x),
        v:GRIM_CONFIG.version,enabled:s.campaign.thornVault,hp:p.hp,gold:s.goldCollected,souls:s.soulCount,
        time:s.elapsed,d:s.distance,vaults:p.vaults||0,climbs:p.boughs||0,ledge:p.onSoulPlatform,boost:p.race?.gain,
        y:p.y,x:p.x,vy:p.velocityY,dx:a?.x-p.x,path:a?.path,action:a?.action,ground:p.grounded,cue:s.ui.trailWarning};
    });
    try{
      await h.boot(page);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await page.locator(hard?'#stag-race':'#campaign-primary').tap();
      if(!hard)await page.locator('#forest-story-skip').tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      let i=0,failed=0;
      for(const m of [111,294,502,853,1003,1302,1657,1855,2060,2400]){
        await h.touchApproach(page,m-13);
        // A press after a rock or gap must wait for touchdown.
        await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0],p=s.player;
          for(let n=0;n<50&&(p.thorn.x-p.x>141||!p.grounded);n++)s.update(0,1000/60);
        });
        const before=await read();
        assert(before.enabled&&before.dx>50&&before.ground&&before.hp===3,JSON.stringify({m,before}));
        if(process.argv.includes('--timing')){
          const r=await timing(page);console.log(hard,m,JSON.stringify(r));failed+=r.failed;
          assert.equal(r.vaults+r.skips,126);
        }
        if(!i){await observe(page);await shot('approach');}
        await tap('attack');await frames(i===1?4:12);
        if(!i){assert.match((await read()).cue,/Tap Jump to vault/);await shot('cue');}
        await tap('jump');await frames(9);
        const takeoff=await read();
        assert.equal(takeoff.vaults,++i,JSON.stringify({m,before,takeoff}));
        if(i===1){
          const sounds=await page.evaluate(()=>cueAudit.starts.filter(c=>c.name==='thorn-vault'&&c.peak>0).length);
          assert.equal(sounds,hard?0:1);
          await shot('launch');
          if(!hard){
            await tap('pause');await h.boot(page);await h.restoreForest(page);await h.resume(page);
            const resumed=await read();
            for(const key of ['x','y','vy','vaults','time','gold','enabled'])assert.equal(resumed[key],takeoff[key],key);
          }
        }
        if(i===2){await frames(10);await shot('pair');}
        if(i===3){await frames(9);await shot('bough');}
        await frames(i===2?42:i===3?33:45);
        const land=await read();
        assert.equal(land.hp,3,JSON.stringify(land));
        // Gold placed on the original trail can overlap the vault. Track
        // only additional pickups close enough to have been collected.
        const loose=before.loose.filter(x=>x>before.x-34&&!land.loose.includes(x)).length;
        const fork=[502,1302,2060].includes(m);
        if(fork)assert.equal(land.ledge,'canopy',JSON.stringify(land));
        assert.equal(land.gold-before.gold-loose,fork?1:2,JSON.stringify({m,before,land}));
        if(i===2&&hard)assert(land.boost>7,JSON.stringify(land));
        if(i===3){
          await shot('landing');
          await h.runForest(page);
          if(await page.locator('#vendor-intro-skip').isVisible())await page.locator('#vendor-intro-skip').tap();
          await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        }
      }
      assert.equal(failed,0);
      await h.runForest(page);
      const arrival=await read();
      console.log('Guardian',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.souls,arrival.vaults,arrival.climbs,arrival.gold],[3,2,10,3,30]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await page.locator('#forest-story-skip').tap();
      await shot('clear');
      assert.match(await page.locator('#campaign-detail').innerText(),/Thorn Vaults 10/);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      if(!hard)assert.equal((await h.soulResult(page)).Wallet,'5');
      else assert(await page.locator('#shadow-race').isVisible());
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).vaults,0);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
    }finally{await ctx.close();}
  }
};
