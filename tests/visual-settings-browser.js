'use strict';
const assert = require('node:assert/strict');
const phone = {width:844, height:390};
const tap = (page, id) => page.locator('#' + id).tap();
const choose = (page, name, value) => page.locator('#visual-' + name).selectOption(value);
const state = page => page.evaluate(() => grimRun.scene.scenes[0].state);

async function expectPrefs(page, motion, flashes) {
  await page.waitForFunction(([m,f]) => {
    const s = grimRun.scene.scenes[0], data = document.documentElement.dataset;
    return s.reducedMotion === m && s.reducedFlashes === f &&
      data.motion === (m ? 'reduced' : 'full') && data.flashes === (f ? 'reduced' : 'full');
  }, [motion, flashes]);
}

async function controls(browser, h) {
  const ctx = await browser.newContext({viewport:phone, hasTouch:true, reducedMotion:'reduce'});
  try {
    const page = await ctx.newPage();
    await h.boot(page);
    const renderer=await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas');
    assert.equal(renderer,process.env.GRIM_RENDERER||'canvas');
    await expectPrefs(page, true, true);
    await tap(page,'home-enter-btn'); await tap(page,'menu-visual');
    for (const viewport of [{width:344,height:882}, {width:768,height:832}, {width:680,height:320}]) {
      await page.setViewportSize(viewport);
      for (const id of ['visual-motion','visual-flashes','visual-done']) {
        assert(await page.locator('#'+id).evaluate(node => {
          const box=node.getBoundingClientRect();
          return box.height >= 40 && node.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
        }), id + ' reachable at ' + JSON.stringify(viewport));
      }
    }
    await choose(page,'flashes','full');
    await expectPrefs(page,true,false);
    await page.emulateMedia({reducedMotion:'no-preference'}); await expectPrefs(page,false,false);
    await choose(page,'motion','reduced'); await expectPrefs(page,true,false);
    await tap(page,'visual-done');
    assert.equal(await page.evaluate(() => document.activeElement.id),'menu-visual');
    await h.boot(page);
    await tap(page,'home-enter-btn'); await tap(page,'menu-visual');
    assert.equal(await page.locator('#visual-motion').inputValue(),'reduced');
    assert.equal(await page.locator('#visual-flashes').inputValue(),'full');
    await page.locator('#visual-motion').focus(); await page.keyboard.press('Home');
    assert.equal(await page.locator('#visual-motion').inputValue(),'device');
    await page.emulateMedia({reducedMotion:'reduce'}); await expectPrefs(page,true,false);
    await choose(page,'flashes','device'); await expectPrefs(page,true,true);
    await page.keyboard.press('Escape');
    assert.equal(await state(page),'menu');
    assert.equal(await page.evaluate(() => document.activeElement.id),'menu-visual');
    console.log('Device changes, separate overrides, persistence, focus and three phone layouts passed.');
  } finally { await ctx.close(); }
}

async function forest(browser, h, reduced) {
  const ctx = await browser.newContext({viewport:phone, hasTouch:true, reducedMotion:reduced?'reduce':'no-preference'});
  try {
    let page = await ctx.newPage();
    const errors = [], films = [];
    ctx.on('weberror', e => errors.push(e.error().message));
    page.on('request', r => { if(r.url().includes('passage-sealed.webm'))films.push(r.url()); });
    await h.boot(page); await tap(page,'home-enter-btn'); await tap(page,'campaign-btn'); await tap(page,'campaign-primary');
    if(reduced) {
      await page.locator('#forest-story-still').waitFor();
      await page.locator('#forest-story-still img').evaluate(img => img.decode());
      assert(await page.locator('#forest-story-still').isVisible());
      assert.match(await page.locator('#forest-story-caption').innerText(),/Escaped Souls/);
      assert.equal(await page.locator('#forest-story-skip').innerText(),'CONTINUE');
      assert.equal(films.length,0);
    } else {
      await page.waitForFunction(() => document.getElementById('forest-story-film').currentTime > 0);
      // A device change during a film must switch in place without consuming the opening or its reward twice.
      await page.emulateMedia({reducedMotion:'reduce'});
      await page.locator('#forest-story-still').waitFor();
      assert(await page.locator('#forest-story-film').evaluate(f => f.paused && !f.hasAttribute('src')));
      await page.emulateMedia({reducedMotion:'no-preference'});
    }
    await tap(page,'forest-story-skip');
    await page.waitForFunction(() => grimRun.scene.scenes[0].state==='playing');
    await h.advance(page,'frames',10);
    await tap(page,'jump-btn'); await h.advance(page,'frames',12);
    await tap(page,'attack-btn'); await h.advance(page,'frames',10);
    const sampled=h.comparable(await h.saved(page));
    const bank=await h.wallet(page);
    await tap(page,'pause-btn');
    const paused=await h.saved(page);
    await tap(page,'pause-visual');
    await choose(page,'motion',reduced?'full':'reduced');
    await choose(page,'flashes',reduced?'full':'reduced');
    await tap(page,'visual-done');
    assert.equal(await state(page),'paused');
    assert.equal(await page.evaluate(() => document.activeElement.id),'pause-visual');
    assert.deepEqual(await h.saved(page),paused);
    if(reduced) {
      page=await h.reopen(ctx,page);
      assert.equal((await h.saved(page)).id,paused.id);
      assert.deepEqual(h.comparable(await h.saved(page)),h.comparable(paused));
      assert.deepEqual(await h.wallet(page),bank);
      await expectPrefs(page,false,false);
    }
    assert.deepEqual(errors,[]);
    return sampled;
  } finally { await ctx.close(); }
}

