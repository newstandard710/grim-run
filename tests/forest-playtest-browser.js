'use strict';

const assert = require('node:assert/strict');
const {failWrites} = require('./fixtures/run-feedback.js');

module.exports = async function forestPlaytest(browser, game) {
  const {url, boot, start, runForest, touchApproach, defeatGuardian, advance} = game;
  const context = await browser.newContext({viewport:{width:344,height:882},hasTouch:true});
  const errors = [];
  context.on('page', p => p.on('pageerror', e => errors.push(e.message)));
  const page = await context.newPage();
  const sceneIs = state => page.waitForFunction(state => grimRun.scene.scenes[0].state === state, state);
  const rows = () => page.evaluate(() => JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).forestStudy);
  const bank = () => page.evaluate(() => GRIM_META.load().souls);
  const active = () => page.evaluate(() => JSON.parse(localStorage.getItem(GRIM_META.saveKey('grim-run-forest-attempt-v1'))));
  async function retry() {
    await page.locator('#retry-btn').tap();
    await sceneIs('playing');
  }
  async function stopWithoutInputs() {
    for (let stage = 0; stage < 6; stage++) {
      const state = await page.evaluate(() => {
        const s = grimRun.scene.scenes[0], draw = s.drawScene;
        try {
          s.drawScene = () => {};
          for (let i = 0; i < 17000 && ['playing','dying','respawning','countdown'].includes(s.state); i++)
            s.update(0,1000/60);
        } finally { s.drawScene = draw; }
        s.drawScene();
        return s.state;
      });
      if (state === 'revive' || state === 'dead') return state;
      if (state === 'vendorIntro') await page.locator('#vendor-intro-skip').tap();
      else assert.equal(state,'upgrade');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
    }
    throw Error('Expected an unaided run to end');
  }
  async function buyBoneheart() {
    await page.locator('#reliquary-btn').tap();
    await page.locator('.meta-card').filter({hasText:'BONEHEART'}).locator('.meta-buy').tap();
    await page.locator('#reliquary-back-btn').tap();
  }
  try {
    // Represent both an existing player wallet and their independent Admin profile.
    url.searchParams.delete('playtest');
    await boot(page);
    await page.evaluate(() => {
      GRIM_META.save(GRIM_META.normalize({souls:41,levels:{boneheart:1}}));
      GRIM_META.setTestSave(true);
      GRIM_META.save(GRIM_META.normalize({souls:71}));
    });
    url.searchParams.set('playtest','forest');
    await boot(page);
    assert.equal(await bank(),0);
    assert.equal(await page.locator('#home-test-save').isVisible(),false);
    await start(page);
    assert.equal(await stopWithoutInputs(),'revive');
    await page.locator('#revive-no-btn').tap();
    const [loss] = await rows();
    assert.equal(loss.outcome,'Defeated');
    assert.ok(loss.hits.length && loss.hits.every(h => h.hp > 0));
    assert.equal(loss.bank,await bank());

    await retry();
    await touchApproach(page,260);
    assert.equal((await active()).world.player.focusReady,true);
    await page.locator('#crossbow-btn').tap();
    assert.equal((await active()).world.player.focusUses,1);
    assert.equal(await stopWithoutInputs(),'revive');
    await page.locator('#revive-no-btn').tap();
    const practicedLoss = (await rows()).at(-1);
    assert.ok(practicedLoss.pickups > 0);
    const vineTrail='Stored slowdown · Mothlight · Root Rush · Vine Swing';
    const waveTrail=vineTrail+' · Reaping Wave';
    const shaveTrail=waveTrail+' · Crosscut · Leaf Sail · Scythe Bite · Hare Step · Heart Reap · Close Shave';
    const bowTrail=shaveTrail+' · Briar Bow';
    const guardTrail=bowTrail+' · Burr Guard';
    const backcutTrail=guardTrail+' · Backcut';
    assert.equal(practicedLoss.trail,backcutTrail+' · Timber Kick');
    assert(practicedLoss.choices.some(e=>e.at===260&&e.action==='Slow Time'));
    await retry();
    assert(await page.locator('#crossbow-btn').isHidden());
    assert.equal((await active()).world.player.focusUses,undefined);
    await advance(page,'meters',10);
    const before = await active();
    await boot(page);
    await page.locator('#home-enter-btn').tap();
    await page.locator('#study-open').tap();
    assert.equal(await page.locator('#study-attempts li').count(),3);
    assert.match(await page.locator('#study-attempts li').last().innerText(),/In progress/);
    await page.locator('#study-close').tap();
    await page.locator('#campaign-btn').tap();
    await page.getByRole('button',{name:'RESUME FOREST'}).tap();
    await sceneIs('paused');
    assert.equal((await active()).id,before.id);
    await page.locator('#resume-btn').tap(); await advance(page,'frames',210);
    await runForest(page);
    if (await page.locator('#vendor-intro-skip').isVisible()) await page.locator('#vendor-intro-skip').tap();
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
    await runForest(page);
    await defeatGuardian(page);
    await advance(page,'frames',100);
    if (await page.locator('#forest-story-skip').isVisible()) await page.locator('#forest-story-skip').tap();
    await page.locator('#campaign-back').tap();
    const [first,,clear] = await rows();
    assert.equal(first.id,loss.id);
    assert.equal(clear.id,before.id);
    assert.equal(clear.outcome,'Cleared');
    assert.equal(clear.bonus,3);
    assert.ok(clear.guardianAt > 0 && clear.vineAt >= clear.guardianAt && clear.heartAt >= clear.vineAt);
    assert.equal(clear.bank,await bank());
    assert.equal(clear.bank,clear.openingBank+clear.pickups+clear.bonus);
    assert.ok(clear.affordable, JSON.stringify([loss,practicedLoss,clear]));
    await buyBoneheart();
    assert.equal(await bank(),clear.bank-5);
    await page.locator('#study-open').tap();
    assert.match(await page.locator('#study-milestones').innerText(),/BONEHEART for 5 Souls/);
    const firstAttempt = page.locator('#study-attempts li').first();
    await firstAttempt.locator(':scope > details > summary').tap();
    const review = firstAttempt.locator('.study-hits');
    await review.locator(':scope > summary').tap();
    const hitPicker = review.locator('.hit-picker'), clarity = review.locator('.hit-clarity');
    const observation = review.locator('.hit-note'), cause = review.locator('.hit-cause');
    const hitNote = 'The shape blended into the road. <b>plain text</b>';
    assert.equal(await hitPicker.locator('option').count(),loss.hits.length);
    assert.equal(await cause.locator('p').isVisible(),false);
    assert.ok(!(await hitPicker.locator('option').first().innerText()).includes(loss.hits[0].source));
    const key=await observation.evaluate(field=>GRIM_META.saveKey('grim-run-'+field.id));
    await failWrites(page,key);
    await clarity.selectOption('unclear');await observation.fill(hitNote);
    assert.match(await page.locator('#study-status').innerText(),/only in this tab/);
    await cause.locator('summary').press('Enter');
    await cause.locator('p').waitFor({state:'visible'});
    assert.ok((await cause.innerText()).includes(loss.hits[0].source));
    await hitPicker.selectOption('1');
    assert.equal(await cause.locator('p').isVisible(),false);
    assert.equal(await observation.inputValue(),'');
    await cause.locator('summary').tap();
    await clarity.selectOption('forgot');
    assert.match(await page.locator('#study-hit-totals').innerText(),/1 unclear · 1 couldn’t recall/);
    await hitPicker.selectOption('2');
    const ratingKey=await clarity.evaluate(field=>GRIM_META.saveKey('grim-run-'+field.id));
    const other=await context.newPage();
    await other.goto(url.href,{waitUntil:'domcontentloaded'});
    await other.evaluate(key=>localStorage.setItem(key,'recognized'),ratingKey);
    await other.close();
    assert.equal(await clarity.inputValue(),'');
    await cause.locator('summary').tap();
    await hitPicker.selectOption('0');
    assert.equal(await clarity.inputValue(),'unclear');
    assert.equal(await observation.inputValue(),hitNote);
    const note='Recognized the vine. <b> is plain text.';
    await page.locator('#study-notes').pressSequentially(note);
    await page.locator('#study-device').fill('Scripted portrait browser run');
    await page.evaluate(() => Object.defineProperty(navigator,'clipboard',{value:{
      writeText:async () => {throw Error('Clipboard disabled');}
    }, configurable:true}));
    await page.locator('#study-copy').tap();
    assert.match(await page.locator('#study-export').inputValue(),/Attempt 3 · Cleared/);
    const exported=await page.locator('#study-export').inputValue();
    assert.ok(exported.includes(note));
    const recorded=exported.split('Attempt 1 · ')[1].split('Attempt 2 · ')[0];
    assert.ok(recorded.split('Hit 2 · ')[0].includes('Unclear\nPlayer observation · '+hitNote));
    assert.ok(recorded.split('Hit 2 · ')[0].includes('Notebook cause first opened after a rating.'));
    assert.match(recorded,/Hit 2 · [^\n]+ · Don’t remember\nNotebook cause first opened before a rating/);
    assert.match(recorded,/Hit 3 · [^\n]+ · Recognized\nNotebook cause first opened after a rating/);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),null);
    await page.evaluate(()=>window.releaseWrites());
    await page.locator('#study-close').tap();await page.locator('#study-open').tap();
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),hitNote);
    console.log('No input and skilled clear:',JSON.stringify([loss,practicedLoss,clear]));

    const nextSession=new URL(await page.locator('#study-new').getAttribute('href')).searchParams.get('session');
    url.searchParams.set('session','before-timber');
    url.searchParams.set('route','backcut');
    await boot(page);await start(page);
    const beforeTimber=await active();
    assert.equal(beforeTimber.study.trail,backcutTrail);
    assert.equal(beforeTimber.backcut,true);
    assert.equal(beforeTimber.timberKick,undefined);
    url.searchParams.set('session','before-backcut');
    url.searchParams.set('route','guard');
    await boot(page);await start(page);
    const beforeBackcut=await active();
    assert.equal(beforeBackcut.study.trail,guardTrail);
    assert.equal(beforeBackcut.burrGuard,true);
    assert.equal(beforeBackcut.backcut,undefined);
    url.searchParams.set('session','before-guard');
    url.searchParams.set('route','bow');
    await boot(page);await start(page);
    const beforeGuard=await active();
    assert.equal(beforeGuard.study.trail,bowTrail);
    assert.equal(beforeGuard.briarBow,true);
    assert.equal(beforeGuard.burrGuard,undefined);
    url.searchParams.set('session','before-bow');
    url.searchParams.set('route','shave');
    await boot(page);await start(page);
    const beforeBow=await active();
    assert.equal(beforeBow.study.trail,shaveTrail);
    assert.equal(beforeBow.closeShave,true);
    assert.equal(beforeBow.briarBow,undefined);
    url.searchParams.set('session','before-shave');
    url.searchParams.set('route','reap');
    await boot(page);await start(page);
    const beforeShave=await active();
    assert.equal(beforeShave.study.trail,waveTrail+' · Crosscut · Leaf Sail · Scythe Bite · Hare Step · Heart Reap');
    assert.equal(beforeShave.heartReap,true);
    assert.equal(beforeShave.closeShave,undefined);
    url.searchParams.set('session','before-reap');
    url.searchParams.set('route','hare');
    await boot(page);await start(page);
    const beforeReap=await active();
    assert.equal(beforeReap.study.trail,waveTrail+' · Crosscut · Leaf Sail · Scythe Bite · Hare Step');
    assert.equal(beforeReap.hareStep,true);
    assert.equal(beforeReap.heartReap,undefined);
    url.searchParams.set('session','before-bite');
    url.searchParams.set('route','sail');
    await boot(page);await start(page);
    const beforeBite=await active();
    assert.equal(beforeBite.study.trail,waveTrail+' · Crosscut · Leaf Sail');
    assert.equal(beforeBite.leafSail,true);
    assert.equal(beforeBite.scytheBite,undefined);
    url.searchParams.set('session','before-sail');
    url.searchParams.set('route','crosscut');
    await boot(page);await start(page);
    const beforeSail=await active();
    assert.equal(beforeSail.study.trail,waveTrail+' · Crosscut');
    assert.equal(beforeSail.crosscut,true);
    assert.equal(beforeSail.leafSail,undefined);
    url.searchParams.set('session','before-crosscut');
    url.searchParams.set('route','wave');
    await boot(page);await start(page);
    const beforeCrosscut=await active();
    assert.equal(beforeCrosscut.study.trail,waveTrail);
    assert.equal(beforeCrosscut.reapingWave,true);
    assert.equal(beforeCrosscut.crosscut,undefined);
    url.searchParams.set('session','before-wave');
    url.searchParams.set('route','vine');
    await boot(page);await start(page);
    const beforeWave=await active();
    assert.equal(beforeWave.study.trail,vineTrail);
    assert.equal(beforeWave.vineSwing,true);
    assert.equal(beforeWave.reapingWave,undefined);
    // Check the original route label on a separate comparison profile too.
    url.searchParams.set('session','before-root');
    url.searchParams.set('route','stag');
    await boot(page);await start(page);
    const comparison=await active();
    assert.equal(comparison.study.trail,'Stored slowdown · Mothlight');
    assert.equal(comparison.rootRush,false);
    url.searchParams.delete('route');
    url.searchParams.set('session',nextSession);
    await boot(page);
    assert.equal(await bank(),0);
    await start(page);
    // Repeat the ordinary opening, then stop responding to later hazards.
    for (let n = 0; n < 5; n++) {
      await touchApproach(page,260);
      assert.equal(await stopWithoutInputs(),'revive');
      if (await bank() >= 5) break;
      await page.locator('#revive-no-btn').tap(); await retry();
    }
    assert.ok(await bank() >= 5);
    const beforeDebit = await bank(), pending = await active();
    await page.locator('#revive-yes-btn').tap();
    await boot(page);
    await page.locator('#home-enter-btn').tap(); await page.locator('#campaign-btn').tap();
    await page.getByRole('button',{name:'RESUME FOREST'}).tap(); await sceneIs('paused');
    assert.equal((await active()).id,pending.id);
    assert.equal((await active()).run.reviveUsed,true);
    assert.equal(await bank(),beforeDebit-3);
    await page.locator('#quit-btn').tap();
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key,value) {
        if(key === GRIM_META.CAMPAIGN_PROGRESS) {
          Storage.prototype.setItem = original;
          throw new DOMException('Interrupted final write','QuotaExceededError');
        }
        return original.call(this,key,value);
      };
    });
    await page.locator('#abandon-confirm-btn').tap();
    assert.equal(await page.locator('#campaign-title').textContent(),'PLAYTEST RECORD PENDING');
    assert.equal((await active()).id,pending.id);
    await page.getByRole('button',{name:'RETRY SAVE'}).tap();
    const early = await rows(), last = early.at(-1);
    assert.equal(last.outcome,'Abandoned'); assert.equal(last.paid,true);
    assert.equal(last.bank,beforeDebit-3);
    assert.equal(last.affordable.source,'pickup');
    console.log('Opening-only attempts:',JSON.stringify(early));
    url.searchParams.delete('session');
    await boot(page); await page.locator('#home-enter-btn').tap(); await page.locator('#study-open').tap();
    assert.equal(await page.locator('#study-notes').inputValue(),note);
    assert.equal(await page.locator('.hit-note').first().inputValue(),hitNote);
    assert.equal(await page.locator('.hit-clarity').first().inputValue(),'unclear');
    assert.equal(await page.locator('#study-attempts li').count(),3);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#study-dialog').isVisible(),false);
    assert.equal(await page.locator('#study-open').evaluate(el => el === document.activeElement),true);
    await page.locator('#reliquary-btn').tap();
    await page.locator('#reliquary-reset-btn').tap(); await page.locator('#reset-confirm-btn').tap();
    await page.locator('#reliquary-back-btn').tap();
    await page.locator('#campaign-btn').tap(); await page.getByRole('button',{name:'REPLAY FOREST'}).tap();
    await sceneIs('playing');
    assert.equal((await active()).study,undefined,'measurement stops after the clear and first purchase, even after a refund');
    url.searchParams.delete('playtest');
    await boot(page);
    assert.equal(await bank(),71);
    await page.locator('#home-test-save').tap();
    assert.equal(await bank(),41);
    assert.equal(await page.locator('#study-open').isVisible(),false);
    assert.deepEqual(errors,[]);
  } finally { await context.close(); }
};
