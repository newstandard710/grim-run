'use strict';
const assert = require('node:assert/strict');

const profiles = {
  fresh: {},
  partial: {boneheart:1, graveWealth:1, soulReach:1},
  full: {boneheart:3, graveWealth:3, deathsLeap:3, graveGlide:3, fatesBargain:3, deathDenied:1, soulReach:1}
};

// Each profile follows the same seed, inputs and shop rules. Advance the real
// simulation at 60 Hz and draw its final state. No practice powers or warps.
function runEndless() {
  const s = grimRun.scene.scenes[0], p = s.player, draw = s.drawScene;
  const start = {hp:p.maxHp, gold:s.coinCount, rerolls:s.rerollsRemaining, free:s.freeLifeAvailable,
    jump:s.runLoadout.levels.deathsLeap, reach:s.runLoadout.levels.soulReach};
  const pickups = [];
  const targets = [0,1,3,6,7,8];
  let lastObstacle, lastGap, lastPlatform, collected = 0;
  s.drawScene = () => {};
  try {
    for (let frame = 0; frame < 40000; frame++) {
      if (s.state === 'won' || s.state === 'dead') break;
      if (s.state === 'vendorIntro') s.finishVendorIntro();
      if (s.state === 'upgrade') {
        const health = s.pendingOffers.find(o => o.id === 'vitalEssence');
        if (s.vendorType === 'angel' && health) s.chooseUpgrade(health.id);
        s.healFromVendor();
        s.leaveVendor();
      }
      if (s.state === 'revive') {
        if (!s.revive()) s.declineRevive();
        continue;
      }
      if (s.state === 'chest') s.finishChest();
      if (s.state === 'playing') {
        const x = p.x, speed = s.speed;
        const ob = s.obstacles.filter(o => !o.dealtDamage && !o.destroyed &&
          o.x + o.width > x - 24 && o.x < x + speed * .45).sort((a,b) => a.x - b.x)[0];
        const gap = s.terrain.segments.find(g => g.kind === 'gap' && g.start >= x - 3 && g.start - x < speed * .12);
        const dx = ob ? ob.x - x : Infinity;
        const low = ob?.type === 'branch' && dx < speed * .18;
        if (p.holdSlide && !low && ob?.type !== 'tuckGate') s.endSlide();
        if (!p.grounded && p.jumpHeld && p.jumpAgeMs > 500) s.jumpEnd();
        if (gap && gap !== lastGap && p.grounded) { s.jump(); lastGap = gap; }
        if (ob) {
          if (low && !p.holdSlide) s.startSlide();
          if (ob.type === 'tuckGate' && !p.grounded && !p.holdSlide) s.startSlide();
          if (['fire','rock'].includes(ob.type) && ob !== lastObstacle && p.grounded && dx < speed * .29) {
            s.jump(); lastObstacle = ob;
          }
          if (['bramble','snappingBramble','airBramble'].includes(ob.type) &&
              dx < 115 && dx > 15 && p.attackCooldownMs <= 0) s.attack();
        }
        if (s.gunUnlocked && s.gunCooldownMs <= 0) s.fireCrossbow();
        if (p.attackCooldownMs <= 0 && s.enemies.some(e => !e.dead && e.x >= x + 10 && e.x < x + 110)) s.attack();
        const ledge = p.grounded && s.soulPlatform.find(t => targets.includes(t.id) &&
          t.id !== lastPlatform && t.x > x && t.x - x < speed * .42);
        if (ledge) { s.jump(); lastPlatform = ledge.id; }
        if (p.grounded && p.onSoulPlatform !== false &&
            s.souls.some(o => o.kind === 'optional' && !o.taken && o.x > x && o.x - x < speed * .37)) s.jump();
      }
      s.update(0,1000/60);
      if (s.soulCount !== collected) { pickups.push(Math.round(s.distance)); collected = s.soulCount; }
    }
  } finally { s.drawScene = draw; s.drawScene(); }
  return {start,pickups,distance:Math.floor(s.distance),seconds:Math.round(s.elapsed),state:s.state,
    free:s.freeLifeUsed,paid:s.reviveUsed,practice:s.godMode||s.teleportUsed||GRIM_META.testSave};
}

const tap = (page,id) => page.locator('#'+id).tap();
const readRows = (page,id) => page.locator('#'+id+' dt').evaluateAll(terms =>
  Object.fromEntries(terms.map(term => [term.textContent,term.nextElementSibling.textContent])));

async function endless(page,h,label,expectedPickups) {
  const before = (await h.wallet(page)).souls;
  await tap(page,'start-btn');
  const run = await page.evaluate(runEndless);
  assert.ok(['won','dead'].includes(run.state),JSON.stringify(run));
  assert.equal(run.practice,false);
  assert.equal(run.pickups.length,expectedPickups,JSON.stringify(run));
  assert.ok(run.pickups.some(m => Math.abs(m-4856)<4) && run.pickups.some(m => Math.abs(m-9500)<4));
  const net = expectedPickups-(run.paid?3:0);
  const receipt = await readRows(page,'end-souls');
  assert.deepEqual(receipt,{'Banked pickups':'+'+expectedPickups,...(run.free?{'Death Denied':'Free'}:{}),
    ...(run.paid?{'Paid revival':'−3'}:{}),'Souls this run':net>0?'+'+net:net<0?'−'+(-net):'0',Wallet:String(before+net)});
  await h.boot(page);
  assert.equal((await h.wallet(page)).souls,before+net);
  await tap(page,'home-enter-btn');
  console.log('Endless',label,JSON.stringify({...run,net,wallet:before+net}));
  return run.start;
}

