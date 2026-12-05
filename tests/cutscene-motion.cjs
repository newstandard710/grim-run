'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),w={};w.window=w;vm.createContext(w);
for(const p of ['assets/visuals/cutscene-motion.js','assets/visuals/vendor-art-data.js','assets/cutscenes/v0197/animation-data.js','assets/cutscenes/wayfarers/registration.js','assets/visuals/vendor-films.js'])vm.runInContext(fs.readFileSync(path.join(root,p),'utf8'),w);
const A=w.GRIM_CUTSCENES,D=w.GRIM_CUTSCENE_DATA;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert(html.includes('assets/cutscenes/v0197/animation-data.js?v=vendor-greetings1'));
const powerHash=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'assets/visuals/power-animations.js'))).digest('hex').slice(0,12);
assert(html.includes('assets/visuals/power-animations.js?v='+powerHash+'"></script>'),'Bow uses the versioned power renderer');
for(const script of ['assets/visuals/cutscene-motion.js','assets/visuals/vendor-films.js','assets/visuals/vendor-sanctuaries.js','assets/cutscenes/wayfarers/registration.js']){
 const hash=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,script))).digest('hex').slice(0,12);
 assert(html.includes(script+'?v='+hash),'Production loads the current '+script);
}
const loaded=[];A.preload({load:{spritesheet:(key,url)=>loaded.push([key,url])}});
assert.deepEqual(loaded.map(v=>v[0]),['cutscene-bow','cutscene-hands']);
assert(loaded.every(([,url])=>url.endsWith('?v=character-motion1')));
assert.equal(A.SHRINE_MS,4000);assert.equal(A.HOLD_SECONDS,1);assert.equal(A.HOLD_START,3);
let last=-1;const frames=new Set();
for(let ms=0;ms<4000;ms++){
 const p=A.relicMotionAt(ms/1000);frames.add(p.frame);assert(p.frame>=last&&p.frame-last<=1);last=p.frame;
 assert.equal(p.hold,ms>=3000);if(ms<3000){assert.equal(p.glow,0);assert(p.frame<168,'The final raised drawing cannot be selected before the hold starts');}
}
assert.equal(frames.size,169);
const contactFrames=new Set(Array.from({length:431},(_,i)=>A.relicMotionAt(1.454+i/1000).frame));
assert(contactFrames.size>=14,'Weight continues moving through the clasp');
for(const t of [3,3.1,3.5,3.999])assert.equal(A.relicMotionAt(t).frame,168);
assert.equal(A.relicMotionAt(4).hold,false);assert.equal(A.relicMotionAt(1.649).grabbed,false);assert(A.relicMotionAt(1.65).grabbed);
const low=D.bow.hands[72][0],high=D.bow.hands[168][0];
assert(low[1]>D.bow.rig[72].eye[1]+35&&high[1]<D.bow.rig[168].eye[1]-20&&low[1]-high[1]>100,'Palms move from below the bent head to above the upright head');
const grip=w.GRIM_VENDOR_DATA,span=grip.bowForwardGrip.map((v,j)=>(v-grip.bowStockGrip[j])*370*.19),dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
assert.equal(D.bow.rig.length,169);
for(let i=0;i<169;i++){
 const p=D.bow.rig[i];assert(p.eye.every(Number.isFinite));
 if(i){const a=D.bow.rig[i-1].eye;assert(Math.hypot(p.eye[0]-a[0],p.eye[1]-a[1])<2,'One rigid painted head follows a continuous body hinge');}
 for(let j=0;j<2;j++){
  const shoulder=p.shoulders[j],elbow=p.elbows[j],hand=D.bow.hands[i][j];
  assert(Math.abs(dist(elbow,shoulder)-25)<.001&&Math.abs(dist(hand,elbow)-30)<.001,'Both painted arm segments retain fixed lengths');
  const cross=(hand[0]-shoulder[0])*(elbow[1]-shoulder[1])-(hand[1]-shoulder[1])*(elbow[0]-shoulder[0]);
  assert(cross>0,'Each elbow keeps the same bend side through the complete lift');
  const quality=p.paint[j];assert(quality.connected>.97&&quality.upperWidth>=7&&quality.upperWidth<=20&&quality.foreWidth>=7&&quality.foreWidth<=20&&quality.elbowAlpha>240&&quality.handAlpha>240,'Rasterized arms retain connected, substantial opaque paint at sleeves, bracers, elbows and fists');
  if(i)assert(dist(elbow,D.bow.rig[i-1].elbows[j])<3&&dist(hand,D.bow.hands[i-1][j])<3,'No elbow flip or hand jump between poses');
 }
 if(i>=72){
  const a=p.bowAngle,c=Math.cos(a),s=Math.sin(a),actual=D.bow.hands[i][1].map((v,j)=>v-D.bow.hands[i][0][j]);
  assert(dist(actual,[span[0]*c-span[1]*s,span[0]*s+span[1]*c])<.001,'Both hands match the actual rear stock and forward support artwork throughout retrieval/lift');
 }
}
const m=JSON.parse(fs.readFileSync(path.join(root,'assets/cutscenes/v0197/manifest.json')));
for(const [kind,entries]of Object.entries(m).filter(([k])=>['sources','runtime'].includes(k)))for(const [name,meta]of Object.entries(entries)){
 const b=fs.readFileSync(path.join(root,'assets/cutscenes/v0197',kind==='sources'?'source':'',name));
 assert.equal(b.length,meta.bytes);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),meta.sha256);if(name.endsWith('.webp')){
   assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');
 }else assert.equal(b[25],6);
 if(meta.bounds)assert(meta.bounds.every(([l,t,r,b])=>l>=2&&t>=2&&r<223&&b<223),'Every interpolated silhouette stays within its cell');
}
assert.equal(m.runtime['reaper-bow.png'].frames,A.BOW_FRAMES);
const films=w.GRIM_VENDOR_FILMS,reg=w.GRIM_VENDOR_POSES,requests=[];
films.preload({load:{spritesheet:(key,url,cells)=>requests.push({key,url,cells}),image:(key,url)=>requests.push({key,url})}});
let bytes=0;
for(const {key,url,cells} of requests){
 const b=fs.readFileSync(path.join(root,url));bytes+=b.length;
 assert.equal(b.toString('ascii',8,12),'WEBP');
 if(cells){
   const marks=reg.marks[key.replace('vendor-film-','')];
   assert.equal(cells.endFrame,marks.length-1);
   assert(marks.flat(2).every(Number.isFinite));
 }
}
assert.equal(requests.length,10);
assert(bytes<4*1024*1024,'Both environments, casts and props fit the previous download budget');
for(const [width,height] of [[844,390],[390,844],[344,740],[1366,768]]){
 const L=films.layout(width,height);
 for(const kind of ['angel','devil']){
  const bodyFrames=new Set(),heroFrames=new Set();
  let minY=L.ground;
  for(let i=0;i<=400;i++){
   const a=films.acting(kind,i/100,L);
   bodyFrames.add(a.merchant.frame);heroFrames.add(a.hero.frame);minY=Math.min(minY,a.hero.y);
   for(const [name,actor] of [[kind,a.merchant],['reaper',a.hero]]){
    assert(actor.frame>=0&&actor.frame<reg.marks[name].length);
    const pt=films.contact(actor,name);
    assert(pt.x>=0&&pt.x<width&&pt.y>0&&pt.y<=height);
   }
  }
  assert(bodyFrames.size>=35);assert(heroFrames.size>=(kind==='angel'?34:15));
  if(kind==='angel')assert(L.ground-minY>54*L.unit,'The Reaper clears both water crossings');
  else assert.equal(minY,L.ground,'The forge catch stays planted');
 }
}
console.log('PASS shrine grip and timing, both vendor films, animated contact registration, viewport framing and transfer budget.');
