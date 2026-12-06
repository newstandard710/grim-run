'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname,'../assets/audio');
const requests = [];
const events = {};
const toggle = {checked:false,addEventListener:(_,fn)=>{toggle.change=fn;}};
const document = {hidden:false,currentScript:{src:'https://example.org/grim-run/assets/audio/boss-foley.js'},
  getElementById:id=>id==='mute-actions'?toggle:{addEventListener(){}},
  addEventListener:(name,fn)=>{events[name]=fn;}};
const mix = {effects:{get enabled(){return !toggle.checked;},output:context=>context.createGain()},music:{enabled:true}};
const env = {window:{GRIM_SOUND_MIX:mix}, document, AbortController, URL, performance, atob,
  fetch:(url,opts)=>new Promise(resolve=>requests.push({url,opts,resolve}))};
for (const file of ['bosses/index.js','boss-foley.js','action-sounds.js'])
  vm.runInNewContext(fs.readFileSync(path.join(root,file),'utf8'),env,{filename:file});
const {banks,gap,headRate} = env.window.GRIM_BOSS_BANKS;
assert.equal(Object.keys(banks).length,8);
const names = new Set(), heads = new Set();
for (const {file,cues} of Object.values(banks)) {
  const [name,version] = file.split('?v=');
  const bytes = fs.readFileSync(path.join(root,'bosses',name));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex').slice(0,12),version);
  let next = 0;
  for (const [key,entry] of Object.entries(cues)) {
    assert(!names.has(key) && !heads.has(entry.head));
    names.add(key); heads.add(entry.head);
    assert.equal(entry.at,next);
    assert(entry.takes>=2 && entry.priority>=1 && entry.priority<=3);
    const onset = Buffer.from(entry.head,'base64');
    assert.equal(onset.length,Math.round(headRate*.22));
    assert(onset.some(x=>x>4 && x<251),key+' has an audible cold onset');
    next += entry.takes*(entry.ms+gap);
  }
}

function param() { return {setValueAtTime(){},linearRampToValueAtTime(){},cancelScheduledValues(){},setTargetAtTime(){}}; }
function node() { return {gain:param(),pan:param(),connect(next){return next;},disconnect(){}}; }
class Audio {
  constructor() { this.state='running'; this.currentTime=0; this.sources=[]; this.destination=node(); }
  addEventListener() {}
  createGain() { return node(); }
  createStereoPanner() { return node(); }
  createDynamicsCompressor() { return Object.assign(node(),{threshold:param(),ratio:param(),attack:param(),release:param(),knee:param()}); }
  createBuffer(_,size,rate) { const data=new Float32Array(size); return {duration:size/rate,getChannelData:()=>data}; }
  createBufferSource() {
    const s=Object.assign(node(),{playbackRate:{},start(...args){this.args=args;},stop(){this.stopped=true;}});
    this.sources.push(s); return s;
  }
  decodeAudioData() { return Promise.resolve({duration:80}); }
}
function finish(req,ok=true) { req.resolve({ok,arrayBuffer:async()=>new ArrayBuffer(8)}); }
(async()=>{
  const act=env.window.GRIM_ACTION_AUDIO;
  env.window.AudioContext=Audio;
  act.setPlaying(true);
  act.play('guardian-hart-call');
  assert.equal(act.context,undefined);
  events.pointerup({isTrusted:true});
  const audio=act.context;
  const loading=act.prepareBoss('forest');
  act.play('guardian-hart-call',-1);
  assert.equal(audio.sources.length,1);
  assert.equal(audio.sources[0].buffer.duration,.22);
  audio.currentTime=.075;
  finish(requests.at(-1));
  await loading;
  const tail=audio.sources.at(-1);
  assert.equal(audio.sources.length,2);
  const base=banks.forest.cues['hart-call'].at/1000;
  assert(tail.args[1]>base+.07 && tail.args[1]<base+.08,'continues at the correct playhead');
  act.play('guardian-hart-call');
  const second=audio.sources.at(-1).args[1];
  act.play('guardian-hart-call');
  assert.notEqual(second,audio.sources.at(-1).args[1],'distinct adjacent takes');

  const toGate=act.prepareBoss('finalRealm');
  act.play('guardian-gate-bell');
  const paused=audio.sources.length;
  act.setPlaying(false);
  finish(requests.at(-1)); await toGate;
  assert.equal(audio.sources.length,paused,'no tail after pause');
  act.play('guardian-gate-bell');
  assert.equal(audio.sources.length,paused);
  act.setPlaying(true);
  for(let i=0;i<12;i++) act.play('guardian-gate-bell');
  assert(audio.sources.filter(s=>!s.stopped).length<=4);

  toggle.checked=true;toggle.change({isTrusted:true});
  const silent=audio.sources.length;
  act.play('guardian-gate-close'); assert.equal(audio.sources.length,silent);
  assert(audio.sources.every(s=>s.stopped));
  toggle.checked=false;toggle.change({isTrusted:true});
  const stone=act.prepareBoss('foothills'), stoneRequest=requests.at(-1);
  const brood=act.prepareBoss('caves'), broodRequest=requests.at(-1);
  assert(stoneRequest.opts.signal.aborted);
  finish(broodRequest,false); await brood;
  finish(stoneRequest); await stone;
  act.play('guardian-brood-pluck');
  assert.equal(audio.sources.at(-1).buffer.duration,.22,'failed bank still plays the correct local onset');
  assert.equal(requests.at(-1),broodRequest,'failed download has a retry cooldown');
  document.hidden=true;events.visibilitychange();
  const hidden=audio.sources.length;
  act.play('guardian-brood-rush'); assert.equal(audio.sources.length,hidden);
  assert(audio.sources.every(s=>s.stopped));
  console.log(names.size+' unique boss cues: asset ranges, takes, cold onset, priority, mute, pause, visibility and stale bank guards passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
