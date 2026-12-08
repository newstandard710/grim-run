'use strict';
const assert = require('node:assert/strict');
const {observe, score, levels, clearMeter, checkOffset} = require('./audio-observer.js');

const tap = (page, id) => page.locator('#' + id).tap();
const move = (page, meters) => page.evaluate(m => grimRun.scene.scenes[0].moveToDistance(m), meters);

async function finishTransition(page) {
  const state = await page.evaluate(() => {
    const scene = grimRun.scene.scenes[0];
    for (let frame=0; frame<40 && ['countdown','rewinding'].includes(scene.state); frame++)
      scene.update(0, 100);
    return scene.state;
  });
  assert.equal(state, 'playing');
}

async function road(page, name, track, music) {
  await score(page, track, music);
  const label = page.locator('#distance-unit');
  assert.equal((await label.innerText()).trim(), 'm · ' + name);
  assert(await label.evaluate(el => {
    const r = el.getBoundingClientRect(), pause = document.querySelector('#pause-btn').getBoundingClientRect();
    return r.width > 0 && r.left >= 0 && r.right <= innerWidth && (r.right <= pause.left || r.top >= pause.bottom);
  }), 'The biome name fits beside the distance and clears Pause');
}

async function travel(browser, h, music) {
  const ctx = await browser.newContext({hasTouch:true, ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
    viewport:music ? {width:344,height:882} : {width:832,height:768}});
  try {
    await ctx.addInitScript(music => localStorage.setItem('grimRun.musicMuted', music ? '0' : '1'), music);
    const page = await ctx.newPage(), errors = [], recordings = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', req => {
      const path = new URL(req.url()).pathname;
      if (/\/audio\/[^/]+\.ogg$/.test(path)) recordings.push(path.split('/').pop());
    });
    await h.boot(page);
    await tap(page, 'home-enter-btn');
    await observe(page);
    await tap(page, 'start-btn');
    await road(page, 'Forest', 'walk', music);
    assert.equal(recordings.includes('tundra-crossing.ogg'), false, 'Distant biomes stay unloaded');
    if (music) {
      await page.waitForTimeout(350); await clearMeter(page);
      const gain = await page.evaluate(async () => {
        const scene=grimRun.scene.scenes[0], mix=GRIM_SOUND_MIX, ctx=GRIM_ACTION_AUDIO.context;
        const slider=mix.music.output(ctx).gain.value, road=mix.score.roadBus.gain;
        scene.obstacles=[GRIM_CORE.obstacle('fire',scene.player.x+270,scene.player.y)];
        scene.update(0,1000/60);
        await new Promise(resolve=>setTimeout(resolve,50));
        return {road:road.value, before:slider, after:mix.music.output(ctx).gain.value};
      });
      assert.equal(await page.locator('#trail-warning').innerText(),'Flames ahead');
      assert(gain.road<.26, 'The fire warning lowers the road gain: '+gain.road);
      assert.equal(gain.before,gain.after,'Ducking preserves the player’s music setting');
      await levels(page,true,true);
      await page.waitForFunction(()=>GRIM_SOUND_MIX.score.roadBus.gain.value>.98);
    }

    // Record enough real travel to rewind from Foothills into the Forest.
    assert(await move(page, 780));
    await page.evaluate(() => {
      const s = grimRun.scene.scenes[0];
      s.powerManager.levels.deathsReversal = 1;
      s.resetRewindHistory(); s.captureRewind();
    });
    await h.advance(page, 'meters', 924);
    await road(page, 'Foothills', 'climb', music);
    await tap(page, 'rewind-btn');
    await score(page, null, false);
    const target = await page.evaluate(() => {
      const f = grimRun.scene.scenes[0].rewindPlayback.target;
      return {elapsed:f.elapsed, meters:f.distance};
    });
    assert(target.meters < 900);
    await finishTransition(page);
    await road(page, 'Forest', 'walk', music);
    if (music) await checkOffset(page, 'walk', target.elapsed);
    await h.advance(page, 'meters', 902);
    await road(page, 'Foothills', 'climb', music);

    for (const [edge, name, track] of [[2300,'Tundra','crossing'], [6000,'Crystals','gallery'],
      [7000,'Ashlands','march'], [8000,'Lava','causeway'], [9819,'The Last Gate','lastGate']]) {
      assert(await move(page, edge - 2));
      await h.advance(page, 'meters', edge + 2);
      await road(page, name, track, music);
      if (edge === 2300) {
        assert(await move(page, 5000));
        await road(page, 'Caves', 'descent', music);
        await h.advance(page, 'frames', 50);
        const position = await page.evaluate(() => GRIM_SOUND_MIX.score.position);
        await tap(page, 'pause-btn');
        await score(page, null, false);
        if (music) {
          await page.waitForTimeout(100); await clearMeter(page); await levels(page, false, false);
        }
        await page.setViewportSize({width:740,height:360});
        await tap(page, 'resume-btn'); await finishTransition(page);
        await road(page, 'Caves', 'descent', music);
        if (music) await checkOffset(page, 'descent', position);
      }
    }
    assert(await move(page, 9997));
    await h.advance(page, 'frames', 12);
    assert.equal(await page.locator('#end-title').innerText(), 'THE GATE IS REACHED');
    await score(page, 'victory', music);
    if (music) {
      assert.equal(await page.evaluate(() => GRIM_SOUND_MIX.score.voice.source.loop), false);
      assert.equal(new Set(recordings).size, recordings.length, 'Recordings decode from one fetch apiece');
      assert(recordings.includes('last-gate.ogg'));
    } else assert.deepEqual(recordings, [], 'A muted run fetches no music');
    await tap(page, 'menu-btn'); await score(page, 'title', music);
    assert.deepEqual(errors, []);
    console.log('Eight Endless roads, cross-boundary Rewind, pause, rotation and gate receipt passed with music',music);
  } finally { await ctx.close(); }
}

