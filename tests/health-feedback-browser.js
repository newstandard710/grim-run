'use strict';
const assert = require('node:assert/strict');
const {observe,failWrites,readable} = require('./fixtures/run-feedback.js');

const slot = 'grim-run-forest-attempt-v1';
const tap = (page,id) => page.locator('#'+id).tap();
const receipt = (page,text) => readable(page,'health-notice',text);
const state = page => page.evaluate(()=>grimRun.scene.scenes[0].state);

async function reviewHit(page,id,source,meters,tip,loss=0) {
  const box=page.locator('#'+id), summary=box.locator('summary');
  assert.equal(await summary.innerText(),'Last hit · '+source+' at '+meters.toLocaleString('en-US')+' m'+(loss?' · −'+loss+' HP':''));
  assert.equal(await box.locator('details').getAttribute('open'),null);
  const before=await state(page);
  await summary.tap();
  assert.equal(await box.locator('details p').innerText(),tip);
  assert.ok(await box.locator('details p').isVisible());
  // Enter and Space on the disclosure must never buy a revival or restart the run.
  await summary.press('Enter');assert.equal(await box.locator('details').getAttribute('open'),null);
  await summary.press('Space');await box.locator('details p').waitFor({state:'visible'});
  assert.equal(await state(page),before);
}

async function expectSounds(page,muted,...expected) {
  const {calls,starts}=await page.evaluate(()=>{
    const names=['damage','fallen','rewind-heal','revive-free','revive-paid'];
    return {calls:cueAudit.calls.splice(0).filter(n=>names.includes(n)),
      starts:cueAudit.starts.splice(0).filter(s=>names.includes(s.name))};
  });
  assert.deepEqual(calls,expected);
  assert.deepEqual(starts.map(s=>s.name),muted?[]:expected);
  for(const s of starts)assert(s.peak>.08&&s.peak<1&&s.duration>=.14&&s.duration<.7,s.name);
}

async function rock(page,lastHeart=false) {
  await page.evaluate(last=>{
    const s=grimRun.scene.scenes[0],p=s.player;
    if(last)p.hp=1;
    p.invulMs=0;
    s.obstacles=[GRIM_CORE.obstacle('rock',p.x,s.terrain.groundAt(p.x))];
    s.checkHazards();s.checkHazards();
    if(s.campaign?.active)s.campaign.save();
  },lastHeart);
}

async function loadForest(page,h) {
  await h.boot(page);await observe(page);await h.restoreForest(page);await h.resume(page);
}

async function clock(page,ms,frames=1) {
  await page.evaluate(({ms,frames})=>{
    const s=grimRun.scene.scenes[0];
    for(let i=0;i<frames;i++)s.update(0,ms);
  },{ms,frames});
}

async function releaseWrites(page) {
  await page.evaluate(()=>window.releaseWrites());
}

async function damageAndRewind(page,h,campaign,muted) {
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];
    s.powerManager.apply('deathsReversal',s.player);
    s.resetRewindHistory();s.captureRewind();s.rewindClockMs=5001;s.updateRewindButton();
  });
  if(campaign)await failWrites(page,slot);
  await rock(page);
  if(campaign){
    await expectSounds(page,muted);
    assert.equal(await page.locator('#campaign-primary').innerText(),'RETRY SAVE');
    await tap(page,'campaign-primary');await expectSounds(page,muted);
    await releaseWrites(page);await tap(page,'campaign-primary');await h.resume(page);
  }
  await receipt(page,'Rock · −1 HP');await expectSounds(page,muted,'damage');
  assert.equal(await page.locator('#hearts').getAttribute('aria-label'),'Health 2 of 3');
  const timeLeft=()=>page.evaluate(()=>grimRun.scene.scenes[0].healthNotice.remainingMs);
  const impact=await page.evaluate(()=>grimRun.scene.scenes[0].lastDamage);
  await tap(page,'pause-btn');const before=await timeLeft();
  await reviewHit(page,'pause-last-hit','Rock',impact.meters,'Hold Jump just before the rock to clear it.',1);
  await clock(page,250,12);assert.equal(await timeLeft(),before);
  await h.resume(page);if(!campaign)await clock(page,250,12);
  await receipt(page,'Rock · −1 HP');await expectSounds(page,muted);

  await tap(page,'rewind-btn');assert.equal(await state(page),'rewinding');
  await clock(page,250,2);
  if(campaign)await loadForest(page,h);
  await expectSounds(page,muted);
  await clock(page,250,5);
  assert.equal(await state(page),'playing');
  await receipt(page,'Back in control · +1 HP');await expectSounds(page,muted,'rewind-heal');
  assert.deepEqual(await page.evaluate(()=>grimRun.scene.scenes[0].lastDamage),impact);
  assert.equal(await page.locator('#hearts').getAttribute('aria-label'),'Health 3 of 3');
  assert.equal((await h.wallet(page)).souls,6);
  // A second, full-health reversal has no recovery to announce.
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];s.rewindCooldownMs=0;s.rewindClockMs=5001;s.updateRewindButton();
  });
  await tap(page,'rewind-btn');await clock(page,250,7);
  assert.equal(await state(page),'playing');
  await receipt(page,'Back in control');
  await expectSounds(page,muted);
}

