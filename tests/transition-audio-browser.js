'use strict';
const assert = require('node:assert/strict');

const tap = (page, id) => page.locator('#' + id).tap();
async function pausePassage(page) {
  const button=page.locator('#pause-btn');
  assert(await button.evaluate(node=>{
    const box=node.getBoundingClientRect();
    return box.width>=44 && box.height>=44 && box.left>=0 && box.right<=innerWidth &&
      box.left>innerWidth/2 && node.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
  }),'The whole pause target is reachable in the upper right');
  await button.tap();
}
const sceneState = page => page.evaluate(() => grimRun.scene.scenes[0].state);

async function observe(page) {
  await page.evaluate(async () => {
    const audio = GRIM_ACTION_AUDIO, ctx = audio.context;
    const trace = window.transitionTrace = {cues:[], tracks:[]};
    const play = audio.play.bind(audio);
    let cue;
    audio.play = (name, position) => {
      cue = name;
      try { return play(name, position); } finally { cue = null; }
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      const voice = GRIM_SOUND_MIX.score.voice;
      if (this === voice?.source) trace.tracks.push({section:voice.section, offset:args[1]});
      if (cue) trace.cues.push(cue);
      return start.apply(this,args);
    };
    window.transitionPeaks = async () => [0,0];
    if (!ctx) return;
    // Measure on the audio thread so a busy software renderer cannot miss a short effect.
    const module = new Blob([`registerProcessor('transition-peak', class extends AudioWorkletProcessor {
      constructor() {
        super();
        this.peak = 0;
        this.port.onmessage = ({data}) => {
          if (data === 'clear') this.peak = 0;
          this.port.postMessage(this.peak);
        };
      }
      process(inputs) {
        for (const channel of inputs[0]) {
          for (const value of channel) this.peak = Math.max(this.peak, Math.abs(value));
        }
        return true;
      }
    });`], {type:'text/javascript'});
    const url = URL.createObjectURL(module);
    try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
    const meters = [GRIM_SOUND_MIX.effects, GRIM_SOUND_MIX.music].map(channel => {
      const meter = new AudioWorkletNode(ctx, 'transition-peak');
      channel.output(ctx).connect(meter);
      meter.connect(ctx.destination); // The measurement node outputs silence.
      return meter;
    });
    window.transitionPeaks = command => Promise.all(meters.map(meter => new Promise(resolve => {
      meter.port.onmessage = event => resolve(event.data);
      meter.port.postMessage(command);
    })));

  });
}

async function score(page, section, music) {
  await page.waitForFunction(({section,music}) => {
    const score = GRIM_SOUND_MIX.score;
    return score.section === section && (section && music ? score.voice?.section === section : !score.voice);
  },{section,music});
}
async function levels(page, effects, music) {
  await page.waitForTimeout(180);
  const peaks = await page.evaluate(() => transitionPeaks('read'));
  assert.deepEqual(peaks.map(v => v > .0002), [effects,music], 'channel peaks ' + peaks.join(', '));
}
async function clearMeter(page) {
  await page.evaluate(() => transitionPeaks('clear'));
}
async function tick(page, ms) {
  await page.evaluate(ms => {
    const s = grimRun.scene.scenes[0];
    while (ms > 0) {
      const step = Math.min(50,ms);
      s.update(0,step);
      ms -= step;
    }
  }, ms);
}
async function cueCount(page, name) {
  return page.evaluate(name => transitionTrace.cues.filter(id => id === name).length,name);
}
async function checkOffset(page, name, expected) {
  const offset = await page.evaluate(name => transitionTrace.tracks.findLast(t => t.section === name)?.offset,name);
  assert.ok(Math.abs(offset - expected) < .025, name + ' starts at ' + offset + ', expected ' + expected);
}

