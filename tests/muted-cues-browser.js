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
  assert(await page.locator('#crossbow-btn').isHidden());
  // Read the same on-screen instructions as a player. No route positions or
  // collision distances are supplied to the input driver.
  async function waitText(text) {
    await page.evaluate(text => {
      const s=grimRun.scene.scenes[0], warning=document.getElementById('trail-warning'), draw=s.drawScene;
      s.drawScene=()=>{};
      try {
        for(let i=0;i<600 && s.state==='playing' && warning.textContent!==text;i++)s.update(0,1000/60);
      } finally {s.drawScene=draw;s.drawScene();}
      if(warning.textContent!==text)throw Error('Missing '+text+' at '+s.distance+' m');
    },text);
    assert(await page.getByText(text,{exact:true}).isVisible());
  }
  const lessons=[
    ['jump','ROCK AHEAD','Get ready to jump','Hold Jump now'],
    ['slide','LOW OVERHANG','Get ready to slide','Hold Slide now'],
    ['attack','BRAMBLE AHEAD','Get ready to cut','Tap Cut now']
  ];
  for (const [action,sign,prepare,now] of lessons) {
    await waitText(prepare);
    assert.equal(await page.locator('.lesson-ready').count(),0);
    await h.advance(page,'frames',20);
    await readable(page,'forest',sign);
    await waitText(now);
    const button=page.locator('#'+action+'-btn');
    assert.equal(await button.evaluate(el=>getComputedStyle(el).outlineStyle),'double');
    if(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.hard))await h.advance(page,'frames',8);
    assert.equal(await page.locator('#trail-warning').textContent(),now);
    await h.holdControl(page,action,action==='attack'?1:52);
  }
  // Cut releases before the log arrives. Only Slide lights during the
  // kick, then the runner gets a clean handoff to the vine jump.
  const ready=()=>page.locator('.lesson-ready').evaluateAll(nodes=>nodes.map(el=>el.id));
  await waitText('Log rolling · Slide on gold');
  assert.deepEqual(await ready(),[]);
  await waitText('Tap Slide to kick the log');
  assert.deepEqual(await ready(),['slide-btn']);
  await h.holdControl(page,'slide',1);
  await h.advance(page,'frames',16);
  assert.deepEqual(await ready(),[]);
  assert.deepEqual(await page.evaluate(()=>{
    const p=grimRun.scene.scenes[0].player;
    return [p.timberGold,p.hp,p.slideReleaseBufferMs];
  }),[1,3,0]);
  await waitText('Hold Jump for the vine');
  assert.deepEqual(await ready(),['jump-btn']);
  await h.holdControl(page,'jump',14);
  await waitText('Cut the loop');
  assert.deepEqual(await ready(),['attack-btn']);
  await h.holdControl(page,'attack',1);
  await waitText('Vine Swing');
  assert.equal(await page.locator('.lesson-ready').count(),0);
  assert.deepEqual(await page.evaluate(()=>{
    const p=grimRun.scene.scenes[0].player;
    return [p.vineCatches,p.hp];
  }),[1,3]);
}

async function checkHeldSlide(page,h) {
  await h.touchApproach(page,440);
  await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.deathsDelay=4;});
  const player=()=>page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],p=s.player;
    return {hp:p.hp,sliding:p.sliding,held:p.holdSlide,under:s.holdingUnderOverhang()};
  });
  await h.holdControl(page,'slide',async()=>{
    await h.advance(page,'frames',54); // The base 850 ms slide has elapsed.
    assert.deepEqual(await player(),{hp:3,sliding:true,held:true,under:true});
    await h.advance(page,'frames',48);
    assert.deepEqual(await player(),{hp:3,sliding:false,held:true,under:false});
  });
  await h.touchApproach(page,576);
  await h.holdControl(page,'slide',38);
  await h.advance(page,'frames',20);
  assert.equal((await player()).hp,2,'Releasing underneath the second overhang still costs a heart');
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
  for (const marker of (hard ? [246,376] : [238,334])) {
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
        if(width===344&&!hard)await checkHeldSlide(page,h);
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
