'use strict';
const assert = require('node:assert/strict');

async function observe(page) {
  await page.evaluate(async () => {
    const audio = GRIM_ACTION_AUDIO, ctx = audio.context;
    const trace = window.transitionTrace = {cues:[], tracks:[]};
    let cue;
    for (const method of ['play','feedback']) {
      const original = audio[method].bind(audio);
      audio[method] = (...args) => {
        const previous = cue;
        cue = args[0];
        try { return original(...args); } finally { cue = previous; }
      };
    }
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
async function cueCount(page, name) {
  return page.evaluate(name => transitionTrace.cues.filter(id => id === name).length,name);
}
async function checkOffset(page, name, expected) {
  const offset = await page.evaluate(name => transitionTrace.tracks.findLast(t => t.section === name)?.offset,name);
  assert.ok(Math.abs(offset - expected) < .025, name + ' starts at ' + offset + ', expected ' + expected);
}

module.exports = {observe,score,levels,clearMeter,cueCount,checkOffset};
