import {drawDuel} from './shadow-duel.js?v=db531f7f2681';
import {drawKeys} from './key-shuffle.js?v=97bcc9e1574f';
import {drawWire,fallPose} from './tripwire.js?v=d57d60849117';
import {drawClock} from './time-fracture.js?v=c5c4607dba74';
import {drawDrop} from './bell-drop.js?v=4dd3460d03b7';
const bodyKey='gatehouse-keeper',hallKey='gatehouse-hall',archKey='gatehouse-arch';
const frames=['guard','brace','charge','stuck','hurt','kneel','lift','highCharge'];
const sockets={
  guard:[62.3,109.4],brace:[111.7,104.9],charge:[101.1,121.6],stuck:[118.6,137.6],
  hurt:[58.5,149],kneel:[84.4,66.9],lift:[35.5,129.2],highCharge:[71.6,100.3]
};
// The original grounded silhouette was 248 opaque rows at .61 scale. The
// registered new guard has 353 opaque rows from crown to sole.
const scale=248*.61*1.5/353;
const brass=0xbd8c54, gold=0xffda85, ivory=0xffefd0, mint=0xa6ffed;
const lockReminderMs=2000;
const shade=0x171824, iron=0x3f3d4a, edge=0x827881, blue=0x5bbeba;
const clamp=t=>Math.max(0,Math.min(1,t));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>{t=clamp(t);return t*t*(3-2*t);};

export function keeperPose(fight,b) {
  const s=fight.scene,phase=b.phase,dir=b.arena?b.dir:-1;
  let frame='guard';
  if (phase==='windGate'||phase==='measure'||phase==='brace'||phase==='wire'||phase==='fracture'||phase==='shatter') frame=b.high?'lift':'brace';
  if (phase==='bind'||phase==='lever') frame=b.high?'lift':'brace';
  if (phase==='turn'||phase==='topple'||phase==='slip') frame='hurt';
  if (phase==='rush'||phase==='bar') frame=b.high?'highCharge':'charge';
  if (phase==='jam'||phase==='passing') frame='stuck';
  if (phase==='struck'||phase==='haul') frame='hurt';
  if (phase==='fall'||phase==='cleared') frame='kneel';
  const t=clamp(b.ms/fight.duration(b));
  let x=b.arena?fight.world(b,b.keeper):b.anchor+43;
  if (!b.arena) {
    if (phase==='bar') x+=32*ease(t);
    else if (phase==='passing'||phase==='struck'||phase==='miss') x+=32;
  }
  let y=s.terrain.anchorAt(x);
  if (phase==='doors') x+=34*(1-ease(b.ms/650));
  if (phase==='brace'||phase==='windGate') x-=dir*6*Math.sin(Math.PI*t);
  if (phase==='bar') x+=dir*16*Math.sin(Math.PI*t);
  if (phase==='struck') x-=dir*13*Math.sin(Math.PI*t);
  if (phase==='turn'&&!s.reducedMotion) y-=Math.sin(t*Math.PI)*26;
  if(!s.reducedMotion&&(phase==='topple'||b.toppled)){
    const pose=fallPose(b,t);
    return {x:fight.world(b,b.keeper)+pose.offset,y:y-pose.rise,tilt:pose.tilt,dir,frame:'charge'};
  }
  if (phase==='slip') x-=dir*9*Math.sin(t*Math.PI);
  if (phase==='fall') y+=5*ease(t);
  if (phase==='approach'||phase==='measure') y-=1.3*(1-Math.cos(s.elapsed*3.6));
  return {x,y,dir,frame};
}

export function lanternAt(p) {
  const [x,y]=sockets[p.frame];
  return {x:p.x-p.dir*x*scale,y:p.y-y*scale};
}

function glint(g,x,y,r,color,pulse) {
  g.lineStyle(1.7,color,.9).strokeCircle(x,y,r+2*pulse);
  for (let i=0;i<4;i++) {
    const dx=i===0?1:i===2?-1:0,dy=i===1?1:i===3?-1:0;
    g.lineStyle(2,ivory,.92).lineBetween(x+dx*(r-2),y+dy*(r-2),x+dx*(r+3),y+dy*(r+3));
  }
}

