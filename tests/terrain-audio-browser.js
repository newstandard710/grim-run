'use strict';
const assert = require('node:assert/strict');
const {observe, levels} = require('./audio-observer.js');
const chapters = {forest:'primary', foothills:'secondary', tundra:'tundra', caves:'caves',
  crystals:'crystals', ashlands:'ashlands', lava:'lava', boss:'final'};
const tap = (page, id) => page.locator('#' + id).tap();
const trace = page => page.evaluate(() => bootSounds.splice(0));

async function listen(page) {
  await page.evaluate(() => {
    const sources = new WeakMap(), sounds = window.bootSounds = [];
    const voice = GrimTerrainFoley.prototype.voice;
    GrimTerrainFoley.prototype.voice = function(material, kind) {
      const v = voice.call(this, material, kind);
      sources.set(v.source, {material, kind});
      return v;
    };
    let foreground;
    const play = GRIM_ACTION_AUDIO.play;
    GRIM_ACTION_AUDIO.play = function(name, ...args) {
      foreground = name;
      try { return play.call(this, name, ...args); } finally { foreground = null; }
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      const info = sources.get(this), s = grimRun.scene.scenes[0];
      if (info) {
        const event = {...info, x:s.player.x, grounded:s.player.grounded, sliding:s.player.sliding,
          loop:this.loop, rate:this.playbackRate.value, offset:args[1] || 0};
        sounds.push(event);
      }
      if (foreground === 'fire-warn') {
        window.testFireWarning = this.buffer;
        window.fireDuck = GRIM_ACTION_AUDIO.terrain.quietUntil - GRIM_ACTION_AUDIO.context.currentTime;
      }
      if (foreground === 'chasm-land') sounds.push({kind:'chasm', x:s.player.x});
      return start.apply(this,args);
    };
  });
}

// Record the heel strike against the actual painted pose after its simulation tick.
async function frames(page, count, ms = 1000/60) {
  return page.evaluate(({count,ms}) => {
    const s = grimRun.scene.scenes[0];
    for (let i=0; i<count; i++) {
      const n=bootSounds.length;
      s.update(0,ms);
      for(let j=n;j<bootSounds.length;j++) bootSounds[j].atlas=s.motionArt.state?.atlasFrame;
    }
    return {x:s.player.x, grounded:s.player.grounded, sliding:s.player.sliding, hp:s.player.hp};
  },{count,ms});
}

async function inputs(page, h, material, muted, hz) {
  const delta=1000/hz;
  await frames(page, Math.round(1.07*hz), delta);
  const steps=await trace(page);
  assert.deepEqual(steps.map(v=>v.kind),muted?[]:['step','step','step']);
  for(const [i,v] of steps.entries()) {
    assert.equal(v.material,material);
    assert.equal(v.grounded,true);
    const plant=(i+1)*48;
    assert(v.atlas>=plant&&v.atlas<=plant+6,JSON.stringify(v));
    assert.equal(v.rate>1,i%2===0,'alternating far and near boots');
  }
  await page.evaluate(()=>{for(let i=0;i<3;i++)grimRun.scene.scenes[0].drawScene();});
  assert.deepEqual(await trace(page),[],'redrawing the same pose is silent');
  await tap(page,'slide-btn');
  assert((await frames(page,3)).sliding);
  assert(!(await frames(page,12)).sliding);
  const slides=(await trace(page)).filter(v=>v.kind==='slide');
  assert.deepEqual(slides.map(v=>[v.material,v.grounded,v.loop]),muted?[]:[[material,true,true]]);
  assert.equal(await page.evaluate(()=>!!GRIM_ACTION_AUDIO.terrain?.drag),false);

  await tap(page,'jump-btn');
  assert(!(await frames(page,2)).grounded);
  await h.holdControl(page,'slide',async()=>{
    assert(!(await frames(page,5)).grounded);
    assert.deepEqual(await trace(page),[],'no scrape or footfalls during an aerial tuck');
    const hit=await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];
      for(let i=0;!s.player.grounded&&i<100;i++)s.update(0,1000/60);
      return [s.player.x,s.player.grounded,s.player.sliding];
    });
    assert.deepEqual(hit.slice(1),[true,true]);
    const touch=await trace(page);
    assert.deepEqual(touch.map(v=>v.kind).sort(),muted?[]:['land','slide']);
    assert(touch.every(v=>v.x===hit[0]&&v.material===material&&v.grounded));
  });
  await frames(page,18);
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.hp),3);
}

