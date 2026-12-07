'use strict';
const assert = require('node:assert/strict');
const tap = (page,id) => page.locator('#'+id).tap();

async function observe(page) {
  await page.evaluate(() => {
    // Tie each real Web Audio source to the action that started it. Counting
    // calls alone would also count muted effects and silently discarded voices.
    const api = GRIM_ACTION_AUDIO, starts = [], calls = [];
    let current;
    for (const method of ['play','feedback']) {
      const original = api[method].bind(api);
      api[method] = (name,...args) => {
        current = name; calls.push(name);
        try { return original(name,...args); } finally { current = null; }
      };
    }
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      if (current && this.buffer) {
        const pcm = this.buffer.getChannelData(0);
        let peak = 0;
        for (const sample of pcm) peak = Math.max(peak,Math.abs(sample));
        starts.push({name:current,peak,duration:this.buffer.duration});
      }
      return start.apply(this,args);
    };
    window.cueAudit = {calls,starts};
  });
}

async function expectCues(page,expected,muted=false,audible=expected) {
  const report = await page.evaluate(() => {
    const relevant = name => /^(bow-|rewind-|rush-ready|passive-ready|gold-pickup|soul-|shop-)/.test(name);
    return {calls:cueAudit.calls.splice(0).filter(relevant),
      starts:cueAudit.starts.splice(0).filter(s=>relevant(s.name))};
  });
  assert.deepEqual(report.calls,expected);
  assert.deepEqual(report.starts.map(s=>s.name),muted?[]:audible);
  for (const cue of report.starts) assert(cue.peak>.035 && cue.peak<1 && cue.duration<.5,cue.name);
}

async function failWrites(page,key) {
  await page.evaluate(key=>{
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k,v) {
      if(k===key)throw new DOMException('Storage full','QuotaExceededError');
      return set.call(this,k,v);
    };
    window.releaseWrites = () => { Storage.prototype.setItem=set; };
  },key);
}

async function contact(page,gold,soul) {
  await page.evaluate(({gold,soul})=>{
    const s=grimRun.scene.scenes[0],item={x:s.player.x,baseY:s.feetY,offset:-38,taken:false};
    s.coins=Array.from({length:gold},()=>({...item}));
    s.souls=soul?[{...item,kind:'optional'}]:[];
    s.update(0,16);
  },{gold,soul});
}

async function readable(page,id,text) {
  const report=await page.locator('#'+id).evaluate(el=>{
    const b=el.getBoundingClientRect();
    return {text:el.textContent,visible:b.width>0 && b.left>=0 && b.right<=innerWidth && b.top>=0 && b.bottom<=innerHeight};
  });
  assert.deepEqual(report,{text,visible:true},id);
}

async function pickups(page,h,campaign,muted) {
  const bank=await page.evaluate(()=>GRIM_META.KEY);
  await contact(page,2,false);
  await readable(page,'pickup-notice','+2 Gold');
  await expectCues(page,['gold-pickup'],muted);
  await h.advance(page,'frames',2);
  await expectCues(page,[],muted);
  await contact(page,1,true);
  await readable(page,'pickup-notice','+1 Gold · +1 Soul');
  await expectCues(page,['soul-pickup'],muted);
  await failWrites(page,bank);
  await contact(page,0,true);
  const retry=campaign?'campaign-primary':'soul-save-retry';
  assert.equal(await page.locator('#'+retry).innerText(),'RETRY SAVE');
  await tap(page,retry);
  await expectCues(page,[],muted);
  assert.equal((await h.wallet(page)).souls,1);
  await page.evaluate(()=>releaseWrites());
  await tap(page,retry);
  assert.equal((await h.wallet(page)).souls,2);
  await expectCues(page,['soul-pickup'],muted);
  await readable(page,'pickup-notice','+1 Soul');
  if(campaign)await tap(page,'resume-btn');else await h.advance(page,'frames',190);
  await page.evaluate(()=>{const m=GRIM_META.load();m.souls=GRIM_META.MAX_SOULS;GRIM_META.save(m);});
  await contact(page,0,true);
  await expectCues(page,['soul-score'],muted);
  await readable(page,'pickup-notice','Soul · score only');
  assert.equal((await h.wallet(page)).souls,await page.evaluate(()=>GRIM_META.MAX_SOULS));
}