function chain(g,x,y,ex,ey,color=brass) {
  const length=Math.hypot(ex-x,ey-y),count=Math.max(1,Math.ceil(length/8));
  g.lineStyle(3,shade,.94).lineBetween(x,y,ex,ey);
  for (let i=0;i<count;i++) {
    const t=i/count,end=(i+.62)/count;
    g.lineStyle(1.5,color,.95).lineBetween(mix(x,ex,t),mix(y,ey,t),mix(x,ex,end),mix(y,ey,end));
  }
}

function arch(g,x,floor,open,pulse,locked,painted) {
  const top=floor-191,tip=floor-6-open*139;
  if (!painted) for (const d of [-1,1]) {
    const a=x+d*39;
    g.fillStyle(shade).fillRect(a-8,top+13,16,floor-top-11);
    for (let i=0;i<8;i++) {
      const y=floor-22*i;
      g.fillStyle(i%2?0x4d5058:0x585762).fillRect(a-7,y-20,14,18);
      g.fillStyle(0x302f3b).fillRect(a+2,y-20,5,18);
      g.lineStyle(1,brass,.72).lineBetween(a-7,y-20,a+7,y-20);
    }
    g.fillStyle(iron).fillTriangle(a-13,top+17,a,top-13,a+13,top+17);
    g.lineStyle(2,brass).lineBetween(a-13,top+17,a,top-13);
    g.lineStyle(10,edge).lineBetween(a-d*3,top+22,x,top-9);
    g.lineStyle(3,brass).lineBetween(a-d*3,top+19,x,top-12);
    chain(g,a+d*6,top+24,a+d*6,floor-47-open*42);
  }
  g.fillStyle(shade).fillRect(x-34,top+20,68,10);
  for(let i=-3;i<=3;i++){
    const a=x+i*9,low=tip-Math.abs(i)*1.8;
    g.fillStyle(iron).fillRect(a-2.6,top+25,5.2,Math.max(0,low-top-36));
    g.lineStyle(1.3,edge).lineBetween(a-2,top+25,a-2,low-10);
    g.fillStyle(brass).fillTriangle(a-4.5,low-12,a+4.5,low-12,a,low);
  }
  for(const dy of [24,53]){
    const y=tip-dy;
    if(y>top+26)g.lineStyle(3,edge).lineBetween(x-30,y,x+30,y);
  }
  if(locked){
    const y=floor-108;
    g.fillStyle(shade).fillCircle(x,y,13);
    g.lineStyle(3,brass).strokeCircle(x,y,12);g.fillStyle(mint).fillCircle(x,y-2,4);
    g.fillStyle(mint).fillTriangle(x,y-2,x-3,y+6,x+3,y+6);
    glint(g,x,y,17,mint,pulse);
  }
}

function drawBlade(g,r,dir,live,pulse) {
  const x=r.x+r.width/2, y=r.y+r.height/2,w=r.width,h=r.height;
  const verts=[{x:x-dir*w/2,y:y-h/2},{x:x+dir*w*.22,y:y-h/2},
    {x:x+dir*w/2,y},{x:x+dir*w*.22,y:y+h/2},{x:x-dir*w/2,y:y+h/2}];
  g.fillStyle(live?gold:brass,live?1:.86).fillPoints(verts,true);
  g.lineStyle(1.6,live?ivory:gold).strokePoints(verts,true);
  g.lineStyle(2,iron).lineBetween(x-dir*w*.34,y,x+dir*w*.18,y);
  if(live)g.lineStyle(3,brass,.57).lineBetween(x-dir*w*.5,y,x-dir*(w*.9+8*pulse),y);
}

function brassStop(g,x,floor,dir,lit) {
  g.fillStyle(shade).fillRoundedRect(x-13,floor-7,26,8,1);
  g.fillStyle(lit?gold:brass).fillTriangle(x-dir*9,floor-2,x+dir*7,floor-13,x+dir*8,floor-2);
  g.lineStyle(2,lit?ivory:edge).lineBetween(x-dir*8,floor-2,x+dir*7,floor-13);
}


