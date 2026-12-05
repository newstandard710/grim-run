// The fallback for a cold bank is the first 220 ms of its actual first take.
// Keep the attack on the animation frame, even on a slow connection.
(() => {
  const base = new URL('bosses/', document.currentScript.src);
  const limit = 4;
  class BossFoley {
    constructor(context, output) {
      this.context = context;
      this.index = window.GRIM_BOSS_BANKS;
      this.cues = new Map();
      this.voices = new Set();
      this.heads = new Map();
      this.lastTake = new Map();
      for (const [chapter, bank] of Object.entries(this.index.banks)) {
        for (const [name, entry] of Object.entries(bank.cues)) {
          this.cues.set(name, {chapter, entry});
        }
      }
      this.bus = context.createDynamicsCompressor();
      this.bus.threshold.value = -10;
      this.bus.knee.value = 7;
      this.bus.ratio.value = 3.5;
      this.bus.attack.value = .004;
      this.bus.release.value = .12;
      this.bus.connect(output);
    }

    prepare(chapter) {
      if (chapter !== this.chapter) {
        this.stop();
        this.request?.abort();
        this.request = null;
        this.loading = null;
        this.buffer = null;
        this.retryAt = 0;
        this.chapter = chapter;
        this.heads.clear();
      }
      const bank = this.index.banks[chapter];
      if (!bank || this.buffer || performance.now() < this.retryAt) return;
      if (!this.loading) {
        const request = this.request = new AbortController();
        this.loading = fetch(new URL(bank.file, base), {signal:request.signal})
          .then(response => {
            if (!response.ok) throw Error('Boss audio unavailable');
            return response.arrayBuffer();
          })
          .then(bytes => this.context.decodeAudioData(bytes))
          .then(buffer => { if (this.request === request) this.buffer = buffer; })
          .catch(() => { if (this.request === request) this.retryAt = performance.now() + 4000; })
          .finally(() => { if (this.request === request) this.loading = null; });
      }
      return this.loading;
    }

    head(name, encoded) {
      if (!this.heads.has(name)) {
        const bytes = atob(encoded);
        const buffer = this.context.createBuffer(1, bytes.length, this.index.headRate);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < bytes.length; i++) {
          const value = (bytes.charCodeAt(i) << 24) >> 24;
          samples[i] = Math.sign(value) * Math.expm1(Math.abs(value) / 127 * Math.log(256)) / 255;
        }
        this.heads.set(name, buffer);
      }
      return this.heads.get(name);
    }

    // A voice owns both halves of an onset crossfade. Stopping the encounter
    // invalidates that voice before any pending network callback can use it.
    stopVoice(voice) {
      this.voices.delete(voice);
      const now = this.context.currentTime;
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setTargetAtTime(0, now, .002);
      for (const part of voice.parts) part.source.stop(now + .009);
    }

    stop() {
      for (const voice of this.voices) this.stopVoice(voice);
    }

    part(voice, buffer, offset, duration, fadeIn = false) {
      const audio = this.context, now = audio.currentTime;
      const source = audio.createBufferSource(), gain = audio.createGain();
      const part = {source, gain};
      source.buffer = buffer;
      source.playbackRate.value = voice.rate;
      if (fadeIn) {
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(1, now + .012);
      }
      source.connect(gain).connect(voice.gain);
      voice.parts.add(part);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        voice.parts.delete(part);
        if (!voice.parts.size) {
          this.voices.delete(voice);
          voice.gain.disconnect();
          voice.panner?.disconnect();
        }
      };
      source.start(now, offset, duration);
      return part;
    }

    play(name, position = 0) {
      const cue = this.cues.get(name);
      if (!cue) return;
      const {chapter, entry} = cue;
      const loading = this.prepare(chapter);
      const audio = this.context, now = audio.currentTime;
      if (this.voices.size >= limit) {
        let oldest;
        for (const voice of this.voices) {
          if (!oldest || voice.priority < oldest.priority) oldest = voice;
        }
        if (oldest.priority > entry.priority) return;
        this.stopVoice(oldest);
      }
      const previous = this.lastTake.get(name);
      const take = this.buffer
        ? (previous === undefined ? Math.floor(Math.random()*entry.takes)
          : (previous + 1 + Math.floor(Math.random()*(entry.takes-1))) % entry.takes)
        : 0;
      this.lastTake.set(name, take);
      const gain = audio.createGain();
      gain.gain.value = .96 + .06*Math.random();
      const panner = audio.createStereoPanner?.();
      if (panner) {
        panner.pan.value = Math.max(-1, Math.min(1, position)) * .53;
        gain.connect(panner).connect(this.bus);
      } else gain.connect(this.bus);
      const voice = {priority:entry.priority, parts:new Set(), gain, panner, rate:.97+.06*Math.random()};
      this.voices.add(voice);
      const offset = (entry.at + take*(entry.ms+this.index.gap))/1000;
      const duration = entry.ms/1000;
      if (this.buffer) {
        this.part(voice, this.buffer, offset, duration);
        return;
      }
      const head = this.head(name, entry.head);
      const attack = this.part(voice, head, 0, head.duration);
      loading?.then(() => {
        const time = audio.currentTime, elapsed = (time-now)*voice.rate;
        if (!this.buffer || !this.voices.has(voice) || elapsed >= head.duration-.018) return;
        attack.gain.gain.setValueAtTime(1, time);
        attack.gain.gain.linearRampToValueAtTime(0, time+.012);
        attack.source.stop(time+.014);
        this.part(voice, this.buffer, offset+elapsed, duration-elapsed, true);
      });
    }
  }
  window.GrimBossFoley = BossFoley;
})();
