// Forest Campaign music streams in once per track. A single shared AudioContext
// owns both the independent music bus and the existing action-sound bus.
const files = {lastGate:'last-gate.ogg',gatekeeper:'gatekeeper.ogg',causeway:'lava-causeway.ogg',colossus:'lava-colossus.ogg',march:'ashlands-march.ogg',keeper:'ashlands-keeper.ogg',gallery:'crystals-gallery.ogg',sentinel:'crystals-sentinel.ogg',descent:'caves-descent.ogg',brood:'caves-brood.ogg',crossing:'tundra-crossing.ogg',crown:'tundra-crown.ogg',climb:'foothills-climb.ogg',pursuit:'foothills-pursuit.ogg',walk:'forest-walk.ogg', guardian:'forest-guardian.ogg', victory:'forest-victory.ogg'};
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

  load(section, context) {
    return mix.loadTrack(new URL(files[section], import.meta.url), context);
  }

  prepareFinale(boss='guardian') {
    const context = window.GRIM_ACTION_AUDIO?.context;
    if (!context || !this.enabled) return;
    this.load(boss, context);
    this.load('victory', context);
  }

  select(section, position = 0, intensity = 0) {
    this.intensity = Math.max(0,Math.min(2,intensity));
    this.updateIntensity();
    this.position = Math.max(0, position);
    const context = window.GRIM_ACTION_AUDIO?.context;
    if (this.section === section && this.context === context) return;
    this.section = section;
    this.context = context;
    this.refresh();
  }

  refresh() {
    const context = this.context;
    const target = this.enabled ? this.section : null;
    if (target === this.target) return;
    this.target = target;
    const generation = this.generation = (this.generation || 0) + 1;
    if (this.voice) {
      const {source, gain} = this.voice;
      gain.gain.cancelAndHoldAtTime?.(context.currentTime);
      gain.gain.setTargetAtTime(0, context.currentTime, .009);
      source.stop(context.currentTime + (context.state === 'running' ? .045 : 0));
      this.voice = null;
    }
    this.stopTension();
    if (!target || !context) {
      this.target = null;
      return;
    }
    this.load(target, context).then(buffer => {
      if (generation !== this.generation || !this.enabled) return;
      if (!buffer) return;
      this.bus = mix.music.output(context);
      const loop = target !== 'victory';
      if (!loop && this.position >= buffer.duration) return;
      const source = context.createBufferSource(), gain = context.createGain();
      source.buffer = buffer;
      source.loop = loop;
      const now = context.currentTime;
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(1, now, .014);
      source.connect(gain).connect(this.bus);
      this.voice = {source, gain};
      if(target==='guardian')this.startTension(context,now);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (this.voice?.source === source) this.voice = null;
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