async function abilities(page,h,muted) {
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];
    s.powerManager.apply('graveRush',s.player);
    s.powerManager.apply('deathsReversal',s.player);
    s.gunUnlocked=true;s.gunCooldownMs=0;s.refreshHud();s.ui.showGunCooldown(0);
    s.resetRewindHistory();s.captureRewind();
  });
  await expectCues(page,[],muted);
  await tap(page,'crossbow-btn');await tap(page,'crossbow-btn');
  await expectCues(page,['bow-shot'],muted);
  await tap(page,'rush-btn');
  assert((await page.evaluate(()=>grimRun.scene.scenes[0].rushCooldownMs))>0);
  await h.advance(page,'frames',20);
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];
    s.rushCooldownMs=15;s.gunCooldownMs=15;s.rewindClockMs=4992;s.rewindCooldownMs=31;
    s.updateRewindButton();
  });
  await h.advance(page,'frames',1);
  await expectCues(page,['rush-ready','bow-ready'],muted);
  assert(await page.locator('#rewind-btn.recharging').count());
  await h.advance(page,'frames',1);
  await expectCues(page,['rewind-ready'],muted);
  for(const id of ['crossbow-btn','rush-btn','rewind-btn']){
    const marked=await page.locator('#'+id).evaluate(el=>
      !el.classList.contains('recharging')&&el.getAttribute('aria-label').includes('ready')&&
      getComputedStyle(el,'::after').borderRightWidth==='2px');
    assert(marked,id+' has a static ready mark and accessible name');
  }
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];
    for(let i=0;i<3;i++){s.refreshHud();s.updateRewindButton();}
  });
  await h.advance(page,'frames',3);await expectCues(page,[],muted);
  await tap(page,'rush-btn');
  assert.equal(await page.locator('#rewind-cd').innerText(),'RUSH');
  await tap(page,'rewind-btn');
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].state),'playing');
  await h.advance(page,'frames',18);await expectCues(page,[],muted);
  await tap(page,'rewind-btn');await expectCues(page,['rewind-start'],muted);
  await h.advance(page,'frames',110);
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].state),'playing');
  await expectCues(page,[],muted);
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],p=s.player;
    for(const [id,rank] of [['deathsDelay',1],['infernalBoots',1],['powerShot',3]])s.powerManager.apply(id,p,()=>{},rank);
    p.slowCooldownMs=10;p.fireproofCooldownMs=10;s.blastCooldownMs=10;
    s.enemies=[];s.obstacles=[];
  });
  await h.advance(page,'frames',2);
  await expectCues(page,['passive-ready'],muted);
  await readable(page,'ability-notice','Time slow · Fire shield · Crossbow blast ready');
}

async function vendor(page,devil) {
  return page.evaluate(devil=>{
    const s=grimRun.scene.scenes[0];
    s.rerollsRemaining=1;s.coinCount=0;s.player.hp=devil?1:2;
    s.vendorIntroSeen={angel:true,devil:true};
    s.triggerVendor(devil?Math.ceil(5000/s.vendorInterval):1);
    return s.pendingOffers.findIndex(offer=>offer.type==='power');
  },devil);
}

async function shops(page,h,campaign,muted) {
  const cards=page.locator('#reward-cards button');
  const index=await vendor(page,false);
  await cards.nth(index).evaluate(card=>{card.click();card.click();});
  assert.match(await page.locator('#vendor-feedback').innerText(),/Not enough gold/);
  await expectCues(page,['shop-denied','shop-denied'],muted,['shop-denied']);
  await page.getByRole('button',{name:/^REROLL/}).tap();
  await expectCues(page,['shop-reroll'],muted);
  await readable(page,'vendor-feedback','New offers · 0 rerolls left');
  await page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.coinCount=13;s.showVendor();});
  if(campaign)await failWrites(page,'grim-run-finalRealm-attempt-v1');
  const power=await page.evaluate(()=>grimRun.scene.scenes[0].pendingOffers.findIndex(o=>o.type==='power'));
  await cards.nth(power).tap();
  if(campaign){
    assert.equal(await page.locator('#campaign-title').innerText(),'THE LAST GATE SAVE PAUSED');
    await expectCues(page,[],muted);await tap(page,'campaign-primary');await expectCues(page,[],muted);
    await page.evaluate(()=>releaseWrites());await tap(page,'campaign-primary');
    await tap(page,'resume-btn');
  }
  await expectCues(page,['shop-purchase'],muted);
  assert.match(await page.locator('#vendor-feedback').innerText(),/−5 Gold/);
  await page.getByRole('button',{name:/HEAL 1 HP/}).tap();
  await expectCues(page,['shop-heal'],muted);
  await readable(page,'vendor-feedback','Healed 1 HP · −8 Gold');
  assert(await page.getByRole('button',{name:'FULL HEALTH'}).isDisabled());
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].coinCount),0);
  await page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.showVendor();s.showVendor();});
  await expectCues(page,[],muted);
  await page.getByRole('button',{name:/CONTINUE RUN/}).tap();
  const next=await vendor(page,true);
  await cards.nth(next).tap();await expectCues(page,['shop-denied'],muted);
  assert.match(await page.locator('#vendor-feedback').innerText(),/keep 1 HP/);
  await page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.player.hp=s.player.maxHp;s.showVendor();});
  await cards.nth(next).tap();await expectCues(page,['shop-purchase'],muted);
  assert.match(await page.locator('#vendor-feedback').innerText(),/−[12] HP/);
}

