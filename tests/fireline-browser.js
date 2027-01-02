'use strict';
const assert=require('node:assert/strict');
const {observe,readable}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const rewind=process.argv.includes('--line-rewind');
  for(const hard of rewind?[false]:[false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(90000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-line-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign,b=c.guardian;
      return {on:c.fireline,hp:p.hp,m:s.distance,boss:b?.hp,phase:b?b.phase:p.ashPhase,line:p.fireline,
        earned:p.lineGold||0,damage:p.lineDamage||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount,
        mode:s.state,rewind:s.rewindPlayback?.elapsedMs,cycle:b?.cycle,cue:s.ui.trailWarning};
    });
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#ashlands-hard').check();
      await tap('campaign-ashlands');
    }
    async function reload(){
      const old=await read();
      if(old.mode==='playing')await tap('pause-btn');
      await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old,'Resume at the same angle, fuse and reward');
    }
    // Press both real controls together, including the stick inside the arena.
    async function hold(keys,body){
      if(hard){
        const names=keys.map(k=>k==='jump'?'ArrowUp':'a');
        for(const name of names)await page.keyboard.down(name);
        try{await body();}finally{for(const name of names)await page.keyboard.up(name);}
      }else{
        const touch=await ctx.newCDPSession(page);
        const points=await Promise.all(keys.map((k,i)=>h.controlPoint(page,k,i+1)));
        try{
          await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
          await body();
        }finally{
          await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          await touch.detach();
        }
      }
    }
    async function cast(name){
      if(hard)await page.keyboard.press('ArrowUp');else await h.holdControl(page,'jump',0);
      await frames(5);
      await shot(name+'-offer');
      if(hard)await page.keyboard.press('a');else await tap('attack-btn');
      await frames(5);
      const r=await read();
      assert.equal(r.phase,'fireline');
      assert.equal(r.line.hits,0);
      if(name==='first')await readable(page,'trail-warning','Hold Cut · Lift coal');
    }
    async function align(name,shape,hit){
      const start=await read(),a=start.line;
      assert.equal(a.waves[a.wave],shape);
      await shot(name+'-aim');
      if(!hit){
        // Let the fuse go cold without accidentally jumping into a diagonal.
        await frames(Math.ceil(((a.wave?260:850)+(a.hard?2100:2550)-a.ms)*.06)+2);
      }else{
        const near=shape==='near'||shape==='pivot'&&!a.reverse;
        if(near)await frames(50);
        // A preceding high jump can outlast the shatter animation.
        else if(a.wave)await frames(12);
        const keys=near?['jump']:shape==='both'||shape==='pivot'?['attack','jump']:['attack'];
        await hold(keys,async()=>{
          await frames(near?15:shape==='both'||shape==='pivot'?24:38);
          await shot(name+'-contact');
          for(let i=0;i<60&&(await read()).line?.at==null;i++)await frames(1);
        });
      }
      const end=await read();
      assert.equal(end.line.won,hit);
      const n=hit?Math.min(start.boss??2,shape==='one'?1:2):0;
      assert.equal(end.line.hits,a.hits+n);
      if(start.boss)assert.deepEqual([end.boss,end.damage,end.gold],[start.boss-n,start.damage+n,start.gold]);
      else assert.deepEqual([end.earned,end.gold,end.coins],[start.earned+n,start.gold+n,start.coins+n]);
      await shot(name+'-result');
      return end;
    }
    async function play(name,shapes,results=shapes.map(()=>true)){
      await cast(name);
      if(name==='first'){
        await hold(['attack'],()=>frames(12));
        await reload();await frames(1);
      }
      await observe(page);
      for(let i=0;i<shapes.length;i++){
        const paid=await align(name+i,shapes[i],results[i]);
        if(!i&&name==='last'){
          for(const v of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(v);
            await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,v.width);
            await frames(0);assert.deepEqual(await read(),paid);
          }
        }
        if(!i&&results[i]){
          assert.equal(await page.evaluate(()=>cueAudit.starts.some(v=>v.name==='coal-smash'&&v.peak>0)),!hard);
          if(name==='last'||name==='boss')await reload();
        }
        await frames(27);
      }
      const r=await read();
      assert(!r.line);assert.equal(r.hp,3);
      console.log(name,hard,r.phase,r.earned,r.gold,r.damage,r.boss);
    }
    async function approach(m,i){
      await h.touchApproach(page,m);await h.untilRoadEmber(page,i,250);await frames(0);
    }
    async function fight(name,strong=hard){
      if(name==='rematch'&&strong){
        await h.untilBossPhase(page,'latch',90);await frames(0);
        await play('fizzle',['far','pivot'],[false,false]);
        assert.equal((await read()).phase,'stoke');
        await h.untilBossPhase(page,'carry',250);await tap('crossbow-btn');
        await h.untilBossPhase(page,'open');
      }
      for(let i=0;i<2;i++){
        const b=await h.untilBossPhase(page,'latch',90);await frames(0);
        assert.match(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.art.caption.text),
          /CUT THE COAL.*OR JUMP/,'Grounded players still see the grate counter');
        const shapes=[b.cycle%2?'near':'far'];
        if(b.hp>2)shapes.push(strong?'pivot':'both');
        await play(i?name+'-finish':name,shapes);
      }
      assert.equal((await read()).boss,0);
      await frames(90);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),'0.152.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      // Only seed the chapter prerequisites. All actions use Home and the player controls.
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        crystals:{cleared:true},ashlandsUnlocked:true,...(hard?{ashlands:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      // Let the timed lesson close naturally, even when WebGL is slow to paint.
      await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      assert((await read()).on);
      if(rewind){
        await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsReversal=1;});
        await approach(52,1);await cast('rewind');await align('rewind','one',true);
        await frames(286);assert.equal((await read()).earned,1);
        await tap('rewind-btn');await frames(14);
        assert.equal((await read()).mode,'rewinding');
        await reload();
        for(let i=0;i<120&&(await read()).mode==='rewinding';i++)await frames(1);
        const restored=await read();
        console.log('Interrupted Rewind',restored);
        assert(restored.line&&restored.earned===0);
        await hold(['attack'],()=>frames(56));assert.equal((await read()).earned,1);
        assert.deepEqual(errors,[]);continue;
      }
      await approach(52,1);await play('first',['one']);
      const second=hard?240:168,i=hard?3:2,last=hard?4312:4355;
      await approach(second,i);await play('second',['near']);
      await h.touchApproach(page,last);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      const count=await page.evaluate(()=>grimRun.scene.scenes[0].forestRoute.embers.length);
      await approach(last,count);await play('last',['far','both']);
      await h.touchApproach(page);
      const arrival=await read(),hp=hard?8:6,bank=(await h.wallet(page)).souls;
      console.log('Keeper',hard,arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,hp,7,2]);
      await fight('boss');
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Fireline · 7 Gold · '+hp+' Keeper damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).lavaUnlocked));
      await shot('clear');
      await page.getByRole('button',{name:/REPLAY ASHLANDS/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await approach(52,1);await play('miss',['one'],[false]);
      await approach(second,i);await play('retry',['near']);assert.equal((await read()).earned,2);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-ashlands-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert.equal(JSON.parse(saved).world.player.lineGold,2);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=ashlands]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.hearthHunt);
          await fight('rematch',strong);
          await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        console.log('Both earned rematches preserved the wallet and suspended run.');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};