async function revivals(page,h,campaign,muted) {
  await rock(page,true);await receipt(page,'Fallen · Rock · −1 HP');
  await expectSounds(page,muted,'fallen');
  await clock(page,250,9);
  if(campaign)await failWrites(page,slot);
  await clock(page,150);
  if(campaign){
    await expectSounds(page,muted);
    await tap(page,'campaign-primary');await expectSounds(page,muted);
    await releaseWrites(page);await tap(page,'campaign-primary');await h.resume(page);
  }
  assert.equal(await state(page),'respawning');await receipt(page,'Death Denied · Free · 3 HP');
  await expectSounds(page,muted,'revive-free');assert.equal((await h.wallet(page)).souls,6);
  const {width,height}=page.viewportSize();await page.setViewportSize({width:height,height:width});
  await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,height);
  await receipt(page,'Death Denied · Free · 3 HP');await expectSounds(page,muted);
  if(campaign){
    await loadForest(page,h);await receipt(page,'Death Denied · Free · 3 HP');
    await expectSounds(page,muted);
  }
  await clock(page,250,18);assert.equal(await state(page),'playing');
  await receipt(page,'Death Denied · Free · 3 HP');
  await rock(page,true);await expectSounds(page,muted,'fallen');await clock(page,250,10);
  assert.equal(await state(page),'revive');
  assert.match(await page.locator('#revive-wallet').innerText(),/Wallet 6 Souls/);
  await readable(page,'revive-after','3 Souls left');
  await readable(page,'revive-keep','Keep 6 Souls');
  await readable(page,'revive-retry-rule',campaign?'Your next attempt starts at the beginning of this chapter.':'Your next Endless run starts at 0 m.');
  const meters=await page.evaluate(()=>Math.floor(grimRun.scene.scenes[0].distance));
  if(campaign)await loadForest(page,h);
  await reviewHit(page,'revive-last-hit','Rock',meters,'Hold Jump just before the rock to clear it.');
  await expectSounds(page,muted);
  const bank=await page.evaluate(()=>GRIM_META.KEY);
  // One case interrupts moving an already committed wallet journal to its slot.
  // The other cases fail the original wallet write while the full balance is safe.
  const committedJournal=campaign&&muted;
  await failWrites(page,committedJournal?slot:bank);
  await tap(page,'revive-yes-btn');
  await expectSounds(page,muted);
  assert.equal((await h.wallet(page)).souls,committedJournal?3:6);
  const retry=campaign?'campaign-primary':'revive-yes-btn';
  if(!campaign)assert.match(await page.locator('#revive-wallet').innerText(),/Could not save/);
  await tap(page,retry);await expectSounds(page,muted);
  assert.equal((await h.wallet(page)).souls,committedJournal?3:6);
  if(committedJournal){
    await loadForest(page,h);
    await expectSounds(page,muted);
  }else{
    await releaseWrites(page);
    await page.locator('#'+retry).evaluate(b=>{b.click();b.click();});
    if(campaign)await h.resume(page);
    await expectSounds(page,muted,'revive-paid');
  }
  assert.equal(await state(page),'respawning');await receipt(page,'Revived · −3 Souls · 3 HP');
  assert.equal((await h.wallet(page)).souls,3);
  if(campaign){
    await loadForest(page,h);await receipt(page,'Revived · −3 Souls · 3 HP');
    await expectSounds(page,muted);
  }
  await clock(page,250,18);assert.equal(await state(page),'playing');
  await clock(page,34,66);
  assert.equal(await page.locator('#health-notice').textContent(),'');
  await rock(page,true);await expectSounds(page,muted,'fallen');
  if(campaign)await failWrites(page,slot,'removeItem');
  await clock(page,250,10);
  if(campaign){
    assert.equal(await page.locator('#campaign-title').innerText(),'FOREST RESULT PENDING');
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await tap(page,'campaign-primary');await expectSounds(page,muted);
    assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).mode,slot),'dying');
    await releaseWrites(page);await tap(page,'campaign-primary');
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),slot),null);
  }
  assert.equal(await state(page),'dead');
  const lastMeters=await page.evaluate(()=>Math.floor(grimRun.scene.scenes[0].distance));
  await reviewHit(page,'end-last-hit','Rock',lastMeters,'Hold Jump just before the rock to clear it.');
  assert.deepEqual(await page.locator('#end-souls dt').evaluateAll(nodes=>
    Object.fromEntries(nodes.filter(n=>['Death Denied','Paid revival'].includes(n.textContent)).map(n=>[n.textContent,n.nextElementSibling.textContent]))),
    {'Death Denied':'Free','Paid revival':'−3'});
  assert.equal((await h.wallet(page)).souls,3);await expectSounds(page,muted);
}

