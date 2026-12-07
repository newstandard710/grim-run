// Boot impacts and sole friction. The same material colors a plant, a landing and a slide.
(() => {
  'use strict';
  const rate = 22050;
  // Heel resonance (Hz), grit brightness, grain density per second, grain decay (ms), ringing partial (Hz).
  const surfaces = {
    forest:   [134, .29, 135, 12, 0],     // packed earth and leaf litter
    foothills:[183, .67, 205,  5, 0],     // loose gravel
    tundra:   [118, .14, 360,  8, 0],     // compressed powder
    caves:    [176, .40,  66,  4, 470],   // hollow rock
    crystals: [202, .60,  94,  5, 1186],  // a light glass edge over stone
    ashlands: [109, .19, 190, 16, 0],     // dry ash
    lava:     [146, .54,  85,  6, 347],   // hard basalt
    boss:     [165, .43,  60,  3, 685],   // iron at the Last Gate
    rubble:   [192, .72, 130,  7, 813]    // loose bone and stone
  };

  function makeBuffer(ctx, material, kind) {
    const [heel, brightness, density, decay, ring] = surfaces[material];
    const slide = kind === 'slide', land = kind === 'land';
    const length = slide ? .52 : land ? .21 : .135;
    const count = Math.ceil(length * rate), blend = slide ? Math.round(.035 * rate) : 0;
    const buffer = ctx.createBuffer(1, count, rate), pcm = buffer.getChannelData(0);
    const tail = new Float32Array(blend);
    let seed = heel * 53 + (slide ? 7 : land ? 13 : 0), grain = 0, bass = 0, grit = 0;
    const grainFade = Math.exp(-1000 / (decay * rate));
    for (let i = 0; i < count + blend; i++) {
      const t = i / rate;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const random = seed / 4294967296, noise = 2 * random - 1;
      grain = random < density / rate ? 1 : grain * grainFade;
      grit += brightness * (noise - grit);
      bass += .085 * (grit - bass);
      const texture = (grit - bass) * (.22 + grain) + .49 * bass;
      let sample;
      if (slide) {
        sample = .099 * texture * (.82 + .18 * Math.cos(2 * Math.PI * t / length));
      } else {
        const hit = Math.sin(2 * Math.PI * heel * t + 2.2 * (1 - Math.exp(-46 * t)));
        const sole = Math.exp(-t * (land ? 42 : 58));
        const roll = Math.exp(-Math.abs(t - (land ? .038 : .028)) * 68);
        const ringTail = ring ? .019 * Math.sin(2 * Math.PI * ring * t) * Math.exp(-39 * t) : 0;
        const edge = Math.min(1, t / .0025, (count - 1 - i) / (rate * .012));
        sample = edge * (land ? 1.5 : 1) * (.066 * hit * sole + .18 * texture * (sole + .65 * roll) + ringTail);
      }
      if (i < count) pcm[i] = sample;
      else tail[i - count] = sample;
    }
    // Splice the continuation into the beginning so long slides loop without a click.
    for (let i = 0; i < blend; i++) pcm[i] += (tail[i] - pcm[i]) * (1 - i / blend);
    return buffer;
  }

  class TerrainFoley {
    constructor(ctx, effects) {
      this.ctx = ctx;
      this.bus = ctx.createGain();
      this.bus.connect(effects);
      this.buffers = new Map();
      this.voices = new Set();
      this.drag = null;
      this.quietUntil = 0;
    }
    buffer(material, kind) {
      const key = material + '/' + kind;
      if (!this.buffers.has(key)) this.buffers.set(key, makeBuffer(this.ctx, material, kind));
      return this.buffers.get(key);
    }
    voice(material, kind) {
      const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
      source.buffer = this.buffer(material, kind);
      source.connect(gain).connect(this.bus);
      this.voices.add(source);
      source.onended = () => {
        source.disconnect(); gain.disconnect(); this.voices.delete(source);
      };
      return {source, gain, material};
    }
    contact(kind, material, weight = 1, farBoot = false) {
      const {source, gain} = this.voice(material, kind);
      source.playbackRate.value = farBoot ? 1.047 : .978;
      gain.gain.value = weight * (farBoot ? .87 : 1);
      source.start();
    }
    slide(material, speed = 1, age = 0) {
      if (!material && !this.drag) return;
      const now = this.ctx.currentTime;
      if (this.drag && this.drag.material !== material) {
        const {source, gain} = this.drag;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0, now, .004);
        source.stop(now + .024);
        this.drag = null;
      }
      if (!material) return;
      const pace = Math.max(.52, Math.min(1.55, speed));
      if (this.drag) {
        if (Math.abs(this.drag.source.playbackRate.value - pace) > .025) this.drag.source.playbackRate.value = pace;
        return;
      }
      this.drag = this.voice(material, 'slide');
      const {source, gain} = this.drag;
      source.loop = true;
      source.playbackRate.value = pace;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(1, now + .018);
      source.start(now, age % source.buffer.duration);
    }
    duck(seconds) {
      const now = this.ctx.currentTime, gain = this.bus.gain;
      this.quietUntil = Math.max(this.quietUntil, now + seconds);
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(.14, now, .004);
      gain.setTargetAtTime(1, this.quietUntil, .055);
    }
    stop() {
      this.drag = null;
      for (const source of this.voices) source.stop();
      this.voices.clear();
      const now = this.ctx.currentTime;
      this.quietUntil = now;
      this.bus.gain.cancelScheduledValues(now);
      this.bus.gain.setValueAtTime(1, now);
    }
  }
  window.GrimTerrainFoley = TerrainFoley;
})();
