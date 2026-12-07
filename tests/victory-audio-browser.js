'use strict';
const assert = require('node:assert/strict');
const {observe,score,levels,clearMeter,cueCount,checkOffset} = require('./audio-observer.js');

const tap = (p,id) => p.locator('#' + id).tap();
const cover = {width:344,height:882}, unfolded = {width:832,height:768};
const film = p => p.locator('#forest-story-film');
const state = p => p.evaluate(() => grimRun.scene.scenes[0].state);
const progress = p => p.evaluate(() => JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).finalRealm);
const balance = p => p.evaluate(() => GRIM_META.load().souls);
const at = (p,seconds) => p.waitForFunction(t => GRIM_SOUND_MIX.score.section === 'soulsCrossing' &&
  GRIM_SOUND_MIX.score.position >= t,seconds);
const starts = (p,name) => p.evaluate(name => transitionTrace.tracks.filter(t => t.section === name),name);
const filmOffset = async p => (await starts(p,'soulsCrossing')).at(-1).offset;

async function arrive(page,button) {
  await tap(page,button);
  await page.waitForFunction(() => grimRun.scene.scenes[0].state === 'playing');
  await page.evaluate(() => {
    const scene = grimRun.scene.scenes[0];
    scene.moveToDistance(scene.campaign.endMeters);
    scene.update(0,1000/60);
  });
}
async function blockAcknowledgement(page) {
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    window.blockedAcknowledgements = 0;
    Storage.prototype.setItem = function(key,value) {
      if (key === GRIM_META.CAMPAIGN_PROGRESS && !JSON.parse(value).finalRealm.endingPending) {
        window.blockedAcknowledgements++;
        throw new DOMException('Storage full','QuotaExceededError');
      }
      return write.call(this,key,value);
    };
    window.allowAcknowledgement = () => { Storage.prototype.setItem = write; };
  });
}