// The shield carries its own instruction. Fill the brass teeth by pushing,
// then follow the reversed arrow before the gold ring runs down.
function shieldCue(fight,b,g,floor,t,pulse) {
  const s=fight.scene,p=s.player,dir=b.dir;
  const body=fight.world(b,b.keeper);
  if(b.phase==='turn'){
    if(!s.reducedMotion){
      for(let i=0;i<5;i++){
        const y=floor-47-i*19;
        const trail=body-dir*(45+i%3*19);
        g.lineStyle(3,i%2?mint:gold,.8*t).lineBetween(trail,y,trail-dir*98*t,y+9);
      }
    }
    return 'SHIELD TURN';
  }
  if(b.phase==='slip')return 'GRIP LOST';
  if(b.turned&&(b.phase==='struck'||b.phase==='fall')){
    const u=Math.min(1,b.ms/440);
    if(u<1){
      const y=floor-74,r=s.reducedMotion?34:18+u*55;
      g.lineStyle(4,gold,1-u).strokeCircle(body,y,r);
      if(!s.reducedMotion)for(let i=0;i<12;i++){
        const a=i*Math.PI/6,dx=Math.cos(a),dy=Math.sin(a);
        g.lineStyle(3,i%2?ivory:mint,1-u).lineBetween(body+r*dx,y+r*dy,body+(r+13)*dx,y+(r+13)*dy);
      }
    }
    if(b.phase==='struck')return 'SHIELD TURN · SEAL BROKEN';
  }
  const ready=b.phase==='brace',golden=b.phase==='lever';
  if(!ready&&!golden&&b.phase!=='bind')return;
  const ring=fight.ring(b),x=ring.x,y=ring.y;
  const push=golden?dir:-dir,lit=golden?gold:mint;
  const range=ready&&fight.canBind(b,ring);
  const shadeRing=ready&&!range?brass:lit;
  // A hinged bar joins the shield to the ring. It stays above the low
  // blade and below the high one, even in the narrowest arena.
  const axle=body+dir*41;
  if(b.high)chain(g,body+dir*28,floor-160,axle,y-9);
  g.lineStyle(10,shade).lineBetween(axle,y-9,x,y);
  g.lineStyle(5,brass).lineBetween(axle,y-9,x,y);
  g.fillStyle(shade).fillCircle(axle,y-9,6);
  g.fillStyle(gold).fillCircle(axle,y-9,3);
  if(!ready){
    const hand=p.x-dir*17;
    g.lineStyle(6,shade).lineBetween(hand,floor-54,x,y);
    g.lineStyle(3,lit).lineBetween(hand,floor-54,x,y);
  }
  g.fillStyle(shade,.97).fillCircle(x,y,21);
  g.lineStyle(2,brass).strokeCircle(x,y,19);
  if(ready){
    g.lineStyle(3,shadeRing).strokeCircle(x,y,12+2*pulse);
    g.lineStyle(3,shadeRing).lineBetween(x-8,y+6,x+8,y-6);
    if(range)return b.high?'CUT RING OR SLIDE':'CUT RING OR JUMP';
    return;
  }
  const fill=golden?1-t:b.force;
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,dx=Math.sin(a),dy=-Math.cos(a);
    g.lineStyle(4,i<fill*16?lit:edge).lineBetween(x+dx*15,y+dy*15,x+dx*20,y+dy*20);
  }
  g.lineStyle(3,ivory).lineBetween(x-push*9,y,x+push*8,y);
  g.lineStyle(3,lit).beginPath().moveTo(x+push,y-8).lineTo(x+push*9,y).lineTo(x+push,y+8).strokePath();
  return (golden?'PULL ':'PUSH ')+(push>0?'RIGHT':'LEFT')+(golden?' NOW':' UNTIL GOLD');
}

export class GatehouseArt {
  constructor(scene) { this.s=scene; this.loading=new Set(); }