async function lavaFalls(page,muted) {
  await tap(page,'retry-btn');
  await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].lastDamage),null);
  const fall=()=>page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];s.freeLifeAvailable=false;s.distance=8500;
    s.player.x=s.terrain.sequences[0].startX+40;s.rescueFromAbyss();
  });
  await fall();await receipt(page,'Lava · −2 HP');await expectSounds(page,muted,'damage');
  assert.equal(await page.locator('#fall-notice').isVisible(),false);
  await clock(page,250,6);await fall();await receipt(page,'Fallen · Lava · −1 HP');
  await expectSounds(page,muted,'fallen');
  await clock(page,250,10);
  await reviewHit(page,'revive-last-hit','Lava',8500,'Hold Jump from the near lip to clear the lava gap.');
  await tap(page,'revive-no-btn');
  await reviewHit(page,'end-last-hit','Lava',8500,'Hold Jump from the near lip to clear the lava gap.');
  assert.notEqual(await page.locator('#end-distance').innerText(),'8,500 m');
}

async function decline(page,h,muted) {
  await tap(page,'retry-btn');
  await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
  await page.evaluate(()=>{grimRun.scene.scenes[0].freeLifeAvailable=false;});
  await rock(page,true);await clock(page,250,10);await expectSounds(page,muted,'fallen');
  await failWrites(page,slot,'removeItem');
  await tap(page,'revive-no-btn');
  assert.equal(await page.locator('#campaign-title').innerText(),'FOREST RESULT PENDING');
  assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).mode,slot),'revive');
  await releaseWrites(page);await tap(page,'campaign-primary');
  assert.equal(await state(page),'dead');assert.equal((await h.wallet(page)).souls,3);
  await expectSounds(page,muted);
}

async function competingWallet(page,h) {
  const other=await page.context().newPage();
  try{
    await h.boot(other);
    const earn=n=>other.evaluate(n=>GRIM_META.earn(GRIM_META.load(),n),n);
    assert.equal(await earn(3),6);
    await page.bringToFront();await tap(page,'retry-btn');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await page.evaluate(()=>{grimRun.scene.scenes[0].freeLifeAvailable=false;});
    await rock(page,true);await clock(page,250,10);await expectSounds(page,false,'fallen');
    const bank=await page.evaluate(()=>GRIM_META.KEY);
    await failWrites(page,bank);await tap(page,'revive-yes-btn');
    const purchase=await other.evaluate(()=>GRIM_META.purchase(GRIM_META.load(),'boneheart'));
    assert(purchase.ok);assert.equal((await h.wallet(other)).souls,1);
    await releaseWrites(page);await tap(page,'campaign-primary');await expectSounds(page,false);
    assert.equal(await state(page),'revive');assert(await page.locator('#revive-yes-btn').isDisabled());
    assert.match(await page.locator('#revive-wallet').innerText(),/Wallet 1 Soul/);
    await readable(page,'revive-after','2 Souls short');
    await readable(page,'revive-keep','Keep 1 Soul');
    assert.deepEqual(await page.evaluate(()=>{const s=grimRun.scene.scenes[0];return [s.player.hp,s.reviveUsed,s.lastRevivePayment];}),[0,false,null]);

    assert.equal(await earn(5),6);
    await page.waitForFunction(()=>!document.querySelector('#revive-yes-btn').disabled);
    await failWrites(page,bank);await tap(page,'revive-yes-btn');
    assert.equal(await earn(1),7);
    await releaseWrites(page);await tap(page,'campaign-primary');await h.resume(page);
    await expectSounds(page,false,'revive-paid');await receipt(page,'Revived · −3 Souls · 3 HP');
    const wallet=await h.wallet(page);assert.equal(wallet.souls,4);assert.equal(wallet.levels.boneheart,1);
    console.log('A competing purchase returned the unpaid offer. A later retry debited 7 → 4 and retained Boneheart.');
  }finally{await other.close();}
}