async function gate(browser,h,{hard,effects,music,still,skip,reopen}) {
  const ctx = await browser.newContext({viewport:hard ? unfolded : cover,hasTouch:true,
    reducedMotion:still ? 'reduce' : 'no-preference',ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  const errors = [];
  ctx.on('weberror',error => errors.push(error.error().message));
  try {
    let p = await ctx.newPage();await h.boot(p);
    await p.evaluate(hard => {
      const record = {lava:{cleared:true},finalRealmUnlocked:true};
      if (hard) record.finalRealm = {cleared:true,hardCleared:true,bonus:3,bonusTotal:4,
        attempt:'first-win',hardAttempt:'first-hard'};
      localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify(record));
      localStorage.setItem('grim-run-finalRealm-intro-seen','1');
    },hard);
    await tap(p,'home-enter-btn');await tap(p,'menu-sound');
    await p.locator('#mute-actions').setChecked(!effects);
    await p.locator('#mute-music').setChecked(!music);
    await tap(p,'sound-done');await observe(p);await tap(p,'campaign-btn');
    await p.waitForFunction(() => !!grimRun.scene.scenes[0].campaign);
    assert.equal(await p.locator('#campaign-ending-replay').isVisible(),hard);
    if (hard) await p.locator('#finalRealm-hard').check();
    await arrive(p,'campaign-final');await score(p,'gatekeeper',music);
    const before = await balance(p);
    await h.defeatGatekeeper(p);await score(p,'victory',music);
    assert.equal((await cueCount(p,'guardian-gate-release')) > 0,effects);
    assert.equal(await balance(p),before,'A fall is not a banked clear');
    assert.equal(await cueCount(p,'chapter-banked'),0);
    await clearMeter(p);await h.advance(p,'frames',100);
    await at(p,.78);
    assert.equal(await film(p).isVisible(),!still);
    assert.equal(await p.locator('#forest-story-still').isVisible(),still);
    assert.match(await p.locator('#forest-story-caption').innerText(),/iron gate opens/i);
    const award = hard ? 1 : 3, clear = await progress(p);
    assert.equal(clear.endingPending,hard ? 'hard' : true);
    assert.equal(clear.bossStats[hard ? 'hardWins' : 'normalWins'],hard ? 2 : 1);
    assert.equal(clear.lastClearSouls.bonus,award);
    assert.equal(await balance(p),before+award);
    await levels(p,effects,music);
    assert.equal(await cueCount(p,'ending-gate'),Number(effects));
    await p.evaluate(() => window.dispatchEvent(new Event('blur')));
    await score(p,null,music);
    const bookmark = await p.evaluate(() => JSON.parse(localStorage.getItem(GRIM_META.saveKey('grim-run-final-ending-position-v1'))));
    assert.equal(bookmark.attempt,clear.lastClearSouls.attempt);
    assert(bookmark.seconds >= .77 && bookmark.seconds < 2.6);
    await p.waitForTimeout(100);await clearMeter(p);await levels(p,false,false);
    if (!still) assert(Math.abs(await film(p).evaluate(v => v.currentTime) - bookmark.seconds) < .05);
    await p.setViewportSize(hard ? cover : unfolded);
    if (reopen) {
      await p.close();p=await ctx.newPage();await h.boot(p);await tap(p,'home-enter-btn');
      await observe(p);await tap(p,'campaign-btn');
    } else {
      await p.evaluate(() => {window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('pageshow'));});
    }
    await at(p,bookmark.seconds+.06);await score(p,'soulsCrossing',music);
    if (music) assert(Math.abs(await filmOffset(p) - bookmark.seconds)<.22,'Restored ending score offset');
    if (!still) {
      const frame=await film(p).evaluate(v=>({video:v.currentTime,score:GRIM_SOUND_MIX.score.position}));
      assert(frame.video >= bookmark.seconds-.06 && Math.abs(frame.score-frame.video) < .18,
        'The picture and music resume together: '+JSON.stringify(frame));
    }
    assert.equal(await cueCount(p,'ending-gate'),Number(effects && !reopen));
    assert.equal(await balance(p),before+award);
    if (skip && effects) await blockAcknowledgement(p);
    if (skip) await tap(p,'forest-story-skip');
    else {
      await at(p,2.8);
      assert.match(await p.locator('#forest-story-caption').innerText(),/freed Souls cross/i);
      assert.equal(await cueCount(p,'ending-souls'),Number(effects));
    }
    if (skip && effects) {
      await p.getByRole('heading',{name:'ENDING SAVE PENDING'}).waitFor();
      await tap(p,'campaign-primary');await p.waitForFunction(() => blockedAcknowledgements===2);
      assert.equal(await state(p),'campaignMenu');
      assert.equal(await cueCount(p,'chapter-banked'),0);assert.equal(await balance(p),before+award);
      await p.evaluate(() => allowAcknowledgement());await tap(p,'campaign-primary');
    }
    await p.locator('#campaign-souls').waitFor();
    assert.equal(await cueCount(p,'ending-souls'),Number(effects && !skip));
    assert.equal(await cueCount(p,'chapter-banked'),Number(effects));
    const result=await h.soulResult(p), settled=await progress(p);
    assert.equal(result[hard ? 'Hard clear bonus' : 'First clear bonus'],'+'+award);
    assert.equal(result.Wallet,String(before+award));
    assert.equal(settled.endingPending,undefined);
    assert.deepEqual(settled.lastClearSouls,clear.lastClearSouls);
    await score(p,'title',music);
    // The earned replay begins at the opening frame, even for a previously interrupted clear.
    await tap(p,'campaign-ending-replay');
    await at(p,.18);
    if (music) assert((await filmOffset(p)) < .22);
    await tap(p,'forest-story-skip');await p.locator('#campaign-souls').waitFor();
    assert.deepEqual(await h.soulResult(p),result);
    assert.deepEqual(await progress(p),settled);
    assert.equal(await cueCount(p,'chapter-banked'),Number(effects));
    assert.equal(await balance(p),before+award);
    assert.deepEqual(errors,[]);
    console.log(hard?'Hard replay':'First Normal clear',still?'still':'film',skip?'skipped':'watched',
      reopen?'reopened':'refocused',{effects,music,bonus:award,wallet:before+award,restoredAt:bookmark.seconds});
  } finally {await ctx.close();}
}

async function forest(browser,h) {
  const ctx=await browser.newContext({viewport:unfolded,hasTouch:true,reducedMotion:'reduce'});
  try {
    const p=await ctx.newPage();await h.boot(p);
    await p.evaluate(() => localStorage.setItem('grim-run-forest-opening-seen-v1','1'));
    await tap(p,'home-enter-btn');await observe(p);await tap(p,'campaign-btn');await arrive(p,'campaign-primary');
    await h.defeatGuardian(p);await score(p,'victory',true);
    await h.advance(p,'frames',18);
    const fall=await p.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.ms/1000);
    await tap(p,'pause-btn');await score(p,null,true);
    await tap(p,'resume-btn');await score(p,'victory',true);
    await checkOffset(p,'victory',fall);
    await p.evaluate(()=>{
      const write=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(k===GRIM_META.CAMPAIGN_PROGRESS){Storage.prototype.setItem=write;throw Error('Clear interrupted');}
        return write.call(this,k,v);
      };
    });
    await h.advance(p,'frames',100);
    await p.getByRole('heading',{name:'FOREST CLEAR PENDING'}).waitFor();
    assert.equal(await balance(p),0);assert.equal(await cueCount(p,'chapter-banked'),0);
    await tap(p,'campaign-primary');await tap(p,'forest-story-skip');
    assert.equal((await h.soulResult(p))['First clear bonus'],'+3');
    assert.equal(await cueCount(p,'chapter-banked'),1);
    await p.getByRole('button',{name:'CHAPTERS',exact:true}).tap();
    assert.equal(await cueCount(p,'chapter-banked'),1);
    assert.equal(await p.locator('#campaign-ending-replay').isVisible(),false);
    await p.evaluate(()=>{
      const m=GRIM_META.load();m.souls=GRIM_META.MAX_SOULS;GRIM_META.save(m);
    });
    await p.locator('#forest-hard').check();await arrive(p,'campaign-primary');
    await h.defeatGuardian(p);await h.advance(p,'frames',100);
    assert.equal((await h.soulResult(p))['Hard clear bonus (wallet full)'],'+0');
    assert.equal(await cueCount(p,'chapter-banked'),1);
    assert.equal(await cueCount(p,'soul-score'),1);
    console.log('Forest resumed its fall on the same beat. A retried clear paid once; a full wallet displayed +0 and gave the single note.');
  } finally {await ctx.close();}
}

