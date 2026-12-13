'use strict';
const assert = require('node:assert/strict');
const {observe, readable} = require('./fixtures/run-feedback.js');

const frame = 1000 / 60;
const tap = (page, id) => page.locator('#' + id).tap();
const roadSound = /^(?:road-|wisp-|prism-|gate-|seal-|damage$|fallen$)/;
const hp = page => page.evaluate(() => grimRun.scene.scenes[0].player.hp);

async function hear(page, muted, ...expected) {
  const audio = await page.evaluate(() => ({calls:cueAudit.calls.splice(0), starts:cueAudit.starts.splice(0)}));
  assert.deepEqual(audio.calls.filter(name => roadSound.test(name)), expected);
  const sources = audio.starts.filter(source => roadSound.test(source.name));
  assert.deepEqual(sources.map(source => source.name), muted ? [] : expected);
  for (const source of sources) assert(source.peak > .07 && source.peak < 1 && source.duration >= .12, source.name);
}

// Read the actual painted label and reticle against the touch controls.
async function caption(page, text) {
  await page.evaluate(({text, frame}) => {
    const s = grimRun.scene.scenes[0], fight = s.campaign.encounter, draw = s.drawScene;
    s.drawScene = () => {};
    try {
      for (let i = 0; i < 500 && s.state === 'playing'; i++) {
        fight.render();
        if (fight.label?.visible && fight.label.text === text) return;
        s.update(0, frame);
      }
      throw Error('Expected ' + text + ' at ' + s.distance + ' m, saw ' + fight.label?.text);
    } finally { s.drawScene = draw; s.drawScene(); }
  }, {text, frame});
  const view = await page.evaluate(() => {
    const s = grimRun.scene.scenes[0], f = s.campaign.encounter, camera = s.cameras.main;
    const boxes = [...document.querySelectorAll('#controls button,#pause-btn,#hearts,#hud .top-right,#hud .top-center')]
      .map(el => el.getBoundingClientRect());
    const canvas = s.game.canvas.getBoundingClientRect();
    function visible(x, y, w, h) {
      const l = canvas.x + (x-camera.scrollX)*canvas.width/s.width;
      const t = canvas.y + (y-camera.scrollY)*canvas.height/s.height;
      const r = l + w*canvas.width/s.width, b = t + h*canvas.height/s.height;
      return l>=0 && r<=innerWidth && t>=0 && b<=innerHeight && !boxes.some(box =>
        box.width && box.height && box.left<r && box.right>l && box.top<b && box.bottom>t);
    }
    const b = f.label.getBounds(), aim = f.target();
    return {label:visible(b.x,b.y,b.width,b.height),
      target:!f.label.text.startsWith('SHOOT') || !!aim && visible(aim.x-20,aim.y-20,40,40)};
  });
  assert.deepEqual(view, {label:true,target:true}, text + ' on ' + JSON.stringify(page.viewportSize()));
}

async function select(page, h, name, hard) {
  await h.openChapters(page);
  if (hard) await page.locator('#'+name+'-hard').check();
  await tap(page, 'campaign-' + (name === 'finalRealm' ? 'final' : name));
}

async function resumeRotated(page, h, name, hard, muted, text) {
  const state = () => page.evaluate(() => {
    const s=grimRun.scene.scenes[0], p=s.player;
    return [s.campaign.id,s.elapsed,p.x,p.hp,s.meta.souls,p.wispMs,p.prismMs,p.gate?.ms,
      p.roadDodgeCalled,s.gunCooldownMs,s.campaign.encounter.target()?.id];
  });
  const before = await state();
  await tap(page,'pause-btn'); await tap(page,'campaign-save-menu');
  const {width,height} = page.viewportSize();
  await page.setViewportSize({width:height,height:width});
  await h.boot(page); await observe(page); await select(page,h,name,hard); await h.resume(page);
  assert.deepEqual(await state(),before);
  await caption(page,text); await hear(page,muted);
}

// Fire on the last marked frame. Confirm that the real bolt acquired the same target.
async function shoot(page, h, name, text, result) {
  const frames = await page.evaluate(({name,frame}) => {
    const p=grimRun.scene.scenes[0].player;
    const end=name==='tundra'?1440:name==='crystals'?1500:1750;
    let ms=name==='tundra'?p.wispMs:name==='crystals'?p.prismMs:p.gate.ms, count=0;
    // Accumulate the same fractional frames as the simulation at a 300 ms boundary.
    while(end-(ms+frame)>=300){ms+=frame;count++;}
    return count;
  },{name,frame});
  await h.advance(page,'frames',frames);
  await caption(page,text);
  const id = await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.target().id);
  await tap(page,'crossbow-btn');
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].bullets.at(-1).campaignTarget),id);
  await h.advance(page,'frames',18);
  await readable(page,'trail-result',result);
}

