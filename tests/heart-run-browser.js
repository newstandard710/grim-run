'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-heart-run'),rewind=process.argv.includes('--heart-rewind');
  let storageState;
  for(const hard of rewind?[false]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,storageState,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(75000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const wait=(phase,ms)=>h.untilBossPhase(page,phase,ms);
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,b=c.guardian,p=s.player,g=c.encounter.grove;
      return {enabled:!!c.heartRun,phase:b?.phase,ms:b?.ms,carry:b?.carry,boss:b?.hp,hp:p.hp,plates:b?.bark?.length,
        chase:p.chaseHits,damage:p.heartRunDamage||0,gold:s.goldCollected,souls:s.soulCount,mode:s.state,
        title:g.caption?.text,text:g.prompt?.text,rewind:s.rewindPlayback?.elapsedMs};
    });
    async function shot(name){
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-heart-'+name+'.png'});
    }
    async function select(){
      await h.openChapters(page);
      if(hard)await page.locator('#forest-hard').check();
      await tap('campaign-primary');
    }
    async function reopen(){
      const old=await read();
      if(!old.rewind)await tap('pause-btn');
      await page.close();page=await ctx.newPage();await h.boot(page);await select();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old);
    }
    // Use a real diagonal on the stick for the two simultaneous inputs.
    async function move(x,y,callback){
      if(hard){
        const keys=[x>0?'ArrowRight':'ArrowLeft',...(y?[y>0?'ArrowDown':'ArrowUp']:[])];
        for(const key of keys)await page.keyboard.down(key);
        try{await callback();}finally{for(const key of keys.reverse())await page.keyboard.up(key);}
        return;
      }
      const stick=await page.locator('#arena-joystick').boundingBox();
      const point={id:1,x:stick.x+stick.width*(.5+x*.28),y:stick.y+stick.height*(.5+y*.28)};
      const touch=await ctx.newCDPSession(page);
      try{
        await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
        await callback();
        await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      }finally{await touch.detach();}
    }
    async function steal(early=false){
      // Rewind can restore the approach partway through this same stride.
      const start=await wait('wind');
      const steps=(hard?25:32)-Math.round(start.ms*60/1000);
      if(steps>0)await move(1,0,()=>frames(steps));
      await wait('bound');
      await h.holdControl(page,'slide','land');
      if(!early)await wait('open',100);
      await frames(0);
      const offer=await read();
      assert.equal(offer.text,early?'Clean slide · Watch the heart':'Tap Cut · Chase the stag',JSON.stringify(offer));
      assert.equal(offer.enabled,!before);
      if(!before)assert.match(offer.title,/HOLD CUT/);
      await shot('offer');
      await observe(page);
      const swing=async()=>{
        if(early)await wait('open');
        await frames(4);assert.equal((await read()).boss,offer.boss,'no reward for button down');
        await frames(15);
      };
      if(hard){await page.keyboard.down('KeyA');await swing();await page.keyboard.up('KeyA');}
      else await h.holdControl(page,'attack',swing);
      const a=await read();
      console.log('Chase',hard,a);
      assert.deepEqual([a.chase,a.phase,a.boss,a.hp,a.damage],[1,before?'rise':'heartRun',offer.boss-2,3,0]);
      assert.equal(await page.evaluate(()=>cueAudit.starts.some(c=>c.name==='heart-pulse'&&c.peak>0)),!hard&&!before);
      if(!before){await frames(15);await shot('start');}
    }
    async function cross(){
      await observe(page);
      await move(1,0,async()=>{
        await frames(28);await shot('carrying');await frames(39);
      });
      const one=await read();
      assert.deepEqual([one.damage,one.plates,one.hp],[1,3,3],JSON.stringify(one));
      assert.match(one.text,/Jump up-left/);
      assert.equal(await page.evaluate(()=>cueAudit.starts.some(c=>c.name==='thorn-split'&&c.peak>0)),!hard);
      await shot('turn');
    }
    async function bringBack(){
      await move(-1,-1,async()=>{
        await frames(23);await shot('jump');await frames(29);
      });
      const back=await read();
      console.log('Return',hard,back);
      assert.deepEqual([back.damage,back.plates,back.hp],[2,4,3]);
      if(hard){
        await frames(16);await shot('high');assert.match((await read()).text,/Slide down-right/);
        await move(1,1,async()=>{await frames(24);await shot('slide');await frames(28);});
      }
      const end=await read();
      assert.deepEqual([end.carry.end,end.damage,end.boss,end.plates,end.hp],['Delivered',hard?3:2,hard?4:3,hard?5:4,3]);
      assert.deepEqual([end.gold,end.souls],[23,2]);
      await shot('delivered');
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.159.0':'0.160.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await select();
      if(!hard)await tap('forest-story-skip');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.runForest(page);
      if(await page.locator('#vendor-intro-skip').isVisible())await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.runForest(page);await h.checkArenaLayout(page);
      if(rewind)await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
      await steal();
      if(!before){
        await cross();
        if(rewind){
          await tap('rewind-btn');await frames(14);assert((await read()).rewind>0);await reopen();
          for(let i=0;i<130&&(await read()).mode==='rewinding';i++)await frames(1);
          const back=await read();console.log('Rewind',back);
          assert.deepEqual([back.damage,back.boss,back.plates],[0,7,0]);
          await steal();await cross();
        }
        await reopen();
        for(const size of [{width:viewport.height,height:viewport.width},viewport]){
          await page.setViewportSize(size);
          await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
          await frames(1);await shot('turn-'+size.width);
          assert.equal((await read()).carry.hits,1);
        }
        await bringBack();
      }
      await wait('rise');await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await tap('forest-story-skip');
      const receipt=await h.soulResult(page);console.log('Clear',hard,receipt);
      assert.equal(receipt['Souls this run'],hard?'+3':'+5');
      const detail=await page.locator('#campaign-detail').innerText();
      if(!before)assert(detail.includes('Heart Run · '+(hard?3:2)+' damage'),detail);
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).foothillsUnlocked));
      await page.getByRole('button',{name:hard?'REPLAY FOREST HARD':'REPLAY FOREST',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();assert(!replay.damage&&!replay.carry&&replay.hp===3);
      await tap('pause-btn');await tap('campaign-save-menu');
      const slot=()=>page.evaluate(hard=>localStorage.getItem('grim-run-forest-'+(hard?'hard-':'')+'attempt-v1'),hard);
      const saved=await slot(),bank=(await h.wallet(page)).souls;
      assert.equal(!!JSON.parse(saved).heartRun,!before);
      if(!hard)storageState=await ctx.storageState();
      if(hard&&!before){
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=forest]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.overhaul===2);
          await steal(true);await cross();
          // Run into the low thorn. The first gate still counts.
          await move(-1,0,()=>frames(27));
          const miss=await read();console.log('Caught',strong,miss);
          assert.deepEqual([miss.carry.end,miss.damage,miss.hp,miss.boss],['Caught',1,3,strong?6:4]);
          await wait('rise');await h.defeatGuardian(page);await frames(90);
          await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,bank);
          await tap('boss-back');
        }
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};
