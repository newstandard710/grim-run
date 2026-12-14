'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

// Touch the actual secondary action and follow the painted contact guides.
// Skip only the idle frames between choices, keeping the simulation at 60 Hz.
module.exports=async function borrowedTime(browser,h){
  const original=h.url.search;
  for(const muted of [false,true]){
    const viewport=muted?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,reducedMotion:muted?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id+'-btn').tap({timeout:4000});
    const tapLocked=async()=>{
      const button=page.locator('#crossbow-btn');
      assert.equal(await button.isDisabled(),true);
      const box=await button.boundingBox();
      await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
    };
    const frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,b=s.campaign.guardian;
      return {hp:p.hp,time:p.focusMs||0,bank:!!p.focusReady,uses:p.focusUses||0,returns:p.focusReturns||0,
        key:document.getElementById('crossbow-btn').dataset.time,coins:s.goldCollected,
        cut:p.thorn?.action,burr:p.thorn?.burr,phase:b?.phase,boss:b?.hp,speed:s.speed,x:p.x};
    });
    const wait=cue=>page.evaluate(cue=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<350&&s.state==='playing';i++){
          const f=s.campaign.encounter,b=s.campaign.guardian;
          if(b)f.render();
          if(b?cue==='counter'?f.chargeGuide(b):f.grove.prompt.text.includes(cue):s.ui.trailWarning?.includes(cue))return;
          s.update(0,1000/60);
        }
        throw Error('Missing '+cue+' at '+s.distance+' in '+s.campaign.guardian?.phase);
      }finally{s.drawScene=draw;s.drawScene();}
    },cue);
    const restore=async()=>{
      const state=await read();
      await tap('pause');
      await page.keyboard.press('f');
      assert.deepEqual(await read(),state);
      await h.boot(page);await h.restoreForest(page);await h.resume(page);
      assert.deepEqual(await read(),state);
    };
    try{
      h.url.searchParams.delete('tempo');
      await h.boot(page);await h.openChapters(page);await page.locator('#campaign-primary').tap();
      await page.locator('#forest-story-skip').tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(muted)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      await page.keyboard.press('f');
      assert.equal((await read()).uses,0);
      assert(await page.locator('#crossbow-btn').isHidden());
      await h.touchApproach(page,106);
      const earned=await read();
      assert.deepEqual([earned.cut,earned.bank,earned.time,earned.key],['cut',true,0,'ready']);
      await shot('earned');
      await h.advance(page,'meters',115);
      await shot('overhang');
      assert(await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],tip=s.tips.find(t=>t.label.text==='LOW OVERHANG');
        const b=tip.label.getBounds(),button=document.getElementById('crossbow-btn').getBoundingClientRect();
        return tip.label.alpha>.9&&b.left>=s.cameraX&&b.right<=s.cameraX+s.width&&
          (b.right-s.cameraX<button.left||b.top-s.cameraY>button.bottom||b.bottom-s.cameraY<button.top);
      }),'The first overhang sign must clear Slow Time');
      await h.touchApproach(page,264);
      assert.equal((await read()).bank,true,'Slide and the bramble leave the charge intact');
      if(!muted)await restore();
      await wait('Cut to refill');await shot('offer');
      await frames(9);
      const before=await read();
      await tap('crossbow');await frames(1);
      const spent=await read();
      assert.equal(spent.key,'active');
      assert(Math.abs(spent.x-before.x-before.speed*.48/60)<.001);
      assert.deepEqual([spent.uses,spent.bank],[1,false]);
      await page.keyboard.press('f');
      assert.deepEqual(await read(),spent);
      if(!muted)await restore();
      await wait('Cut now');await shot('slow');
      await frames(9);await tap('attack');await frames(15);
      const refill=await read();
      console.log('Stored cut',viewport,refill);
      assert.deepEqual([refill.cut,refill.bank,refill.returns,refill.key],['cut',true,1,'refilled']);
      await shot('reclaimed');
      await tapLocked();assert.deepEqual(await read(),refill);
      await h.holdControl(page,'jump',34);
      await h.advance(page,'meters',322);
      const pair=await read();
      assert.deepEqual([pair.time,pair.burr,pair.hp,pair.coins-before.coins],[0,'broken',3,2]);
      await h.runForest(page);await page.locator('#vendor-intro-skip').tap();
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.runForest(page);
      assert.equal((await read()).phase,'arrival');
      await tapLocked();assert.equal((await read()).uses,1);
      await h.untilBossPhase(page,'bound');
      await h.checkArenaLayout(page);
      if(!muted)await wait('Slow Time');
      await shot('line-up');
      if(!muted)await frames(8);
      await observe(page);
      if(muted)await tap('crossbow');else await page.keyboard.press('f');
      await wait('counter');await frames(9);await shot('counter');
      await tap('attack');await frames(16);
      const boss=await read();await shot('countered');
      console.log('Stored counter',viewport,boss);
      assert.deepEqual([boss.hp,boss.boss,boss.bank,boss.uses,boss.returns],[3,5,true,2,2]);
      const sounds=await page.evaluate(()=>cueAudit.starts.filter(c=>c.name.startsWith('time-')&&c.peak>0).map(c=>c.name));
      assert.deepEqual(sounds,muted?[]:['time-spend','time-reclaim']);
      await h.defeatGuardian(page);await frames(90);await page.locator('#forest-story-skip').tap();
      assert.equal((await h.soulResult(page)).Wallet,'5');
      assert.match(await page.locator('#campaign-detail').innerText(),/Time slowed 2 · Reclaimed 2/);
      await shot('clear');
      await page.getByRole('button',{name:'REPLAY FOREST'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).bank,false);
      assert(await page.locator('#crossbow-btn').isHidden());
      assert.deepEqual(errors,[]);
    }finally{h.url.search=original;await ctx.close();}
  }
};

