'use strict';

const assert = require('node:assert/strict');

// Run the same route on a candidate or a prior release. Each measured frame
// advances gameplay once and sends the whole scene through the Phaser renderer.
async function measure(page, passage, frames = 120) {
  const row = await page.evaluate(async frames => {
    const game = grimRun, scene = game.scene.scenes[0];
    clearInterval(scene.loopWatchdogId);
    game.loop.sleep();
    const work = [], intervals = [];
    let previous;
    for (let i = 0; i < frames; i++) {
      await new Promise(requestAnimationFrame);
      const start = performance.now();
      scene.update(0, 1000 / 60);
      game.step(start, 1000 / 60);
      const end = performance.now();
      work.push(end - start);
      if (previous !== undefined) intervals.push(end - previous);
      previous = end;
    }
    function summary(values) {
      values.sort((a, b) => a - b);
      const q = p => +values[Math.ceil(p * values.length) - 1].toFixed(1);
      return {median: q(.5), p95: q(.95), p99: q(.99), over50: values.filter(ms => ms > 50).length};
    }
    const p = scene.player;
    return {version: GRIM_CONFIG.version, renderer: game.renderer.type === Phaser.CANVAS ? 'Canvas' : 'WebGL',
      frames, work: summary(work), intervals: summary(intervals),
      state: [scene.state, Math.round(scene.distance), p.x, p.y, p.hp, scene.rng.state, scene.points,
        scene.enemies.length, scene.fireballs.length, scene.campaign.guardian?.phase]};
  }, frames);
  console.log(passage, JSON.stringify(row));
  assert.ok(row.state[0] === 'playing' || (passage.startsWith('Endless') && row.state[0] === 'respawning'), passage + ' ended in ' + row.state[0]);
  return row;
}

async function travelEndless(page, meters) {
  const end = await page.evaluate(meters => {
    const s = grimRun.scene.scenes[0], draw = s.drawScene;
    s.drawScene = () => {};
    try {
      for (let i = 0; i < 50000 && s.distance < meters; i++) {
        if (s.state === 'vendorIntro') s.finishVendorIntro();
        if (s.state === 'upgrade') s.leaveVendor();
        if (s.state === 'chest') s.finishChest();
        if (!['playing','respawning','portal','countdown'].includes(s.state)) break;
        s.update(0, 1000 / 60);
      }
    } finally { s.drawScene = draw; }
    s.drawScene();
    return {distance:s.distance, mode:s.state, teleported:s.hasTeleported};
  }, meters);
  assert.ok(end.distance >= meters && end.distance < meters + 50, JSON.stringify(end));
  if (meters > 5100) assert.ok(end.teleported);
}

async function checkCanvasMist(page) {
  const result = await page.evaluate(() => {
    if (grimRun.renderer.type !== Phaser.CANVAS) return null;
    const s = grimRun.scene.scenes[0], camera = s.cameras.main;
    const bank = [...s.groundFogViews.values()].find(v => v.visible && Math.abs(v.x - camera.scrollX - s.width / 2) < s.width / 3);
    if (!bank) throw Error('Missing visible mist bank');
    const original = s.groundFogCanvas;
    try {
      s.groundFogCanvas = null;
      const canvas = document.createElement('canvas');
      canvas.width = s.width; canvas.height = s.height;
      const ctx = canvas.getContext('2d', {willReadFrequently:true});
      const sprite = Object.create(bank);
      sprite.fogGaps = []; sprite.fogFadesSnow = false;
      s.renderGroundFogCanvas({currentContext:ctx}, sprite, camera);
      const direct = !s.groundFogCanvas;
      const before = ctx.getImageData(0,0,canvas.width,canvas.height).data;
      const middle = Math.floor(sprite.x - camera.scrollX);
      const gap = {start:middle + camera.scrollX - 15, end:middle + camera.scrollX + 15, leftFade:20, rightFade:20};
      sprite.fogGaps = [gap];
      ctx.clearRect(0,0,canvas.width,canvas.height);
      s.renderGroundFogCanvas({currentContext:ctx}, sprite, camera);
      const after = ctx.getImageData(0,0,canvas.width,canvas.height).data;
      let removed = 0, lip = 0, far = 0;
      for (let x = 0; x < canvas.width; x++) {
        for (let y = 0; y < canvas.height; y++) {
          const i = (y * canvas.width + x) * 4 + 3, dx = Math.abs(x - middle);
          if (dx < 14) { removed += before[i]; lip = Math.max(lip, after[i]); }
          if (dx > 36) far = Math.max(far, Math.abs(before[i] - after[i]));
        }
      }
      return {direct, removed, lip, far, scratchHeight:s.groundFogCanvas.height, screenHeight:s.height};
    } finally { s.groundFogCanvas = original; }
  });
  if (result) {
    assert.ok(result.direct && result.removed > 100 && result.lip <= 1 && result.far <= 1, JSON.stringify(result));
    assert.ok(result.scratchHeight < result.screenHeight, 'A flat bank uses a local compositing surface');
  }
}