async function interruptedMedia(browser,h) {
  const ctx=await browser.newContext({viewport:cover,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  try {
    const p=await ctx.newPage();
    let releaseDownload;
    const pending=new Promise(resolve => { releaseDownload=resolve; });
    await p.route('**/souls-crossing.ogg',route => releaseDownload(route));
    await h.boot(p);
    await p.evaluate(() => {
      localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({finalRealm:{
        cleared:true,attempt:'legacy-clear',bonus:3,bonusTotal:3,endingPending:true
      }}));
    });
    await tap(p,'home-enter-btn');await observe(p);await tap(p,'campaign-btn');
    const download=await pending;
    await at(p,.4);
    assert.equal((await starts(p,'soulsCrossing')).length,0);
    await tap(p,'forest-story-skip');await p.locator('#campaign-souls').waitFor();
    assert.deepEqual(await h.soulResult(p),{'First clear bonus':'+3',Wallet:'3'});
    await download.continue();await p.waitForTimeout(450);
    assert.equal((await starts(p,'soulsCrossing')).length,0,'A skipped ending cannot start a late score');
    assert.equal(await cueCount(p,'ending-souls'),0);
    await p.route('**/souls-crossing.webm',route => route.abort());
    await tap(p,'campaign-ending-replay');await p.locator('#forest-story-still').waitFor();
    await at(p,.55);assert.equal(await p.locator('#forest-story-skip').innerText(),'CONTINUE');
    await score(p,'soulsCrossing',true);
    await tap(p,'forest-story-skip');await p.locator('#campaign-souls').waitFor();
    assert.equal(await balance(p),3);assert.equal(await cueCount(p,'chapter-banked'),1);
    console.log('A legacy ending survived a delayed score and missing film. Replaying retained its saved bonus.');
  } finally {await ctx.close();}
}

async function competingViewers(browser,h) {
  const ctx=await browser.newContext({viewport:cover,hasTouch:true,reducedMotion:'reduce',
    ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  try {
    const first=await ctx.newPage();await h.boot(first);
    await first.evaluate(() => {
      localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({finalRealm:{
        cleared:true,attempt:'shared-clear',bonus:3,bonusTotal:3,endingPending:true
      }}));
    });
    const second=await ctx.newPage();await h.boot(second);
    for(const page of [first,second]){
      await tap(page,'home-enter-btn');await observe(page);await tap(page,'campaign-btn');
      await page.locator('#forest-story-skip').waitFor();
    }
    // Both tabs already hold the film. They dismiss it during the same turn of the test driver.
    await Promise.all([first,second].map(p=>p.locator('#forest-story-skip').evaluate(btn=>btn.click())));
    for(const p of [first,second]){
      await p.waitForFunction(()=>grimRun.scene.scenes[0].state==='campaignMenu');
      if(await p.locator('#campaign-title').innerText()==='CAMPAIGN IS OPEN')await tap(p,'campaign-primary');
      assert.deepEqual(await h.soulResult(p),{'First clear bonus':'+3',Wallet:'3'});
    }
    assert.equal(await cueCount(first,'chapter-banked')+await cueCount(second,'chapter-banked'),1);
    assert.equal((await progress(first)).bonusTotal,3);
    console.log('Two viewers dismissed the same saved ending with one confirmation and one banked award.');
  } finally {await ctx.close();}
}

module.exports=async function victoryAudio(browser,h) {
  for(const test of [
    {hard:false,effects:true,music:true,still:false,skip:false,reopen:true},
    {hard:true,effects:true,music:false,still:true,skip:true,reopen:true},
    {hard:true,effects:false,music:true,still:false,skip:false,reopen:false},
    {hard:false,effects:false,music:false,still:true,skip:true,reopen:false}
  ]) await gate(browser,h,test);
  await forest(browser,h);
  await interruptedMedia(browser,h);
  await competingViewers(browser,h);
};
