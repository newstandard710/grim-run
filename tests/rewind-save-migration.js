'use strict';
const assert = require('node:assert/strict');

module.exports = async function rewindSaveMigration(browser, h) {
  const ctx = await browser.newContext({viewport:{width:844,height:390}, hasTouch:true});
  const key = 'grim-run-forest-attempt-v1';
  const otherKeys = ['grim-run-forest-hard-attempt-v1', 'grim-run-caves-attempt-v1',
    'test:' + key, 'forest-study:first:' + key];
  const errors = [];
  ctx.on('page', page => page.on('pageerror', error => errors.push(error.message)));

  async function stored(page) {
    return page.evaluate(key => {
      const attempt = JSON.parse(localStorage.getItem(key)), prefix = key + '-rewind-';
      const frames = Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith(prefix))
        .map(k => [k.slice(prefix.length), localStorage.getItem(k)]));
      return {attempt, frames};
    }, key);
  }
  function exactHistory({attempt, frames}) {
    const ids = new Set(attempt.history);
    if (attempt.playback) {
      for (const id of attempt.playback.frames) ids.add(id);
      ids.add(attempt.playback.target);
    }
    assert.deepEqual(new Set(Object.keys(frames).map(Number)), ids);
  }

  try {
    let page = await ctx.newPage();
    await h.boot(page);
    await page.evaluate(() => {
      GRIM_META.save(GRIM_META.normalize({souls:18,levels:{boneheart:2},equipped:[]}));
      localStorage.setItem('grim-run-forest-opening-seen-v1','1');
    });
    await h.start(page);
    await page.evaluate(() => { grimRun.scene.scenes[0].powerManager.levels.deathsReversal = 4; });
    await h.runForest(page);
    const vendor = await stored(page);
    assert.equal(vendor.attempt.mode, 'vendorIntro');
    assert(vendor.attempt.nextHistory > 256, 'Ran past the entire old save ring');
    assert.equal(vendor.attempt.history.length, 0);
    exactHistory(vendor);

    await page.locator('#vendor-intro-skip').tap();
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
    await h.runForest(page);
    const fight = await stored(page);
    assert(fight.attempt.world.guardian && fight.attempt.history.length >= 80);
    exactHistory(fight);

    await page.evaluate(() => {
      const s = grimRun.scene.scenes[0];
      s.player.hp = 1; s.player.invulMs = 0; s.takeDamage(1,'rock');
    });
    await h.advance(page,'frames',180);
    const unpaid = await h.saved(page), balance = (await h.wallet(page)).souls;
    assert.equal(unpaid.mode, 'revive');
    await page.locator('#revive-yes-btn').tap();
    await page.evaluate(() => { grimRun.scene.scenes[0].player.invulMs = 60000; });
    await h.advance(page,'frames',900);
    assert(await page.evaluate(() => {
      const s = grimRun.scene.scenes[0];
      return s.rewindClockMs - s.rewindFrames[0].at >= s.rewindLengthMs();
    }), 'Rewind is charged after the revival countdown');
    await page.locator('#rewind-btn').tap();
    await h.advance(page,'frames',8);
    const original = await stored(page), bank = await h.wallet(page);
    assert.equal(original.attempt.mode, 'rewinding');
    assert(original.attempt.run.reviveUsed);
    assert.equal(bank.souls, balance - 3);
    exactHistory(original);

    await page.close();
    page = await ctx.newPage(); await h.boot(page);
    const sentinel = await page.evaluate(({key, unpaid, otherKeys}) => {
      const prefix = key + '-rewind-', wallet = JSON.parse(localStorage.getItem(GRIM_META.KEY));
      wallet.forestRecovery = localStorage.getItem(key);
      localStorage.setItem(GRIM_META.KEY, JSON.stringify(wallet));
      localStorage.setItem(key, JSON.stringify(unpaid));
      const keep = JSON.parse(wallet.forestRecovery).history;
      const sample = localStorage.getItem(prefix + keep[0]);
      for (let i = 0; i < 256; i++) {
        if (localStorage.getItem(prefix + i) === null) localStorage.setItem(prefix + i, sample);
      }
      for (const k of otherKeys) {
        localStorage.setItem(k, JSON.stringify(unpaid));
        localStorage.setItem(k + '-rewind-255', sample);
      }
      const progress = {forest:{cleared:true,attempt:'earlier-win'},foothillsUnlocked:true};
      localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify(progress));
      // Simulate a full origin. The committed debit can be folded into its
      // slot only after the expired history from the old release is removed.
      const expired = Array.from({length:256}, (_,i) => i).find(i => !keep.includes(i));
      const set = Storage.prototype.setItem;
      window.foldsBlocked = 0;
      Storage.prototype.setItem = function(k, v) {
        if (k === key && localStorage.getItem(prefix + expired) !== null) {
          window.foldsBlocked++;
          throw new DOMException('Storage is full','QuotaExceededError');
        }
        return set.call(this,k,v);
      };
      return {sample, progress};
    }, {key,unpaid,otherKeys});

    await h.openChapters(page);
    await page.getByRole('button',{name:'RESUME FOREST'}).waitFor();
    assert.equal(await page.evaluate(() => window.foldsBlocked), 0, 'Listing saves is read-only');
    assert.deepEqual(await h.saved(page), unpaid);
    assert.equal(Object.keys((await stored(page)).frames).length, 256);
    await page.getByRole('button',{name:'RESUME FOREST'}).tap();
    await page.waitForFunction(() => grimRun.scene.scenes[0].state === 'paused');
    assert.equal(await page.evaluate(() => window.foldsBlocked), 1);
    const migrated = await stored(page);
    assert.deepEqual(migrated.frames, original.frames);
    assert.deepEqual(migrated.attempt.playback, original.attempt.playback);
    assert.deepEqual(h.comparable(migrated.attempt), h.comparable(original.attempt));
    assert.equal(migrated.attempt.id, original.attempt.id);
    assert.deepEqual(await h.wallet(page), bank);

    // Repeated rotations used to wrap the ring and overwrite frames still
    // needed by the last durable save if the subsequent manifest write failed.
    await page.evaluate(key => {
      const s = grimRun.scene.scenes[0], set = Storage.prototype.setItem;
      Storage.prototype.setItem = function(k,v) {
        if (k === key) throw new DOMException('Interrupted save','QuotaExceededError');
        return set.call(this,k,v);
      };
      for (const width of [390,680,768,540]) {
        s.handleResize({width,height:720});
        if (s.campaign.save()) throw Error('Expected the interrupted save to fail');
      }
    }, key);
    assert.deepEqual(await stored(page), migrated, 'All durable frame bytes survive failed saves');
    page = await h.reopen(ctx,page);
    assert.deepEqual((await stored(page)).frames, original.frames);
    await h.resume(page);
    await h.advance(page,'frames',195);
    const finished = await stored(page);
    assert.equal(finished.attempt.mode,'playing');
    assert(finished.attempt.run.reviveUsed && finished.attempt.run.rewindCooldownMs > 0);
    exactHistory(finished);
    assert.deepEqual(await h.wallet(page),bank);
    const isolated = await page.evaluate(keys => ({
      slots:keys.map(k => [JSON.parse(localStorage.getItem(k)),localStorage.getItem(k + '-rewind-255')]),
      progress:JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS))
    }),otherKeys);
    for (const [attempt, frame] of isolated.slots) {
      assert.deepEqual(attempt,unpaid);
      assert.equal(frame,sentinel.sample);
    }
    assert.deepEqual(isolated.progress,sentinel.progress);
    assert.deepEqual(errors,[]);
    console.log('First vendor, Guardian, paid revive, legacy Rewind migration, four interrupted rotations and isolated saves passed.');
  } finally { await ctx.close(); }
};