async function passages(browser,h,effects,music) {
  const folded = {width:344,height:882}, open = {width:832,height:768};
  const ctx = await browser.newContext({viewport:music ? folded : open,hasTouch:true});
  const errors = [];
  ctx.on('weberror',event => errors.push(event.error().message));
  let page = await ctx.newPage();
  try {
    await h.boot(page);
    await page.evaluate(() => localStorage.setItem('grim-run-forest-opening-seen-v1','1'));
    await tap(page,'home-enter-btn');
    await tap(page,'menu-sound');
    await page.locator('#actions-volume').fill('68');
    await page.locator('#music-volume').fill('37');
    await page.locator('#mute-actions').setChecked(!effects);
    await page.locator('#mute-music').setChecked(!music);
    await tap(page,'sound-done');
    await observe(page);
    await tap(page,'campaign-btn');await tap(page,'campaign-primary');
    await score(page,'walk',music);
    await h.runForest(page);
    assert.equal(await sceneState(page),'vendorIntro');
    await score(page,'lantern',music);
    assert.match(await page.locator('#vendor-intro-title').innerText(),/Lantern Crossing/i);
    await page.waitForTimeout(350);
    await clearMeter(page);await tick(page,700);
    assert.equal(await cueCount(page,'vendor-wick'),Number(effects));
    await levels(page,effects,music);

    await pausePassage(page);
    await score(page,null,music);
    await page.waitForTimeout(80);await clearMeter(page);await levels(page,false,false);
    const film = await h.saved(page), bank = await h.wallet(page);
    await tick(page,300);
    assert.deepEqual(h.comparable(await h.saved(page)),h.comparable(film));
    await page.setViewportSize(music ? open : folded);
    if (effects && music) {
      page = await h.reopen(ctx,page);
      await observe(page);
      assert.equal((await h.saved(page)).id,film.id);
      assert.deepEqual(await h.wallet(page),bank);
    }
    await h.resume(page);await score(page,'lantern',music);
    if (music) await checkOffset(page,'lantern',film.run.vendorMusicMs/1000);
    const beforeSkip = await page.evaluate(() => transitionTrace.tracks.length);
    await tap(page,'vendor-intro-skip');
    assert.equal(await sceneState(page),'upgrade');
    assert.match(await page.locator('#reward-title').innerText(),/angel/i);
    await tick(page,650);
    assert.equal(await page.evaluate(() => transitionTrace.tracks.length),beforeSkip);
    assert.equal(await cueCount(page,'vendor-water'),0,'Skipping does not play future film cues');
    const deal = await h.saved(page);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    assert.equal(await sceneState(page),'paused');
    if (effects && music) {page = await h.reopen(ctx,page);await observe(page);}
    await h.resume(page);await score(page,'lantern',music);
    if (music) await checkOffset(page,'lantern',deal.run.vendorMusicMs/1000);
    assert.deepEqual((await h.saved(page)).run.pendingOffers,deal.run.pendingOffers);
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
    await score(page,'walk',music);
    if (music) await checkOffset(page,'walk',deal.world.elapsed % await page.evaluate(() => GRIM_SOUND_MIX.score.voice.source.buffer.duration));

    await h.runForest(page);await score(page,'guardian',music);
    const boss=await h.saved(page);
    assert.equal(boss.world.guardian.phase,'arrival');
    assert.equal(boss.world.player.hp,3);
    const arrivals = () => page.evaluate(() => transitionTrace.cues.filter(id => id.includes('arrive')).length);
    // A cold Foley bank can use a short onset and a decoded continuation.
    assert.equal((await arrivals())>0,effects);
    await pausePassage(page);await score(page,null,music);
    if (effects && music) {page=await h.reopen(ctx,page);await observe(page);}
    const count = await arrivals();
    await h.resume(page);await score(page,'guardian',music);
    assert.equal(await arrivals(),count,'Returning to an entrance does not repeat its effect');
    assert.deepEqual((await h.saved(page)).world.guardian,boss.world.guardian);
    await pausePassage(page);await tap(page,'campaign-save-menu');
    await tap(page,'start-btn');
    // Set up only the approach. The normal travel update must stop at both thresholds.
    await page.evaluate(() => grimRun.scene.scenes[0].moveToDistance(4898));
    await clearMeter(page);await tick(page,220);
    assert.equal(await sceneState(page),'chest');
    await score(page,'shrine',music);await levels(page,effects,music);
    assert.equal(await cueCount(page,'shrine-open'),Number(effects));
    await tick(page,850);
    const remaining = await page.evaluate(() => grimRun.scene.scenes[0].chestMs);
    await pausePassage(page);await tick(page,400);await score(page,null,music);
    assert.equal(await page.evaluate(() => grimRun.scene.scenes[0].chestMs),remaining);
    await h.resume(page);await score(page,'shrine',music);
    if (music) await checkOffset(page,'shrine',(4000-remaining)/1000);
    assert.equal(await cueCount(page,'shrine-open'),Number(effects));
    if (effects) await tap(page,'chest-continue-btn');
    else await tick(page,remaining);
    assert.equal(await sceneState(page),'playing');
    assert.equal(await page.locator('#trail-result').innerText(),'Bone Crossbow ready');
    assert.equal(await cueCount(page,'bow-acquired'),Number(effects));
    await page.evaluate(() => {
      const s=grimRun.scene.scenes[0];
      for(let i=0;i<400&&s.state==='playing'&&s.distance<4998;i++){
        const bramble=s.obstacles.find(o=>!o.destroyed&&o.type==='bramble'&&o.x>s.player.x+20&&o.x<s.player.x+116);
        if(bramble)s.attack();
        s.update(0,1000/60);
      }
    });
    await page.waitForTimeout(350);
    await clearMeter(page);
    await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];
      for(let i=0;i<50&&s.state==='playing';i++)s.update(0,1000/60);
    });
    assert.equal(await sceneState(page),'portal');
    await score(page,'portal',music);await levels(page,effects,music);
    assert.equal(await cueCount(page,'portal-enter'),Number(effects));
    await tick(page,650);
    assert.ok(await page.locator('.portal-title').evaluate(el => parseFloat(getComputedStyle(el).opacity)>.9));
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await score(page,null,music);await tick(page,350);
    await h.resume(page);await score(page,'portal',music);
    if(music)await checkOffset(page,'portal',.65);
    assert.equal(await cueCount(page,'portal-enter'),Number(effects));
    assert(await page.locator('#portal-overlay').isVisible());
    await tick(page,800);
    assert.equal(await sceneState(page),'playing');
    assert.equal(await page.locator('#trail-result').innerText(),'Underworld reached');
    assert.equal(await cueCount(page,'portal-land'),Number(effects));
    assert(await page.locator('#crossbow-btn').isVisible());
    assert.equal(await page.evaluate(() => grimRun.scene.scenes[0].player.hp),3);
    await score(page,null,music);
    assert.deepEqual(errors,[]);
    console.log('Forest vendor and guardian, Endless shrine and portal passed with effects',effects,'music',music);
  } finally { await ctx.close(); }
}