async function run(browser,h,campaign,muted) {
  const viewport=muted?{width:768,height:832}:{width:344,height:882};
  const ctx=await browser.newContext({viewport,hasTouch:true,reducedMotion:'reduce',ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  const errors=[];ctx.on('weberror',event=>errors.push(event.error().message));
  try{
    await ctx.addInitScript(mute=>{
      if(!['http:','https:'].includes(location.protocol))return;
      localStorage.setItem('grimRun.actionSoundsMuted',mute?'1':'0');localStorage.setItem('grimRun.musicMuted','1');
      localStorage.setItem('grim-run-finalRealm-intro-seen','1');
    },muted);
    const page=await ctx.newPage();await h.boot(page);
    await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({finalRealmUnlocked:true})));
    await observe(page);
    if(campaign){await h.openChapters(page);await tap(page,'campaign-final');}
    else{await tap(page,'home-enter-btn');await tap(page,'start-btn');}
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    if(!muted)await page.waitForFunction(()=>GRIM_ACTION_AUDIO.context?.state==='running');
    await pickups(page,h,campaign,muted);
    await abilities(page,h,muted);
    const rotated={width:viewport.height,height:viewport.width};
    await page.setViewportSize(rotated);
    await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,rotated.width);
    await readable(page,'ability-notice','Time slow · Fire shield · Crossbow blast ready');
    await expectCues(page,[],muted);
    await shops(page,h,campaign,muted);
    if(campaign){
      const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('grim-run-finalRealm-attempt-v1')));
      await h.boot(page);await observe(page);
      await h.openChapters(page);await tap(page,'campaign-final');await tap(page,'resume-btn');
      assert(await page.locator('.reward-acquired').isVisible());
      assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.hp),before.world.player.hp);
      await expectCues(page,[],muted);
    }
    assert.deepEqual(errors,[]);
    console.log((campaign?'Campaign':'Endless')+' '+viewport.width+'×'+viewport.height+' and rotated, '+(muted?'muted':'effects on')+' passed');
  }finally{await ctx.close();}
}

async function reliquary(browser,h) {
  const ctx=await browser.newContext({hasTouch:true,viewport:{width:882,height:344},ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  try{
    const page=await ctx.newPage();await h.boot(page);
    const key=await page.evaluate(()=>{
      GRIM_META.save(GRIM_META.normalize({souls:12}));
      return GRIM_META.KEY;
    });
    await observe(page);await tap(page,'home-enter-btn');await tap(page,'reliquary-btn');
    const buy=page.getByRole('button',{name:'Purchase BONEHEART level 1 for 5 Souls',exact:true});
    await failWrites(page,key);await buy.tap();await expectCues(page,['shop-denied']);
    assert.equal((await h.wallet(page)).souls,12);
    await page.evaluate(()=>releaseWrites());
    // Sample downstream of the user's effects gain during the purchase.
    await page.evaluate(async()=>{
      const ctx=GRIM_ACTION_AUDIO.context,bus=GRIM_SOUND_MIX.effects.output(ctx);
      const analyser=ctx.createAnalyser();analyser.fftSize=256;bus.connect(analyser);
      const samples=new Float32Array(analyser.fftSize);
      await new Promise(resolve=>setTimeout(resolve,240));
      window.purchasePeak=0;
      const timer=setInterval(()=>{
        analyser.getFloatTimeDomainData(samples);
        for(const value of samples)window.purchasePeak=Math.max(window.purchasePeak,Math.abs(value));
      },8);
      window.stopMeter=()=>{clearInterval(timer);bus.disconnect(analyser);analyser.disconnect();};
    });
    await buy.tap();await expectCues(page,['shop-purchase']);
    await page.waitForFunction(()=>purchasePeak>.01);
    await page.evaluate(()=>stopMeter());
    assert.match(await page.locator('#reliquary-notice').innerText(),/−5 Souls/);
    assert.equal((await h.wallet(page)).souls,7);
    await failWrites(page,key);await tap(page,'reliquary-reset-btn');await tap(page,'reset-confirm-btn');
    await expectCues(page,['shop-denied']);assert.equal((await h.wallet(page)).levels.boneheart,1);
    await page.evaluate(()=>releaseWrites());
    await tap(page,'reliquary-reset-btn');await tap(page,'reset-confirm-btn');await expectCues(page,['shop-refund']);
    assert.equal((await h.wallet(page)).souls,11);
    await tap(page,'reliquary-back-btn');await tap(page,'reliquary-btn');await expectCues(page,[]);
    console.log('Reliquary purchase and refund, failed writes, menu reentry and effects-bus output passed');
  }finally{await ctx.close();}
}

module.exports=async function(browser,h){
  for(const muted of [false,true])for(const campaign of [false,true])await run(browser,h,campaign,muted);
  await reliquary(browser,h);
};