async function wisps(page, h, hard, muted, markers) {
  const first = hard?'SHOOT THE WISP\nOR JUMP AS IT FIRES':'SHOOT THE WISP';
  await h.touchApproach(page,markers[0]-3);
  await tap(page,'crossbow-btn');  // A blind shot is still on cooldown when the wisp forms.
  await caption(page,hard?'LOW WAVE FORMING':'FROST WISP');
  assert(await page.evaluate(()=>grimRun.scene.scenes[0].gunCooldownMs>0));
  await hear(page,muted,hard?'wisp-low':'wisp-form');
  await caption(page,first);
  await resumeRotated(page,h,'tundra',hard,muted,first);
  await shoot(page,h,'tundra',first,'Wisp dispersed');
  await hear(page,muted,'wisp-break');

  for (const [index,high] of [[1,true],[2,false]]) {
    await h.touchApproach(page,markers[index]-3);
    // The first twin pair now separates the first two solo wisps. The
    // pilot shoots low on the flat and high coming off the Hard gap.
    if(index===1)await hear(page,muted,hard?'wisp-low':'wisp-high',hard?'road-jump':'road-slide');
    await caption(page,high?'HIGH SWEEP · HOLD SLIDE':'LOW WAVE · HOLD JUMP');
    const firedAt=await page.evaluate(()=>grimRun.scene.scenes[0].player.wispMs);
    await h.holdControl(page,high?'slide':'jump',45);
    assert.equal(await hp(page),3,'Wisp '+(index+1)+' at '+firedAt+' ms');
    await readable(page,'trail-result','Wisp evaded');
    await hear(page,muted,high?'wisp-high':'wisp-low',high?'road-slide':'road-jump','wisp-pass');
  }
  await h.touchApproach(page,markers[3]-3);
  if(hard)await hear(page,muted,'wisp-low','road-jump'); // Hard rock takeoff
  await caption(page,'HIGH SWEEP · HOLD SLIDE');
  const untilRelease=await page.evaluate(()=>1440-grimRun.scene.scenes[0].player.wispMs);
  await h.advance(page,'frames',Math.ceil(untilRelease/frame)-1);
  await tap(page,'crossbow-btn');  // The shard launches before this bolt can intercept it.
  await h.advance(page,'frames',40);
  await readable(page,'health-notice','Frost wisp · −1 HP');
  await hear(page,muted,'wisp-high','road-slide','damage');
}

async function dodge(page, h, muted, crystal, high, blindShot=false) {
  const lane = crystal?'BEAM':'SWEEP', material = crystal?'prism':'gate';
  const side = high?'HIGH ':'LOW ';
  const hearts = await hp(page);
  await caption(page,side+lane+' FORMING');
  await hear(page,muted,material+(high?'-high':'-low'));
  await caption(page,side+lane+(high?' · HOLD SLIDE':' · HOLD JUMP'));
  await hear(page,muted,high?'road-slide':'road-jump');
  if (blindShot) {
    assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.target()),null);
    await tap(page,'crossbow-btn');
    assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].bullets.at(-1).campaignTarget),undefined);
  }
  await h.holdControl(page,high?'slide':'jump',high?28:26);
  await readable(page,'trail-result',crystal?'Beam cleared':'Sweep cleared');
  await hear(page,muted,material+'-pass');
  assert.equal(await hp(page),hearts);
}

