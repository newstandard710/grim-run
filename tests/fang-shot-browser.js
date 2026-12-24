'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-fang');
  h.url.searchParams.set('playtest','caves');
  h.url.searchParams.set('session','fang-shot');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap();
    const frames=n=>h.advance(page,'frames',n);
    const press=id=>hard?page.keyboard.press(id==='crossbow'?'KeyF':'KeyA'):tap(id+'-btn');
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-fang-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign;
      return {hp:p.hp,b:c.guardian,on:!!c.fangShot,gold:s.goldCollected,souls:s.soulCount,
        hits:p.fangHits||0,damage:p.fangDamage||0,x:p.x,caption:c.encounter.art.title?.text};
    });
    const move=async u=>{
      const x=await page.evaluate(u=>{
        const c=grimRun.scene.scenes[0].campaign;
        return c.encounter.world(c.guardian,u);
      },u);
      await h.moveInArena(page,x,hard);
    };
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#caves-hard').check();
      await tap('campaign-caves');
    };
    const reload=async()=>{
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old);
    };
    const nest=async()=>{
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible()){
        await tap('vendor-intro-skip');await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        await h.touchApproach(page);
      }
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('brood-ambush'));
      const start=await read();
      assert.deepEqual([start.on,start.hp,start.b.hp,start.hits],[!before,3,hard?8:6,0]);
      return start;
    };
    const pin=async()=>{
      await h.untilBossPhase(page,'stalk');await move(.5);
      await h.untilBossPhase(page,'coil',300);await press('crossbow');
      const b=await h.untilBossPhase(page,'pinned',110);
      assert(b.severed);
      const spot=await page.evaluate(()=>{
        const c=grimRun.scene.scenes[0].campaign,b=c.guardian,f=c.encounter;
        return {x:f.world(b,b.landing),side:b.landing<.5?-1:1};
      });
      await h.moveInArena(page,spot.x-spot.side*49,hard);
      await h.moveInArena(page,(await read()).x+spot.side,hard,'attack');await frames(26);
      const a=await read();
      assert.equal(a.b.hp,b.hp-1,JSON.stringify(a));
      return a;
    };
    const load=async a=>{
      await move(a.b.fang);
      assert.equal((await read()).caption,'DOWN TO LOAD FANG');
      await shot('load');
      if(hard){
        await page.keyboard.down('ArrowDown');await frames(4);await page.keyboard.up('ArrowDown');
      }else await h.holdControl(page,'slide',4);
      assert.equal((await read()).b.phase,'fangAim');
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.95.0':'0.106.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='caves'||GRIM_META.testSave)throw Error('Expected isolated Caves save');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({caves:{cleared:true,bonus:3,bonusTotal:3}}));
      },hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      const start=await nest();
      const bank=(await h.wallet(page)).souls;
      console.log('Nest',hard,start.gold,start.souls,start.hp,start.b.hp);
      for(let i=0;i<2;i++){
        const a=await pin();
        if(before){
          assert.equal(a.b.fang,undefined);
          await press('attack');await frames(16);
          console.log('Ordinary follow-up',hard,(await read()).b.hp);
          assert.equal((await read()).b.hp,start.b.hp-2);
          break;
        }
        assert.match(a.caption,/FOR FANG/);
        if(!i){await shot('choice');await reload();}
        await observe(page);
        await load(a);
        await move(.5);
        if(!i&&process.argv.includes('--timing'))await timing(page);
        const power=hard?3:2;
        await h.untilBossPhase(page,'fangAim',hard?2520:1350);
        const aim=await read();
        assert.match(aim.caption,aim.b.hp<=2?/SHOOT NOW · FINISH/:hard?/SHOOT NOW · 3/:/SHOOT FOR 2 · WAIT FOR 3/,JSON.stringify(aim));
        await shot('aim'+i);
        await press('crossbow');await frames(6);
        assert.equal((await read()).b.shotAt,aim.b.ms);
        await shot('flight');
        if(!i)await reload();
        await frames(14);
        const hit=await read();
        console.log('Fang',power,hit.b.hp,hit.hp,hit.damage);
        assert.deepEqual([hit.b.phase,hit.hp,hit.b.hp,hit.hits,hit.damage,hit.gold,hit.souls],
          ['fangFall',3,a.b.hp-power,i+1,(i+1)*power,start.gold,start.souls]);
        await shot('impact');
        if(i){
          const heard=await page.evaluate(()=>[...new Set(cueAudit.starts.filter(a=>a.peak>0&&
            ['silk-reel','bow-shot','stitch-impact'].includes(a.name)).map(a=>a.name))].sort());
          assert.deepEqual(heard,hard?[]:['bow-shot','silk-reel','stitch-impact']);
        }
      }
      if(before)continue;
      await frames(100);
      await page.getByText(hard?'CAVES HARD CLEARED':'CAVES CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Fang Shots 2 · Fang damage '+(hard?6:4)));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      await shot('clear');
      await page.getByRole('button',{name:hard?'REPLAY CAVES HARD':'REPLAY CAVES'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await nest();
      const miss=await pin();await load(miss);
      await h.untilBossPhase(page,'fangAim',1250);
      await press('crossbow');await frames(21);
      const result=await read();
      assert.deepEqual([result.b.hp,result.hp,result.hits,result.caption],[miss.b.hp,3,0,'FANG MISSED']);
      const again=await pin();await press('attack');await frames(18);
      assert.equal((await read()).b.hp,again.b.hp-1);
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear, reward, replay, miss and regular second cut passed.');
    }finally{await ctx.close();}
  }
};

// Branch from the first loaded fang on the real stage. Keep the saved shot
// fixed while moving the shooter away, including after a Rewind restore.
async function timing(page){
  const count=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,base=s.worldSnapshot();
    const save=c.save,draw=s.drawScene,levels=s.powerManager.levels;
    const rapid=levels.rapidFire,flame=levels.powerShot;
    let count=0;
    try{
      c.save=()=>true;s.drawScene=()=>{};
      for(const hz of [30,60,90,120])for(const rank of [0,3])for(const side of [.1,.9])
        for(const [power,ms] of [[2,1350],[3,2520],[0,1350],[0,2000]])for(const lag of [-80,0,80]){
          s.applyRewindSnapshot(base);
          const step=()=>s.update(0,1000/hz),b=c.guardian,hp=b.hp;
          levels.rapidFire=rank;levels.powerShot=rank;
          b.fang=side;
          s.player.x=f.world(b,power?.5:side);
          while(b.ms<ms+lag)step();
          if(!s.fireCrossbow()||s.fireCrossbow())throw Error('Expected exactly one shot');
          const snap=s.worldSnapshot();
          step();step();s.applyRewindSnapshot(snap);
          s.player.x=f.world(c.guardian,power?side:.5);
          for(let k=0;k<hz&&c.guardian.phase==='fangAim';k++)step();
          if(c.guardian.phase!=='fangFall'||hp-c.guardian.hp!==power||s.player.hp!==3)
            throw Error('Fang timing '+JSON.stringify([hz,rank,side,power,ms,lag,c.guardian]));
          count++;
        }
    }finally{
      levels.rapidFire=rapid;levels.powerShot=flame;
      s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return count;
  });
  assert.equal(count,192);
  console.log(count,'shots with Rewind restores at 30, 60, 90 and 120 Hz passed.');
}