// A delayed or failed download keeps the outgoing road audible. Pause still
// invalidates a pending handoff, even when its buffer finishes decoding.
async function delayedCrossing(browser, h) {
  const ctx = await browser.newContext({viewport:{width:740,height:360},hasTouch:true});
  try {
    const page = await ctx.newPage();
    let intercepted;
    const pending = new Promise(resolve => { intercepted = resolve; });
    await page.route('**/foothills-climb.ogg', route => intercepted(route), {times:1});
    await h.boot(page); await tap(page, 'home-enter-btn'); await tap(page, 'start-btn');
    await score(page, 'walk', true);
    await observe(page);
    await move(page, 850);
    const request = await pending;
    await h.advance(page, 'meters', 901);
    assert.equal(await page.evaluate(() => GRIM_SOUND_MIX.score.voice.section), 'walk');
    await tap(page, 'pause-btn'); await score(page, null, false);
    await request.continue();
    await page.evaluate(() => GRIM_SOUND_MIX.score.prepare('climb').then(() => true));
    assert.deepEqual(await page.evaluate(() => transitionTrace.tracks), []);
    await tap(page, 'resume-btn'); await finishTransition(page);
    await road(page, 'Foothills', 'climb', true);
    await page.waitForTimeout(350); await clearMeter(page); await levels(page, false, true);

    let attempts=0;
    await page.route('**/tundra-crossing.ogg', route => {
      attempts++;
      return attempts===1 ? route.fulfill({status:503,body:''}) : route.continue();
    });
    await move(page, 2340);
    assert.equal(await page.evaluate(async () => Boolean(await GRIM_SOUND_MIX.score.prepare('crossing'))),false);
    assert.equal(await page.evaluate(() => GRIM_SOUND_MIX.score.voice.section),'climb');
    await road(page, 'Tundra', 'crossing', true);
    assert.equal(attempts,2);
  } finally { await ctx.close(); }
}

module.exports = async (browser, h) => {
  for (const music of [true,false]) await travel(browser, h, music);
  await delayedCrossing(browser, h);
};
