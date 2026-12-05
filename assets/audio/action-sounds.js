// Short original synthesized cues. All times are in seconds and pitches in Hz.
(() => {
  const voices = {
    jump:   ['sine', 195, 425, .105, .12],
    land:   ['triangle', 138, 62, .085, .18],
    rush:   ['triangle', 560, 126, .095, .085],
    cut:    ['sawtooth', 315, 82, .075, .11],
    plant:  ['triangle', 410, 215, .11, .09],
    bat:    ['sine', 820, 1160, .12, .08],
    imp:    ['sawtooth', 140, 295, .15, .075],
    impact: ['triangle', 345, 175, .07, .11],
    defeat: ['triangle', 245, 66, .14, .13],
    silk:   ['triangle', 730, 240, .125, .065],
    knot:   ['sine', 660, 990, .115, .19],
    damage: ['triangle', 182, 46, .21, .20]
  };
  const key = 'grimRun.actionSoundsMuted';
  let muted = false;
  try { muted = localStorage.getItem(key) === '1'; } catch {}
  const toggle = document.getElementById('mute-actions');
  toggle.checked = muted;
  let context, output, bladeSwing, cueBuffers, playing = false;
  const active = new Set();
  // Bake a mono swish once on audio unlock. The passing blade pushes air first,
  // then its edge hisses and rings briefly as it reaches the active cut.
  function makeBladeSwing(audio) {
    const rate = 24000, duration = .235;
    const buffer = audio.createBuffer(1, Math.round(rate * duration), rate);
    const samples = buffer.getChannelData(0);
    let air = 0, rumble = 0, edge = 0;
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate;
      const pass = t < .072 ? (t / .072) ** 1.4 : Math.exp(-35 * (t - .072));
      const noise = Math.random() * 2 - 1;
      air += (.14 + .36 * pass) * (noise - air);
      rumble += .065 * (air - rumble);
      // The edge has a brighter, shorter scrape and three quiet steel resonances.
      const edgeTime = Math.max(0, t - .044);
      const scrape = (1 - Math.exp(-95 * edgeTime)) * Math.exp(-29 * edgeTime);
      edge += .76 * (noise - edge);
      const phase = 2 * Math.PI * edgeTime;
      const ring = Math.sin(phase * 1847) + .65 * Math.sin(phase * 3023) + .36 * Math.sin(phase * 4379);
      const fade = Math.min(1, (samples.length - 1 - i) / (rate * .012));
      samples[i] = fade * (.32 * pass * (air - rumble) + scrape * (.13 * (edge - air) + .030 * ring));
    }
    return buffer;
  }

  const guardianSpecs={
    'sweep-wind':[.52,85,185,.12,.25], 'sweep-strike':[.38,115,43,.6,.47],
    'lash-wind':[.34,140,220,.2,.26], 'lash-strike':[.26,190,66,.72,.38],
    'roots-wind':[.58,47,91,.36,.27], 'roots-strike':[.44,96,39,.65,.48],
    'slam-wind':[.66,61,133,.18,.29], 'slam-strike':[.65,65,27,.74,.58],
    'canopy-wind':[.64,185,91,.6,.25], 'canopy-strike':[.72,108,37,.83,.44],
    'advance-wind':[.38,70,53,.33,.20], 'advance-strike':[.30,56,34,.42,.27],
    'step':[.23,72,31,.55,.32], 'bark':[.19,173,63,.86,.34],
    'stagger':[.55,114,36,.74,.38], 'phase':[.88,49,114,.44,.4],
    'fall':[1.15,65,24,.82,.52],
    'hart-paw':[.35,145,78,.7,.37], 'hart-hoof':[.41,94,35,.78,.53],
    'hart-call':[.64,184,286,.22,.29], 'hart-leap':[.31,172,57,.87,.33],
    'hart-twang':[.38,540,238,.16,.38], 'hart-catch':[.56,187,38,.87,.52],
    'hart-split':[.25,338,88,.76,.4], 'hart-release':[1.04,240,514,.18,.37],
    'stone-grind':[.71,68,112,.91,.51], 'stone-knock':[.37,295,177,.46,.42],
    'stone-heave':[.48,104,32,.83,.53], 'stone-swing':[.38,190,67,.95,.41],
    'stone-crack':[.29,540,187,.64,.47], 'stone-break':[1.02,133,30,.88,.59],
    'brood-pluck':[.35,486,281,.17,.30], 'brood-rush':[.26,204,53,.90,.38],
    'brood-land':[.43,83,32,.72,.54], 'brood-snap':[.32,935,212,.56,.46],
    'brood-crack':[.22,364,97,.74,.43], 'brood-molt':[.72,133,41,.81,.52],
    'frost-rake':[.48,258,108,.43,.32], 'frost-halo':[.54,514,775,.10,.28],
    'frost-cast':[.32,410,154,.78,.38], 'frost-turn':[.39,367,833,.13,.31],
    'frost-open':[.63,445,562,.07,.26], 'frost-crack':[.33,845,170,.48,.43],
    'frost-break':[.93,520,82,.63,.45],
    'prism-lower':[.48,392,196,.16,.29], 'prism-lift':[.48,392,784,.12,.29],
    'prism-beam':[.22,880,350,.49,.36], 'prism-chime':[.35,660,668,.04,.24],
    'prism-turn':[.29,212,326,.38,.32], 'prism-bank':[.49,485,970,.09,.29],
    'prism-release':[.54,680,225,.22,.33], 'prism-crack':[.28,744,182,.55,.42],
    'prism-break':[.92,574,84,.64,.52],
    'cinder-bell':[.52,302,246,.12,.35], 'cinder-cast':[.34,139,71,.78,.38],
    'cinder-catch':[.24,536,300,.25,.32], 'cinder-vent':[.65,105,38,.88,.49],
    'cinder-quench':[.47,580,79,.75,.39], 'cinder-break':[.37,275,61,.64,.45],
    'cinder-fall':[1.1,152,35,.72,.50],
    'basalt-wind':[.81,50,112,.89,.41], 'basalt-break':[.67,92,32,.94,.56],
    'basalt-plant':[.51,121,50,.73,.43], 'basalt-board':[.18,275,153,.35,.26],
    'basalt-knock':[.33,398,185,.47,.39], 'basalt-keystone':[.56,632,205,.60,.45],
    'basalt-fall':[1.22,115,25,.86,.53],
    'gate-bell':[.76,318,210,.14,.33], 'gate-unlock':[.28,664,397,.28,.35],
    'gate-chain':[.74,142,194,.78,.36], 'gate-swing':[.44,156,55,.76,.47],
    'gate-close':[.76,104,37,.83,.44], 'gate-plant':[.29,200,64,.71,.40],
    'gate-crash':[.66,236,42,.86,.50], 'gate-shatter':[.62,570,165,.56,.45],
    'gate-release':[1.24,258,599,.17,.45]
  };
  function makeGuardianSound(audio,name){
    const [seconds,start,end,roughness,amp]=guardianSpecs[name],rate=24000;
    const buffer=audio.createBuffer(1,Math.ceil(rate*seconds),rate),samples=buffer.getChannelData(0);
    let seed=0x739dc1,low=0,mid=0,phase=0;
    const rising=name.endsWith('-wind')||name==='stone-grind';
    for(let i=0;i<samples.length;i++){
      const t=i/rate,u=t/seconds;
      seed=(Math.imul(seed,1664525)+1013904223)|0;
      const noise=(seed>>>0)/2147483648-1;
      low+=.06*(noise-low);mid+=.24*(noise-mid);
      const freq=start*Math.pow(end/start,u);phase+=2*Math.PI*freq/rate;
      const attack=Math.min(1,t/(rising?.09:.012));
      const env=attack*(rising?(.2+.8*u)*Math.min(1,(1-u)*9):Math.exp(-4.6*u))*Math.min(1,(1-u)*20);
      const crack=(mid-low)*(name==='bark'?1.6:1)+low*1.5;
      const body=name.startsWith('frost-')
        ? Math.sin(phase)+.42*Math.sin(phase*2.71)*Math.exp(-3*u)+.23*Math.sin(phase*4.18)*Math.exp(-6*u)
        : Math.sin(phase)+.27*Math.sin(phase*1.97)+.13*Math.sin(phase*3.06);
      const glass=name.startsWith('prism-') ? .30*Math.sin(phase*2.76)*Math.exp(-4*u)+.18*Math.sin(phase*5.40)*Math.exp(-8*u) : 0;
      let grain=1;
      if(name==='brood-pluck'||name==='brood-snap')grain=.62+.38*Math.cos(phase*.034);
      if(name==='brood-molt')grain=.54+.58*Math.pow(Math.sin(t*38),4);
      if(name==='hart-hoof'||name==='hart-catch')grain=.62+(t>.095?2.3*Math.exp(-(t-.095)*28):0);
      if(name==='hart-twang'||name==='hart-call')grain=.76+.23*Math.cos(phase*.071);
      if(name==='gate-chain')grain=.5+.75*Math.sin(t*52)**4;
      if(name==='cinder-bell'||name==='cinder-catch'||name==='gate-bell')grain=.85+.32*Math.cos(phase*.12);
      if(name==='cinder-vent'||name==='cinder-quench')grain=.7+.55*Math.sin(t*49)**2;
      if(name==='basalt-break'||name==='basalt-fall')grain=.50+.80*Math.cos(t*24)**4;
      if(name==='stone-grind')grain=.62+.38*Math.sin(phase*.22)**2;
      if(name==='stone-knock'||name==='stone-break'){
        // Two slate plates knock together as the elbow locks. On defeat the
        // keystone splits first and the loose slabs reach the ground later.
        const echo=t-(name==='stone-knock'?.13:.34);
        grain=.7+(echo>0?3.8*Math.exp(-echo*34):0);
      }
      samples[i]=amp*env*grain*((body+glass)*(1-roughness)*.54+crack*roughness*1.7);
    }
    return buffer;
  }

  // Tuned glass and water at the crossing; struck iron and a short brass roll in the mint.
  const vendorNotes={
    wick:[.59,659,.008,.21],water:[.44,392,.13,.16],step:[.23,246,.28,.16],
    star:[.80,988,.01,.20],chain:[.33,219,.29,.16],
    strike:[.51,126,.73,.40],bounce:[.25,884,.15,.16],catch:[.47,583,.22,.23]
  };
  function makeVendorSound(audio,name){
    const [length,hz,rough,volume]=vendorNotes[name],rate=24000;
    const buffer=audio.createBuffer(1,Math.ceil(length*rate),rate),samples=buffer.getChannelData(0);
    const iron=name==='strike'||name==='chain';
    let seed=3719,low=0;
    for(let i=0;i<samples.length;i++){
      const t=i/rate,u=t/length;
      seed=(Math.imul(seed,1664525)+1013904223)|0;
      const noise=(seed>>>0)/2147483648-1;
      low+=.21*(noise-low);
      const phase=2*Math.PI*hz*t;
      const ring=Math.sin(phase)+.50*Math.sin(phase*(iron?2.73:1.998))*Math.exp(-4*u)
        +.27*Math.sin(phase*(iron?5.18:3.02))*Math.exp(-6*u);
      const hit=rough*(low+1.4*(noise-low))*Math.exp(-t*(iron?55:86));
      const tail=ring*Math.exp(-u*(name==='star'?4:6));
      samples[i]=volume*Math.min(1,t/.004,(1-u)*22)*(tail+hit);
    }
    return buffer;
  }

  function track(source, envelope) {
    active.add(source);
    source.onended = () => {
      active.delete(source);
      source.disconnect();
      envelope?.disconnect();
    };
  }
  function silence() {
    for (const source of active) source.stop();
    active.clear();
  }
  function unlock(event) {
    if (!event.isTrusted || document.hidden) return;
    if (muted && !document.getElementById('music-settings')?.dataset.available) return;
    try {
      if (!context) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        context = new Audio();
        output = context.createGain();
        output.gain.value = .68;
        output.connect(context.destination);
        bladeSwing = makeBladeSwing(context);
        cueBuffers = new Map();
      }
      if (context.state !== 'running') context.resume().catch(() => {});
    } catch { /* Gameplay can continue when device audio is unavailable. */ }
  }
  for (const event of ['pointerup', 'keydown']) document.addEventListener(event, unlock, true);
  toggle.addEventListener('change', event => {
    muted = toggle.checked;
    if (muted) silence(); else unlock(event);
    try { localStorage.setItem(key, muted ? '1' : '0'); } catch {}
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) silence(); });
  window.GRIM_ACTION_AUDIO = {
    get context() { return context; },
    setPlaying(value) {
      playing = value;
      if (!value) silence();
    },
    play(name) {
      if (!playing || muted || document.hidden || context?.state !== 'running') return;
      if (name === 'swing') {
        const blade = context.createBufferSource();
        blade.buffer = bladeSwing;
        blade.playbackRate.value = .97 + .06 * Math.random();
        blade.connect(output);
        track(blade);
        blade.start();
        return;
      }
      if(name.startsWith('guardian-')||name.startsWith('vendor-')){
        const vendor=name.startsWith('vendor-'),id=name.slice(vendor?7:9);
        if(!(vendor?vendorNotes:guardianSpecs)[id])return;
        if(!cueBuffers.has(name))cueBuffers.set(name,vendor?makeVendorSound(context,id):makeGuardianSound(context,id));
        const source=context.createBufferSource();
        source.buffer=cueBuffers.get(name);source.connect(output);track(source);source.start();return;
      }
      if(!voices[name])return;
      const [type, start, end, length, volume] = voices[name];
      const oscillator = context.createOscillator(), envelope = context.createGain();
      const now = context.currentTime;
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(start, now);
      oscillator.frequency.exponentialRampToValueAtTime(end, now + length);
      envelope.gain.setValueAtTime(.0001, now);
      envelope.gain.exponentialRampToValueAtTime(volume, now + .005);
      envelope.gain.exponentialRampToValueAtTime(.0001, now + length);
      oscillator.connect(envelope);
      envelope.connect(output);
      track(oscillator, envelope);
      oscillator.start(now);
      oscillator.stop(now + length);
    }
  };
})();
