'use strict';
const assert = require('node:assert/strict');

async function signal(page) {
  // Measure real decoded and synthesized samples downstream of both user gains.
  return page.evaluate(async () => {
    const ctx = GRIM_ACTION_AUDIO.context;
    const channels = [GRIM_SOUND_MIX.effects, GRIM_SOUND_MIX.music].map(channel => {
      const bus = channel.output(ctx), analyser = ctx.createAnalyser();
      bus.connect(analyser);
      return {bus, analyser, samples:new Float32Array(analyser.fftSize), peak:0};
    });
    try {
      // Discard the analyser window containing audio from before this measurement.
      await new Promise(resolve => setTimeout(resolve, 1000 * (ctx.baseLatency + channels[0].analyser.fftSize / ctx.sampleRate) + 30));
      for (let frame = 0; frame < 80; frame++) {
        await new Promise(resolve => setTimeout(resolve, 15));
        for (const c of channels) {
          c.analyser.getFloatTimeDomainData(c.samples);
          for (const sample of c.samples) c.peak = Math.max(c.peak, Math.abs(sample));
        }
      }
      return channels.map(c => ({audible:c.peak > .0002, gain:c.bus.gain.value}));
    } finally {
      for (const c of channels) { c.bus.disconnect(c.analyser); c.analyser.disconnect(); }
    }
  });
}

module.exports = async function(browser, h) {
  const ctx = await browser.newContext({viewport:{width:844,height:390}, hasTouch:true});
  let page = await ctx.newPage();
  const errors = [];
  ctx.on('weberror', event => errors.push(event.error().message));
  const tap = id => page.locator('#' + id).tap();
  const state = () => page.evaluate(() => grimRun.scene.scenes[0].state);
  try {
    await h.boot(page);
    await page.evaluate(() => {
      localStorage.setItem('grimRun.actionSoundsMuted','1');
      localStorage.removeItem('grimRun.musicMuted');
      localStorage.setItem('grimRun.musicVolume','31');
    });
    await h.boot(page);
    await tap('home-enter-btn'); await tap('menu-sound');
    assert(await page.locator('#mute-actions').isChecked());
    assert(await page.locator('#mute-music').isChecked());
    assert(await page.locator('#test-mix').isDisabled());
    assert.equal(await page.locator('#actions-volume').inputValue(),'100');
    assert.equal(await page.locator('#music-volume').inputValue(),'31');
    for (const viewport of [{width:344,height:882},{width:768,height:832},{width:680,height:320}]) {
      await page.setViewportSize(viewport);
      for (const id of ['actions-volume','music-volume','mute-actions','mute-music','sound-done']) {
        assert(await page.locator('#' + id).evaluate(node => {
          const r = node.getBoundingClientRect();
          return node.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }), id + ' accepts input at ' + viewport.width + '×' + viewport.height);
      }
    }
    await page.locator('#mute-actions').press('Space');
    await page.locator('#actions-volume').fill('40');
    await page.locator('#actions-volume').press('ArrowRight');
    assert.equal(await page.locator('#actions-percent').innerText(),'41%');
    await tap('test-mix');
    let levels = await signal(page);
    assert.deepEqual(levels.map(c => c.audible), [true, false]);
    assert(Math.abs(levels[0].gain - .68 * .41) < .001);
    await tap('test-mix');
    await page.locator('#mute-music').uncheck();
    await page.locator('#actions-volume').fill('0');
    // Close while the first music file is still in flight. Finishing the fetch
    // must never allow the old audition to start over the main menu.
    let intercepted;
    const pending = new Promise(resolve => { intercepted = resolve; });
    await page.route('**/forest-walk.ogg', route => intercepted(route), {times:1});
    await tap('test-mix');
    const request = await pending;
    await tap('sound-done'); await request.continue();
    await page.waitForFunction(() => GRIM_SOUND_MIX.score.voice?.section === 'title');
    assert.deepEqual((await signal(page)).map(c => c.audible), [false, true]);
    assert.equal(await page.evaluate(() => GRIM_SOUND_MIX.previewing),false);
    await tap('menu-sound');
    await tap('test-mix');
    levels = await signal(page);
    assert.deepEqual(levels.map(c => c.audible), [false, true]);
    assert(Math.abs(levels[1].gain - .48 * .31) < .001);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('sound-dialog').open);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'menu-sound');
    assert.equal(await state(), 'menu');
    await page.waitForFunction(() => GRIM_SOUND_MIX.score.voice?.section === 'title');
    assert.deepEqual((await signal(page)).map(c => c.audible), [false, true]);
    await tap('menu-sound');
    await page.locator('#actions-volume').fill('64'); await tap('sound-done');
    console.log('Both audio channels, legacy mute migration, sample cancellation and three touch layouts passed.');

    await page.setViewportSize({width:844,height:390});
    await h.boot(page); await h.start(page); await h.expectScore(page,'walk');
    await tap('pause-btn');
    assert.equal(await page.locator('#actions-volume').inputValue(),'64');
    assert.equal(await page.locator('#music-volume').inputValue(),'31');
    await page.locator('#music-volume').press('ArrowDown');
    assert.equal(await page.locator('#music-volume').inputValue(),'30');
    assert.equal(await state(),'paused');
    await h.resume(page); await h.runForest(page);
    await tap('vendor-intro-skip');
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
    await h.runForest(page);
    await h.untilBossPhase(page,'wind',10); await h.expectScore(page,'guardian');
    const touch = await ctx.newCDPSession(page);
    const box = await page.locator('#arena-joystick').boundingBox();
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[h.stickPoint(box,1,-1,1)]});
    await h.advance(page,'frames',3);
    const before = await h.saved(page), bank = await h.wallet(page);
    assert(before.world.player.jumpHeld && !before.world.player.grounded);
    await page.evaluate(() => GRIM_ACTION_AUDIO.context.suspend());
    await page.locator('#pause-screen').waitFor();
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await touch.detach();
    await h.expectScore(page,null);
    assert.deepEqual(h.comparable(await h.saved(page)), h.comparable(before));
    // Regaining audio focus by itself must never move the Reaper.
    await page.evaluate(() => GRIM_ACTION_AUDIO.context.resume());
    await h.advance(page,'frames',3);
    assert.equal(await state(),'paused');
    page = await h.reopen(ctx,page);
    assert.equal((await h.saved(page)).id,before.id);
    assert.deepEqual(h.comparable(await h.saved(page)), h.comparable(before));
    assert.deepEqual(await h.wallet(page), bank);
    await h.resume(page); await h.expectScore(page,'guardian');
    assert.equal(await page.evaluate(() => grimRun.scene.scenes[0].ui.arenaDirection),0);
    await page.keyboard.down('ArrowUp');
    assert.equal(await page.evaluate(() => grimRun.scene.scenes[0].player.vy),before.world.player.vy);
    await page.keyboard.up('ArrowUp');
    await tap('pause-btn'); await tap('campaign-save-menu'); await tap('start-btn');
    await page.waitForFunction(() => grimRun.scene.scenes[0].state === 'playing');
    await page.evaluate(() => GRIM_ACTION_AUDIO.context.suspend());
    await page.locator('#pause-screen').waitFor();
    assert.equal(await page.locator('#actions-volume').inputValue(),'64');
    assert.equal((await h.saved(page)).id,before.id);
    assert.deepEqual(errors,[]);
    console.log('A suspended audio context paused Campaign and Endless. The same airborne boss attempt, wallet and score resumed.');
  } finally { await ctx.close(); }
};