// Exercise native frame scheduling and resource lifetimes over uninterrupted runs.
// Practice protection lets one attempt reach both endpoints while encounters stay active.
async function soak(page, h, campaign) {
  await h.boot(page);
  if (campaign) await h.start(page);
  else {
    await page.locator('#home-enter-btn').tap();
    await page.getByRole('button',{name:'ENDLESS',exact:true}).tap();
  }
  await page.evaluate(campaign => {
    const g = grimRun, s = g.scene.scenes[0];
    s.setGodMode(true);
    let lastShot = -1, bossFrames = 0;
    const stats = window.soakResult = {frames:0, km:0, distance:0, bossFrames:0, done:false};
    function pilot() {
      if (s.state === 'vendorIntro') s.finishVendorIntro();
      if (s.state === 'upgrade') s.leaveVendor();
      if (s.state === 'chest') s.finishChest();
      if (s.state !== 'playing') return;
      if (s.distance > lastShot + 25) {
        s.attack();
        if (s.gunUnlocked) s.fireCrossbow();
        lastShot = s.distance;
      }
      if (s.campaign?.guardian) bossFrames++;
    }
    function rendered() {
      stats.frames++;
      stats.distance = Math.floor(s.distance);
      stats.bossFrames = bossFrames;
      if (Math.floor(s.distance / 1000) > stats.km) {
        stats.km = Math.floor(s.distance / 1000);
        console.log('Soak ' + stats.km + ' km');
      }
      if (campaign ? bossFrames >= 600 : s.distance >= 10000) {
        g.events.off('prestep', pilot);
        g.events.off('postrender', rendered);
        s.sys.sceneUpdate = () => {};
        stats.done = true;
      }
    }
    s.sys.sceneUpdate = s.update;
    g.events.on('prestep', pilot);
    g.events.on('postrender', rendered);
    s.wakeGameLoop();
  }, campaign);
  await page.waitForFunction(() => window.soakResult.done, null, {timeout:1200000,polling:1000});
  const result = await page.evaluate(() => window.soakResult);
  assert.ok(result.frames > 4000 && result.distance >= (campaign ? 3500 : 10000));
  await page.locator('#pause-btn').tap();
  await page.locator('#pause-pacing').tap();
  const totals = await page.locator('#pacing-rows').innerText();
  console.log(campaign ? 'Continuous Forest' : 'Continuous Endless', JSON.stringify(result), totals);
}