async function profileTrial(browser,h,enter,reach,name) {
  const ctx = await browser.newContext({viewport:{width:844,height:390},hasTouch:true,reducedMotion:'reduce'});
  const errors=[];
  ctx.on('weberror',error=>errors.push(error.error().message));
  try {
    const page = await ctx.newPage();
    await h.boot(page);
    if (name !== 'fresh') await page.evaluate(levels => {
      // Ordinary owned-rank save. The full profile equips the first six of its seven owned upgrades.
      GRIM_META.save(GRIM_META.normalize({levels}));
    },profiles[name]);
    await h.boot(page);
    assert.equal(await page.evaluate(() => grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas'),process.env.GRIM_RENDERER||'canvas');
    await tap(page,'home-enter-btn');
    const start = await endless(page,h,name,4);
    assert.equal(start.hp,3+(profiles[name].boneheart||0));
    assert.equal(start.gold,2*(profiles[name].graveWealth||0));
    assert.equal(start.free,Boolean(profiles[name].deathDenied));
    await tap(page,'campaign-btn');
    for (const hard of [false,true]) {
      for (const chapter of Object.keys(h.fights)) {
        const before = (await h.wallet(page)).souls;
        await enter(page,chapter,hard);
        const opening = await page.evaluate(() => {
          const s=grimRun.scene.scenes[0],p=s.player;
          return {hp:p.maxHp,gold:s.coinCount,rerolls:s.rerollsRemaining,free:s.freeLifeAvailable,
            jump:s.runLoadout.levels.deathsLeap,reach:s.runLoadout.levels.soulReach};
        });
        assert.deepEqual(opening,start);
        await reach(page,h);
        await h.fights[chapter](page);
        const outcome = await page.evaluate(() => {
          const s=grimRun.scene.scenes[0];
          return {pickups:s.soulCount,free:s.freeLifeUsed,paid:s.reviveUsed,seconds:Math.round(s.elapsed),
            practice:s.teleportUsed||s.godMode||GRIM_META.testSave};
        });
        assert.equal(outcome.practice,false); assert.equal(outcome.paid,false);
        await h.advance(page,'frames',160);
        if(await page.locator('#forest-story-skip').isVisible())await tap(page,'forest-story-skip');
        await page.locator('#campaign-souls').waitFor();
        const receipt=await h.soulResult(page),bonus=hard?1:3;
        assert.equal(receipt['Trail pickups'],'+'+outcome.pickups);
        assert.equal(receipt[hard?'Hard clear bonus':'First clear bonus'],'+'+bonus);
        assert.equal(receipt.Wallet,String(before+bonus+outcome.pickups));
        console.log('Campaign',name,hard?'Hard':'Normal',chapter,JSON.stringify(outcome));
        // Reopen the same save between groups of chapters. This also verifies
        // the shared wallet and unlocks across ordinary browser sessions.
        if(chapter==='caves' || chapter==='finalRealm'){
          await h.boot(page);
          assert.equal((await h.wallet(page)).souls,before+bonus+outcome.pickups);
          await tap(page,'home-enter-btn');await tap(page,'campaign-btn');
        }else await page.getByRole('button',{name:'CHAPTERS',exact:true}).tap();
      }
    }
    await tap(page,'campaign-back');
    // Exhaust both shared Forest allowances by playing the opening and abandoning.
    for(let n=0;n<5;n++){
      const m=await h.wallet(page);
      if(m.openingSouls===5 && m.brambleSouls===5)break;
      await tap(page,'start-btn');
      await h.advance(page,'meters',62);
      await page.evaluate(()=>grimRun.scene.scenes[0].startSlide());
      await h.advance(page,'meters',100);await page.evaluate(()=>grimRun.scene.scenes[0].endSlide());
      await h.advance(page,'meters',205);await tap(page,'attack-btn');await h.advance(page,'meters',245);
      await tap(page,'pause-btn');await tap(page,'quit-btn');await tap(page,'abandon-confirm-btn');
    }
    const m=await h.wallet(page);
    assert.equal(m.openingSouls,5);assert.equal(m.brambleSouls,5);
    assert.deepEqual(await endless(page,h,name+' after five opening claims',2),start);
    assert.deepEqual(errors,[]);
  } finally { await ctx.close(); }
}

module.exports = async function loadoutEconomy(browser,h,enter,reach) {
  const selected = process.env.GRIM_LOADOUT;
  if(selected)assert.ok(Object.hasOwn(profiles,selected));
  for(const name of selected?[selected]:Object.keys(profiles))await profileTrial(browser,h,enter,reach,name);
};
module.exports.runEndless = runEndless;