async function crossing(page, h, name, hard, muted, markers) {
  const crystal=name==='crystals', target=crystal?'FACET':'SEAL', shot='SHOOT THE '+target;
  const neutral=crystal?'OPEN FACET':'EXPOSED SEAL', opened=crystal?'prism-open':'seal-open';
  await h.touchApproach(page,markers[0]-3);
  await dodge(page,h,muted,crystal,false,!(hard&&crystal));
  if (crystal&&hard) await dodge(page,h,muted,true,true,true);
  // Blind firing just before discharge leaves a real target while the bow reloads.
  await caption(page,neutral); await hear(page,muted,opened);
  assert(await page.evaluate(()=>{const s=grimRun.scene.scenes[0];return s.gunCooldownMs>0 && !!s.campaign.encounter.target();}));
  await caption(page,shot);
  await resumeRotated(page,h,name,hard,muted,shot);
  await shoot(page,h,name,shot,crystal?'Facet shattered':'Seal broken');
  await hear(page,muted,crystal?'prism-break':'seal-break');

  await h.touchApproach(page,markers[1]-3);
  await dodge(page,h,muted,crystal,true);
  if (crystal&&hard) await dodge(page,h,muted,true,false);
  await caption(page,shot); await hear(page,muted,opened);
  // An open target in the last frame has too little flight time for a new bolt.
  await caption(page,neutral);
  const remaining=await page.evaluate(crystal=>{
    const p=grimRun.scene.scenes[0].player;return crystal?1500-p.prismMs:1750-p.gate.ms;
  },crystal);
  await h.advance(page,'frames',Math.max(0,Math.ceil(remaining/frame)-1));
  await tap(page,'crossbow-btn'); await h.advance(page,'frames',18);
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.target()),null);
  // A timed-out facet repeats its final lane. The gate resets its whole sweep sequence.
  const high=!(crystal&&hard), side=high?'HIGH':'LOW', lane=crystal?'BEAM':'SWEEP';
  await caption(page,side+' '+lane+' FORMING'); await hear(page,muted,(crystal?'prism':'gate')+(high?'-high':'-low'));
  await caption(page,side+' '+lane+(high?' · HOLD SLIDE':' · HOLD JUMP'));
  const lastHeart=crystal&&muted;
  if(lastHeart)await page.evaluate(()=>{grimRun.scene.scenes[0].player.hp=1;});
  await h.advance(page,'frames',33);
  await readable(page,'health-notice',(lastHeart?'Fallen · ':'')+(crystal?'Prism beam':'Gate sweep')+' · −1 HP');
  await hear(page,muted,high?'road-slide':'road-jump',lastHeart?'fallen':'damage');
  if(lastHeart){
    await h.advance(page,'frames',150);
    const title=await page.locator('#revive-last-hit summary').innerText();
    assert.ok(title.startsWith('Last hit · Prism beam ('+side.toLowerCase()+') at '),title);
    await h.boot(page);await select(page,h,name,hard);await h.resume(page);
    assert.equal(await page.locator('#revive-last-hit summary').innerText(),title);
    await tap(page,'revive-no-btn');await page.locator('#end-last-hit summary').tap();
    assert.equal(await page.locator('#end-last-hit summary').innerText(),title);
    assert.equal(await page.locator('#end-last-hit details p').innerText(),high?
      'Hold Slide until the high beam passes.':'Hold Jump as the low beam approaches.');
  }

  if (!crystal && hard && muted) {
    // Follow the authored route to the final road gate and play all three sweeps.
    const approach=markers.at(-1)-3;
    await h.touchApproach(page,approach);
    await tap(page,'vendor-intro-skip'); await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
    await h.touchApproach(page,approach);
    await page.evaluate(()=>{cueAudit.calls.length=0;cueAudit.starts.length=0;});
    for (const high of [false,true,false]) await dodge(page,h,muted,false,high);
    await caption(page,shot); await hear(page,muted,opened);
    await shoot(page,h,name,shot,'Seal broken'); await hear(page,muted,'seal-break');
  }
}

module.exports = async function(browser,h) {
  for (const hard of [false,true]) for (const muted of [false,true]) for (const name of ['tundra','crystals','finalRealm']) {
    const viewport=muted?{width:768,height:832}:{width:344,height:882};
    const ctx=await browser.newContext({viewport,hasTouch:true,reducedMotion:muted?'reduce':'no-preference',
      ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
    try {
      await ctx.addInitScript(muted=>{
        if(location.protocol.startsWith('http')){
          localStorage.setItem('grimRun.musicMuted','1');localStorage.setItem('grimRun.actionSoundsMuted',muted?'1':'0');
        }
      },muted);
      const page=await ctx.newPage(), errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await h.boot(page); await observe(page);
      await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify(Object.fromEntries(
        ['forest','foothills','tundra','caves','crystals','ashlands','lava','finalRealm'].map(n=>[n,{cleared:true}])))));
      await select(page,h,name,hard); await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      const markers=await page.evaluate(name=>{
        const s=grimRun.scene.scenes[0], r=s.forestRoute;
        return (name==='tundra'?r.wisps:name==='crystals'?r.prisms:r.gates).map(v=>((v.x??v)-s.startX)/GRIM_CONFIG.pxPerMeter);
      },name);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas'),process.env.GRIM_RENDERER||'canvas');
      if(name==='tundra') await wisps(page,h,hard,muted,markers);
      else await crossing(page,h,name,hard,muted,markers);
      assert.equal(await hp(page),name==='crystals'&&muted?0:2); assert.deepEqual(errors,[]);
      console.log(name,hard?'Hard':'Normal',muted?'muted':'audible','passed');
    } finally { await ctx.close(); }
  }
};