async function slowDownloads(browser,h) {
  const ctx=await browser.newContext({viewport:{width:768,height:832},hasTouch:true});
  const page=await ctx.newPage();
  try {
    await h.boot(page);
    await tap(page,'home-enter-btn');await tap(page,'start-btn');await observe(page);
    assert.equal(await page.evaluate(()=>Boolean(grimRun.scene.scenes[0].campaign)),false);
    let holdMint;
    const fetchingMint=new Promise(resolve=>{holdMint=resolve;});
    await page.route('**/brass-mint.ogg',route=>holdMint(route),{times:1});
    await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];s.moveToDistance(5315);
      for(let i=0;i<150&&s.state==='playing';i++)s.update(0,1000/60);
    });
    const mint=await fetchingMint;
    assert.equal(await sceneState(page),'vendorIntro');
    assert.match(await page.locator('#vendor-intro-title').innerText(),/Devil’s Mint/i);
    await tick(page,900);await pausePassage(page);
    await mint.continue();
    await page.waitForFunction(async()=>Boolean(await GRIM_SOUND_MIX.score.prepare('mint')));
    assert.equal(await page.evaluate(()=>transitionTrace.tracks.length),0,'Delayed music stays silent on Pause');
    await h.resume(page);await score(page,'mint',true);
    await tick(page,3150);
    assert.equal(await sceneState(page),'upgrade');
    assert.equal(await cueCount(page,'vendor-strike'),1);
    assert.equal(await page.evaluate(()=>transitionTrace.tracks.length),1);
    await page.evaluate(()=>GRIM_ACTION_AUDIO.context.suspend());
    await page.locator('#pause-screen').waitFor();
    await score(page,null,true);await h.resume(page);await score(page,'mint',true);
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await score(page,null,true);

    await pausePassage(page);await tap(page,'quit-btn');await tap(page,'abandon-confirm-btn');
    await page.evaluate(()=>localStorage.setItem('grim-run-forest-opening-seen-v1','1'));
    await tap(page,'campaign-btn');await tap(page,'campaign-primary');await score(page,'walk',true);
    let holdGuardian;
    const fetchingGuardian=new Promise(resolve=>{holdGuardian=resolve;});
    await page.route('**/forest-guardian.ogg',route=>holdGuardian(route),{times:1});
    await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];s.moveToDistance(s.campaign.endMeters);s.update(0,16);
    });
    const guardian=await fetchingGuardian;
    assert.equal(await page.evaluate(()=>GRIM_SOUND_MIX.score.voice.section),'walk');
    assert.ok((await cueCount(page,'guardian-hart-arrive'))>0,'The entrance effect starts while the score downloads');
    await guardian.continue();await score(page,'guardian',true);
    await page.waitForFunction(()=>!GRIM_SOUND_MIX.score.retiring);
    await clearMeter(page);
    await page.waitForFunction(async()=>(await transitionPeaks('read'))[1]>.0002);
    console.log('Cold Endless Mint, paused download, shop audio interruption and buffered boss handoff passed');
  } finally {await ctx.close();}
}

module.exports=async function(browser,h) {
  for(const [effects,music] of [[true,true],[true,false],[false,true],[false,false]])
    await passages(browser,h,effects,music);
  await slowDownloads(browser,h);
};
