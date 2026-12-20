'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const errors=[];
    ctx.on('page',tab=>tab.on('pageerror',e=>errors.push(e.message)));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-bite-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {enabled:c.scytheBite,at:s.elapsed,x:p.x,y:p.y,blade:p.attackMs,slow:p.focusMs,
        bite:p.bite,hp:p.hp,boss:b?.hp,ms:b?.ms,vaults:p.vaults,marks:c.encounter.trail.bite.ink?.commandBuffer.length>0,
        gold:s.goldCollected,souls:s.soulCount};
    });
    const sound=()=>page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('bite-')).map(a=>a.name));
    const reopen=async()=>{
      const before=await read();
      await tap('pause-btn');await page.close();
      page=await ctx.newPage();await h.boot(page);await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),before);
      await observe(page);
    };
    const strike=async(damage,name)=>{
      const hp=(await read()).boss;
      await tap('attack-btn');await frames(3);
      const windup=await read();
      assert.equal(windup.bite,undefined);
      assert.equal(windup.boss,hp);
      for(let i=0;i<14&&!(await read()).bite;i++)await frames(1);
      const hit=await read();
      assert(hit.bite&&hit.marks,JSON.stringify({name,hit}));
      assert.equal(hit.bite.damage,damage);
      if(hp!=null)assert.equal(hit.boss,hp-damage);
      console.log('Contact',hard,name,hit.at,hit.hp,hit.boss);
      await shot(name);
      const hold=damage+2;
      for(let i=1;i<=hold;i++){
        await frames(1);
        const stopped=await read();
        for(const k of ['at','x','y','blade','slow','hp','boss','ms','gold','souls'])assert.equal(stopped[k],hit[k],k);
        assert(Math.abs(stopped.bite.remaining-(hold-i)*1000/60)<1e-6);
        if(i===1&&name===(hard?'heart':'knot')){
          assert.deepEqual(await sound(),hard?[]:['bite-wood']);
          await reopen();
        }
        if(i===1&&name==='knot'){
          // Accept Jump between the two held frames, while the knot is split.
          await tap('jump-btn');
          assert.equal((await read()).vaults,1);
          hit.y=(await read()).y;
        }
      }
      await frames(1);
      assert((await read()).at>hit.at);
      return hit;
    };
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap(hard?'stag-race':'campaign-primary');
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      const start=await read();
      assert(start.enabled);
      await tap('attack-btn');await frames(20);
      assert(Math.abs((await read()).at-start.at-20/60)<1e-6);
      assert.deepEqual(await sound(),[]);
      await h.touchApproach(page,100);
      const knot=await strike(0,'knot');
      await frames(32);
      const vault=await read();
      assert.equal(vault.gold,knot.gold+2);
      assert.equal(vault.bite,undefined);
      assert.deepEqual(await sound(),[]);
      await h.touchApproach(page,203);
      await strike(0,'tree');
      assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].tips.some(t=>t.label.text==='BRAMBLE AHEAD')),false);
      assert.deepEqual(await sound(),hard?[]:['bite-wood']);
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page);await h.untilBossPhase(page,'wind',100);
      if(!hard)await h.holdControl(page,'right',5);
      await frames(3);await observe(page);
      await strike(0,'vine');await h.untilBossPhase(page,'open',410);
      const first=await strike(1,'heart');
      await h.untilBossPhase(page,'open',first.ms+600);
      const second=await strike(2,'break');
      assert.deepEqual(await sound(),hard?[]:['bite-wood','bite-heart','bite-heart']);
      await h.defeatGuardian(page);
      const final=await read();
      assert.deepEqual([final.hp,final.boss,final.souls],[3,0,2]);
      assert(final.bite?.finish&&final.marks);
      assert.equal(final.bite.remaining,100);
      assert.equal((await sound()).filter(name=>name==='bite-finish').length,hard?0:1);
      await shot('finish');
      if(!hard)await reopen();
      await frames(6);assert.equal((await read()).ms,final.ms);
      // The entire fall, including contact, takes 1.1 seconds even on resume.
      await frames(59);assert.equal((await read()).boss,0);
      await frames(2);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      console.log('Scythe Bite',hard,{knot:knot.bite,heart:first.bite,split:second.bite,final,receipt});
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).bite,undefined);
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last frame',await read().catch(()=>null),errors);await shot('error').catch(()=>{});throw e;}
    finally{await ctx.close();}
  }
};
