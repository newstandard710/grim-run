'use strict';

const assert = require('node:assert/strict');
const buttons = {forest:'primary',foothills:'secondary',tundra:'tundra',caves:'caves',crystals:'crystals',
  ashlands:'ashlands',lava:'lava',finalRealm:'final'};
const tap = (page, id) => page.locator('#' + id).tap();
const sceneIs = (page, name) => page.waitForFunction(name => grimRun.scene.scenes[0].state === name, name);

async function walletRecovery(browser, h) {
  const ctx = await browser.newContext({viewport:{width:344,height:882},hasTouch:true,reducedMotion:'reduce'});
  try {
    const page = await ctx.newPage();
    await h.boot(page);
    await page.evaluate(() => {
      // Simulate an earlier version closing between its clear record and wallet mirror.
      GRIM_META.save(GRIM_META.normalize({souls:5}));
      localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true,attempt:'previous-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true
      }));
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key,value) {
        if (key === window.blockedWalletKey) throw new DOMException('Storage full','QuotaExceededError');
        return write.call(this,key,value);
      };
      window.blockedWalletKey = GRIM_META.KEY;
    });
    await tap(page,'home-enter-btn'); await tap(page,'reliquary-btn');
    const buy = page.getByRole('button',{name:'Purchase BONEHEART level 1 for 5 Souls',exact:true});
    const shop = async (souls,rank) => {
      assert.equal(await page.locator('#reliquary-souls').innerText(),String(souls));
      const m = await h.wallet(page);
      assert.equal(m.souls,souls); assert.equal(m.levels.boneheart,rank);
    };
    await buy.tap();
    await shop(8,0);
    assert.match(await page.locator('#reliquary-notice').innerText(),/could not save/i);
    // The old balance key is optional once the authoritative JSON write succeeds.
    await page.evaluate(() => {window.blockedWalletKey = GRIM_META.LEGACY;});
    await buy.tap(); await shop(3,1);
    await page.evaluate(() => {window.blockedWalletKey = GRIM_META.KEY;});
    await tap(page,'reliquary-reset-btn'); await tap(page,'reset-confirm-btn');
    await shop(3,1);
    assert.match(await page.locator('#reliquary-notice').innerText(),/could not save/i);
    await h.boot(page); await tap(page,'home-enter-btn'); await tap(page,'reliquary-btn');
    await shop(3,1);
    await tap(page,'reliquary-reset-btn'); await tap(page,'reset-confirm-btn'); await shop(7,0);
    await tap(page,'reliquary-back-btn');

    // A second tab can buy a rank while a revival offer is visible.
    const other = await ctx.newPage(); await h.boot(other);
    await page.bringToFront();
    await tap(page,'campaign-btn'); await tap(page,'campaign-primary');
    await sceneIs(page,'playing');
    await page.evaluate(() => {const s=grimRun.scene.scenes[0];s.takeDamage(s.player.hp,'rock');});
    await h.advance(page,'frames',180);
    await sceneIs(page,'revive');
    assert(await page.locator('#revive-yes-btn').isEnabled());
    await other.evaluate(() => GRIM_META.purchase(GRIM_META.load(),'boneheart'));
    await page.waitForFunction(() => document.querySelector('#revive-yes-btn').disabled);
    assert.match(await page.locator('#revive-wallet').innerText(),/Wallet 2 Souls/);
    assert.equal(await page.locator('#revive-after').textContent(),'1 Soul short');
    assert.equal(await page.locator('#revive-keep').textContent(),'Keep 2 Souls');
    await other.evaluate(() => GRIM_META.refundAll(GRIM_META.load()));
    await page.waitForFunction(() => !document.querySelector('#revive-yes-btn').disabled);
    assert.match(await page.locator('#revive-wallet').innerText(),/Wallet 6 Souls/);
    assert.equal(await page.locator('#revive-after').textContent(),'3 Souls left');
    assert.equal(await page.locator('#revive-keep').textContent(),'Keep 6 Souls');
    await tap(page,'revive-yes-btn');
    assert.equal((await h.wallet(page)).souls,3);
    await h.boot(page); assert.equal((await h.wallet(page)).souls,3);
    await other.close();

    // Older interrupted endings can show only the amounts their save actually recorded.
    await page.evaluate(() => {
      localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({finalRealm:{
        cleared:true,bonus:3,bonusTotal:3,attempt:'old-ending',endingPending:true
      }}));
    });
    await tap(page,'home-enter-btn'); await tap(page,'campaign-btn'); await tap(page,'forest-story-skip');
    assert.deepEqual(await h.soulResult(page),{'First clear bonus':'+3',Wallet:'6'});
    assert(await page.locator('#campaign-souls').isVisible());
    await tap(page,'campaign-back');
    await tap(page,'start-btn');
    await page.evaluate(() => {
      const s=grimRun.scene.scenes[0];
      s.takeDamage(s.player.hp,'rock');
    });
    await h.advance(page,'frames',180);
    await page.evaluate(() => {
      const write=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value) {
        if (key===GRIM_META.KEY) throw new DOMException('Full','QuotaExceededError');
        return write.call(this,key,value);
      };
      window.allowWalletWrite=()=>{Storage.prototype.setItem=write;};
    });
    await tap(page,'revive-yes-btn'); await sceneIs(page,'revive');
    assert.match(await page.locator('#revive-wallet').innerText(),/could not save/i);
    assert.equal((await h.wallet(page)).souls,6);
    await page.evaluate(()=>window.allowWalletWrite());
    await tap(page,'revive-yes-btn'); await sceneIs(page,'respawning');
    assert.equal((await h.wallet(page)).souls,3);
    console.log('Legacy clear credit, interrupted purchase and refund, cross-tab revival pricing and an older ending passed. An interrupted Endless revival stayed available for one charge on retry.');
  } finally { await ctx.close(); }
}