async function warningMix(page) {
  // Render the actual fire warning and the sliding boot into separate meter channels.
  // Their amplitudes can be compared at the same instant without microphone or host latency.
  return page.evaluate(async()=>{
    const ctx=new OfflineAudioContext(2,44100,44100), merge=ctx.createChannelMerger(2);
    merge.connect(ctx.destination);
    const ground=ctx.createGain(), threat=ctx.createGain();
    ground.connect(merge,0,0);threat.connect(merge,0,1);
    const boots=new GrimTerrainFoley(ctx,ground), warning=ctx.createBufferSource();
    warning.buffer=testFireWarning;warning.connect(threat);
    boots.slide('forest',1);
    const pause=ctx.suspend(.20), rendering=ctx.startRendering();
    await pause;
    boots.duck(warning.buffer.duration);warning.start();await ctx.resume();
    const rendered=await rendering, slide=rendered.getChannelData(0), fire=rendered.getChannelData(1);
    const rms=(data,a,b)=>{
      let sum=0;const band=data.subarray(Math.round(a*ctx.sampleRate),Math.round(b*ctx.sampleRate));
      for(const v of band)sum+=v*v;
      return Math.sqrt(sum/band.length);
    };
    return {before:rms(slide,.06,.18), under:rms(slide,.24,.36), warning:rms(fire,.24,.36), after:rms(slide,.83,.96)};
  });
}

async function endlessChecks(page,h,muted) {
  await trace(page);
  // The opening runway carries a fire patch through the normal warning path.
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],p=s.player;
    s.obstacles=[GRIM_CORE.obstacle('fire',p.x+345,p.y)];s.nextEncounterX=p.x+2000;
  });
  await tap(page,'slide-btn');await frames(page,3);
  assert.equal(await page.locator('#trail-warning').textContent(),'Flames ahead');
  if(!muted){
    assert(await page.evaluate(()=>fireDuck>=testFireWarning.duration-.02));
    const m=await warningMix(page);
    assert(m.before>.001&&m.after>.001&&m.under<m.before*.25&&m.under<m.after*.25,JSON.stringify(m));
    const db=20*Math.log10(m.warning/m.under);assert(db>18,JSON.stringify(m));
    console.log('Fire warning over sliding boot:',db.toFixed(1),'dB RMS');
  }
  await tap(page,'pause-btn');
  assert.equal(await page.evaluate(()=>!!GRIM_ACTION_AUDIO.terrain?.drag),false);
  await trace(page);await frames(page,12);assert.deepEqual(await trace(page),[]);
  await h.resume(page);await h.advance(page,'frames',194);
  await trace(page);

  for(const [meters,material] of [[1450,'foothills'],[3100,'tundra'],[5500,'caves'],[6400,'crystals'],[7500,'ashlands'],[8500,'lava']]){
    const entered=await page.evaluate(m=>{
      const s=grimRun.scene.scenes[0],u=GRIM_CONFIG.pxPerMeter,wanted=s.startX+m*u;
      // Sample a full stride of solid ground. The regular teleport also accepts short gap banks.
      const segment=s.terrain.segments.find(v=>v.kind==='ground'&&Math.max(v.start+30,wanted)+250<v.end);
      return segment&&s.moveToDistance((Math.max(segment.start+30,wanted)-s.startX)/u);
    },meters);
    assert(entered,'safe Endless runway at '+meters);
    await frames(page,28);
    const steps=(await trace(page)).filter(v=>v.kind==='step').map(v=>v.material);
    if(muted)assert.deepEqual(steps,[]);
    else assert(steps.length>0&&steps.every(m=>m===material),meters+'m '+JSON.stringify(steps));
  }

  // Touch down on the real one-way shrine ledge. ID 0 is a supported platform.
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],p=s.player,ledge=s.soulPlatform[0];
    s.moveToDistance(4814);
    Object.assign(p,{x:ledge.x+8,y:ledge.y-1,velocityY:380,grounded:false,onSoulPlatform:false});
  });
  await frames(page,1);
  assert.deepEqual((await trace(page)).map(v=>[v.kind,v.material]),muted?[]:[['land','caves']]);
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.onSoulPlatform),0);

  // Place the runner on a generated far bank with a genuinely crossed open gap.
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],p=s.player,g=s.terrain.segments.find(v=>v.kind==='gap');
    const x=g.end+10;Object.assign(p,{x,y:s.terrain.groundAt(x)-1,velocityY:380,grounded:false,onSoulPlatform:false,crossingGapEnd:g.end});
  });
  await frames(page,1);
  assert.deepEqual((await trace(page)).map(v=>v.kind),muted?[]:['chasm']);
  assert.equal(await page.locator('#trail-result').textContent(),'Chasm cleared');
}

