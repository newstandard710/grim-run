'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');
const markers=[368,1170,1960,2318];
async function enter(page,h,hard){
  await h.boot(page);
  if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
    JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
  await h.openChapters(page);
  if(hard)await page.locator('#forest-hard').check();
  await page.locator('#campaign-primary').tap();
  if(!hard)await page.locator('#forest-story-skip').tap();
  await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
}
async function approach(page,h,m){
  await h.touchApproach(page,m-14);
  if(await page.locator('#vendor-intro-skip').isVisible()){
    await page.locator('#vendor-intro-skip').tap();
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
    await h.touchApproach(page,m-14);
  }
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.gale?.meters),m);
}
module.exports=async(browser,h)=>{
  const original=h.url.search;
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({hasTouch:true,viewport,reducedMotion:hard?'reduce':'no-preference',
      ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id+'-btn').tap({timeout:4000});
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const frames=n=>h.advance(page,'frames',n);
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,b=s.campaign.guardian;
      return {version:GRIM_CONFIG.version,gales:p.gales||0,hits:p.returnsHit||0,hp:p.hp,bank:!!p.focusReady,
        x:p.x,seconds:s.elapsed,trail:p.gale,boss:b?.hp,phase:b?.phase,ms:b?.ms,gold:s.goldCollected,souls:s.soulCount};
    });
    const restore=async()=>{
      const before=await read();
      await tap('pause');await h.boot(page);
      if(hard){
        await h.openChapters(page);await page.locator('#forest-hard').check();
        await page.getByRole('button',{name:'RESUME FOREST HARD'}).tap();
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      }else await h.restoreForest(page);
      await h.resume(page);
      assert.deepEqual(await read(),before);
    };
    const wait=event=>page.evaluate(event=>{
      const s=grimRun.scene.scenes[0],f=s.campaign.encounter,draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let n=0;n<450&&s.state==='playing';n++){
          const b=s.campaign.guardian,a=s.player.gale;
          if(b)f.render();
          if(event==='jump'&&a.x-s.player.x<=s.speed*(a.gap ? .17 : .29))return;
          if(event==='burst'&&a.burst)return;
          if(event==='counter'&&f.chargeGuide(b))return;
          if(event==='burr'&&s.ui.joystick.pad.dataset.dodge==='jump')return;
          if(event==='return'&&f.grove.promptControl==='cut'&&!!s.campaign.guardian.loft)return;
          if(event==='cut'&&s.ui.lessonControl==='attack'&&!!s.player.gale)return;
          s.update(0,1000/60);
        }
        throw Error('Missing '+event+' at '+s.distance+' m, '+JSON.stringify(s.campaign.guardian)+' '+JSON.stringify(s.player.gale));
      }finally{s.drawScene=draw;s.drawScene();}
    },event);
    // Keep one thumb down on Jump (or the arena stick) as the other cuts.
    const jumpCut=async boss=>{
      const touch=await page.context().newCDPSession(page);
      const rect=await page.locator(boss?'#arena-joystick':'#jump-btn').boundingBox();
      const button=await page.locator('#attack-btn').boundingBox();
      const up={id:1,x:rect.x+rect.width*.5,y:rect.y+rect.height*(boss ? .18 : .5)};
      const cut={id:2,x:button.x+button.width*.5,y:button.y+button.height*.5};
      const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
      try{
        await send('touchStart',up);
        await wait(boss?'return':'cut');
        await frames(7);
        const name=boss?'boss':(await read()).trail.meters;
        await shot(name+'-cut');
        await send('touchStart',up,cut);await send('touchEnd',up);
        await frames(10);await shot(name+'-swing');
        await send('touchEnd');
      }finally{await touch.detach();}
    };
    try{
      if(!hard){h.url.searchParams.set('playtest','forest');h.url.searchParams.set('session','gale-test');}
      await enter(page,h,hard);
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      for(const [i,m] of markers.entries()){
        await approach(page,h,m);
        if(i===0)await tap('crossbow');
        await wait('jump');await shot(m+'-approach');
        await jumpCut(false);
        await frames(6);
        assert((await read()).trail.sent,JSON.stringify(await read()));
        if(i===0){
          const sounds=await page.evaluate(()=>cueAudit.starts.filter(c=>c.name.startsWith('gale-')&&c.peak>0).map(c=>c.name));
          if(hard)assert.deepEqual(sounds,[]);
          else assert(sounds.includes('gale-send'),JSON.stringify(sounds));
          await restore();await observe(page);
        }
        await wait('burst');await frames(6);await shot(m+'-burst');
        const r=await read();
        assert.deepEqual([r.gales,r.hp,r.bank],[i+1,3,true]);
      }
      const sounds=await page.evaluate(()=>cueAudit.starts.filter(c=>c.name.startsWith('gale-')&&c.peak>0).map(c=>c.name));
      if(hard)assert.deepEqual(sounds,[]);
      else for(const cue of ['gale-lift','gale-send','gale-break'])assert(sounds.includes(cue),JSON.stringify(sounds));
      await h.runForest(page);
      const arrival=await read();console.log('Guardian',hard,arrival);
      assert.deepEqual([arrival.phase,arrival.gold,arrival.souls,arrival.hp],['arrival',23,2,3]);
      await h.checkArenaLayout(page);
      await h.untilBossPhase(page,'bound');
      await tap('crossbow');await wait('counter');await frames(6);await tap('attack');
      await h.untilBossPhase(page,'open',430);
      const move=await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],f=s.campaign.encounter;
        return Math.round((f.world(s.campaign.guardian,.5)-s.player.x)*60/f.moveSpeed());
      });
      if(move)await h.holdControl(page,move>0?'right':'left',Math.abs(move));
      await h.untilBossPhase(page,'hoof');
      await wait('burr');await shot('burr');
      const before=await read();
      await jumpCut(true);
      const sent=await read();
      assert.equal(sent.phase,'return',JSON.stringify(sent));
      assert.equal(sent.boss,before.boss);
      await frames(12);await shot('return');await restore();
      await h.untilBossPhase(page,'wind',85);await shot('impact');
      const hit=await read();console.log('Returned',hard,hit);
      assert.deepEqual([hit.hp,hit.hits,hit.boss],[3,1,before.boss-1]);
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await page.locator('#forest-story-skip').tap();
      await shot('clear');
      assert.match(await page.locator('#campaign-detail').innerText(),/Branches broken 4 · Thorns returned 1/);
      if(!hard){
        assert.equal((await h.soulResult(page)).Wallet,'5');
        const progress=await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)));
        assert(progress.foothillsUnlocked);
        assert.deepEqual(progress.forestStudy[0].choices.filter(c=>c.action==='Gale cut · branch broken').map(c=>c.at),markers);
        await page.getByRole('button',{name:'REPLAY FOREST'}).tap();
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
        assert.deepEqual([(await read()).gales,(await read()).hits],[0,0]);
        await h.touchApproach(page,460);
        assert.deepEqual([(await read()).gales,(await read()).hp],[0,3]);
      }
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
    }finally{h.url.search=original;await ctx.close();}
  }
};
module.exports.timing=async(browser,h)=>{
  let failures=0;
  for(const hard of [false,true]){
    const ctx=await browser.newContext({hasTouch:true,viewport:{width:680,height:320}});
    const page=await ctx.newPage();
    try{
      await enter(page,h,hard);
      await page.evaluate(()=>document.getElementById('mute-actions').click());
      for(const m of markers){
        await approach(page,h,m);
        const result=await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0],snapshot=s.worldSnapshot(),draw=s.drawScene;
          const rank=s.runLoadout.levels.deathsLeap;
          const errors=[],stats={hits:0,dodges:0};
          let minRecovery=10;
          try{
            s.drawScene=()=>{};
            for(const fps of [30,60,120])for(const leap of [0,1,2,3])for(const offset of [-35,0,45])
              for(const response of [0,100,170,null]){
                s.applyRewindSnapshot(snapshot);
                s.runLoadout.levels.deathsLeap=leap;
                const p=s.player,a=p.gale,dt=1000/fps;
                const frame=()=>s.update(0,dt);
                const lead=(a.gap?170:290)+offset;
                const until=fn=>{for(let i=0;i<fps*6&&s.state==='playing';i++){
                  if(fn())return;frame();
                }throw Error(JSON.stringify({fps,leap,lead,response,meters:s.distance,state:s.state}));};
                until(()=>a.x-p.x<=s.speed*lead/1000);
                s.jump();
                until(()=>s.ui.lessonControl==='attack'&&!!s.player.gale||p.grounded);
                const cue=Math.round(p.jumpAgeMs);
                const fail=why=>errors.push({why,fps,leap,lead,response,cue,hp:p.hp});
                if(response!=null){
                  for(let i=0;i<Math.round(response/dt);i++)frame();
                  s.attack();
                }
                until(()=>p.grounded);
                if(response==null){
                  minRecovery=Math.min(minRecovery,(a.gate-p.x)/s.speed);
                  until(()=>a.gate-p.x<=s.speed*.18);
                  if(a.sent!=null||!s.obstacles.some(o=>o.x===a.gate&&!o.destroyed))fail('Lost branch');
                  s.startSlide();stats.dodges++;
                }
                until(()=>p.x>a.gate+134);
                if(response!=null){
                  if(!a.burst)fail('Miss');else stats.hits++;
                }
                if(p.hp!==3)fail('Damage');
              }
          }finally{
            s.runLoadout.levels.deathsLeap=rank;
            s.applyRewindSnapshot(snapshot);s.drawScene=draw;s.drawScene();
          }
          return {stats,minRecovery,count:errors.length,examples:errors.slice(0,5)};
        });
        console.log({hard,m,...result});failures+=result.count;
      }
    }finally{await ctx.close();}
  }
  assert.equal(failures,0);
};
// Recreate the same dodge on either side of the clearing. Controls and the
// contact solver still run in the real game, including the reduced frame rate.
async function rematches(browser,h){
  const ctx=await browser.newContext({hasTouch:true,viewport:{width:844,height:390}});
  const page=await ctx.newPage(),tap=id=>page.locator('#'+id).tap();
  let count=0;
  try{
    await h.boot(page);await tap('home-test-save');await tap('home-enter-btn');await tap('bosses-btn');
    await page.locator('#boss-grid [data-chapter="forest"]').tap();await tap('boss-battle');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign?.guardian?.overhaul===2);
    await page.evaluate(()=>document.getElementById('mute-actions').click());
    for(const [width,height] of [[344,882],[680,320],[844,390],[1280,720]]){
      await page.setViewportSize({width,height});
      await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,width);
      const result=await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,draw=s.drawScene;
        const snapshot=s.worldSnapshot(),errors=[],stats={returns:0,miss:0,finish:0};
        if(!c.gale||!c.rematch)throw Error('Gale Cut missing from rematch');
        const rank=s.runLoadout.levels.deathsLeap;
        try{
          s.drawScene=()=>{};
          for(const hard of [false,true])for(const fps of [30,60,120])for(const dir of [-1,1])
            for(const leap of [0,3])for(const response of [0,160,null])for(const fatal of [false,true]){
              s.applyRewindSnapshot(snapshot);c.hard=hard;
              s.runLoadout.levels.deathsLeap=leap;
              const p=s.player,b=c.guardian,dt=1000/fps;
              Object.assign(b,{dir,anchor:dir>0?0:1,pass:1,phase:'hoof',ms:0,hp:fatal?1:3,maxHp:hard?9:7});
              p.x=f.world(b,.5);p.y=s.terrain.anchorAt(p.x);p.invulMs=0;
              const step=()=>s.update(0,dt);
              const until=fn=>{for(let i=0;i<fps*5;i++){if(fn())return;step();}
                throw Error(JSON.stringify({hard,fps,dir,leap,response,phase:b.phase,ms:b.ms,loft:b.loft}));};
              until(()=>{f.render();return s.ui.joystick.pad.dataset.dodge==='jump';});
              for(let i=0;i<Math.round(110/dt);i++)step();
              s.jump();
              until(()=>{f.render();return f.grove.promptControl==='cut'&&!!s.campaign.guardian.loft||p.grounded;});
              if(response!=null){
                for(let i=0;i<Math.round(response/dt);i++)step();
                s.attack();
              }
              until(()=>b.phase==='wind'||b.phase==='fall'||b.phase==='hoof'&&b.second);
              const error=why=>errors.push({why,hard,fps,dir,leap,response,fatal,hp:p.hp,phase:b.phase,boss:b.hp});
              if(response==null){
                if(p.returnsHit||b.hp!==(fatal?1:3)||b.phase!==(hard?'hoof':'wind'))error('miss');
                stats.miss++;
              }else{
                if(p.returnsHit!==1||b.hp!==(fatal?0:2)||b.phase!==(fatal?'fall':'wind')||!p.focusReady)error('return');
                if(fatal)stats.finish++;else stats.returns++;
              }
              if(p.hp!==3)error('dodge');
            }
        }finally{
          s.runLoadout.levels.deathsLeap=rank;
          s.applyRewindSnapshot(snapshot);s.drawScene=draw;s.drawScene();
        }
        return {stats,count:errors.length,examples:errors.slice(0,3)};
      });
      console.log(width,result);count+=result.count;
    }
  }finally{await ctx.close();}
  assert.equal(count,0);
}
module.exports.rematches=rematches;
