import {bloomX,flowerOpen} from './barkfall.js?v=5d5f178b5adb';

const grow=240,reach=28,jaw=58;
export const strikeMs=420;
const play=cue=>window.GRIM_ACTION_AUDIO?.play(cue);
const clamp=t=>Math.max(0,Math.min(1,t));

// The second plate plants the middle flower on both difficulties. Only
// offer it before a real stomp, never during a quick return charge.
function growing(b){
  if(!b.bark||!flowerOpen(b,1))return false;
  return b.phase==='rise'?(b.caught||b.returning||b.hp>b.maxHp/2):
    b.phase==='hoof'&&!b.second;
}

export function tendBloom(f,b,dt){
  const s=f.scene,p=s.player;
  if(b.phase==='burr'&&!b.second&&b.bloomMs===grow&&!b.hit)return;
  if(!growing(b)){
    delete b.bloomMs;
    return;
  }
  if(b.bloomMs===grow)return;
  if(!p.grounded||!p.holdSlide||s.graveRush||p.attackMs>0||p.hp<=0||
     Math.abs(p.x-bloomX(f,b,1))>reach){
    delete b.bloomMs;
    return;
  }
  b.bloomMs=Math.min(grow,(b.bloomMs||0)+dt);
  if(b.bloomMs===grow){
    play('bridge-sprout');
    f.trail.observe('Bloom Trap planted','Guardian');
  }
}

// Check the leading edge before body contact. The open jaw protects the
// full planting strip, even with the wider sliding hitbox. Running in
// front of it is still dangerous. Other counters can take the roll first.
export function catchThorn(f,b,q){
  if(b.bloomMs!==grow||b.hit||b.second)return false;
  const x=bloomX(f,b,1);
  if((x-q.x)*b.dir>jaw+q.radius)return false;
  b.bloomU=(q.x-f.world(b,0))/f.span();
  b.phase='bloom';b.ms=0;
  delete b.bloomMs;delete b.loft;
  play('burr-catch');
  return true;
}

export function strikeRoot(f,b){
  const s=f.scene,p=s.player,x=f.world(b,b.anchor);
  b.hp--;b.flash=190;
  p.bloomDamage=(p.bloomDamage||0)+1;
  f.trail.observe('Bloom Trap · 1 damage','Guardian');
  s.puff(x,s.terrain.anchorAt(x)-15,0xffce56,12);
  play('root-burst');
  if(!b.hp){
    delete b.bloomU;
    b.bloomFinish=true;b.phase='fall';b.ms=0;
    window.GRIM_ACTION_AUDIO?.play('guardian-hart-release',2*b.anchor-1);
  }
}

const ink=0x17232b,leaf=0x397556,mint=0x88ffcd,gold=0xffc046,cream=0xfff2bf;

// A hinged pair of serrated leaves. The tip on the incoming side is
// exactly where the rolling thorn stops. Fold both halves over the seed.
function jaws(g,x,y,d,open,fold){
  for(const side of [-1,1]){
    const length=(side===-d?jaw:32)*open;
    const angle=fold*1.14,dx=side*Math.cos(angle),dy=-Math.sin(angle);
    const point=(u,h)=>[x+length*dx*u+side*dy*h*open,y+length*dy*u-Math.cos(angle)*h*open];
    const tip=point(1,13),back=point(.72,3),base=point(.18,0);
    const rib=point(.56,16),peak=point(.68,32),edge=point(.26,18);
    g.fillStyle(ink,1).beginPath().moveTo(x,y+2).lineTo(...back).lineTo(...tip)
      .lineTo(...peak).lineTo(...edge).closePath().fillPath();
    g.fillStyle(leaf,1).fillTriangle(...base,...rib,...tip).fillTriangle(...edge,...base,...rib);
    g.fillStyle(0x76a95a,1).fillTriangle(...peak,...rib,...tip).fillTriangle(...edge,...peak,...rib);
    g.lineStyle(1.5,mint,1).lineBetween(...base,...rib).lineBetween(...rib,...tip);
    g.lineStyle(1.4,cream,1).lineBetween(...edge,...peak).lineBetween(...peak,...tip);
    for(const t of [.32,.49,.66]){
      const h=18+(t-.26)*32;
      g.fillStyle(cream,1).fillTriangle(...point(t-.06,h-2),...point(t+.06,h+1),...point(t-.1,h+8));
      g.lineStyle(1,0x446845,1).lineBetween(...point(t,h-1),...point(t+.07,h*.53));
    }
  }
  g.fillStyle(ink,1).fillCircle(x,y-5,7*open);
  g.fillStyle(gold,1).fillCircle(x,y-5,5*open);
  g.fillStyle(cream,1).fillCircle(x-1,y-7,2*open);
}

