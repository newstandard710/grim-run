'use strict';
const assert=require('node:assert/strict');
const {readable,observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const before=process.argv.includes('--before-volley');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(60000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {enabled:!!c.magmaVolley,hp:p.hp,m:s.distance,slab:p.slab,armed:p.volleyEdge,phase:b?.phase,boss:b?.hp,
        damage:p.volleyDamage||0,earned:p.volleyGold||0,gold:s.goldCollected,coins:s.coinCount,souls:s.soulCount};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#lava-hard').check();
      await tap('campaign-lava');
    };
    const reload=async()=>{
      const old=await read();
      await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);
      assert.deepEqual(await read(),old,'Same blade, coal, travel and payout after resume');
    };
    const wait=stage=>page.evaluate(stage=>{
      const s=grimRun.scene.scenes[0];
      for(let i=0;i<180;i++){
        const v=s.player.slab?.volley;
        if(stage==='land'?!v:stage==='finish'?v?.finish!=null:v?.hits===stage)return;
        s.update(0,1000/60);
      }
      throw Error('Missed '+stage+' at '+s.distance+' '+JSON.stringify(s.player.slab));
    },stage);
    const fire=()=>hard?page.keyboard.press('f'):tap('crossbow-btn');
    async function steer(right,count){
      if(!right)return frames(count);
      if(hard){
        await page.keyboard.down('a');await frames(count);await page.keyboard.up('a');
      }else{
        const touch=await ctx.newCDPSession(page);
        try{
          await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[await h.controlPoint(page,'attack')]});
          await frames(count);
          await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        }finally{await touch.detach();}
      }
    }
    async function volley(name,n,amount=n){
      const old=await read();
      await shot(name+'-offer');
      if(!before){
        await readable(page,'trail-result','Shoot for Magma Volley');
        if(process.argv.includes('--timing')&&['first','second','last','fist'].includes(name))await timing(page,n);
      }
      await fire();await frames(1);
      if(before){
        assert.equal((await read()).armed,undefined);
        if(!old.boss)await h.touchApproach(page,old.m+21);
        return;
      }
      assert((await read()).armed);
      if(name==='first'){await reload();await observe(page);}
      await wait(0);await frames(4);
      assert.equal((await read()).slab.volley.n,n);
      for(let i=0;i<n;i++){
        const v=(await read()).slab.volley;
        assert.equal(v.hits,i);
        if(name==='second'&&i===1){
          await reload();
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);await frames(0);
            assert.deepEqual((await read()).slab.volley,v);
          }
        }
        // Steer from the same cue the player sees, including the mirrored fist.
        const cue=await page.evaluate(()=>{
          const c=grimRun.scene.scenes[0].campaign;
          return c.guardian?c.encounter.art.label.text:document.getElementById('trail-warning').textContent;
        });
        await shot(name+'-'+i);
        // Aim at the diamond. Glide toward the nearer wall first, then
        // reverse to catch a mid-field return. A tip catch changes the angle.
        const aim=1-Math.abs(1-(((v.from+v.dx)%2+2)%2));
        const right=aim>.5;
        if(!cue.startsWith('ON TARGET'))assert.equal(cue.includes('HOLD CUT'),aim>v.blade);
        const remaining=1320-i*90-v.ms,framesLeft=Math.ceil(remaining*60/1000);
        const turn=Math.round(Math.max(0,right?.83-aim:aim-.17)*54);
        if(i>=amount)await steer(!right,framesLeft);
        else{
          await steer(right,framesLeft-turn);
          if(turn){await shot(name+'-turn');await steer(!right,turn);}
        }
        if(i>=amount||i===n-1)break;
        await wait(i+1);await frames(4);
      }
      await wait('finish');await shot(name+'-finish');
      if(name==='fist')await reload();
      await wait('land');await frames(3);await shot(name+'-hit');
      const end=await read();
      assert.equal(end.hp,3);
      if(old.boss){
        const damage=Math.min(amount,old.boss);
        assert.deepEqual([end.boss,end.damage,end.gold],[old.boss-damage,old.damage+damage,old.gold]);
      }else assert.deepEqual([end.earned-old.earned,end.gold-old.gold,end.coins-old.coins],[amount,amount,amount]);
      console.log(name,hard,JSON.stringify(end));
    }
    const fist=async(name,n)=>{await h.basaltPosition(page,'gap');await volley(name,n);};
    const marks=hard?[50,166,4112]:[50,156,4239];
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),before?'0.120.0':'0.157.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        ashlands:{cleared:true},lavaUnlocked:true,...(hard?{lava:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).waitFor();
      await shot('intro');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page,marks[0]);
      assert.equal((await read()).enabled,!before);
      await volley('first',1);
      if(!before)assert.equal(await page.evaluate(()=>cueAudit.starts.some(a=>a.name==='slab-smash'&&a.peak>0)),!hard);
      await h.touchApproach(page,marks[1]);await volley('second',2);
      await h.touchApproach(page,marks[2]);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page,marks[2]);await volley('last',3);await h.touchApproach(page);
      const start=await read(),bank=(await h.wallet(page)).souls;
      console.log('Arrival',hard,JSON.stringify(start));
      assert.deepEqual([start.hp,start.boss,start.souls,start.earned],[3,hard?7:5,2,before?0:6]);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('basalt-causeway'));
      await fist('fist',hard?4:3);
      if(before)continue;
      await fist('return',hard?4:3);
      const end=await read();
      assert.deepEqual([end.boss,end.phase,end.damage],[0,'fall',start.boss]);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Magma Volley · 6 Gold · '+end.damage+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('clear');
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).finalRealmUnlocked));
      await page.getByRole('button',{name:/REPLAY LAVA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,marks[0]);await volley('miss',1,0);
      await h.touchApproach(page,marks[1]);await volley('partial',2,1);
      if(hard){
        await tap('pause-btn');await tap('campaign-save-menu');
        const slot=()=>page.evaluate(()=>localStorage.getItem('grim-run-lava-hard-attempt-v1'));
        const saved=await slot(),balance=(await h.wallet(page)).souls;
        assert.equal(JSON.parse(saved).world.player.volleyGold,1);
        await tap('bosses-btn');
        for(const strong of [false,true]){
          await page.locator('#boss-grid [data-chapter=lava]').tap();
          if(strong)await page.locator('#boss-hard').check();
          await tap('boss-battle');
          await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.causeway);
          await fist('rematch',strong?4:3);await fist('rematch-two',strong?4:3);
          await frames(90);await page.locator('#boss-result').getByText(/Victory/).waitFor();
          assert.equal(await slot(),saved);assert.equal((await h.wallet(page)).souls,balance);
          await tap('boss-back');
        }
        console.log('Both rematches preserved the wallet and suspended Hard run.');
      }
      assert.deepEqual(errors,[]);
    }catch(e){console.error('Last state',await read().catch(()=>null),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Replay a live approach with different frame rates and steering delays.
// Rewind across both contact and payout without touching the player's save.
async function timing(page,n){
  const trials=await page.evaluate(n=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),boss=base.guardian,souls=s.soulCount;
    const draw=s.drawScene,save=c.save,play=GRIM_ACTION_AUDIO.play,pending=c.pendingFeedback.length;
    const levels=s.powerManager.levels,old=levels.deathsDelay;
    const keys=s.ui.heldKeys;
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [0,4])for(const lag of [80,180,280])
      for(const mode of ['full','miss','one']){
        s.applyRewindSnapshot(base);levels.deathsDelay=slow;
        if(slow)s.player.slowMs=2300;
        const dt=1000/hz,tick=()=>s.update(0,dt),v=()=>s.player.slab?.volley;
        const until=fn=>{
          for(let i=0;i<hz*6;i++){if(fn())return;tick();}
          throw Error('Missing volley at '+s.distance);
        };
        if(!s.fireCrossbow())throw Error('Bow failed');
        until(v);
        const entry=s.worldSnapshot(),goal=mode==='full'?n:mode==='miss'?0:1;
        let snap;
        for(let i=0;i<hz*10&&v();i++){
          const a=v();
          if(a.finish!=null){snap=s.worldSnapshot();break;}
          const aim=1-Math.abs(1-(((a.from+a.dx)%2+2)%2));
          if(a.ms>=lag){
            const right=a.hits<goal?a.blade<aim:aim<.5;
            if(right&&!keys.has('KeyA')){keys.add('KeyA');s.attack();}
            if(!right)keys.delete('KeyA');
          }
          tick();
        }
        keys.delete('KeyA');
        if(!snap||entry.player.slab.volley.hits!==0||v().hits!==goal)
          throw Error(JSON.stringify({hz,slow,lag,mode,goal,volley:v()}));
        for(const rewind of [false,true]){
          if(rewind)s.applyRewindSnapshot(snap);
          until(()=>!v());
          if(s.player.hp!==3||s.soulCount!==souls||
            s.goldCollected!==base.goldCollected+(boss?0:goal)||s.coinCount!==base.coinCount+(boss?0:goal)||
            (boss&&c.guardian.hp!==boss.hp-goal))throw Error('Changed reward after landing');
        }
        count++;
      }
    }finally{
      keys.delete('KeyA');levels.deathsDelay=old;
      s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;GRIM_ACTION_AUDIO.play=play;
      c.pendingFeedback.length=pending;s.drawScene();
    }
    return count;
  },n);
  assert.equal(trials,72);console.log('Timing and Rewind',trials);
}
