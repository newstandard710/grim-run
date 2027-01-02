'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-vise'),rewind=process.argv.includes('--vise-rewind');
  let storageState;
  for(const hard of rewind?[false]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,storageState,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(75000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const wait=(phase,ms)=>h.untilBossPhase(page,phase,ms);
    const press=k=>hard?page.keyboard.press(k==='attack'?'a':'f'):tap(k+'-btn');
    const slot=()=>page.evaluate(hard=>localStorage.getItem('grim-run-ashlands-'+(hard?'hard-':'')+'attempt-v1'),hard);
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {on:!!c.cinderVise,phase:b?.phase,ms:b?.ms,cycle:b?.cycle,vise:b?.vise,hp:p.hp,boss:b?.hp,
        damage:p.viseDamage||0,gold:s.goldCollected,souls:s.soulCount,mode:s.state,rewind:s.rewindPlayback?.elapsedMs};
    });
    const cue=()=>page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.art.caption.text);
    async function shot(name){
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-vise-'+name+'.png'});
    }
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#ashlands-hard').check();
      await tap('campaign-ashlands');
    }
    async function reload(){
      const old=await read();
      if(!old.rewind)await tap('pause-btn');
      await page.close();page=await ctx.newPage();await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old);
    }
    async function quench(){
      const b=await wait('stoke');
      if(b.hot>=0){
        const x=await page.evaluate(i=>{
          const c=grimRun.scene.scenes[0].campaign;
          return c.encounter.world(c.guardian,i===0?.7:.31);
        },b.hot);
        await h.moveInArena(page,x,hard);
      }
      await wait('carry',250);await press('crossbow');
      const open=await wait('open',820);
      assert(open.quenched);
      await frames(0);await shot('opening');
      if(!before)assert.match(await cue(),/SHOOT.*VISE/);
      assert.equal(open.playerHp,3);
      await press('crossbow');await frames(27);
      const a=await read();
      assert.equal(a.on,!before);
      assert.equal(a.boss,open.hp);
      assert.equal(a.phase,before?'open':'vise');
      return a;
    }
    async function stand(side){
      const [x,goal]=await page.evaluate(side=>{
        const s=grimRun.scene.scenes[0],c=s.campaign;
        return [s.player.x,c.encounter.world(c.guardian,.5)+side*60];
      },side);
      if(Math.abs(goal-x)>.5)await h.moveInArena(page,goal,hard);
      await frames(1);
    }
    async function pinch(first=false,inspect=false){
      const start=await read(),side=start.vise.side;
      await stand(side);
      await wait('vise',1750);await frames(0);
      assert.match(await cue(),/CUT FOR/);
      await shot('choice');
      if(!first){
        await frames(40);
        const back=await read();
        assert.equal(back.vise.back,true,JSON.stringify(back));
        assert.equal(back.boss,start.boss);
        assert.match(await cue(),/MOVE/);await shot('switch');
        await stand(-side);
        if(inspect){
          await reload();
          for(const v of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(v);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,v.width);
            await frames(0);await shot('turn-'+v.width);
            assert.match(await cue(),/RETURN/);
          }
        }
        const max=await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.maxHp);
        const jam=start.boss<=max/2;
        if(jam){
          await wait('vise',820);await frames(0);
          assert.match(await cue(),/JAMMED/);await shot('stall');
          await press('attack');await frames(18);
          assert.equal((await read()).damage,start.damage);
        }
        await wait('vise',(max===8?1070:1260)+(jam?490:0)+100);await frames(0);
        assert.match(await cue(),/CUT NOW/);await shot('ready');
      }
      await observe(page);
      await press('attack');await frames(2);
      assert.equal((await read()).damage,start.damage,'No payment on button down');
      if(inspect){await reload();await observe(page);}
      await frames(13);await shot('impact');
      const hit=await read();
      const cap=await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.maxHp);
      const n=Math.min(start.boss,first?2:cap===8?4:3);
      assert.deepEqual([hit.phase,hit.boss,hit.damage,hit.hp],['viseImpact',start.boss-n,start.damage+n,3],JSON.stringify(hit));
      assert.deepEqual([hit.gold,hit.souls],[start.gold,start.souls]);
      const sound=await page.evaluate(()=>cueAudit.starts.some(v=>v.name==='coal-smash'&&v.peak>0));
      assert.equal(sound,!hard);
      console.log(first?'Quick pinch':'Return',hit.damage,hit.boss,'HP left',hit.gold,'Gold',hit.souls,'Souls');
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.151.0':'0.158.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      if(!hard||before)await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        crystals:{cleared:true},ashlandsUnlocked:true,...(hard?{ashlands:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page);await h.checkArenaLayout(page);
      const bank=(await h.wallet(page)).souls,health=hard?8:6;
      if(rewind)await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
      const a=await quench();
      console.log('Second shot',hard,a);
      assert.deepEqual([a.boss,a.souls,a.hp,a.damage],[health,2,3,0]);
      if(before){assert.deepEqual(errors,[]);continue;}
      await pinch(false,!rewind);
      if(rewind){
        await frames(108);
        await tap('rewind-btn');await frames(12);assert.equal((await read()).mode,'rewinding');
        await reload();
        for(let i=0;i<160&&(await read()).mode==='rewinding';i++)await frames(1);
        const back=await read();console.log('Interrupted Rewind',back);
        assert.deepEqual([back.phase,back.vise?.back,back.damage,back.boss],['vise',false,0,health]);
        await pinch();
      }
      await quench();await pinch();await frames(108);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Cinder Vise · '+health+' Keeper damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).lavaUnlocked));
      await shot('clear');
      if(rewind){assert.deepEqual(errors,[]);continue;}
      storageState=await ctx.storageState();
      await page.getByRole('button',{name:/REPLAY ASHLANDS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).damage,0);
      await tap('pause-btn');await tap('campaign-save-menu');
      const saved=await slot(),balance=(await h.wallet(page)).souls;
      assert(JSON.parse(saved).cinderVise);
      if(hard){
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=ashlands]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.hearthHunt);
          const first=await quench();
          await stand(first.vise.side);await frames(238);
          const miss=await read();
          assert.deepEqual([miss.hp,miss.boss,miss.damage],[3,strong?8:6,0]);
          assert.match(await cue(),/RETURN MISSED/);
          await quench();await pinch(true);
          await quench();await pinch(true);
          await quench();await pinch();
          await frames(116);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        console.log('Both rematches kept wallet and suspended Hard attempt.');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};
