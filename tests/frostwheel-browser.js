'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','tundra');
  h.url.searchParams.set('session','wheel');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,b=s.campaign.guardian;
      return {m:s.distance,hp:p.hp,coins:s.coinCount,gold:p.twinGold||0,pairs:p.wheelPairs||0,
        damage:p.wheelDamage||0,a:b||p.twins,enabled:s.campaign.frostwheel,ground:p.grounded,state:s.state,cause:s.lastDamage?.source};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#tundra-hard').check();
      await tap('campaign-tundra');
    };
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await observe(page);
      assert.deepEqual(await read(),before);
    };
    async function throwBlade(high,name){
      if(high){await tap('jump-btn');await frames(7);}
      if(name)await shot(name+'-ready');
      await tap('attack-btn');await frames(21);
      const {a}=await read();
      assert.equal(a.phase,'wheel');
      assert.equal(a.wheelHigh,high);
      if(name)await shot(name+'-turn');
      if(name==='first')await reload();
      await tap(high?'slide-btn':'jump-btn');await frames(12);
      assert((await read()).a.bent);
      if(name==='rake')await reload();
      await frames(18);
      if(name)await shot(name+'-bend');
      await frames(11);
      if(name)await shot(name+'-hit');
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas'),
        process.env.GRIM_RENDERER||'canvas');
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='tundra'||GRIM_META.testSave)throw Error('Expected isolated save');
        localStorage.setItem('grim-run-tundra-attempt-v1','untouched');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({tundra:{cleared:true,bonus:1,bonusTotal:4}}));
      },hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      const markers=await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0];
        return s.forestRoute.twins.map(t=>[(t.x-s.startX)/GRIM_CONFIG.pxPerMeter,t.bonusHigh]);
      });
      assert.equal(markers.length,10);
      for(const [i,[m,high]] of markers.entries()){
        if(i===2){
          await h.touchApproach(page);await tap('vendor-intro-skip');
          await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        }
        await h.touchApproach(page,m);
        if(i===3||i===7)await h.holdControl(page,'slide',async()=>{
          await frames(2);
          assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.twins.cue().text),'Hold Slide under ice');
          await frames(16);
        });
        // Finish the preceding jump, slide or bramble swing before choosing a lane.
        await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0],p=s.player;
          for(let i=0;i<65&&(!p.grounded||p.sliding||p.attackCooldownMs||!p.twins);i++)s.update(0,1000/60);
          s.drawScene();
        });
        const before=await read();
        assert(before.enabled&&before.ground&&before.a?.phase==='choose');
        assert.equal(before.a.index,i);
        await throwBlade(high,['first','second'][i]);
        const after=await read();
        assert.deepEqual([after.hp,after.pairs,after.gold],[3,i+1,2*(i+1)]);
        if(i===0){
          const cues=await page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('wheel-')).map(a=>a.name));
          assert.deepEqual(cues,hard?[]:['wheel-bend','wheel-hit']);
        }
      }
      await h.touchApproach(page);
      const arrival=await read(),startHp=hard?9:7;
      assert.equal(arrival.a.hp,startHp);
      console.log(viewport,'Arrival',arrival.m,arrival.hp,arrival.gold,arrival.coins);
      for(let i=0;i<3;i++){
        const b=await h.untilBossPhase(page,'gather',550);
        assert.equal(b.hp,startHp-3*i);
        const cue=await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0],{title,alternative}=s.campaign.encounter.art;
          return [title.visible&&title.text,alternative?.visible&&alternative.text,
            title.getBounds().left>=s.cameraX&&alternative.getBounds().right<=s.cameraX+s.width];
        });
        assert.deepEqual(cue,['SHOOT THE WISP',b.kind==='halo'?'OR JUMP + CUT':'OR CUT LOW',true]);
        await throwBlade(b.kind==='halo',i<2?b.kind:null);
        const after=await read();
        assert.deepEqual([after.hp,after.a.hp,after.damage],[3,Math.max(0,b.hp-3),Math.min(startHp,3*(i+1))]);
      }
      assert.equal((await read()).a.phase,'fall');
      const balance=(await h.wallet(page)).souls;
      await frames(80);
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),
        new RegExp('10 / 10 · 20 Gold · Frostwheel 10 pairs, '+startHp+' damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      await shot('receipt');
      await page.getByRole('button',{name:/REPLAY TUNDRA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();
      assert.deepEqual([replay.m,replay.gold,replay.pairs,replay.damage],[0,0,0,0]);
      // Let the blade miss. The surviving halo still sweeps the road and
      // the original follow-up shot can still finish the pair exactly once.
      await h.touchApproach(page,markers[0][0]);await frames(36);
      await tap('attack-btn');await frames(62);
      const miss=await read();
      assert.equal(miss.a.phase,'dive');assert(miss.a.high);
      assert.equal(miss.gold,0);
      await frames(30);await h.holdControl(page,'slide',38);
      assert.equal((await read()).a.phase,'return');
      await tap('crossbow-btn');await frames(16);
      const recovery=await read();
      assert.deepEqual([recovery.hp,recovery.gold,recovery.pairs],[3,2,0]);
      assert.equal(await page.evaluate(()=>localStorage.getItem('grim-run-tundra-attempt-v1')),'untouched');
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','10 pairs, Frost Crown, reloads, receipts and replay passed');
    }catch(e){console.error('Last frame',await read(),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};