// Draw the root along the floor, then erupt under the hoof. Reconstruct
// the entire arc from the boss clock, including the first frame on resume.
function eruption(f,b,g,x,y){
  const s=f.scene,d=b.dir,end=f.world(b,b.anchor),floor=s.terrain.anchorAt(end);
  const age=b.bloomFinish?b.ms+strikeMs:b.ms;
  const t=clamp(age/strikeMs),fade=1-clamp((age-strikeMs-120)/300);
  if(!s.reducedMotion&&age<345){
    const close=clamp(b.ms/165),q=f.world(b,b.bloomU);
    if(close<1)f.grove.burr({x:q+(x-q)*close,y:y-22-11*Math.sin(close*Math.PI),radius:22-13*close},d*90*close);
    jaws(g,x,y,d,1-clamp((b.ms-165)/180),close);
  }
  const run=s.reducedMotion?1:clamp((t-.2)/.8);
  for(const [w,c] of [[9,ink],[6,leaf],[2,gold]]){
    g.lineStyle(w,c,fade).beginPath().moveTo(x,y);
    for(let i=1;i<=18;i++){
      const a=run*i/18;
      g.lineTo(x+(end-x)*a,y+(floor-y)*a-4*Math.sin(a*19)-2*Math.sin(a*26));
    }
    g.strokePath();
  }
  for(let i=1;i<run*7;i++){
    const a=i/7,u=x+(end-x)*a,v=y+(floor-y)*a-4*Math.sin(a*19)-2*Math.sin(a*26);
    const w=(i%2?1:-1)*9;
    g.fillStyle(0x8cbf68,fade).fillTriangle(u,v,u+w,v-12,u+w,v-6);
    g.lineStyle(1,cream,fade).lineBetween(u,v,u+w,v-12);
  }
  if(t<1){
    if(!s.reducedMotion)g.fillStyle(cream,1).fillCircle(x+(end-x)*run,y+(floor-y)*run,5);
    return {text:'Thorn caught'};
  }
  const rise=s.reducedMotion?1:1-(1-clamp((age-strikeMs)/112))**3;
  for(let i=-1;i<=1;i++){
    const u=end+i*15,v=floor-(i?46:84)*rise*f.scale();
    g.fillStyle(ink,fade).fillTriangle(u-11,floor,u+11,floor,u+i*12,v-5);
    g.fillStyle(i?leaf:gold,fade).fillTriangle(u-8,floor,u+8,floor,u+i*12,v);
    g.lineStyle(2,cream,fade).lineBetween(u,floor-2,u+i*12,v+4);
  }
  return {text:'Bloom Trap · −1'};
}

export function drawBloom(f,b,g){
  const s=f.scene,p=s.player,armed=b.bloomMs===grow;
  const striking=b.phase==='bloom'||b.bloomFinish&&b.ms<420;
  if(!striking&&!(armed&&b.phase==='burr'&&!b.hit)&&!growing(b))return;
  const x=bloomX(f,b,1),y=s.terrain.anchorAt(x);
  if(striking)return eruption(f,b,g,x,y);
  const d=b.phase==='rise'?-b.dir:b.dir;
  if(armed){
    jaws(g,x,y,d,1,0);
    // Crossing to the incoming side gives the dodge warning priority.
    if((p.x-x)*d < -reach||b.loft||p.focusMs>0)return;
    return {text:'Bloom Trap ready'};
  }
  const fraction=(b.bloomMs||0)/grow;
  if(b.phase==='hoof'&&f.duration(b)-b.ms<grow*(1-fraction))return;
  const near=Math.abs(p.x-x)<=reach,color=near?gold:mint;
  for(const [w,c] of [[6,ink],[3,color]]){
    g.lineStyle(w,c,.96).strokeEllipse(x,y+3,reach*2,13);
    g.beginPath().moveTo(x-8,y-49).lineTo(x,y-40).lineTo(x+8,y-49).strokePath();
  }
  if(fraction){
    jaws(g,x,y,d,fraction,0);
    g.lineStyle(4,gold,1).beginPath().arc(x,y-14,23,-Math.PI/2,2*Math.PI*(fraction-.25)).strokePath();
  }
  if(near&&p.grounded&&!s.graveRush&&!p.attackMs&&!p.focusMs)
    return {text:'Hold Down · Bloom Trap',control:'slide'};
  if(b.phase==='rise'&&!near){
    const side=p.x<x?'right':'left';
    return {text:'Move '+side+' to the flower',control:side};
  }
}
