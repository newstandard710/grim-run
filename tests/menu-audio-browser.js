'use strict';
const assert = require('node:assert/strict');
const {observe, score, levels, clearMeter, cueCount} = require('./audio-observer.js');

const cover = {width:344, height:882}, unfolded = {width:832, height:768};
const tap = (page, id) => page.locator('#' + id).tap();
const state = page => page.evaluate(() => grimRun.scene.scenes[0].state);
const contextOptions = {hasTouch:true, ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)};

async function resultToMenu(page, h, wallet) {
  await h.advance(page, 'frames', 1700);
  await page.locator('#revive-no-btn').tap();
  assert.equal(await state(page), 'dead');
  await score(page, null, false);
  assert.equal((await h.wallet(page)).souls, wallet);
  await tap(page, 'menu-btn');
}

async function journey(browser, h, effects, music) {
  const context = await browser.newContext({...contextOptions, viewport:music ? cover : unfolded});
  const errors = [];
  context.on('weberror', event => errors.push(event.error().message));
  try {
    await context.addInitScript(({effects, music}) => {
      if (!/^https?:$/.test(location.protocol) || window !== window.top) return;
      localStorage.setItem('grimRun.actionSoundsMuted', effects ? '0' : '1');
      localStorage.setItem('grimRun.musicMuted', music ? '0' : '1');
      localStorage.setItem('grimRun.actionSoundsVolume', '64');
      localStorage.setItem('grimRun.musicVolume', '39');
    }, {effects, music});
    const page = await context.newPage();
    let downloads = 0;
    page.on('request', req => { if (new URL(req.url()).pathname.endsWith('/at-the-threshold.ogg')) downloads++; });
    await h.boot(page);
    assert.equal(await page.evaluate(() => Boolean(GRIM_ACTION_AUDIO.context)), false);
    assert.equal(downloads, 0);
    await page.evaluate(() => GRIM_META.save(GRIM_META.normalize({souls:8})));
    if (music && effects) {
      await page.keyboard.press('Tab');
      await score(page, 'title', true);
      assert.equal(await state(page), 'home');
      await page.locator('#home-enter-btn').press('Enter');
    } else await tap(page, 'home-enter-btn');
    await score(page, 'title', music);
    assert.equal(await state(page), 'menu');
    assert.equal(Boolean(await page.evaluate(() => GRIM_ACTION_AUDIO.context?.state)), effects || music);
    await observe(page);
    await levels(page, false, music);
    await page.evaluate(() => { window.firstTitleVoice = GRIM_SOUND_MIX.score.voice; });

    await tap(page, 'reliquary-btn');
    await clearMeter(page);
    await page.getByRole('button', {name:'Purchase BONEHEART level 1 for 5 Souls', exact:true}).tap();
    await levels(page, effects, music);
    assert.equal((await h.wallet(page)).souls, 3);
    assert.equal(await cueCount(page, 'shop-purchase'), Number(effects));
    await tap(page, 'reliquary-reset-btn'); await tap(page, 'reset-confirm-btn');
    assert.equal((await h.wallet(page)).souls, 7);
    await tap(page, 'reliquary-back-btn'); await tap(page, 'bosses-btn');
    await page.locator('#boss-grid [data-chapter="forest"]').tap();
    await tap(page, 'boss-back'); await tap(page, 'boss-back');
    await tap(page, 'campaign-btn'); await page.locator('#campaign-primary').waitFor();
    await score(page, 'title', music);
    assert(await page.evaluate(() => GRIM_SOUND_MIX.score.voice === firstTitleVoice), 'Browsing uses the same source');
    await page.setViewportSize(music ? unfolded : cover);
    await tap(page, 'campaign-primary');
    await page.locator('#forest-story-skip').waitFor();
    await score(page, 'title', music);
    assert(await page.evaluate(() => GRIM_SOUND_MIX.score.voice === firstTitleVoice), 'Opening film continues the phrase');
    await tap(page, 'forest-story-skip'); await score(page, 'walk', music);
    await clearMeter(page); await levels(page, false, music);
    await resultToMenu(page, h, 7); await score(page, 'title', music);
    const bookmark = await page.evaluate(() => GRIM_SOUND_MIX.score.voice?.offset || 0);
    if (music) assert(bookmark > 0, 'Menu returns to its previous bar after a Campaign result');

    await tap(page, 'start-btn');
    assert.equal(await state(page), 'playing');
    await score(page, 'walk', music);
    await page.waitForTimeout(320);
    await clearMeter(page);
    await tap(page, 'attack-btn');
    await levels(page, effects, music);
    await resultToMenu(page, h, 7); await score(page, 'title', music);
    assert.equal(downloads, Number(music), 'Every visit shares one decoded title recording');
    assert.deepEqual(errors, []);
    console.log('Title, purchase, refund, Forest opening, Campaign and Endless results passed',{effects,music});
  } finally { await context.close(); }
}