  prepare() {
    for (const [key,path] of [[archKey,'./gatehouse-arch.webp?v=0dd10eaee9da'],[bodyKey,'./gatehouse-keeper.webp?v=39e81caa9b70'],[hallKey,'./gatehouse-hall.webp?v=6e7be967ccd6']]) {
      const s=this.s;
      if (s.textures.exists(key)||this.loading.has(key)) continue;
      this.loading.add(key);
      const img=new Image();
      img.onload=()=>{
        this.loading.delete(key);
        if (!s.sys.isActive()||s.textures.exists(key)) return;
        const texture=s.textures.addImage(key,img);
        if (key===hallKey) texture.add('plinth',0,372,595,262,81);
        if (key===bodyKey) frames.forEach((name,i)=>texture.add(name,0,i%4*512,Math.floor(i/4)*400,512,400));
      };
      img.onerror=()=>this.loading.delete(key);
      img.src=new URL(path,import.meta.url).href;
    }
  }

  hide() {
    if (!this.active) return;
    this.active=false; this.arena=undefined;
    document.getElementById('game').classList.remove('gatehouse','gatehouse-duel');
    for(const v of [this.hall,this.arch,this.sill,this.deck,this.body,this.fx,this.hud,this.label])v?.setVisible(false);
  }

  room(fight,b,floor) {
    const s=this.s,g=this.deck,left=s.cameraX,top=s.renderCameraY;
    const fade=b.phase==='doors'?ease(b.ms/560):1;
    if (b.arena&&s.textures.exists(hallKey)) {
      if (!this.hall) this.hall=s.add.image(0,0,hallKey).setOrigin(.5,1).setDepth(7.34);
      const tex=this.hall.texture.getSourceImage();
      const h=Math.max((floor-top+3)/.88,s.width*tex.height/tex.width);
      this.hall.setPosition(left+s.width*.5,floor+h*.12).setDisplaySize(h*tex.width/tex.height,h)
        .setAlpha(fade).setVisible(true);
    } else this.hall?.setVisible(false);
    // A masonry sill registers the actual ground plane in both halves of the fight.
    g.fillStyle(0x292c36).fillRect(left-2,floor,s.width+4,s.height);
    if (s.textures.exists(hallKey)) {
      if (!this.sill) this.sill=s.add.tileSprite(0,0,s.width+3,46,hallKey,'plinth').setOrigin(0,0).setDepth(7.44).setTileScale(.57,.57);
      if(this.sill.width!==s.width+3)this.sill.setSize(s.width+3,46);
      this.sill.setPosition(left-1,floor+2).setTint(0xc9bfc1).setVisible(true);
      this.sill.tilePositionX=(left%149.34)/.57;
    }
    const start=left-(left%65)-65;
    if (!this.sill) for (let j=0;j<3;j++) {
      const y=floor+2+j*17;
      for (let x=start-(j%2)*32;x<left+s.width;x+=65) {
        g.fillStyle(j%2?0x353944:0x444751).fillRect(x+1,y,63,15);
        g.lineStyle(1,0x75716c,.75).lineBetween(x+2,y+1,x+61,y+1);
      }
    }
    g.lineStyle(2,brass,.8).lineBetween(left,floor,left+s.width,floor);
    if (!b.arena) {
      const open=!b.unlocked?0:b.phase==='approach'?0:b.phase==='windGate'?ease(b.ms/670):1;
      if (s.textures.exists(archKey)) {
        if (!this.arch) this.arch=s.add.image(0,0,archKey).setOrigin(.5,1).setDepth(7.79);
        this.arch.setPosition(b.anchor,floor+2).setDisplaySize(148,228).setVisible(true);
      }
      arch(g,b.anchor,floor,open,s.steadyCues ? .5 : .5+.5*Math.sin(s.elapsed*8.5),!b.unlocked,!!this.arch);
    } else {
      this.arch?.setVisible(false);
      const {left:wall,right}=fight.bounds(b);
      for (const [x,dir] of [[wall,1],[right,-1]]) {
        const at=x-dir*20;
        const tip=floor-(1-fade)*150;
        g.fillStyle(0x252632,.93).fillRect(at-5,floor-189,10,187);
        for (let i=-1;i<=1;i++) {
          const a=at+i*7;
          g.lineStyle(2,i?edge:brass).lineBetween(a,floor-182,a,tip-14);
          g.fillStyle(brass).fillTriangle(a-3,tip-15,a+3,tip-15,a,tip-5);
        }
      }
      for(const [u,dir] of [[.11,-1],[.89,1]]) {
        const x=fight.world(b,u),y=floor-115,active=b.phase==='measure'&&b.bell===u&&!b.returning;
        if(fight.campaign.bellDrop&&b.bell===u&&b.rung&&(b.phase==='brace'||b.phase==='haul'||b.bellHit))continue;
        const sway=b.rung&&b.bell===u&&b.phase==='measure'?3*Math.sin(b.ms*.025):0;
        const c=x+sway;
        brassStop(g,x,floor,dir,b.post&&b.stop===u);
        chain(g,x+dir*12,y-45,c,y-10,brass);
        g.fillStyle(shade).fillEllipse(c,y+6,21,6);
        g.fillStyle(active?gold:brass).fillTriangle(c-10,y+5,c+10,y+5,c,y-12);
        g.fillStyle(active?gold:brass).fillRoundedRect(c-6,y-9,12,13,5);
        g.lineStyle(2,active?ivory:edge).lineBetween(c-10,y+5,c+10,y+5);
        g.fillStyle(active?mint:brass).fillCircle(c,y+8,2.8);
        if(active&&!b.rung)glint(g,c,y,15,mint,s.steadyCues ? .5 : (1+Math.sin(s.elapsed*9))*.5);
      }
    }
  }