async function run(browser,h,campaign,muted) {
  const viewport=muted?{width:768,height:832}:{width:344,height:882};
  const ctx=await browser.newContext({viewport,hasTouch:true,reducedMotion:'reduce',ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  const errors=[];ctx.on('weberror',event=>errors.push(event.error().message));
  try{
    await ctx.addInitScript(muted=>{
      if(!location.protocol.startsWith('http'))return;
      localStorage.setItem('grimRun.musicMuted','1');localStorage.setItem('grimRun.actionSoundsMuted',muted?'1':'0');
      localStorage.setItem('grim-run-forest-opening-seen-v1','1');
    },muted);
    const page=await ctx.newPage();await h.boot(page);
    await page.evaluate(()=>{
      const m=GRIM_META.normalize({souls:6,levels:{deathDenied:1}});
      GRIM_META.save(m);grimRun.scene.scenes[0].meta=m;
    });
    await observe(page);
    if(campaign)await h.start(page);else{await tap(page,'home-enter-btn');await tap(page,'start-btn');}
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    if(!muted)await page.waitForFunction(()=>GRIM_ACTION_AUDIO.context?.state==='running');
    await damageAndRewind(page,h,campaign,muted);
    await revivals(page,h,campaign,muted);
    if(campaign)await decline(page,h,muted);else await lavaFalls(page,muted);
    if(campaign&&!muted)await competingWallet(page,h);
    assert.deepEqual(errors,[]);
    console.log((campaign?'Campaign':'Endless')+' · '+(muted?'muted':'audible')+' · '+viewport.width+'×'+viewport.height+' and rotated · health, two revivals, wallet 6 → 6 → 3, final defeat passed');
  }finally{await ctx.close();}
}

async function rematchOffer(browser,h) {
  const ctx=await browser.newContext({viewport:{width:740,height:344},hasTouch:true,reducedMotion:'reduce',
    ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  try{
    const page=await ctx.newPage();await h.boot(page);
    await page.evaluate(()=>{
      localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({forest:{cleared:true,bonus:1,bonusTotal:4}}));
      const levels=Object.fromEntries(GRIM_META.DEFINITIONS.map(item=>[item.id,item.id==='deathDenied'?0:1]));
      GRIM_META.save(GRIM_META.normalize({souls:250,levels}));
    });
    await tap(page,'home-enter-btn');await tap(page,'bosses-btn');
    await page.locator('#boss-grid [data-chapter="forest"]').tap();await tap(page,'boss-battle');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.rematch && grimRun.scene.scenes[0].state==='playing');
    const impact=await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,encounter=s.campaign.encounter,b=s.campaign.guardian;
      p.hp=1;p.invulMs=0;
      p.x=encounter.world(b,.5);
      for(let i=0;i<700&&s.state==='playing';i++)s.update(0,1000/60);
      if(s.state!=='dying')throw Error('The unguarded charge did not connect');
      return Math.floor(s.distance);
    });
    await clock(page,250,10);
    await readable(page,'revive-end','End rematch');
    await readable(page,'revive-retry-rule','Ending the rematch returns you to Bosses.');
    await readable(page,'revive-reliquary','Permanent Reliquary upgrades start at 10 Souls.');
    const other=await ctx.newPage();await h.boot(other);
    for(const [rank,expected] of [[1,15],[0,25],[2,null]]){
      // The other tab buys the next rank of each matching Reliquary in the shop.
      await other.evaluate(rank=>{
        const wallet=GRIM_META.load();
        for(const item of GRIM_META.DEFINITIONS){
          if(wallet.levels[item.id]===rank && rank<item.amounts.length-1 && !GRIM_META.purchase(wallet,item.id).ok)
            throw Error('Purchase failed for '+item.name);
        }
      },rank);
      const message=expected?'Permanent Reliquary upgrades start at '+expected+' Souls.':'You own every permanent Reliquary rank.';
      await page.waitForFunction(text=>document.getElementById('revive-reliquary').textContent===text,message);
    }
    const wallet=await h.wallet(page);
    await tap(page,'revive-no-btn');
    await page.locator('#boss-detail').waitFor();
    assert.match(await page.locator('#boss-result').innerText(),/Defeat/i);
    await reviewHit(page,'boss-last-hit','Guardian charge',impact,'Cut a golden vine to snare the antlers, or hold Slide under the charge.');
    await tap(page,'boss-back');await page.locator('#boss-grid [data-chapter="forest"]').tap();
    assert.equal(await page.locator('#boss-last-hit').isVisible(),false);
    assert.deepEqual(await h.wallet(page),wallet);
    console.log('Rematch returned to its boss. Live Reliquary prices followed purchases through 10, 15, 25 Souls and full ownership.');
  }finally{await ctx.close();}
}

module.exports=async (browser,h)=>{
  for(const muted of [false,true])for(const campaign of [false,true])await run(browser,h,campaign,muted);
  await rematchOffer(browser,h);
};
