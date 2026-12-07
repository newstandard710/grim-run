'use strict';
const assert = require('node:assert/strict');
const tap = (page,id) => page.locator('#'+id).tap();

module.exports = async function endlessWallet(browser,h) {
  const ctx = await browser.newContext({viewport:{width:844,height:390},hasTouch:true,reducedMotion:'reduce'});
  const page = await ctx.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const rows = () => page.locator('#end-souls dt').evaluateAll(terms =>
    Object.fromEntries(terms.map(term=>[term.textContent,term.nextElementSibling.textContent])));
  const block = () => page.evaluate(() => {
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value) {
      if(key===GRIM_META.KEY)throw new DOMException('Full','QuotaExceededError');
      return original.call(this,key,value);
    };
    window.allowSaving=()=>{Storage.prototype.setItem=original;};
  });
  const die = async () => {
    await page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.player.invulMs=0;s.takeDamage(s.player.hp,'rock');});
    await h.advance(page,'frames',170);
  };
  const begin = async () => {
    await h.boot(page);await tap(page,'home-enter-btn');await tap(page,'start-btn');
    await h.advance(page,'meters',62);
    await page.evaluate(()=>grimRun.scene.scenes[0].startSlide());
    await h.advance(page,'frames',110);
  };
  try {
    await h.boot(page);await tap(page,'home-enter-btn');await tap(page,'start-btn');
    await block();
    await h.advance(page,'meters',62);
    await page.evaluate(()=>grimRun.scene.scenes[0].startSlide());
    await h.advance(page,'frames',110);
    const pending = () => page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];
      return {x:s.player.x,count:s.soulCount,credited:s.runSoulsAvailable,claimed:s.openingSoulClaimed,
        visibleWallet:s.meta.souls,bank:GRIM_META.load().souls,opening:GRIM_META.load().openingSouls,state:s.state};
    });
    const first=await pending();
    assert.deepEqual(first,{x:first.x,count:0,credited:0,claimed:false,visibleWallet:0,bank:0,opening:0,state:'soulSave'});
    await tap(page,'soul-save-retry');await h.advance(page,'frames',30);
    assert.deepEqual(await pending(),first);
    await page.evaluate(()=>window.allowSaving());
    await tap(page,'soul-save-retry');await h.advance(page,'frames',190);
    const saved=await pending();
    assert.equal(saved.count,1);assert.equal(saved.bank,1);assert.equal(saved.opening,1);
    await h.advance(page,'meters',205);await tap(page,'attack-btn');await block();await h.advance(page,'frames',110);
    await tap(page,'soul-save-skip');await h.advance(page,'frames',200);
    await page.evaluate(()=>window.allowSaving());
    assert.equal((await h.wallet(page)).brambleSouls,0);
    await die();await tap(page,'revive-no-btn');
    assert.deepEqual(await rows(),{'Banked pickups':'+1','Souls this run':'+1',Wallet:'1'});

    // The wallet can change between a queued storage event and the next input.
    // Changing the durable record in this task deliberately leaves the scene's copy stale.
    await page.evaluate(()=>GRIM_META.save(GRIM_META.normalize({souls:6})));
    await begin();
    await page.evaluate(()=>GRIM_META.purchase(GRIM_META.load(),'boneheart'));
    await h.advance(page,'meters',205);await tap(page,'attack-btn');await h.advance(page,'meters',246);
    const latest=await h.wallet(page);
    assert.equal(latest.levels.boneheart,1);assert.equal(latest.souls,3);
    assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.maxHp),3);
    await die();await tap(page,'revive-yes-btn');await h.finishRevival(page);
    await die();
    assert.deepEqual(await rows(),{'Banked pickups':'+2','Paid revival':'−3','Souls this run':'−1',Wallet:'0'});
    await tap(page,'retry-btn');await die();await tap(page,'revive-no-btn');
    assert.deepEqual(await rows(),{'Banked pickups':'+0','Souls this run':'0',Wallet:'0'});

    // At the wallet limit the pickup still scores and uses its earned opening claim.
    await page.evaluate(()=>GRIM_META.save(GRIM_META.normalize({souls:GRIM_META.MAX_SOULS,levels:{deathDenied:1}})));
    await begin();
    await die();await h.finishRevival(page);
    await die();await tap(page,'revive-yes-btn');await h.finishRevival(page);
    await die();
    const capped={'Banked pickups':'+0','Unbanked pickups':'1','Death Denied':'Free','Paid revival':'−3',
      'Souls this run':'−3',Wallet:'999,999,997'};
    assert.deepEqual(await rows(),capped);
    for(const viewport of [{width:740,height:360},{width:344,height:882},{width:882,height:740}]){
      await page.setViewportSize(viewport);
      for(const id of ['end-souls','retry-btn','menu-btn']){
        const element=page.locator('#'+id);await element.scrollIntoViewIfNeeded();
        assert(await element.evaluate(node=>{
          const box=node.getBoundingClientRect();
          return box.left>=0 && box.right<=innerWidth && node.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
        }),id+' must be readable or tappable at '+JSON.stringify(viewport));
      }
    }
    await h.boot(page);
    const wallet=await h.wallet(page);
    assert.equal(wallet.openingSouls,1);assert.equal(wallet.souls,999999997);
    assert.deepEqual(errors,[]);
    console.log('Endless pickup retry and skip, latest wallet, retry reset, capped score, both revivals and three touch layouts passed.');
  } finally { await ctx.close(); }
};
