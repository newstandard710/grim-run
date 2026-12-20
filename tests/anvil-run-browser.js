'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','lava');
  h.url.searchParams.set('session','anvil');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const boss=(phase,ms)=>h.untilBossPhase(page,phase,ms);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player;
      return {version:GRIM_CONFIG.version,enabled:c.anvilRun,b:c.guardian,hp:p.hp,damage:p.anvilDamage||0,
        x:p.x,y:p.y,vy:p.velocityY,gold:s.goldCollected,souls:s.soulCount};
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
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),before);
      await observe(page);
    };
    const approach=async()=>{
      const gap=await h.basaltPosition(page,'gap');
      await h.holdControl(page,'jump',32);
      if(gap.double){
        assert.equal((await h.basaltPosition(page,'gap')).slab,1);
        await h.holdControl(page,'jump',32);
      }
      await h.basaltPosition(page,'hand');
      assert.match(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.art.label.text),/SLIDE UNDER/);
      await shot('hand');
      await h.holdControl(page,'slide','anvil');
      await frames(20);await shot('tunnel');
    };
    const waitForStrip=async second=>{
      await page.evaluate(second=>{
        const s=grimRun.scene.scenes[0],f=s.campaign.encounter,b=s.campaign.guardian;
        for(let i=0;i<140;i++){
          if(s.ui.lessonControl==='jump'&&(!second||s.player.x>b.elbowX+32))return;
          s.update(0,1000/60);
        }
        throw Error('Missed Jump cue '+JSON.stringify(b));
      },second);
      await frames(10);await shot(second?'second':'first');
      assert(await page.locator('#jump-btn').evaluate(el=>el.classList.contains('lesson-ready')));
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({lava:{cleared:true,bonus:3,bonusTotal:3}})));
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).waitFor();
      await shot('intro');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.locator('#mute-actions').evaluate(el=>el.click());
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await h.touchApproach(page);
      const start=await read(),health=hard?7:5,bank=(await h.wallet(page)).souls;
      assert.deepEqual([start.enabled,start.b.hp,start.hp,start.souls],[true,health,3,2]);
      console.log(viewport,start.version,'Arrival',start.gold,'Gold',start.souls,'Souls');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('basalt-causeway'));
      await approach();
      if(process.argv.includes('--timing'))await timing(page);
      await waitForStrip(false);await tap('jump-btn');await frames(2);await reload();
      await frames(6);await shot('rebound');
      const first=await read();
      assert.equal(first.b.hp,health-1);assert(first.vy>0);
      await reload();await waitForStrip(true);await tap('jump-btn');await frames(10);
      const combo=await read();
      assert.deepEqual([combo.b.hp,combo.b.phase,combo.damage],[health-4,'struck',4]);
      await shot('break');
      const sounds=await page.evaluate(()=>cueAudit.starts.filter(a=>a.name.startsWith('anvil-')&&a.peak>0).map(a=>a.name));
      assert.deepEqual(sounds,hard?[]:['anvil-smash']);
      console.log('Rivets',health,'→',first.b.hp,'→',combo.b.hp,sounds);
      // An early jump rebounds without scoring. Hard also covers the
      // high hand, a single second hit and a capped finish on a double split.
      await approach();await tap('jump-btn');await frames(10);
      assert.equal((await read()).damage,4);
      await waitForStrip(true);await tap('jump-btn');await frames(9);
      assert.equal((await read()).damage,5);
      if(hard){
        await approach();
        for(const second of [false,true]){
          await waitForStrip(second);await h.holdControl(page,'jump',7);
        }
      }
      const end=await read();
      assert.deepEqual([end.hp,end.b.phase,end.b.hp,end.damage,end.gold,end.souls],[3,'fall',0,health,start.gold,2]);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.getByText(hard?'LAVA HARD CLEARED':'LAVA CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Anvil Run · '+health+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      await shot('receipt');
      await page.getByRole('button',{name:hard?'REPLAY LAVA HARD':'REPLAY LAVA'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const retry=await read();assert.deepEqual([retry.hp,retry.b,retry.damage,retry.enabled],[3,null,0,true]);
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','miss, reload, audio, clear, rewards and replay passed');
    }catch(e){console.error('Last frame',await read(),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Replay the approach from the actual tunnel. Check the first and last
// lit frames and an ordinary reaction delay with short and held jumps.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,a=c.encounter.anvil,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,load=s.runLoadout,levels=s.powerManager.levels,old={...levels};
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const slow of [0,1,2,3,4])for(const leap of [0,3])
      for(const hold of [true,false])for(const delay of [0,210,'last']){
        s.applyRewindSnapshot(base);
        s.runLoadout={...load,levels:{...load.levels,deathsLeap:leap}};
        levels.deathsDelay=slow;
        const dt=1000/hz,step=()=>s.update(0,dt);
        if(slow)s.player.slowMs=2500;
        const check=condition=>{
          for(let i=0;i<6*hz&&!condition();i++)step();
          if(!condition())throw Error(JSON.stringify({hz,slow,leap,hold,delay,b:c.guardian,p:s.player}));
        };
        for(const second of [false,true]){
          check(()=>a.ready(c.guardian,second));
          if(delay==='last'){
            let before;
            do{before=s.worldSnapshot();step();}while(a.ready(c.guardian,second));
            s.applyRewindSnapshot(before);
          }else for(let i=0;i*dt<delay;i++)step();
          if(!a.ready(c.guardian,second))throw Error('Jump window closed');
          s.jump();
          if(!hold)s.jumpEnd();
          for(let i=0;i*dt<175;i++)step();
          s.jumpEnd();
          if(c.guardian.hp!==base.guardian.hp-(second?4:1))
            throw Error(JSON.stringify({hz,slow,leap,hold,delay,second,actual:c.guardian}));
        }
        count++;
      }
    }finally{
      s.runLoadout=load;Object.assign(levels,old);
      s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return count;
  });
  console.log('Anvil Run timing',result);
  assert.equal(result,180);
}
