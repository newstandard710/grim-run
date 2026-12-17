'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','lava');
  h.url.searchParams.set('session','slab');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL),
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {version:GRIM_CONFIG.version,hp:p.hp,m:s.distance,enabled:c.slabRide,phase:b?.phase,
        boss:b?.hp,slab:p.slab,earned:p.slabGold||0,damage:p.slabDamage||0,grounded:p.grounded,
        coins:s.coinCount,gold:s.goldCollected,held:p.holdSlide,mode:s.state};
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
      await h.resume(page);await observe(page);
      assert.deepEqual(await read(),before);
    };
    async function ride(name,late,checkpoint=false,early=false){
      const before=await read();
      await shot(name+'-edge');
      await h.holdControl(page,'slide',async()=>{
        await page.evaluate(early=>{
          const s=grimRun.scene.scenes[0],p=s.player;
          for(let i=0;i<140;i++){
            const r=p.slab;
            if(r&&p.x>=r.left+(r.right-r.left)*(early?.13:r.late?.69:.46)){
              if(!early&&s.campaign.encounter.ride.cue()!=='RELEASE SLIDE')throw Error('Missing release cue');
              s.drawScene();return;
            }
            s.update(0,1000/60);
          }
          throw Error('Missed slab at '+s.distance);
        },early);
        assert.equal((await read()).slab.late,late);
        await shot(name+'-ride');
        if(checkpoint==='held')await tap('pause-btn');
      });
      if(checkpoint==='held'){
        await h.resume(page);await reload();await tap('slide-btn');
      }
      assert.equal((await read()).slab.release,early?'early':'hit');
      if(checkpoint==='released')await reload();
      await frames(early?41:9);
      const after=await read();
      assert(!after.slab&&after.grounded);
      assert.equal(after.hp,3);
      const n=early||before.boss?0:1;
      assert.deepEqual([after.earned-before.earned,after.gold-before.gold,after.coins-before.coins],[n,n,n]);
      if(before.boss)assert.equal(after.boss,before.boss-1);
      await shot(name+'-impact');
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas'),
        process.env.GRIM_RENDERER||'canvas');
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='lava'||GRIM_META.testSave)throw Error('Expected isolated save');
        localStorage.setItem('grim-run-lava-attempt-v1','untouched');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({lava:{cleared:true,bonus:3,bonusTotal:3}}));
      },hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,53);
      if(process.argv.includes('--timing'))await timing(page);
      await observe(page);
      await ride('first',false);
      const audio=await page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('slab-')).map(a=>a.name));
      assert.deepEqual(audio,hard?[]:['slab-board','slab-ring','slab-smash']);
      await h.touchApproach(page,hard?169:159);
      await ride('late',true,'held');
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page);
      const arrival=await read();console.log(viewport,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned],[3,hard?7:5,2]);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('basalt-causeway'));
      for(let i=0;i<3;i++){
        const b=await h.basaltPosition(page,'gap');
        await ride('fist'+i,!!b.hinge,i===0?'released':false);
        if(b.double){
          await h.basaltPosition(page,'gap');
          await ride('pair',true);
        }
        if(i===2)break;
        await h.basaltPosition(page,'hand');await h.holdControl(page,'jump',32);
        await h.basaltPosition(page,'aboard');
        if(hard&&i===0)await h.basaltPosition(page,'shoulder');
        await tap('attack-btn');await h.untilBossPhase(page,'struck');
      }
      const end=await read(),balance=(await h.wallet(page)).souls;
      assert.deepEqual([end.phase,end.boss,end.damage,end.hp],['fall',0,hard?4:3,3]);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.getByText(hard?'LAVA HARD CLEARED':'LAVA CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('2 Gold · '+end.damage+' fist damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      await shot('receipt');
      await page.getByRole('button',{name:hard?'REPLAY LAVA HARD':'REPLAY LAVA'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const retry=await read();
      assert.deepEqual([retry.m,retry.earned,retry.damage],[0,0,0]);
      await h.touchApproach(page,53);await ride('early',false,false,true);
      assert.equal(await page.evaluate(()=>localStorage.getItem('grim-run-lava-attempt-v1')),'untouched');
      assert.deepEqual(errors,[]);
      console.log(end.version,hard?'Hard':'Normal','clear, receipt and replay passed',end);
    }catch(e){console.error('Last frame',await read(),errors);throw e;}
    finally{await ctx.close();}
  }
};

async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,levels=s.powerManager.levels,levelsBefore={...levels};
    const kit=s.runLoadout.levels,glide=kit.graveGlide;
    let hits=0,skips=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const rank of [0,1,2,3])for(const slow of [0,1,2,3,4])
      for(const release of [.15,.32,.49,.66,.82,null]){
        s.applyRewindSnapshot(base);
        const p=s.player,dt=1000/hz,step=()=>s.update(0,dt);
        kit.graveGlide=rank;levels.deathsDelay=slow;
        s.startSlide();
        for(let i=0;i<4*hz;i++){
          step();
          if(p.slab&&p.holdSlide&&release!=null&&p.x>=p.slab.left+release*(p.slab.right-p.slab.left))s.endSlide();
          if(s.distance>65)break;
        }
        s.endSlide();
        const gold=release>.29&&release<.72?1:0;
        if(p.hp!==3||!p.grounded||s.distance<65||p.slab||(p.slabGold||0)!==gold||
          s.coinCount!==base.coinCount+gold||s.goldCollected!==base.goldCollected+gold)
          throw Error(JSON.stringify({hz,rank,slow,release,hp:p.hp,m:s.distance,earned:p.slabGold,gold:s.goldCollected}));
        if(gold)hits++;else skips++;
      }
    }finally{
      Object.assign(levels,levelsBefore);kit.graveGlide=glide;
      s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {hits,skips};
  });
  assert.deepEqual(result,{hits:180,skips:180});
  console.log('30/60/120 Hz, all slide and slowdown ranks',result);
}
