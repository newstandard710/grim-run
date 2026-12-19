'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','tundra');
  h.url.searchParams.set('session','crown-saw');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL),
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const cut=n=>h.holdControl(page,'attack',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign;
      return {b:c.guardian,enabled:c.crownSaw,hp:s.player.hp,damage:s.player.sawDamage||0,
        gold:s.goldCollected,souls:s.soulCount,swing:s.swingSequence,cooldown:s.gunCooldownMs};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#tundra-hard').check();
      await tap('campaign-tundra');
    };
    async function expose(){
      let b;
      do{
        b=await h.untilBossPhase(page,'flight',155);
        await h.holdControl(page,b.kind==='halo'?'slide':'jump',29);
      }while(b.paired&&!b.follow);
      await h.untilBossPhase(page,'open',180);
      assert.equal((await read()).hp,3);
      assert.deepEqual(await page.evaluate(()=>{
        const a=grimRun.scene.scenes[0].campaign.encounter.art;
        return [a.title.text,a.alternative?.visible,a.alternative?.text];
      }),['SHOOT THE HEART',true,'OR HOLD CUT']);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='tundra'||GRIM_META.testSave)throw Error('Expected isolated save');
        localStorage.setItem('grim-run-tundra-attempt-v1','untouched');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({tundra:{cleared:true,bonus:1,bonusTotal:4}}));
      },hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page);
      const start=await read(),health=hard?9:7;
      assert.deepEqual([start.enabled,start.b.hp,start.hp],[true,health,3]);
      const balance=(await h.wallet(page)).souls;
      console.log(viewport,'Arrival',start.gold,'Gold',start.souls,'Souls');
      await expose();await shot('choice');
      if(process.argv.includes('--timing'))await timing(page);
      await observe(page);
      await cut(async()=>{
        await frames(13);assert.equal((await read()).damage,0);
        await frames(55);await shot('red');
        await frames(9);
      });
      const jam=await read();
      assert.deepEqual([jam.b.phase,jam.damage,jam.b.hp],['struck',2,health-2]);
      const audio=await page.evaluate(()=>cueAudit.starts.filter(a=>a.name.startsWith('saw-')&&a.peak>0).map(a=>a.name));
      assert.deepEqual(audio,hard?[]:['saw-1','saw-2','saw-jam']);
      await expose();
      await cut(54);await frames(8);await shot('gold');
      const before=await read();
      assert.equal(before.b.phase,'saw');
      assert.equal(before.damage,4);
      await tap('crossbow-btn');
      assert.deepEqual(await read(),before,'A committed blade cannot spend a bolt');
      await tap('pause-btn');await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),before,'Resume keeps blade speed and partial damage');
      await frames(13);
      await cut(17);await frames(21);
      await cut(17);await shot('last');await frames(16);
      const after=await read();
      assert.deepEqual([after.damage,after.b.hp,after.swing,after.hp],[7,health-7,before.swing,3]);
      if(hard){await expose();await cut(80);}
      const end=await read();
      assert.deepEqual([end.b.phase,end.damage,end.hp,end.gold],['fall',health,3,start.gold]);
      await frames(80);
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Crown Saw '+health+' damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      await shot('clear');
      await page.getByRole('button',{name:/REPLAY TUNDRA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();
      assert.deepEqual([replay.damage,replay.hp,replay.b],[0,3,null]);
      assert.equal(await page.evaluate(()=>localStorage.getItem('grim-run-tundra-attempt-v1')),'untouched');
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal',health,'damage, overheat, five hits, reload, audio, rewards and replay passed');
    }catch(e){console.error('Last frame',await read(),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Start each timing trial at the opening earned above. Use the real game
// update, Scythe input, held-key state and Rewind snapshot restoration.
async function timing(page){
  const runs=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),levels=s.powerManager.levels;
    const draw=s.drawScene,save=c.save,old={...levels};
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const slow of [false,true])for(const cleave of [0,3])
        for(const mode of ['tap','jam','gold']){
          s.applyRewindSnapshot(base);
          levels.soulCleave=cleave;levels.deathsDelay=slow?4:0;
          if(slow)s.activateSlowTime();
          const b=c.guardian;
          s.ui.heldKeys.add('KeyA');s.attack();
          if(mode==='tap')s.ui.heldKeys.delete('KeyA');
          for(let i=0;i<8*hz&&b.phase==='saw';i++){
            if(mode==='gold'){
              if(b.rpm>=660)s.ui.heldKeys.delete('KeyA');
              if(b.rpm<=380&&!s.ui.cutting){s.ui.heldKeys.add('KeyA');s.attack();}
            }
            s.update(0,1000/hz);
          }
          s.ui.heldKeys.delete('KeyA');
          const damage={tap:1,jam:2,gold:5}[mode];
          if(s.player.sawDamage!==damage||b.hp!==base.guardian.hp-damage||s.swingSequence!==base.swingSequence+1)
            throw Error(JSON.stringify({hz,slow,cleave,mode,b}));
          count++;
        }
    }finally{
      s.ui.heldKeys.delete('KeyA');Object.assign(levels,old);s.applyRewindSnapshot(base);
      c.save=save;s.drawScene=draw;s.drawScene();
    }
    return count;
  });
  console.log('Saw timing trials',runs);assert.equal(runs,36);
}