module.exports = async function framePacing(browser, h, baseline) {
  const ctx = await browser.newContext({viewport:{width:844,height:390},hasTouch:true,ignoreHTTPSErrors:true});
  const errors = [];
  ctx.on('page', p => p.on('pageerror', e => errors.push(e.message)));
  const page = await ctx.newPage();
  try {
    if (process.argv.includes('--soak')) {
      h.url.searchParams.set('pacing','1');
      page.on('console', msg => { if (msg.text().startsWith('Soak ')) console.log(msg.text()); });
      await soak(page, h, true);
      await soak(page, h, false);
      assert.deepEqual(errors, []);
      return;
    }
    h.url.searchParams.delete('pacing');
    await h.boot(page);
    assert.equal(await page.evaluate(() => performance.getEntriesByType('resource').some(r => r.name.includes('/frame-pacing.js'))), false);
    h.url.searchParams.set('pacing','1');
    await h.boot(page);
    await h.start(page);
    if (!baseline) await checkCanvasMist(page);
    await measure(page, 'Forest approach');
    await h.runForest(page);
    if (await page.locator('#vendor-intro-skip').isVisible()) await page.locator('#vendor-intro-skip').tap();
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
    await h.runForest(page);
    await h.untilBossPhase(page,'wind',10);
    await measure(page, 'Forest Guardian');
    const before = await h.saved(page), bank = await h.wallet(page);
    assert.ok(before.world.distance >= 3500 && before.world.guardian);

    // Leave the document through a real pagehide, then reopen the exact fight.
    await page.goto('about:blank');
    await h.boot(page);
    await h.restoreForest(page);
    assert.deepEqual(h.comparable(await h.saved(page)), h.comparable(before));
    assert.deepEqual(await h.wallet(page), bank);
    await h.resume(page);
    await measure(page, 'Forest after return', 90);
    await page.locator('#pause-btn').tap();
    if (!baseline) {
      await page.locator('#pause-pacing').tap();
      const rows = page.locator('#pacing-rows');
      for (const part of ['Forest · Approach','Forest · Boss','First 2 s after return']) {
        assert.ok(await rows.getByRole('rowheader',{name:part,exact:true}).isVisible(), part);
      }
      const frozen = await rows.innerText();
      await page.waitForTimeout(350);
      assert.equal(await rows.innerText(), frozen);
      await page.locator('#pacing-done').tap();
      await page.locator('#pause-pacing').tap();
      assert.equal(await rows.innerText(), frozen, 'Paused frames are excluded');
      await page.locator('#pacing-done').tap();
    }
    await page.locator('#campaign-save-menu').tap();
    await page.getByRole('button',{name:'ENDLESS',exact:true}).tap();
    await page.evaluate(() => grimRun.scene.scenes[0].setGodMode(true));
    await travelEndless(page, 100);
    await measure(page, 'Endless surface');
    await travelEndless(page, 6000);
    await measure(page, 'Endless underworld');
    await travelEndless(page, 9450);
    await measure(page, 'Endless late encounter');
    // A retained background tab returns through pageshow without reloading.
    const held = await page.evaluate(() => {
      const s = grimRun.scene.scenes[0];
      const state = [s.distance,s.player.hp,s.points,s.rng.state];
      window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
      return state;
    });
    await page.locator('#pause-screen').waitFor();
    await page.waitForTimeout(400);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
    assert.deepEqual(await page.evaluate(() => {
      const s = grimRun.scene.scenes[0];return [s.distance,s.player.hp,s.points,s.rng.state];
    }), held);
    await h.resume(page);
    await h.advance(page, 'frames', 200);
    await measure(page, 'Endless after return', 90);
    await travelEndless(page, 10000);
    if (!baseline) {
      await page.locator('#pause-btn').tap();
      await page.locator('#pause-pacing').tap();
      const rows = page.locator('#pacing-rows');
      for (const label of ['Endless · Surface','Endless · Underworld']) {
        assert.ok(await rows.getByRole('rowheader',{name:label,exact:true}).isVisible());
      }
      await page.locator('#pacing-copy').tap();
      await page.waitForFunction(() => document.querySelector('#pacing-status').textContent.length > 0);
      if (await page.locator('#pacing-export').isVisible()) {
        assert.match(await page.locator('#pacing-export').inputValue(), /Endless · Underworld/);
      } else assert.equal(await page.locator('#pacing-status').textContent(), 'Report copied.');
    }
    assert.deepEqual(errors, []);
    console.log('Completed Forest to its Guardian and 10,000 m of Endless, including both returns.');
  } finally { await ctx.close(); }
};
