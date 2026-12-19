'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','tundra');
  h.url.searchParams.set('session','pierce');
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
      const s=grimRun.scene.scenes[0],p=s.player;
      return {m:s.distance,hp:p.hp,coins:s.coinCount,gold:s.goldCollected,souls:s.soulCount,
        count:p.pierceGold||0,damage:p.pierceDamage||0,b:s.campaign.guardian??null,ms:p.wispMs,
        enabled:s.campaign.piercingBolt,state:s.state,warning:s.ui.trailWarning,control:s.ui.lessonControl,
        bolts:s.bullets.map(b=>[b.campaignTarget,b.ageMs,b.pierceHeight,b.pierced])};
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
      await h.resume(page);await frames(0);
      const after=await read();
      for(const k of ['b','hp','coins','m','count','damage','ms','enabled','bolts'])assert.deepEqual(after[k],before[k],k);
    };
    async function lineUp(lane,name){
      if(process.argv.includes('--timing'))await timing(page);
      if(name==='high')await observe(page);
      // Start the gesture as its control lights, then fire midway through the window.
      const wait=async control=>page.evaluate(control=>{
        const s=grimRun.scene.scenes[0];
        for(let i=0;i<80;i++){
          if(s.ui.lessonControl===control)return;
          s.update(0,1000/60);
        }
        throw Error('No '+control+' prompt at '+s.distance+' / '+s.ui.trailWarning);
      },control);
      let atShot;
      async function shoot(fire){
        await wait('crossbow');await frames(6);
        const before=await read();
        assert.equal(before.warning,'Shoot through gold');
        if(name)await shot(name+'-ready');
        await fire();
        const at=atShot=await read();
        assert(at.bolts[0]?.[2]>0,'Locked on Shoot');
        assert.equal(at.count,before.count);
      }
      if(lane==='stand')await shoot(()=>tap('crossbow-btn'));
      else{
        await wait(lane);
        if(name)await shot(name+'-approach');
        const touch=await ctx.newCDPSession(page);
        const aim=await h.controlPoint(page,lane),bow=await h.controlPoint(page,'crossbow',2);
        const press=(...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});
        try{
          await press(aim);
          await shoot(()=>press(aim,bow));
          await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        }finally{await touch.detach();}
        assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].ui.activePointers.size),0);
      }
      await frames(6);
      assert((await read()).bolts[0][3]);
      if(name)await shot(name+'-flight');
      if(name==='first'||name==='heart')await reload();
      await frames(10);
      if(name)await shot(name+'-hit');
      return atShot;
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='tundra'||GRIM_META.testSave)throw Error('Expected separate save');
        localStorage.setItem('grim-run-tundra-attempt-v1','untouched');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({tundra:{cleared:true,bonus:1,bonusTotal:4}}));
      },hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      const marks=[45,hard?246:238,hard?376:334,2875,3350];
      for(const [i,m] of marks.entries()){
        if(i===3){
          await h.touchApproach(page);await tap('vendor-intro-skip');
          await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        }
        await h.touchApproach(page,m);
        const before=await read();
        assert(before.enabled&&before.hp===3&&before.ms!=null,JSON.stringify(before));
        if(i===0)await shot('arrival');
        const shotState=await lineUp(['stand','jump','slide','jump','slide'][i],['first','high','low'][i]);
        const after=await read();
        assert.deepEqual([after.ms,after.count,after.gold,after.hp],[null,i+1,shotState.gold+1,3]);
        if(i===1){
          const audio=await page.evaluate(()=>cueAudit.starts.filter(a=>a.peak>0&&a.name.startsWith('pierce-')).map(a=>a.name));
          assert.deepEqual(audio,hard?[]:['pierce-glass','pierce-hit']);
        }
      }
      await h.touchApproach(page);
      const arrival=await read(),startHp=hard?9:7;
      console.log(viewport,'Frost Crown',arrival.m,arrival.hp,arrival.souls,arrival.coins,arrival.count);
      assert.equal(arrival.b.hp,startHp);
      const balance=(await h.wallet(page)).souls;
      for(let i=0;i<3;i++){
        let b;
        do{
          b=await h.untilBossPhase(page,'flight',155);
          await h.holdControl(page,b.kind==='halo'?'slide':'jump',29);
        }while(b.paired&&!b.follow);
        await h.untilBossPhase(page,'open',50);
        await lineUp(i%2?'slide':'jump',['heart','ice'][i]);
        const after=await read();
        assert.deepEqual([after.hp,after.b.hp,after.damage],[3,Math.max(0,b.hp-4),Math.min(startHp,4*(i+1))]);
        if(!after.b.hp)break;
      }
      assert.equal((await read()).b.phase,'fall');
      await frames(80);
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Piercing Bolt 5 Gold, '+startHp+' damage'));
      assert.equal((await h.wallet(page)).souls,balance+(hard?1:3));
      await shot('receipt');
      await page.getByRole('button',{name:/REPLAY TUNDRA/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.touchApproach(page,45);await tap('crossbow-btn');await frames(18);
      const early=await read();
      assert.deepEqual([early.hp,early.ms,early.count,early.damage,early.gold],[3,null,0,0,0]);
      assert.equal(await page.evaluate(()=>localStorage.getItem('grim-run-tundra-attempt-v1')),'untouched');
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','5 diamonds,',startHp,'damage, mid-flight reloads, rewards, replay and early shot passed');
    }catch(e){console.error('Last frame',await read(),errors);await shot('error');throw e;}
    finally{await ctx.close();}
  }
};