// Observe the real foreground renderer at the same hit frame in both settings.
async function hitFeedback(page) {
  return page.evaluate(() => {
    const s=grimRun.scene.scenes[0], g=s.foreground, rects=[];
    const oldStyle=g.fillStyle, oldRect=g.fillRect;
    let paint;
    g.fillStyle=function(color,alpha){paint=color;return oldStyle.call(this,color,alpha);};
    g.fillRect=function(x,y,w,h){rects.push({paint,x,y,w,h});return oldRect.call(this,x,y,w,h);};
    try { s.drawScene(); }
    finally { g.fillStyle=oldStyle; g.fillRect=oldRect; }
    const body=s.motionArt.body.find(v=>v.visible);
    return {washes:rects.filter(r=>r.x===0 && r.y===0 && r.w===s.width && r.h===s.height).map(r=>r.paint),
      edges:rects.filter(r=>r.w===4 && r.h===s.height*.28).length, opacity:body?.alpha,
      particles:s.fx.commandBuffer.length, hp:s.player.hp, rng:s.rng.state};
  });
}

async function endless(browser,h) {
  const ctx=await browser.newContext({viewport:phone,hasTouch:true,reducedMotion:'no-preference'});
  try {
    const page=await ctx.newPage(); await h.boot(page);
    await tap(page,'home-enter-btn');await tap(page,'start-btn');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];s.impactFeedback();s.blastFlashMs=420;s.fallFeedbackMs=1550;
      s.player.invulMs=1000;s.elapsed=2;s.frame=120;
    });
    const full=await hitFeedback(page);
    assert(full.washes.includes(0xff202c) && full.washes.includes(0xf6d78b) && full.washes.includes(0xef4969));
    assert.equal(full.edges,0); assert(Math.abs(full.opacity-.58)<.001); assert(full.particles>0);
    await page.emulateMedia({reducedMotion:'reduce'}); await expectPrefs(page,true,true);
    const quiet=await hitFeedback(page);
    assert.equal(quiet.washes.length,0);assert.equal(quiet.edges,2);assert(quiet.particles<full.particles);
    assert(Math.abs(quiet.opacity-.78)<.001);assert.equal(full.rng,quiet.rng);
    await page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.frame+=5;s.elapsed+=.09;});
    assert.equal((await hitFeedback(page)).opacity,quiet.opacity);

    await tap(page,'pause-btn');await page.locator('#god-mode-checkbox').check();await tap(page,'resume-btn');
    await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;s.drawScene=()=>{};
      try { for(let i=0;i<840;i++)s.update(0,1000/60); }
      finally {s.drawScene=draw;draw.call(s);}
    });
    await tap(page,'rewind-btn');
    assert.equal(await state(page),'rewinding');
    const overlay=await page.locator('#rewind-playback').evaluate(el=>({
      visible:!el.classList.contains('hidden'),mix:getComputedStyle(el).mixBlendMode,
      label:getComputedStyle(el.firstElementChild).animationName,background:getComputedStyle(el).backgroundColor
    }));
    assert.deepEqual(overlay,{visible:true,mix:'normal',label:'none',background:'rgb(23, 33, 50)'});
    await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],clip=s.rewindPlayback;
      const target=clip.target;s.playRewindFrame(clip.durationMs);
      if(s.player.x!==target.player.x || s.distance!==target.distance || s.state!=='playing')throw Error('Rewind failed to restore target');
    });
    assert.equal(await page.locator('#rewind-flash').isVisible(),false);
    console.log('Real hit overlays, steady Reaper, cosmetic particles and Endless Rewind passed.');
  } finally {await ctx.close();}
}

