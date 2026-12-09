'use strict';
const assert = require('node:assert/strict');
const {runEndless} = require('./loadout-economy-browser.js');
const {failWrites} = require('./fixtures/run-feedback.js');

module.exports = async function endlessPlaytest(browser, {url, boot, advance, finishRevival, wallet}) {
  const context = await browser.newContext({viewport:{width:844,height:390}, hasTouch:true, reducedMotion:'reduce'});
  const errors = [];
  context.on('weberror', error => errors.push(error.error().message));
  const page = await context.newPage();
  const tap = id => page.locator('#' + id).tap();
  const enter = async () => { await boot(page); await tap('home-enter-btn'); };
  const rows = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem(GRIM_META.KEY))?.endlessStudy || {}));
  const last = async () => (await rows()).at(-1);
  const die = async () => {
    await page.evaluate(() => {
      const s = grimRun.scene.scenes[0];
      s.player.invulMs = 0;
      s.takeDamage(s.player.hp, 'rock');
    });
    await advance(page, 'frames', 165);
  };
  const block = () => page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === GRIM_META.KEY) throw new DOMException('Full', 'QuotaExceededError');
      return original.call(this, key, value);
    };
    window.allowWrites = () => { Storage.prototype.setItem = original; };
  });
  const undoBlock = () => page.evaluate(() => window.allowWrites());
  const result = () => page.locator('#end-souls dt').evaluateAll(nodes =>
    Object.fromEntries(nodes.map(n => [n.textContent, n.nextElementSibling.textContent])));
  const comparison = () => page.locator('#study-comparison tbody tr').evaluateAll(rows =>
    rows.map(row => [...row.cells].map(cell => cell.textContent)));
  const openReason = page.locator('#study-attempts details[open] textarea');
  const paidNote = 'I wanted to see the gate.', keptNote = 'I was saving for Boneheart.';
  try {
    // Play the same route on the ordinary profile and on a fresh study save.
    await enter();
    await tap('start-btn');
    await page.evaluate(() => {
      const scene=grimRun.scene.scenes[0], takeDamage=scene.takeDamage;
      window.ordinaryHits=[];
      scene.takeDamage=function(amount,kind,...args) {
        const hp=this.player.hp, meters=Math.floor(this.distance), seconds=Math.round(this.elapsed);
        const result=takeDamage.call(this,amount,kind,...args);
        if(hp>this.player.hp) ordinaryHits.push({source:GRIM_CORE.damageName(kind),meters,seconds,hp:hp-this.player.hp});
        return result;
      };
    });
    const baseline = await page.evaluate(runEndless);
    const ordinaryHits = await page.evaluate(() => ordinaryHits);
    assert.equal(await page.locator('#study-result-open').isVisible(),false);
    const baselineResult = await result();
    const publicSave = await page.evaluate(() => localStorage.getItem(GRIM_META.KEY));
    assert.equal(JSON.parse(publicSave).endlessStudy, undefined);
    await page.evaluate(() => { GRIM_META.setTestSave(true); GRIM_META.save(GRIM_META.normalize({souls:71})); });
    url.searchParams.set('playtest','endless');
    await enter();
    assert.equal((await wallet(page)).souls, 0);
    for (const id of ['menu-test-save','campaign-btn','bosses-btn']) assert.equal(await page.locator('#'+id).isVisible(),false);
    await tap('study-open');
    assert.equal(await page.locator('#study-empty').isVisible(),true);
    assert.equal(await page.locator('#study-choices').isVisible(),false);
    await tap('study-close');
    await page.locator('#menu-title').focus();
    await page.keyboard.press('Enter');
    const replay = await page.evaluate(runEndless);
    assert.deepEqual(replay,baseline);
    assert.deepEqual(await result(),baselineResult);
    const first = await last();
    assert.deepEqual(first.hits,ordinaryHits);
    assert.ok(first.hits.length>1);
    assert.equal(first.openingBank,0);
    assert.equal(first.pickups,4);
    assert.equal(first.affordable.bank,3);
    assert.equal(first.affordable.source,'pickup');
    assert.ok(Math.abs(first.affordable.meters-replay.pickups[2]) <= 1,'third pickup unlocks the revival');
    assert.equal(first.decision.kind,'accepted');
    assert.equal(first.decision.after,first.decision.before-3);
    assert.equal(first.bank,1);
    assert.equal(first.bank,Number(baselineResult.Wallet));
    assert.equal(first.outcome,baseline.state==='won'?'Gate reached':'Defeated');
    console.log('Matched ordinary and recorded Endless run:',JSON.stringify({replay,first}));
    await page.locator('#study-result-open').press('Enter');
    assert.equal(await openReason.getAttribute('id'),'study-reason-'+first.id);
    assert.deepEqual(await comparison(),[['Paid to revive','1','+1'],['Kept Souls','0','—']]);
    await openReason.fill(paidNote);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#game-over').isVisible(),true);

    // Earn the choice through both opening pickups, then choose to keep the wallet.
    await tap('retry-btn');
    await advance(page,'meters',62);
    await page.evaluate(() => grimRun.scene.scenes[0].startSlide());
    await advance(page,'meters',100);
    await page.evaluate(() => grimRun.scene.scenes[0].endSlide());
    await advance(page,'meters',205); await tap('attack-btn'); await advance(page,'meters',247);
    await die();
    assert.equal((await last()).offer.bank,3);
    assert.equal(await page.locator('#revive-after').textContent(),'0 Souls left');
    assert.equal(await page.locator('#revive-keep').textContent(),'Keep 3 Souls');
    assert.equal(await page.locator('#revive-reliquary').textContent(),'Permanent Reliquary upgrades start at 5 Souls.');
    const lastHit=await page.locator('#revive-last-hit summary').innerText();
    assert.equal(lastHit,'Last hit · Rock at 247 m');
    await tap('revive-no-btn');
    await page.locator('#end-last-hit summary').press('Enter');
    assert.equal(await page.locator('#end-last-hit summary').innerText(),lastHit);
    assert.equal(await page.locator('#end-last-hit details p').innerText(),'Hold Jump just before the rock to clear it.');
    let row = await last();
    assert.deepEqual([row.decision.kind,row.openingBank,row.pickups,row.bank],['declined',1,2,3]);
    assert.equal((await result()).Wallet,'3');
    const keptId = 'study-reason-'+row.id;
    await tap('study-result-open');
    assert.equal(await openReason.getAttribute('id'),keptId);
    assert.deepEqual(await comparison(),[['Paid to revive','1','+1'],['Kept Souls','1','+2']]);
    const noteKey = await page.evaluate(id => GRIM_META.saveKey('grim-run-'+id), keptId);
    await failWrites(page,noteKey);
    await openReason.fill(keptNote);
    await tap('study-close'); await tap('study-result-open');
    assert.equal(await openReason.inputValue(),keptNote);
    assert.match(await page.locator('#study-status').innerText(),/notes are only in this tab/);
    await page.locator('#study-copy').tap();
    await page.waitForFunction(() => /copied|copy the report/.test(document.querySelector('#study-status').textContent));
    if (await page.locator('#study-export').isVisible())
      assert.ok((await page.locator('#study-export').inputValue()).includes(keptNote));
    await page.evaluate(() => window.releaseWrites());
    await tap('study-close'); await tap('study-result-open');
    assert.equal(await page.evaluate(key => localStorage.getItem(key),noteKey),keptNote);
    assert.equal((await wallet(page)).souls,3);
    await tap('study-close');

    // A failed payment stays unanswered. Retrying commits one debit and one answer.
    await tap('retry-btn'); await die(); await block(); await tap('revive-yes-btn');
    assert.equal(await page.locator('#revive-screen').isVisible(),true);
    assert.equal((await last()).decision,undefined); assert.equal((await wallet(page)).souls,3);
    await undoBlock(); await tap('revive-yes-btn'); await finishRevival(page); await die();
    row=await last();
    assert.deepEqual([row.affordable.source,row.affordable.meters,row.decision.kind,row.bank],['run start',0,'accepted',0]);
    assert.equal((await result())['Souls this run'],'−3');

    // A forced end is separate from declining with enough Souls.
    await tap('retry-btn'); await die();
    assert.equal(await page.locator('#revive-yes-btn').isDisabled(),true);
    await block(); await tap('revive-no-btn');
    assert.equal(await page.locator('#study-result-open').isVisible(),false);
    await tap('menu-btn'); await tap('study-open');
    assert.match(await page.locator('#study-status').innerText(),/only in this tab/);
    assert.match(await page.locator('#study-milestones').innerText(),/1 unaffordable at decision/);
    await undoBlock(); await tap('study-close'); await tap('study-open');
    assert.equal((await last()).decision.kind,'unaffordable');
    assert.equal(await page.locator('#study-status').innerText(),'');
    await tap('study-close');

    // A free revival precedes the paid offer. Reloading at the offer records no choice.
    await page.evaluate(() => GRIM_META.save(GRIM_META.normalize({souls:6,levels:{deathDenied:1}})));
    await tap('start-btn'); await die(); await finishRevival(page);
    assert.ok((await last()).free); assert.equal((await last()).offer,undefined);
    await die(); await enter(); await tap('study-open');
    assert.match(await page.locator('#study-attempts li').last().innerText(),/Unfinished.*Last recorded wallet 6/);
    const unfinished = await last();
    assert.equal(unfinished.offer.bank,6); assert.equal(unfinished.decision,undefined); assert.equal(unfinished.outcome,undefined);
    await tap('study-close');

    // Spending in another tab changes the actual choice the player sees.
    await tap('start-btn'); await die(); await finishRevival(page); await die();
    const other=await context.newPage();
    await boot(other);
    await other.evaluate(() => GRIM_META.purchase(GRIM_META.load(),'boneheart'));
    await page.waitForFunction(() => document.getElementById('revive-yes-btn').disabled);
    await other.close();
    await tap('revive-no-btn');
    row=await last();
    assert.deepEqual([row.offer.bank,row.offer.lastBank,row.decision.kind,row.bank],[6,1,'unaffordable',1]);
    assert.ok(row.free);
    await tap('retry-btn'); await tap('pause-btn'); await tap('quit-btn'); await tap('abandon-confirm-btn');
    assert.equal((await last()).outcome,'Abandoned');
    await tap('start-btn');
    await page.evaluate(() => grimRun.scene.scenes[0].completeRun());
    row=await last();
    assert.equal(row.outcome,'Gate reached'); assert.equal(row.offer,undefined); assert.equal(row.meters,9999);
    assert.equal(await page.locator('#end-last-hit').isVisible(),false);
    await tap('menu-btn'); await tap('study-open');
    const count=await page.locator('#study-attempts li').count();
    assert.equal(count,8);
    assert.match(await page.locator('#study-milestones').innerText(),/2 accepted · 1 declined while affordable · 2 unaffordable at decision · 1 unanswered/);
    assert.equal(await page.locator('#study-attempts textarea').count(),3);
    assert.deepEqual(await comparison(),[['Paid to revive','2','-1'],['Kept Souls','1','+2']]);
    const note='I saved my three Souls for Boneheart.';
    await page.locator('#study-notes').fill(note);
    await page.evaluate(() => Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      writeText:async () => { throw Error('Clipboard unavailable'); }
    }}));
    await page.setViewportSize({width:344,height:882});
    await tap('study-copy');
    const report=await page.locator('#study-export').inputValue();
    for (const text of ['Grim Run · Endless playtest','First affordable','Accepted · paid 3 Souls',
      'Declined with 3 Souls','Death Denied','No decision recorded','Gate reached',note]) assert.ok(report.includes(text),text);
    assert.ok(report.includes('Paid to revive · 2 finished runs · net Souls per run -1'));
    const [preamble, paidRun, keptRun] = report.split(/\nAttempt \d+ · /);
    assert.ok(!preamble.includes(paidNote) && !preamble.includes(keptNote));
    assert.ok(paidRun.includes(paidNote) && !paidRun.includes(keptNote));
    assert.ok(keptRun.includes(keptNote) && !keptRun.includes(paidNote));
    assert.equal(await page.locator('#study-comparison').evaluate(table =>
      table.getBoundingClientRect().right <= innerWidth && table.scrollWidth <= table.clientWidth + 1),true);
    const newParticipant = new URL(await page.locator('#study-new').getAttribute('href'));
    await enter(); await tap('study-open');
    assert.equal(await page.locator('#study-notes').inputValue(),note);
    assert.equal(await page.locator('#study-attempts li').count(),count);
    assert.equal(await page.locator('#'+keptId).inputValue(),keptNote);
    url.searchParams.set('session',newParticipant.searchParams.get('session'));
    await enter(); await tap('study-open');
    assert.equal((await wallet(page)).souls,0); assert.equal(await page.locator('#study-attempts li').count(),0);
    assert.equal(await page.locator('#study-notes').inputValue(),'');
    assert.deepEqual(await comparison(),[]);
    await tap('study-close');
    // The threshold is reached only after a successful pickup write.
    await page.evaluate(() => GRIM_META.save(GRIM_META.normalize({souls:2})));
    await tap('start-btn'); await block();
    await advance(page,'meters',62); await page.evaluate(() => grimRun.scene.scenes[0].startSlide());
    await advance(page,'frames',110);
    assert.equal(await page.locator('#soul-save-screen').isVisible(),true);
    await tap('soul-save-retry');
    assert.equal((await last()).affordable,undefined);
    assert.deepEqual([(await last()).pickups,(await wallet(page)).souls],[0,2]);
    await undoBlock(); await tap('soul-save-retry'); await advance(page,'frames',200);
    assert.equal((await last()).affordable.bank,3); assert.equal((await last()).pickups,1);
    await die();
    // Exercise the race before a second tab's queued storage event can refresh the offer.
    await page.evaluate(() => {
      GRIM_META.save(GRIM_META.normalize({souls:1}));
      document.getElementById('revive-no-btn').click();
    });
    row=await last();
    assert.deepEqual([row.offer.lastBank,row.decision.kind,row.decision.before,row.bank],[3,'wallet changed',1,1]);
    assert.equal(await page.locator('#study-result-open').isVisible(),false);

    // An interrupted purchase proves a choice, but has no final run earnings.
    await page.evaluate(() => GRIM_META.save(GRIM_META.normalize({souls:7})));
    await tap('retry-btn'); await die(); await tap('revive-yes-btn'); await finishRevival(page);
    await enter(); await tap('study-open');
    assert.match(await page.locator('#study-milestones').innerText(),/1 accepted/);
    assert.equal(await page.locator('#study-choices').isVisible(),false);
    await tap('study-close'); await tap('start-btn'); await die();
    const secondTab = await context.newPage(); await boot(secondTab);
    await secondTab.evaluate(() => GRIM_META.earn(GRIM_META.load(),2));
    await page.waitForFunction(() => document.querySelector('#revive-keep').textContent === 'Keep 6 Souls');
    await secondTab.close();
    await tap('revive-no-btn'); await tap('study-result-open');
    assert.deepEqual(await comparison(),[['Paid to revive','0','—'],['Kept Souls','1','0']]);
    assert.match(await page.locator('#study-attempts details[open]').innerText(),/Other wallet changes during the run · \+2 Souls/);
    await tap('study-close');
    // Earlier Endless attempts had a revival decision but no hit history.
    const legacy=await page.evaluate(() => {
      const wallet=JSON.parse(localStorage.getItem(GRIM_META.KEY));
      const row=Object.values(wallet.endlessStudy).find(r=>r.decision?.kind==='accepted');
      delete row.hits;
      localStorage.setItem(GRIM_META.KEY,JSON.stringify(wallet));
      return row.id;
    });
    await tap('study-result-open');
    const older=page.locator('#study-attempts li').filter({has:page.locator('[id="study-reason-'+legacy+'"]')});
    assert.ok((await older.textContent()).includes('This attempt predates hit recording.'));
    assert.equal(await older.locator('.study-hits').count(),0);
    const currentReview=page.locator('#study-attempts li').last().locator('.study-hits');
    await currentReview.locator(':scope > summary').tap();
    await currentReview.locator('.hit-clarity').selectOption('recognized');
    assert.match(await page.locator('#study-hit-totals').innerText(),/1 recognized/);
    await currentReview.locator('.hit-clarity').selectOption('');
    assert.match(await page.locator('#study-hit-totals').innerText(),/0 recognized/);
    url.searchParams.delete('session');
    url.searchParams.set('playtest','forest'); await enter(); await tap('study-open');
    assert.equal((await wallet(page)).souls,0); assert.equal(await page.locator('#study-attempts li').count(),0);
    url.searchParams.delete('playtest'); await enter();
    assert.equal((await wallet(page)).souls,71);
    await tap('menu-test-save');
    assert.equal(await page.evaluate(() => localStorage.getItem(GRIM_META.KEY)),publicSave);
    assert.deepEqual(errors,[]);
    console.log('Endless decision previews, per-run reasons, finished-run comparisons, retries, interruptions, cross-tab changes and participant isolation passed.');
  } finally { await context.close(); }
};
