// Each recording decodes once, on the same AudioContext as the effects bus.
const files = {
  walk:'forest-walk.ogg', guardian:'forest-guardian.ogg', victory:'forest-victory.ogg',
  climb:'foothills-climb.ogg', pursuit:'foothills-pursuit.ogg',
  crossing:'tundra-crossing.ogg', crown:'tundra-crown.ogg',
  descent:'caves-descent.ogg', brood:'caves-brood.ogg',
  gallery:'crystals-gallery.ogg', sentinel:'crystals-sentinel.ogg',
  march:'ashlands-march.ogg', keeper:'ashlands-keeper.ogg',
  causeway:'lava-causeway.ogg', colossus:'lava-colossus.ogg',
  lastGate:'last-gate.ogg', gatekeeper:'gatekeeper.ogg', soulsCrossing:'souls-crossing.ogg',
  lantern:'lantern-crossing.ogg', mint:'brass-mint.ogg',
  shrine:'summit-reliquary.ogg', portal:'underworld-descent.ogg'
};
const urls = Object.fromEntries(Object.entries(files).map(([section, file]) => [section, new URL(file, import.meta.url)]));
const oneShots = new Set(['shrine', 'portal', 'victory', 'soulsCrossing']);
const mute = document.getElementById('mute-music');
const volume = document.getElementById('music-volume');
const mix = window.GRIM_SOUND_MIX;

export class ForestScore {
  constructor() {
    this.section = null;
    this.position = 0;
    this.intensity = 0;
    this.onSettings = () => this.refresh();
    mute.addEventListener('change', this.onSettings);
    volume.addEventListener('input', this.onSettings);
    this.onVisibility = () => { if (document.hidden) this.select(null); };
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  get enabled() { return Boolean(mix?.music.enabled) && !document.hidden; }

  prepare(section) {
    const context = window.GRIM_ACTION_AUDIO?.context;
    if (context && this.enabled) return mix.loadTrack(urls[section], context);
  }

  prepareFinale(boss='guardian') {
    this.prepare(boss);
    this.prepare('victory');
    if (boss === 'gatekeeper') this.prepare('soulsCrossing');
  }

  select(section, position = 0, intensity = 0) {
    if (this.intensity !== intensity) {
      this.intensity = Math.max(0, Math.min(2, intensity));
      this.updateIntensity();
    }
    this.position = Math.max(0, position);
    this.section = section;
    this.context = window.GRIM_ACTION_AUDIO?.context;
    this.refresh();
  }

  fadeOut(voice, duration) {
    if (!voice) return;
    const {source, gain} = voice, now = gain.context.currentTime;
    const end = now + (gain.context.state === 'running' ? duration : 0);
    const level = gain.gain;
    if (level.cancelAndHoldAtTime) level.cancelAndHoldAtTime(now);
    else {
      const current = level.value;
      level.cancelScheduledValues(now);
      level.setValueAtTime(current, now);
    }
    level.linearRampToValueAtTime(0, end);
    source.stop(end);
  }

  quiet() {
    this.fadeOut(this.retiring, .025);
    this.fadeOut(this.voice, .025);
    this.retiring = this.voice = null;
    this.stopTension();
  }

  refresh() {
    const context = this.context;
    const target = this.enabled && context ? this.section : null;
    if (target === this.target && !(this.retryAt && performance.now() >= this.retryAt)) return;
    this.target = target;
    this.retryAt = 0;
    const generation = this.generation = (this.generation || 0) + 1;
    if (!target) { this.quiet(); return; }
    // Keep the outgoing arrangement until its replacement is decoded. A skip,
    // mute, pause or a newer scene invalidates the pending handoff.
    this.prepare(target).then(buffer => {
      if (generation !== this.generation || !this.enabled) return;
      if (!buffer) {
        this.quiet();
        this.retryAt = performance.now() + 4000;
        return;
      }
      const loop = !oneShots.has(target);
      if (!loop && this.position >= buffer.duration) { this.quiet(); return; }
      const now = context.currentTime, overlap = this.voice ? .28 : .045;
      this.fadeOut(this.retiring, 0);
      this.retiring = this.voice;
      this.fadeOut(this.retiring, overlap);
      this.stopTension();
      this.bus = mix.music.output(context);
      const source = context.createBufferSource(), gain = context.createGain();
      source.buffer = buffer;
      source.loop = loop;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(1, now + overlap);
      source.connect(gain).connect(this.bus);
      const voice = this.voice = {section:target, source, gain};
      if (target === 'guardian') this.startTension(context, now);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (this.voice === voice) this.voice = null;
        if (this.retiring === voice) this.retiring = null;
      };
      source.start(now, loop ? this.position % buffer.duration : this.position);
    });
  }

  // A non-tonal low forest rumble and high rushing wind build beneath the
  // existing score without imposing an unrelated tempo or key.
  startTension(context,now){
    const rate=24000,length=rate*6;
    if(!this.tensionBuffer){
      this.tensionBuffer=context.createBuffer(1,length,rate);
      const data=this.tensionBuffer.getChannelData(0);
      let seed=0x5a421,low=0,mid=0;
      for(let i=0;i<length;i++){
        seed=(Math.imul(seed,1664525)+1013904223)|0;
        const n=(seed>>>0)/2147483648-1;
        low+=.018*(n-low);mid+=.12*(n-mid);
        const u=i/length,edge=Math.min(1,i/900,(length-i-1)/900);
        const swell=.55+.30*Math.sin(u*Math.PI*4)+.15*Math.sin(u*Math.PI*10);
        data[i]=edge*swell*(low*.9+(mid-low)*.25);
      }
    }
    const source=context.createBufferSource(),gain=context.createGain();
    source.buffer=this.tensionBuffer;source.loop=true;gain.gain.value=0;
    source.connect(gain).connect(this.bus);source.start(now,this.position%6);
    source.onended=()=>{source.disconnect();gain.disconnect();};
    this.tension={source,gain};this.updateIntensity();
  }
  updateIntensity(){
    if(!this.tension||!this.context)return;
    const value=this.intensity===2?.85:this.intensity===1?.40:0;
    this.tension.gain.gain.setTargetAtTime(value,this.context.currentTime,.4);
  }
  stopTension(){
    if(!this.tension)return;
    const {source,gain}=this.tension;this.tension=null;
    const now=this.context.currentTime;
    gain.gain.setTargetAtTime(0,now,.02);
    source.stop(now + (this.context.state === 'running' ? .1 : 0));
  }

  dispose() {
    this.select(null);
    document.removeEventListener('visibilitychange', this.onVisibility);
    mute.removeEventListener('change', this.onSettings);
    volume.removeEventListener('input', this.onSettings);
  }
}

// Shared by Endless and the lazily loaded Campaign.
export const gameScore = mix.score = new ForestScore();