async function prism(browser,h) {
  const ctx=await browser.newContext({viewport:phone,hasTouch:true,reducedMotion:'no-preference'});
  try {
    const page=await ctx.newPage();await h.boot(page);
    await tap(page,'home-test-save');await tap(page,'home-enter-btn');await tap(page,'bosses-btn');
    await page.locator('#boss-grid [data-chapter="crystals"]').tap();await tap(page,'boss-battle');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign?.guardian?.mirrorDuel);
    await h.untilBossPhase(page,'pulse',10);
    const inspect=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],enc=s.campaign.encounter, g=enc.art.front;
      const strokes=[],original={};
      let stroke;
      for(const name of ['lineStyle','moveTo','lineTo']){
        original[name]=g[name];
        g[name]=function(...args){
          if(name==='lineStyle'){stroke={width:args[0],color:args[1],path:[]};strokes.push(stroke);}
          else if(stroke)stroke.path.push([name,...args]);
          return original[name].apply(this,args);
        };
      }
      try {enc.render();}finally{Object.assign(g,original);}
      return {lane:strokes.find(v=>v.width===10),caption:enc.art.caption.text,phase:s.campaign.guardian.phase};
    });
    const full=await inspect();assert(full.lane.path.length>=3);
    await tap(page,'pause-btn');await tap(page,'pause-visual');await choose(page,'flashes','reduced');
    await tap(page,'visual-done');await h.resume(page);await expectPrefs(page,false,true);
    const dim=await inspect();
    assert.equal(dim.phase,full.phase);assert.equal(dim.caption,full.caption);
    assert.equal(dim.lane.width,full.lane.width);assert.deepEqual(dim.lane.path,full.lane.path);
    assert.notEqual(dim.lane.color,full.lane.color);
    console.log('Prism live beam kept its path, width, phase and caption under reduced flashes.');
  } finally {await ctx.close();}
}

async function passages(browser,h) {
  const ctx=await browser.newContext({viewport:phone,hasTouch:true,reducedMotion:'no-preference'});
  try {
    const page=await ctx.newPage();await h.boot(page);
    await tap(page,'home-enter-btn');await tap(page,'menu-visual');await choose(page,'flashes','reduced');
    await tap(page,'visual-done');await tap(page,'campaign-btn');
    await page.locator('#campaign-primary').waitFor();
    const scenes=[['forest',false,'passage-sealed'],['forest',true,'passage-open'],
      ['crystals',true,'ashlands-passage'],['ashlands',true,'lava-passage'],
      ['lava',true,'final-realm-passage'],['finalRealm',true,'souls-crossing']];
    for(const [chapter,ending,name] of scenes){
      await page.evaluate(({chapter,ending})=>{
        const c=grimRun.scene.scenes[0].campaign;
        c.playStory(ending,()=>{window.finishedStills=(window.finishedStills||0)+1;c.chapters();},chapter);
      },{chapter,ending});
      const source=await page.locator('#forest-story-still img').evaluate(async img=>{await img.decode();return img.currentSrc;});
      assert(source.endsWith('/'+name+'-still.webp'));
      assert(await page.locator('#forest-story-caption').isVisible());
      if(chapter==='finalRealm'){
        await page.evaluate(()=>{
          const c=grimRun.scene.scenes[0].campaign;c.suspendEnding();c.resumeEnding();
          if(!document.getElementById('forest-story-film').paused)throw Error('Still resumed as video');
        });
        await page.waitForFunction(()=>window.finishedStills===6);
      }else await tap(page,'forest-story-skip');
    }
    assert.equal(await state(page),'campaignMenu');
    console.log('Six captioned passages decoded. Continue and timed finale settled each passage once.');
  }finally{await ctx.close();}
}

module.exports=async function(browser,h) {
  await controls(browser,h);
  assert.deepEqual(await forest(browser,h,true),await forest(browser,h,false));
  console.log('Seeded Forest inputs, wallet and exact interrupted attempt matched.');
  await endless(browser,h);await prism(browser,h);await passages(browser,h);
};
