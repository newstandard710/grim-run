'use strict';
const assert = require('node:assert/strict');

async function observe(page) {
  await page.evaluate(() => {
    // Tie each real Web Audio source to the action that started it. Counting
    // calls alone would also count muted effects and silently discarded voices.
    const api = GRIM_ACTION_AUDIO, starts = [], calls = [], active = new Set();
    let current;
    for (const method of ['play','feedback']) {
      const original = api[method].bind(api);
      api[method] = (name,...args) => {
        current = name; calls.push(name);
        try { return original(name,...args); } finally { current = null; }
      };
    }
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      if (current && this.buffer) {
        active.add(this);
        this.addEventListener('ended', () => active.delete(this), {once:true});
        const pcm = this.buffer.getChannelData(0);
        let peak = 0;
        for (const sample of pcm) peak = Math.max(peak,Math.abs(sample));
        starts.push({name:current,peak,duration:this.buffer.duration});
      }
      return start.apply(this,args);
    };
    window.cueAudit = {calls,starts,active};
  });
}

async function failWrites(page,key,method='setItem') {
  await page.evaluate(({key,method})=>{
    const write = Storage.prototype[method];
    Storage.prototype[method] = function(k,...args) {
      if(k===key)throw new DOMException('Storage full','QuotaExceededError');
      return write.call(this,k,...args);
    };
    window.releaseWrites = () => { Storage.prototype[method]=write; };
  },{key,method});
}

async function readable(page,id,text) {
  const report=await page.locator('#'+id).evaluate(el=>{
    const b=el.getBoundingClientRect();
    return {text:el.textContent,visible:b.width>0 && b.left>=0 && b.right<=innerWidth && b.top>=0 && b.bottom<=innerHeight};
  });
  assert.deepEqual(report,{text,visible:true},id);
}

module.exports={observe,failWrites,readable};