  caption(b) {
    switch(b.phase) {
      case 'arrival': return 'THE GATEKEEPER';
      case 'approach':
        if(b.unlocked)return 'THE LOCK BREAKS';
        if(b.court!==1)return 'LAST GATE · SHOOT THE LOCK';
        return b.lockWaitMs>=lockReminderMs?'SHOOT THE LOCK FIRST':'IRON GATE · SHOOT THE LOCK';
      case 'windGate': case 'bar': return b.high?'HIGH BLADE · SLIDE':'LOW BLADE · JUMP';
      case 'passing': return b.court===1?'CUT THE PASSING LANTERN':'THROUGH THE LAST GATE';
      case 'miss': return 'THE KEEPER WITHDRAWS';
      case 'doors': return b.court===2?'GATEHOUSE · MOVE FREELY':'THE FINAL SEAL';
      case 'measure': return b.returning?'THE SHIELD TURNS':b.rung?'THE KEEPER HEARS THE BELL':'BAIT OR SHOOT THE BELL';
      case 'brace': case 'rush': return b.high?'SHIELD HIGH · SLIDE OR MOVE':'SHIELD LOW · JUMP OR MOVE';
      case 'jam': return b.post?'SHIELD JAMMED · CUT BEHIND':'GET BEHIND IT · CUT';
      case 'struck': return 'SEAL BROKEN';
      case 'fall': return 'THE SOULS ARE FREE';
      default: return '';
    }
  }