async function enterChapter(page,chapter,hard) {
  if (hard) await page.locator('#' + chapter + '-hard').check();
  await tap(page, 'campaign-' + buttons[chapter]);
  if (await page.locator('#forest-story-skip').isVisible()) await tap(page,'forest-story-skip');
  if (await page.getByRole('button',{name:'SKIP',exact:true}).isVisible())
    await page.getByRole('button',{name:'SKIP',exact:true}).tap();
  await sceneIs(page, 'playing');
}
async function reachChapterBoss(page,h) {
  await h.touchApproach(page);
  const stop = await page.evaluate(()=>{const s=grimRun.scene.scenes[0];return [s.state,Math.round(s.distance),s.player.hp];});
  assert.ok(['vendorIntro','upgrade'].includes(stop[0]),JSON.stringify(stop));
  if (await page.locator('#vendor-intro-skip').isVisible()) await tap(page,'vendor-intro-skip');
  await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
  await h.touchApproach(page);
  assert(await page.evaluate(() => !!grimRun.scene.scenes[0].campaign.guardian));
}

module.exports = async function campaignSouls(browser, h) {
  if(process.argv.includes('--endless-wallet'))return require('./endless-wallet-browser.js')(browser,h);
  if(process.argv.includes('--loadout-economy')){
    return require('./loadout-economy-browser.js')(browser,h,enterChapter,reachChapterBoss);
  }
  await walletRecovery(browser,h);
  if (process.argv.includes('--wallet-only')) return;
  const ctx = await browser.newContext({viewport:{width:844,height:390},hasTouch:true,reducedMotion:'reduce'});
  const errors = [];
  ctx.on('weberror', error => errors.push(error.error().message));
  const balance = async page => (await h.wallet(page)).souls;
  let page = await ctx.newPage();
  async function die() {
    await page.evaluate(() => {
      const s = grimRun.scene.scenes[0];
      s.player.invulMs = 0;
      s.takeDamage(s.player.hp,'rock');
    });
    await h.advance(page,'frames',180);
  }
  async function buy(name, cost) {
    await tap(page,'campaign-back');
    await tap(page,'reliquary-btn');
    const prior = await balance(page);
    await page.getByRole('button',{name:'Purchase '+name+' level 1 for '+cost+' Souls',exact:true}).tap();
    assert.equal(await balance(page),prior-cost);
    await tap(page,'reliquary-back-btn');
    await tap(page,'campaign-btn');
  }
  try {
    await h.boot(page);
    assert.equal(await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas'),process.env.GRIM_RENDERER||'canvas');
    await tap(page,'home-enter-btn'); await tap(page,'campaign-btn');
    let expected = 0;
    for (const pass of ['First Normal','Normal replay','First Hard','Hard replay']) {
      const hard = pass.includes('Hard'), bonus = pass === 'First Normal' ? 3 : 1;
      for (const chapter of Object.keys(buttons)) {
        assert.equal(await balance(page), expected);
        await enterChapter(page,chapter,hard);
        await reachChapterBoss(page,h);
        const run = await page.evaluate(() => {
          const s = grimRun.scene.scenes[0];
          return {id:s.campaign.id,pickups:s.soulCount,teleport:s.teleportUsed,admin:GRIM_META.testSave};
        });
        assert.equal(run.admin,false); assert.equal(run.teleport,false);
        assert.equal(await balance(page),expected + run.pickups);
        const paid = pass === 'First Hard', free = pass === 'Hard replay';
        if (paid || free) {
          await die();
          if (paid) {
            await sceneIs(page,'revive');
            await tap(page,'revive-yes-btn');
          }
          await h.finishRevival(page);
          assert.equal(await balance(page),expected + run.pickups - (paid ? 3 : 0));
          assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.id),run.id);
        }
        await h.fights[chapter](page);
        await h.advance(page,'frames',160);
        if (chapter === 'finalRealm' && pass === 'First Hard') {
          // Closing during the ending must retain this run's paid revival and award.
          const ending=await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).finalRealm);
          assert.equal(ending.endingPending,'hard');
          assert.equal(ending.lastClearSouls.attempt,run.id);
          await h.boot(page); await tap(page,'home-enter-btn'); await tap(page,'campaign-btn');
          await tap(page,'forest-story-skip');
        } else if (await page.locator('#forest-story-skip').isVisible()) await tap(page,'forest-story-skip');
        await page.locator('#campaign-souls').waitFor();
        expected += run.pickups + bonus - (paid ? 3 : 0);
        const record = await page.evaluate(chapter=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS))[chapter],chapter);
        assert.equal(record.bonusTotal,{'First Normal':3,'Normal replay':4,'First Hard':5,'Hard replay':6}[pass]);
        assert.equal(hard ? record.hardAttempt : record.attempt,run.id);
        assert.equal(await balance(page),expected);
        const net = run.pickups + bonus - (paid ? 3 : 0);
        assert.deepEqual(await h.soulResult(page),{
          'Trail pickups':'+'+run.pickups,
          [hard?'Hard clear bonus':bonus===3?'First clear bonus':'Replay clear bonus']:'+'+bonus,
          ...(paid?{'Paid revival':'−3'}:{}), ...(free?{'Death Denied':'Free'}:{}),
          'Souls this run':net>0?'+'+net:net<0?'−'+(-net):'0', Wallet:String(expected)
        });
        console.log(pass,chapter,JSON.stringify({pickups:run.pickups,bonus,paid:paid?3:0,free,wallet:expected}));
        if (chapter !== 'finalRealm') await page.getByRole('button',{name:'CHAPTERS',exact:true}).tap();
        if (pass === 'First Normal' && chapter === 'forest') {await buy('BONEHEART',5);expected -= 5;}
      }
      if (pass === 'First Hard') {await buy('DEATH DENIED',15);expected -= 15;}
      await h.boot(page);
      assert.equal(await balance(page),expected);
      await tap(page,'home-enter-btn'); await tap(page,'campaign-btn');
    }
    // Both early Forest pickups have a five-claim lifetime allowance. The sixth
    // attempt also exercises a free and paid revival together on one receipt.
    for (const count of [5,6]) {
      const spent = count === 6 ? 3 : 0, pickups = count === 5 ? 2 : 0;
      await enterChapter(page,'forest',false); await reachChapterBoss(page,h);
      if (spent) {
        await die(); await h.finishRevival(page);
        await die(); await tap(page,'revive-yes-btn'); await h.finishRevival(page);
      }
      await h.fights.forest(page); await h.advance(page,'frames',160);
      await tap(page,'forest-story-skip');
      expected += pickups + 1 - spent;
      const m = await h.wallet(page), receipt = await h.soulResult(page);
      assert.equal(m.openingSouls,5); assert.equal(m.brambleSouls,5);
      assert.equal(m.souls,expected); assert.equal(receipt['Trail pickups'],'+'+pickups);
      assert.equal(receipt['Souls this run'],spent?'−2':'+3');
      if (spent) {assert.equal(receipt['Death Denied'],'Free');assert.equal(receipt['Paid revival'],'−3');}
      console.log('Forest visit '+count,JSON.stringify(receipt));
      await page.getByRole('button',{name:'CHAPTERS',exact:true}).tap();
    }
    assert.deepEqual(errors,[]);
  } finally { await ctx.close(); }
};
