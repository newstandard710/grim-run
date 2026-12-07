'use strict';
const assert = require('node:assert/strict');

// Check the painted text against the actual HTML controls layered over it.
async function readable(page, source, text) {
  const report = await page.evaluate(({source, text}) => {
    const s = grimRun.scene.scenes[0], fight = s.campaign.encounter;
    const label = source === 'forest' ? s.tips.find(t => t.label.text === text)?.label
      : source === 'road' ? fight.label : fight.art.title;
    if (!label?.visible || label.text !== text || label.alpha < .9) return {missing:text};
    const canvas = s.game.canvas.getBoundingClientRect(), camera = s.cameras.main;
    const controls = [...document.querySelectorAll('#controls button, #pause-btn, #hearts, #hud .top-center, #hud .top-right')];
    function clear(x, y, width, height) {
      const left = canvas.x + (x - camera.scrollX) * canvas.width / s.width;
      const top = canvas.y + (y - camera.scrollY) * canvas.height / s.height;
      const right = left + width * canvas.width / s.width, bottom = top + height * canvas.height / s.height;
      return left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight && !controls.some(el => {
        const b = el.getBoundingClientRect();
        return b.width && b.height && b.left < right && b.right > left && b.top < bottom && b.bottom > top;
      });
    }
    const box = label.getBounds(), target = text.startsWith('SHOOT') ? fight.target() : null;
    return {
      clear:clear(box.x, box.y, box.width, box.height),
      targetClear:!text.startsWith('SHOOT') || !!target && clear(target.x-22, target.y-22, 44, 44),
      muted:!GRIM_SOUND_MIX.effects.enabled && !GRIM_SOUND_MIX.music.enabled,
      rotationText:getComputedStyle(document.getElementById('game'), '::after').content.includes('ROTATE')
    };
  }, {source, text});
  assert.deepEqual(report, {clear:true, targetClear:true, muted:true, rotationText:false}, source+' / '+text);
}

// A choice comes from a visible caption. Advance the real simulation and draw
// the encounter between decisions, without waiting for sound or inspecting its phase.
async function waitCue(page, source, choices, untilGone=false) {
  const text = await page.evaluate(({source, choices, untilGone}) => {
    const s = grimRun.scene.scenes[0], fight = s.campaign.encounter, draw = s.drawScene;
    s.drawScene = () => {};
    try {
      for (let frame = 0; frame < 420 && s.state === 'playing'; frame++) {
        fight.render();
        const label = source === 'road' ? fight.label : fight.art.title;
        const matches = !!label?.visible && choices.includes(label.text);
        if (matches !== untilGone) return label?.text || '';
        s.update(0, 1000/60);
      }
      throw Error('Missing '+choices.join(' / ')+' at '+s.distance+' m');
    } finally {
      s.drawScene = draw;
      s.drawScene();
    }
  }, {source, choices, untilGone});
  if (!untilGone) await readable(page, source, text);
  return text;
}

async function checkForest(page, h) {
  const markers = await page.evaluate(() => {
    const s = grimRun.scene.scenes[0];
    return [...s.forestRoute.encounters.keys()].slice(0,3).map(x => (x-s.startX)/GRIM_CONFIG.pxPerMeter);
  });
  assert(await page.locator('#crossbow-btn').isHidden());
  const controls = {'JUMP ↑':'jump', 'SLIDE ↓':'slide', 'CUT ⚔':'attack'};
  for (const [i, meters] of markers.entries()) {
    await h.advance(page,'meters',meters-28);
    const warning = await page.evaluate(i => {
      const s = grimRun.scene.scenes[0], tip = s.tips.find(t => t.atX === [...s.forestRoute.encounters.keys()][i]);
      return {text:tip.label.text, seconds:(tip.atX-s.player.x)/s.speed, steady:!s.reducedMotion || tip.label.y===tip.baseY};
    }, i);
    assert(warning.seconds>1 && warning.steady);
    await readable(page,'forest',warning.text);
    const action = controls[warning.text];
    assert(action);
    await h.advance(page,'meters',meters-({jump:7,slide:4,attack:8})[action]);
    await h.holdControl(page,action,action==='attack'?1:26);
  }
  await h.advance(page,'meters',markers[2]+14);
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.hp),3);
}