  draw(fight,b) {
    const s=this.s;
    if (!this.deck) {
      this.deck=s.add.graphics().setDepth(7.42); this.fx=s.add.graphics().setDepth(11.7);
      this.hud=s.add.graphics().setDepth(12).setScrollFactor(0);
      this.label=s.add.text(0,0,'',{fontFamily:'Georgia, serif',fontSize:'13px',fontStyle:'bold',
        color:'#fff2cd',stroke:'#191924',strokeThickness:3}).setDepth(12.1).setOrigin(.5,0).setScrollFactor(0);
    }
    if (!this.active) { this.active=true;document.getElementById('game').classList.add('gatehouse'); }
    if (this.arena!==b.arena) {
      document.getElementById('game').classList.toggle('gatehouse-duel',b.arena);
      this.arena=b.arena;
    }
    const g=this.deck.setVisible(true).clear(),fx=this.fx.setVisible(true).clear();
    const floor=s.terrain.anchorAt(b.arena?b.standX:b.anchor),p=keeperPose(fight,b),t=clamp(b.ms/fight.duration(b));
    const pulse=s.steadyCues ? .5 : (1+Math.sin(s.elapsed*9))/2;
    this.room(fight,b,floor);
    if(b.court===1&&!b.unlocked&&(b.phase==='arrival'||b.phase==='approach')){
      const age=b.phase==='arrival'?b.ms:(b.lockWaitMs??0)-lockReminderMs;
      if(age>=0&&age<650){
        const t=age/650;
        fx.lineStyle(2.5,ivory,1-t).strokeCircle(b.anchor,floor-108,20+15*t);
      }
    }
    g.fillStyle(shade,.48).fillEllipse(p.x,floor-1,91,8);
    if (s.textures.exists(bodyKey)) {
      if (!this.body)this.body=s.add.image(0,0,bodyKey).setOrigin(.5,386/400).setDepth(7.82);
      let tilt=0;
      if(!s.reducedMotion){
        if(b.phase==='bind'||b.phase==='lever')tilt=-b.dir*.095*b.force;
        if(p.tilt)tilt=p.tilt;
        if(b.phase==='turn')tilt=b.dir*.38*Math.sin(Math.PI*t);
      }
      this.body.setRotation(tilt).setFrame(p.frame).setPosition(p.x,p.y).setScale(scale).setFlipX(p.dir>0)
        .setAlpha(b.phase==='fall'?1-.72*ease(t):1).setVisible(true);
    } else {
      g.fillStyle(iron).fillTriangle(p.x-30,p.y-12,p.x,p.y-206,p.x+47,p.y-5);
      g.lineStyle(3,brass).lineBetween(p.x+p.dir*26,p.y-166,p.x+p.dir*37,p.y-8);
    }
    const arenaTell=b.phase==='measure'||b.phase==='brace',gateTell=b.phase==='windGate';
    const live=b.phase==='rush'||b.phase==='bar';
    if (arenaTell||gateTell||live) {
      const r=fight.blade(b);
      const pin=b.arena?fight.world(b,b.stop):b.anchor-74;
      const from=b.arena?fight.world(b,b.from):b.anchor;
      if (arenaTell||gateTell){
        const fixed=b.phase!=='measure';
        g.lineStyle(fixed?3:1.5,brass,fixed?.80:.60).lineBetween(from,floor-2,pin,floor-2);
        const dir=b.arena?b.dir:-1;
        for (let i=0;i<3;i++) {
          const a=pin-dir*(4+i*7);
          g.lineStyle(2,fixed?gold:brass).beginPath().moveTo(a-dir*3,floor-10).lineTo(a+dir*1,floor-7).lineTo(a-dir*3,floor-4).strokePath();
        }
      }
      const axle=b.arena?p.x+p.dir*(p.frame==='highCharge'?145:p.frame==='charge'?31:48):b.anchor;
      const height=b.arena?(b.high?(p.frame==='highCharge'?104:158):19):b.high?112:43;
      chain(fx,axle,floor-height,r.x+r.width/2,r.y+r.height/2);
      drawBlade(fx,r,b.arena?b.dir:-1,live,pulse);
    }
    const l=lanternAt(p);
    if (b.phase==='jam'||(b.phase==='passing'&&b.court===1)) {
      chain(fx,l.x,l.y+8,l.x,l.y+27,gold);
      fx.lineStyle(2.6,gold).strokeCircle(l.x,l.y+28,3.3);
      fx.lineStyle(3,ivory).lineBetween(l.x,l.y+30,l.x,l.y+37).lineBetween(l.x,l.y+34,l.x+5,l.y+34);
      glint(fx,l.x,l.y,14,mint,pulse);
      fx.fillStyle(ivory,.82).fillCircle(l.x,l.y,2);
    }
    if (!s.reducedMotion&&(b.phase==='struck'||b.phase==='fall')) {
      const count=b.phase==='fall'?12:7;
      for(let i=0;i<count;i++) {
        const a=i*2.4,dist=10+(22+i%4*9)*t;
        fx.fillStyle(i%2?mint:ivory,(1-t)*.95).fillEllipse(l.x+Math.cos(a)*dist,l.y+Math.sin(a)*dist-54*t,3,6);
      }
    }
    // Portrait HP pips normally sit over the shield. Keep them above the locks.
    const cx=s.width*.50, cy=s.height>s.width?Math.max(81,b.pin?s.height*.2:(floor-s.renderCameraY-242)*.87):
      Math.max(23,Math.min(38,s.height*.081));
    let caption=this.caption(b);
    if(fight.campaign.bellDrop&&b.arena){
      if(b.phase==='measure'&&!b.returning)caption=b.rung?'CHAIN ARMED':'SHOOT BELL FOR A TRAP';
      if(b.rung)caption=drawDrop(fight,b,fx)||caption;
      if(b.bellHit&&b.phase==='struck')caption='BELL DROP · SEAL BROKEN';
    }
    if(fight.campaign.shieldTurn&&b.arena&&!b.rung)
      caption=shieldCue(fight,b,fx,floor,t,pulse)||caption;
    if(fight.campaign.timeFracture&&b.arena){
      fx.setDepth(b.phase==='fracture'||b.phase==='shatter'?12.2:11.7);
      const clock=drawClock(fight,b,fx);
      if(clock)caption=clock;
      else if(b.phase==='brace'&&!b.rung&&!b.returning&&!b.triedClock&&s.gunCooldownMs<=0&&b.ms<430)
        caption=caption.startsWith('CUT RING')?'CUT RING OR SHOOT HOURGLASS':'SHOOT THE HOURGLASS';
    }
    if(fight.campaign.tripwire&&b.arena){
      if(b.phase==='doors')caption='WHEN IT BRACES · DOWN + CUT';
      if(b.phase==='wire'||b.phase==='topple')fx.setDepth(12.2);
      caption=drawWire(fight,b,fx,floor,t)||caption;
    }
    if(fight.campaign.keyShuffle&&b.arena){
      if(b.keyPairs)fx.setDepth(12.2);
      caption=drawKeys(fight,b,fx)||caption;
    }
    if(fight.campaign.shadowDuel&&b.arena){
      if(b.duel)fx.setDepth(12.2);
      caption=drawDuel(fight,b,fx)||caption;
    }
    if(fight.campaign.ceilingRun&&!b.arena){
      fx.setDepth(11.7);
      caption=fight.ceiling.draw(b,fx)||caption;
      if(fight.campaign.ghostStep)caption=fight.ghost.draw(b,fx)||caption;
      if(fight.campaign.bladeTheft){
        if(b.phase==='disarm')caption='BLADE STOLEN';
        else if(fight.theft.target())caption='SHOOT THE LANTERN';
        else if(fight.theft.hub(b)?.lit)caption=b.high?'CUT OR SLIDE':'CUT OR JUMP';
      }
    }
    const hud=this.hud.setVisible(true).clear();
    if(fight.campaign.shieldTurn&&b.arena&&!b.rung&&caption){
      const w=Math.min(s.width-8,caption.length*9.8+18);
      hud.fillStyle(shade,.86).fillRoundedRect(cx-w/2,cy-1,w,20,6);
    }
    this.label.setText(caption).setPosition(cx,cy).setVisible(Boolean(caption));
    for(let i=0;i<3;i++) {
      const x=cx+(i-1)*16,y=cy-9,alive=i<b.hp;
      hud.fillStyle(shade,.9).fillCircle(x,y,5.7);
      hud.lineStyle(1.4,alive?gold:edge).strokeCircle(x,y,5);
      if(alive){hud.fillStyle(mint).fillCircle(x,y-1,1.8);hud.fillRect(x-.9,y,1.8,2.5);}
    }
  }
}