// Replay the same first charge with one earned use, then without spending.
// Keep the original reach, animation and hurt boxes. Only the taps change.
module.exports.timing=async function timing(browser,h){
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true});
  const page=await ctx.newPage(),tap=id=>page.locator('#'+id).tap();
  try{
    await h.boot(page);await tap('home-test-save');await tap('home-enter-btn');await tap('bosses-btn');
    await page.locator('#boss-grid [data-chapter="forest"]').tap();
    await tap('boss-battle');await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign?.guardian?.overhaul===2);
    await page.evaluate(()=>document.getElementById('mute-actions').click());
    for(const [width,height] of [[844,390],[344,882],[680,320],[768,832],[1280,720]]){
      await page.setViewportSize({width,height});
      await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,width);
      const cases=await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,draw=s.drawScene;
        const initial=s.worldSnapshot(),results=[];
        try{
          s.drawScene=()=>{};
          for(const hard of [false,true])for(const fps of [30,60,120])
            for(const response of [0,150,225])for(const slowed of [false,true]){
              c.hard=hard;
              s.applyRewindSnapshot(initial);
              const b=c.guardian,p=s.player;
              Object.assign(b,{phase:'bound',ms:0,hp:hard?9:7,maxHp:hard?9:7});
              Object.assign(p,{x:b.standX,y:s.terrain.anchorAt(b.standX),invulMs:0,focusReady:true});
              const dt=1000/fps;
              const step=ms=>{for(let i=0;i<Math.round(ms/dt);i++)s.update(0,dt);};
              if(slowed){
                while(b.phase==='bound'&&!f.focusGuide(b))step(dt);
                step(120);
                if(!s.fireCrossbow())throw Error('Lost Slow Time during the approach');
              }
              while(b.phase==='bound'&&!f.chargeGuide(b))step(dt);
              step(response);
              s.attack();step(320);
              results.push({hard,fps,response,slowed,hit:!!b.countered&&p.hp===3,
                returned:p.focusReturns===1&&p.focusReady});
            }
        }finally{s.applyRewindSnapshot(initial);s.drawScene=draw;}
        return results;
      });
      assert.equal(cases.length,36);
      assert.deepEqual(cases.filter(a=>a.slowed?(!a.hit||!a.returned):a.response===0&&!a.hit),[]);
      const hits=slow=>cases.filter(a=>a.slowed===slow&&a.hit).length;
      console.log(width+' × '+height,'successful counters out of 18', {stored:hits(true),normal:hits(false)});
    }
  }finally{await ctx.close();}
};