async function checkTundra(page, h, hard) {
  const tap = id => page.locator('#'+id).tap();
  const hp = () => page.evaluate(() => grimRun.scene.scenes[0].player.hp);
  const waves = ['LOW WAVE · JUMP','HIGH SWEEP · HOLD SLIDE'];
  const roadWaves = ['LOW WAVE · HOLD JUMP',waves[1]];
  const wispShots = ['SHOOT THE WISP','SHOOT THE WISP\nOR JUMP AS IT FIRES','SHOOT THE WISP\nOR SLIDE AS IT FIRES'];
  const evade = async source => {
    const text = await waitCue(page,source,source==='road'?roadWaves:waves);
    await h.holdControl(page,text.endsWith('JUMP')?'jump':'slide',()=>waitCue(page,source,[text],true));
    return text;
  };
  await page.getByRole('button',{name:'SKIP',exact:true}).tap();
  await h.advance(page,'meters',42);
  await tap('crossbow-btn'); // An early untargeted shot keeps the bow on cooldown.
  await h.advance(page,'meters',47);
  assert(await page.evaluate(() => {
    const s = grimRun.scene.scenes[0], fight = s.campaign.encounter;
    return s.gunCooldownMs>0 && !!fight.target() && (!fight.label.visible || !fight.label.text.includes('SHOOT'));
  }));
  await waitCue(page,'road',wispShots);
  await tap('crossbow-btn');
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].bullets.at(-1).campaignTarget),'wisp1');
  await h.advance(page,'frames',18);
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.wispMs),null);

  const seen = [];
  for (const marker of (hard ? [246,376] : [170,300])) {
    await h.touchApproach(page,marker-3);
    await waitCue(page,'road',wispShots);
    seen.push(await evade('road'));
    assert.equal(await hp(),3);
  }
  assert.deepEqual(seen,[roadWaves[1],roadWaves[0]]);
  await h.touchApproach(page);
  await tap('vendor-intro-skip');
  await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
  await h.touchApproach(page);

  // Reflect one wisp, then pass up the next shots and follow the high/low
  // warnings to expose the heart. Hard can send two waves before it opens.
  await waitCue(page,'crown',['LOW WAVE FORMING']);
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.target()),null);
  await waitCue(page,'crown',['SHOOT THE WISP']);
  if (page.viewportSize().width===344) {
    const frame = () => page.evaluate(() => {
      const s=grimRun.scene.scenes[0], c=s.campaign;
      return [c.id,c.guardian.ms,c.encounter.target()?.id,c.encounter.art.title.text,s.meta.souls];
    });
    const before = await frame();
    await tap('pause-btn');await tap('campaign-save-menu');
    await h.boot(page);await h.openChapters(page);
    if (hard) await page.locator('#tundra-hard').check();
    await tap('campaign-tundra');await h.resume(page);
    for (const size of [{width:882,height:344},{width:344,height:882}]) {
      await page.setViewportSize(size);
      await page.waitForFunction(width=>grimRun.scene.scenes[0].width===width,size.width);
      await readable(page,'crown','SHOOT THE WISP');
      assert.deepEqual(await frame(),before);
    }
  }
  const initial = await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.hp);
  await tap('crossbow-btn');
  await waitCue(page,'crown',['WISP REFLECTED']);
  await waitCue(page,'crown',['SHOOT THE WISP']);
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.hp),initial-1);
  assert.equal(await evade('crown'),waves[1]);
  if (hard) assert.equal(await evade('crown'),waves[0]);
  await waitCue(page,'crown',['SHOOT THE HEART']);
  await tap('crossbow-btn');
  await h.advance(page,'frames',24);
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.hp),initial-3);
  assert.equal(await hp(),3);
}

module.exports = async function(browser,h,layouts=[[344,882],[882,344],[768,832],[832,768],[680,320]]) {
  for (const [width,height] of layouts) {
    for (const hard of [false,true]) {
      const ctx = await browser.newContext({viewport:{width,height},hasTouch:true,
        reducedMotion:hard?'reduce':'no-preference',ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
      const errors = [];
      ctx.on('weberror',e=>errors.push(e.error().message));
      try {
        const page = await ctx.newPage(), tap = id => page.locator('#'+id).tap();
        await h.boot(page);
        const renderer = await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas');
        assert.equal(renderer,process.env.GRIM_RENDERER||'canvas');
        await tap('home-enter-btn');await tap('menu-sound');
        await page.locator('#mute-actions').check();await page.locator('#mute-music').check();
        await tap('sound-done');
        // Only chapter unlocks are seeded. Inputs, HP, equipment and the wallet are ordinary.
        await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
          forest:{cleared:true},foothills:{cleared:true},tundra:{cleared:true},foothillsUnlocked:true,tundraUnlocked:true
        })));
        await tap('campaign-btn');
        if (hard) await page.locator('#forest-hard').check();
        await tap('campaign-primary');
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
        await checkForest(page,h);
        await tap('pause-btn');await tap('campaign-save-menu');await tap('campaign-btn');
        if (hard) await page.locator('#tundra-hard').check();
        await tap('campaign-tundra');
        await checkTundra(page,h,hard);
        assert.deepEqual(errors,[]);
        console.log('Muted Forest and Tundra cues passed',width+'×'+height,hard?'Hard':'Normal');
      } finally {
        await ctx.close();
      }
    }
  }
};