async function deferredTitle(browser, h) {
  const context = await browser.newContext({...contextOptions, viewport:cover});
  try {
    const page = await context.newPage();
    let intercept;
    const held = new Promise(resolve => { intercept = resolve; });
    await page.route('**/at-the-threshold.ogg', route => intercept(route), {times:1});
    await h.boot(page); await tap(page, 'home-enter-btn');
    const request = await held;
    await observe(page);
    await tap(page, 'start-btn'); await score(page, 'walk', true);
    await request.continue();
    await page.evaluate(() => GRIM_SOUND_MIX.score.prepare('title').then(() => true));
    assert.deepEqual(await page.evaluate(() => transitionTrace.tracks.map(t => t.section)), ['walk']);
    await tap(page, 'pause-btn'); await tap(page, 'quit-btn'); await tap(page, 'abandon-confirm-btn');
    await score(page, 'title', true);
    await levels(page, false, true);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await score(page, 'title', false);
    const bookmark = await page.evaluate(() => GRIM_SOUND_MIX.score.titlePosition);
    await page.waitForTimeout(120); await clearMeter(page); await levels(page, false, false);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await score(page, 'title', true);
    assert.equal(await page.evaluate(() => GRIM_SOUND_MIX.score.voice.offset), bookmark);
    console.log('A delayed title download stayed out of Endless. Returning to a focused menu restored the same beat.');
  } finally { await context.close(); }
}

async function queuedEntry(browser, h) {
  const context = await browser.newContext({...contextOptions, viewport:unfolded});
  try {
    const page = await context.newPage();
    let releaseEngine;
    const gate = new Promise(resolve => { releaseEngine = resolve; });
    await page.route('**/phaser.min.js', async route => { await gate; await route.continue(); });
    let downloads = 0;
    await page.route('**/at-the-threshold.ogg', route => ++downloads === 1 ? route.abort() : route.continue());
    await page.goto(h.url.href, {waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => Boolean(window.GRIM_SOUND_MIX?.score && window.GRIM_ACTION_AUDIO));
    await tap(page, 'home-enter-btn');
    await score(page, 'title', true);
    assert.equal(downloads, 2, 'The title recovered from a failed download before the engine started');
    assert.equal(await page.evaluate(() => Boolean(window.grimRun)), false);
    await page.evaluate(() => { window.loadingVoice = GRIM_SOUND_MIX.score.voice; });
    releaseEngine();
    await page.waitForFunction(() => window.grimRun?.scene.scenes[0]?.state === 'menu');
    assert(await page.evaluate(() => GRIM_SOUND_MIX.score.voice === loadingVoice));
    console.log('An early tap survived a slow engine and failed first recording. The menu continued the playing loop.');
  } finally { await context.close(); }
}

async function silentStart(browser, h) {
  const context = await browser.newContext({...contextOptions, viewport:cover});
  try {
    const page = await context.newPage(); await h.boot(page);
    await page.evaluate(() => {
      localStorage.setItem('grimRun.actionSoundsMuted', '1');
      localStorage.setItem('grimRun.musicMuted', '0');
      localStorage.setItem('grimRun.musicVolume', '0');
    });
    await h.boot(page); await tap(page, 'home-enter-btn'); await tap(page, 'menu-sound');
    assert.equal(await page.evaluate(() => Boolean(GRIM_ACTION_AUDIO.context)), false);
    await page.locator('#music-volume').press('ArrowRight'); await score(page, 'title', true);
    assert.equal(await page.locator('#music-volume').inputValue(), '1');
    await page.locator('#music-volume').fill('40');
    await tap(page, 'test-mix');
    await page.waitForFunction(() => GRIM_SOUND_MIX.previewing && !GRIM_SOUND_MIX.score.voice);
    await page.waitForFunction(() => !GRIM_SOUND_MIX.previewing && GRIM_SOUND_MIX.score.voice?.section === 'title');
    assert(await page.evaluate(() => GRIM_SOUND_MIX.score.voice.offset > 0));
    await tap(page, 'sound-done');
    await score(page, 'title', true);
    await h.boot(page);
    assert.equal(await page.evaluate(() => Boolean(GRIM_ACTION_AUDIO.context)), false);
    await tap(page, 'home-enter-btn'); await score(page, 'title', true);
    await observe(page); await levels(page, false, true);
    assert.deepEqual(await page.evaluate(() => [GRIM_SOUND_MIX.effects.output(GRIM_ACTION_AUDIO.context).gain.value,
      Number(GRIM_SOUND_MIX.music.output(GRIM_ACTION_AUDIO.context).gain.value.toFixed(3))]), [0,.192]);
    console.log('Zero-volume startup stayed silent. The first volume change unlocked music alone and survived reload.');
  } finally { await context.close(); }
}

module.exports = async function(browser, h) {
  for (const [effects,music] of [[true,true],[false,true],[true,false],[false,false]])
    await journey(browser,h,effects,music);
  await silentStart(browser,h);
  await deferredTitle(browser,h);
  await queuedEntry(browser,h);
};