async function reopenSlide(page,h) {
  await tap(page,'slide-btn');await frames(page,3);
  const position=()=>page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],p=s.player;
    return [p.x,p.slideMs,p.hp,s.meta.souls];
  });
  const before=await position();
  await tap(page,'pause-btn');await tap(page,'campaign-save-menu');
  const {width,height}=page.viewportSize();await page.setViewportSize({width:height,height:width});
  await h.boot(page);await listen(page);await h.openChapters(page);
  await tap(page,'campaign-primary');await page.locator('#pause-screen').waitFor();
  assert.deepEqual(await position(),before);assert.deepEqual(await trace(page),[]);
  await h.resume(page);await frames(page,1);
  const resumed=await trace(page);
  assert.deepEqual(resumed.map(v=>v.kind),['slide']);
  assert(resumed[0].offset>=before[1]/1000,'resume the existing ground drag at its saved age');
  await frames(page,15);assert.equal(await page.evaluate(()=>!!GRIM_ACTION_AUDIO.terrain?.drag),false);
}

module.exports=async function(browser,h){
  const cases=[...Object.keys(chapters),'endless','quiet-forest','quiet-endless'];
  for(const [i,name] of cases.entries()){
    const muted=name.startsWith('quiet-'),chapter=name.replace('quiet-',''),endless=chapter==='endless';
    const ctx=await browser.newContext({hasTouch:true,viewport:i%2?{width:832,height:768}:{width:344,height:882},
      ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
    const errors=[];ctx.on('weberror',e=>errors.push(e.error().message));
    try{
      await ctx.addInitScript(muted=>{
        if(!location.protocol.startsWith('http'))return;
        localStorage.setItem('grimRun.actionSoundsMuted',muted?'1':'0');
        localStorage.setItem('grimRun.musicMuted','1');
      },muted);
      const page=await ctx.newPage();await h.boot(page);await listen(page);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas'),process.env.GRIM_RENDERER||'canvas');
      await page.evaluate(()=>{
        const names=['forest','foothills','tundra','caves','crystals','ashlands','lava','finalRealm'];
        localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify(Object.fromEntries(names.map(n=>[n,{cleared:true}]))));
        for(const n of names)localStorage.setItem(n==='forest'?'grim-run-forest-opening-seen-v1':'grim-run-'+n+'-intro-seen','1');
      });
      if(endless){await tap(page,'home-enter-btn');await tap(page,'start-btn');}
      else {await h.openChapters(page);await tap(page,'campaign-'+chapters[chapter]);}
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await observe(page);
      await inputs(page,h,endless?'forest':chapter,muted,i%2?30:60);
      await levels(page,!muted,false);
      if(endless)await endlessChecks(page,h,muted);
      if(name==='forest')await reopenSlide(page,h);
      assert.deepEqual(errors,[]);
      console.log(chapter,muted?'muted':'audible','contact frames, slide and landing passed');
    }finally{await ctx.close();}
  }
};