// Drive the same movement and shot inputs on the live terrain. Take the first
// and last gold frames, including a change of pose before the bolt lands.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter;
    const base=s.worldSnapshot(),levels=s.powerManager.levels,original={...levels};
    const loadout=s.runLoadout,draw=s.drawScene,save=c.save,lane=f.piercer.lane();
    const errors=[];
    let runs=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const leap of [0,3])for(const slow of [false,true])
        for(const edge of ['early','first','last']){
          s.applyRewindSnapshot(base);
          s.runLoadout={...loadout,levels:{...loadout.levels,deathsLeap:leap}};
          levels.deathsDelay=slow?4:0;levels.powerShot=leap;
          const dt=1000/hz,step=()=>s.update(0,dt);
          if(slow)s.activateSlowTime();
          if(edge!=='early'){
            if(lane!=='stand'){
              for(let i=0;i<3*hz&&s.ui.lessonControl!==lane;i++)step();
              if(lane==='jump')s.jump();else s.startSlide();
            }
            for(let i=0;i<3*hz&&!f.piercer.sight()?.ready;i++)step();
            if(!f.piercer.sight()?.ready)throw Error(JSON.stringify({lane,hz,leap,slow,m:base.distance}));
            if(edge==='last'){
              let last;
              while(f.piercer.sight()?.ready){last=s.worldSnapshot();step();}
              s.applyRewindSnapshot(last);
            }
          }
          const p=s.player,b=c.guardian,was=b?.hp,count=p.pierceGold||0;
          s.fireCrossbow();
          if(p.jumpHeld)s.jumpEnd();
          if(p.holdSlide)s.endSlide();
          for(let i=0;i<.32*hz;i++)step();
          const bonus=edge!=='early',damage=Math.min(was,bonus?4:2);
          const ok=b?b.hp===was-damage:p.wispMs==null&&(p.pierceGold||0)===count+Number(bonus);
          if(!ok||p.hp!==base.player.hp)errors.push({hz,leap,slow,edge,m:s.distance,count:p.pierceGold,hp:b?.hp});
          runs++;
        }
    }finally{
      s.runLoadout=loadout;Object.assign(levels,original);s.applyRewindSnapshot(base);
      c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {lane,runs,failed:errors.length,examples:errors.slice(0,4)};
  });
  console.log(result);assert.equal(result.failed,0);
}
