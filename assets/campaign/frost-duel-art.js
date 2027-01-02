import {recoil} from './ice-quiver.js?v=247284102f32';
import {drawWheel, castHit, wheelCue} from './frostwheel.js?v=da12a0775a21';

const atlas = 'frost-duel';
const frames = ['guard','rake','halo','open','hurt','fall'];
const clamp = t => Math.max(0,Math.min(1,t));
const ease = t => { t = clamp(t); return t*t*(3-2*t); };
const mix = (a,b,t) => a+(b-a)*t;
const ink = 0x18223b, ice = 0xa3eeff, pale = 0xf2ffff, violet = 0xd6b5ff, gold = 0xffbf64;

// Positions use the runner's current world coordinates. The edge allowance on
// short screens keeps the boss and its hands inside the two main button stacks.
function layout(s) {
  const size = Math.min(196,s.width*.56,Math.max(182,s.height*.53));
  const edge = s.width > s.height && s.width < 1080 ? Math.min(149,s.width*.175) : 9;
  const lead = Math.min(310,s.width*.38,s.width*(1-window.GRIM_CONFIG.reaperXRatio)-edge-size*.5);
  return {size,lead:Math.max(70,lead),floor:s.terrain.anchorAt(s.player.x)};
}

export function crownPose(fight,b,t) {
  const s = fight.scene, {size,lead,floor} = layout(s);
  const beat = Math.sin((s.elapsed-b.musicStart)*3.2);
  let x=s.player.x+lead, bottom=floor-24+beat*3, frame='guard', angle=beat*1.8, scale=1, alpha=1;
  switch (b.phase) {
    case 'arrival':
      x += (1-ease(t/.92))*Math.min(lead*.60,105);
      bottom -= (1-ease(t/.82))*size*.64;
      angle -= (1-t)*12; alpha = .30+.7*ease(t/.28); break;
    case 'gather': {
      const reach = ease(t/.62);
      frame = t < .11 ? 'guard' : b.kind;
      x -= reach*(b.kind==='rake' ? 13 : 3);
      bottom += (b.kind==='rake' ? 18 : -16)*reach;
      angle += (b.kind==='rake' ? -5 : 4)*reach;
      break;
    }
    case 'flight': {
      const throwAt = Math.sin(Math.PI*clamp(t/.85));
      frame = t < .65 ? b.kind : 'guard';
      x -= 26*throwAt; bottom += (b.kind==='rake' ? 16 : -10)*(1-t);
      angle -= throwAt*(b.kind==='rake' ? 9 : 13); break;
    }
    case 'wheel':
      frame='open'; angle=(b.wheelHigh?1:-1)*6*ease(t);
      bottom+=(b.wheelHigh?19:-14)*ease(t/.6); break;
    case 'return':
      frame = t < .7 ? b.kind : 'hurt';
      x += ease(t)*7; angle += ease(t)*10; break;
    case 'polar': {
      const hit=b.polar.shards.some(r=>r.hit&&b.ms-r.at<230);
      frame=hit?'hurt':'open';
      x=s.player.x+Math.max(lead,Math.min(s.width*.44,180));
      if(hit&&!s.reducedMotion){x+=12;angle+=8;}
      break;
    }
    case 'frostline': {
      const line=s.player.frostline;
      const kick=line.hit==null?0:1-clamp((line.ride-line.hit)/260);
      frame=kick?'hurt':'open';
      alpha=line.ride==null?.53:.9;
      if(!s.reducedMotion){x+=kick*18;angle+=kick*9;}
      break;
    }
    case 'icefall': {
      const kick=s.player.icefall?.recoil||0;
      frame=kick?'hurt':'open';
      if(!s.reducedMotion){x+=kick*15;angle+=kick*8;}
      break;
    }
    case 'saw': {
      const recoil=1-clamp((b.ms-(b.biteAt??-200))/180);
      frame='open'; x-=18-10*recoil; angle=-3+7*recoil;
      break;
    }
    case 'open':
      frame='open'; x -= 18+12*Math.sin(Math.PI*t);
      bottom += 12*Math.sin(Math.PI*t); angle = -3+beat*2; break;
    case 'quiver': {
      const kick=s.reducedMotion?0:recoil(b);
      frame='hurt'; x+=kick*15; angle+=kick*12; break;
    }
    case 'struck':
      frame='hurt'; x += (1-ease(t))*14; angle = (1-ease(t))*14; break;
    case 'fracture':
      frame = t < .46 ? 'hurt' : 'halo';
      bottom -= 19*Math.sin(Math.PI*t);
      angle = 7*Math.sin(t*18)*(1-t); break;
    case 'fall':
    case 'cleared':
      frame = t < .18 ? 'hurt' : 'fall';
      angle = -11*ease((t-.12)/.65);
      scale = 1-.24*ease(t); bottom = mix(floor-24,floor+4,ease(t/.66));
      alpha = b.phase==='cleared' ? 0 : 1-ease((t-.61)/.39); break;
  }
  return {x,y:bottom-size*scale/2,size:size*scale,angle,alpha,frame,floor};
}

// Pixel registrations on the six painted frames, rotated with the sprite.
const hearts = {guard:[.46,.4],rake:[.47,.645],halo:[.43,.385],
  open:[.586,.385],hurt:[.402,.411],fall:[.535,.49]};
export function heartPoint(p) {
  const [u,v] = hearts[p.frame], a=p.angle*Math.PI/180;
  const dx=(u-.5)*p.size, dy=(v-.5)*p.size;
  return {x:p.x+dx*Math.cos(a)-dy*Math.sin(a),y:p.y+dx*Math.sin(a)+dy*Math.cos(a)};
}

function launch(fight,kind) {
  const s=fight.scene, {size,lead,floor}=layout(s);
  return {x:s.player.x+lead-Math.min(size*.35,Math.max(0,lead-102)),y:floor-(kind==='halo'?89:20)};
}

function nextWisp(p,kind,t) {
  const rise = Math.sin(Math.PI*t);
  return {x:p.x-p.size*(.06+.27*t), y:p.y+p.size*(kind==='halo' ? -.30-.18*rise : .19+.18*rise)};
}

export function wispPoint(fight,b,t) {
  const p=crownPose(fight,b,t), to=launch(fight,b.kind);
  const lifted=b.kind==='halo', travel=ease(t/.77);
  const start=b.follow && fight.campaign.hard ? nextWisp(p,b.kind,1) : {
    x:p.x+p.size*.14,y:p.y+p.size*(lifted?-.16:.03)
  };
  return {x:mix(start.x,to.x,travel)-Math.sin(Math.PI*travel)*p.size*.31,
    y:Math.min(p.floor-24,mix(start.y,to.y,travel)+(lifted?-1:1)*Math.sin(Math.PI*travel)*p.size*.32)};
}

// The silhouettes of the skating ice teeth and flying diadem are the damage
// outlines. In particular the entire underside of the diadem is above a slide.
export function waveShape(fight,b,t) {
  const s=fight.scene, start=launch(fight,b.kind);
  // The leading edge reaches the runner at the same beat on a narrow cover
  // screen and a wide display, regardless of the length of the approach.
  const near=s.player.x+53;
  const x=t<.53 ? mix(start.x,near,t/.53) : mix(near,s.player.x-86,(t-.53)/.47);
  const floor=s.terrain.anchorAt(s.player.x);
  const high=b.kind==='halo', y=floor-(high?89:1);
  const offsets=high ? [-29,-3,-12,-9,9,-9,26,-5,19,1,9,12,-8,12,-18,5] :
    [-26,-1,-13,-19,-6,-11,3,-36,8,-20,17,-29,20,-9,26,-1];
  const points=offsets.map((n,i)=>n+(i%2?y:x));
  return {x,y,points};
}

function polygon(g,points,color,alpha=1) {
  g.fillStyle(color,alpha).beginPath().moveTo(points[0],points[1]);
  for(let i=2;i<points.length;i+=2) g.lineTo(points[i],points[i+1]);
  g.closePath().fillPath();
}

function diamond(g,x,y,w,h,color,alpha=1) {
  polygon(g,[x-w,y,x,y-h,x+w,y,x,y+h],color,alpha);
}

export function wisp(g,x,y,kind,r,time,active=true) {
  const high=kind==='halo', tint=high?violet:ice, shimmer=.5+.5*Math.sin(time*5);
  const a=active?1:.68;
  g.fillStyle(tint,.10*a).fillCircle(x,y,r*1.64);
  if(high){
    // The flattened orbit and two downward hooks foreshadow a horizontal rim.
    g.lineStyle(Math.max(2,r*.22),ink,a).strokeEllipse(x,y,r*2.48,r*.92);
    g.lineStyle(Math.max(1.2,r*.13),tint,a).strokeEllipse(x,y-1,r*2.38,r*.84);
    for(const side of [-1,1])polygon(g,[x+side*r*.79,y-1,x+side*r*.42,y+r*.79,x+side*r*.30,y+2],tint,a);
    diamond(g,x,y,r*.49,r*.61,ink,a);
    diamond(g,x,y-1,r*.30,r*.46,pale,a);
  }else{
    // Three separate upright splinters trail the ground wisp.
    for(const side of [-1,0,1]){
      const px=x+side*r*.48, dy=side===0?r:r*.64;
      polygon(g,[px-r*.32,y+3,px+side*r*.22,y-dy,px+r*.34,y+2,px,y+r*.73],ink,a);
      polygon(g,[px-r*.13,y,px+side*r*.22,y-dy+2,px+r*.2,y,px,y+r*.56],side?ice:pale,a);
    }
  }
  if(active){
    g.lineStyle(1.4,tint,.62+shimmer*.25).beginPath().arc(x,y,r*1.48,time*2,time*2+2.0).strokePath();
    g.lineStyle(1.4,tint,.62+shimmer*.25).beginPath().arc(x,y,r*1.48,time*2+Math.PI,time*2+Math.PI+2).strokePath();
  }
}

export function paintWave(g,w,kind,t) {
  const {x,y,points}=w, high=kind==='halo', tint=high?violet:ice;
  for(let i=1;i<=4;i++){
    const tail=x+i*8;
    g.lineStyle(1.6,tint,(1-i/5)*.57).lineBetween(tail,y-(high?3:4+i*2),tail+10,y-(high?4:6+i*2));
  }
  polygon(g,points,ink);
  if(high){
    polygon(g,[x-26,y-3,x-11,y-7,x+11,y-7,x+23,y-5,x+3,y,x-15,y+2],violet);
    polygon(g,[x-14,y+2,x+16,y,x+7,y+10,x-7,y+10],0x947cd1);
    g.lineStyle(1.8,pale,.96).lineBetween(x-22,y-3,x+14,y-5);
  }else{
    for(const [off,tip,h] of [[-16,-13,17],[-7,3,33],[9,17,26]]){
      polygon(g,[x+off-5,y-2,x+tip,y-h,x+off+7,y-3],0x65aecd);
      g.lineStyle(1.8,pale,1).lineBetween(x+off-4,y-3,x+tip,y-h+2);
    }
    g.fillStyle(ice,.7).fillEllipse(x+6,y-2,20+Math.sin(t*28)*5,3);
  }
}

export function splinters(g,p,t,color) {
  const spread = ease(t)*p.size*.65;
  for(let i=0;i<10;i++){
    const angle=i*Math.PI/5+.21;
    const x=p.x+Math.cos(angle)*spread,y=p.y+Math.sin(angle)*spread+t*t*33;
    diamond(g,x,y,2+i%3,5+i%4,color,1-t);
  }
}

export class CrownArt {
  constructor(scene) { this.scene=scene; }

  prepare() {
    const s=this.scene;
    if(this.loading || s.textures.exists(atlas))return;
    this.loading=true;
    const sheet=new Image();
    sheet.onload=()=>{
      this.loading=false;
      if(!s.sys.isActive() || s.textures.exists(atlas))return;
      const texture=s.textures.addImage(atlas,sheet);
      frames.forEach((name,i)=>texture.add(name,0,(i%3)*384,Math.floor(i/3)*384,384,384));
    };
    sheet.onerror=()=>{this.loading=false;};
    sheet.src=new URL('./frost-duel.webp?v=6202449a0ede',import.meta.url).href;
  }

  hide() { for(const view of [this.back,this.front,this.body,this.title,this.alternative])view?.setVisible(false); }

  draw(fight,b) {
    const s=this.scene, t=clamp(b.ms/fight.duration(b)), p=crownPose(fight,b,t);
    if(!this.back){
      this.back=s.add.graphics().setDepth(7.55);
      this.front=s.add.graphics().setDepth(7.85);
      this.title=s.add.text(0,0,'',{fontFamily:'Georgia, serif',fontStyle:'bold',fontSize:'15px',
        color:'#fff2d5',backgroundColor:'#172136',padding:{x:6,y:2}}).setOrigin(.5,1).setDepth(12);
    }
    const back=this.back.setVisible(true).clear(), g=this.front.setVisible(true).clear();
    const time=s.steadyCues?0:s.elapsed-b.musicStart, heart=heartPoint(p), alive=b.phase!=='fall' && b.phase!=='cleared';
    let alternative='';
    let caption=b.phase==='arrival'?'THE FROST CROWN':'';
    if(alive){
      back.fillStyle(0x26314d,.38).fillEllipse(p.x,p.floor-2,p.size*.54,7);
      // A procession of small attendant lights passes behind the monarch. Only
      // the bound wisp comes forward, grows a bright rim and becomes shootable.
      for(let i=0;i<3;i++){
        const a=time*1.65+i*Math.PI*2/3;
        const x=p.x+Math.cos(a)*p.size*.46,y=p.y+Math.sin(a)*p.size*.18-Math.cos(a)*p.size*.14;
        diamond(back,x,y,2.4,5.3,i===1?violet:ice,.72);
        back.fillStyle(pale,.40).fillCircle(x-3*Math.sin(a),y-2,1.5);
      }
    }
    if(s.textures.exists(atlas)){
      if(!this.body)this.body=s.add.image(0,0,atlas,p.frame).setDepth(7.7);
      this.body.setFrame(p.frame).setPosition(p.x,p.y).setDisplaySize(p.size,p.size)
        .setAngle(p.angle).setAlpha(p.alpha).setVisible(true);
    }else{
      // Keep the attack silhouette and target legible during a delayed download.
      diamond(back,p.x,p.y,p.size*.24,p.size*.45,ink,p.alpha);
      for(const side of [-1,1]){
        const handY=p.y+(p.frame==='halo'?-.44:p.frame==='rake'?.34:.04)*p.size;
        diamond(back,p.x+side*p.size*(p.frame==='open'?.40:.25),handY,8,14,ice,p.alpha);
      }
      for(let i=-2;i<=2;i++)diamond(back,p.x+i*7,p.y-p.size*.33,4,14-Math.abs(i)*2,pale,p.alpha);
    }
    if(b.fractured && alive && b.phase!=='open'){
      for(const side of [-1,1])diamond(g,p.x+side*p.size*.29,p.y-p.size*.31+Math.sin(time*3)*3,3,8,violet,.9);
    }
    if(b.phase==='gather'){
      const pos=wispPoint(fight,b,t), to=launch(fight,b.kind), strength=ease(t/.75);
      const tint=b.kind==='halo'?violet:ice;
      const midX=(heart.x+pos.x)/2,midY=Math.min(heart.y,pos.y)-12;
      g.lineStyle(1.5,tint,.72).beginPath().moveTo(heart.x,heart.y)
        .lineTo(midX,midY).lineTo(pos.x,pos.y).strokePath();
      if(t>.34){
        if(b.kind==='rake'){
          for(let i=0;i<3;i++) g.fillStyle(ice,.24+strength*.37)
            .fillTriangle(to.x-8-i*11,p.floor-2,to.x-5-i*11,p.floor-4-(7+i*2)*strength,to.x-i*11,p.floor-2);
        }else{
          g.lineStyle(2,violet,.26+strength*.36).lineBetween(to.x-14,to.y,to.x-36,to.y);
          g.lineStyle(1.3,pale,.32+strength*.34).lineBetween(to.x-19,to.y-5,to.x-49,to.y-5);
        }
      }
      const bound=fight.bound(b);
      wisp(g,pos.x,pos.y,b.kind,9+7*strength,time,bound);
      if(bound&&fight.canCueShot(fight.duration(b)-b.ms)){
        caption='SHOOT THE WISP';
        fight.drawShotBrackets(g,pos.x,pos.y,22);
      }else{
        caption=b.kind==='halo'?'HIGH SWEEP FORMING':'LOW WAVE FORMING';
      }
    }
    if(b.phase==='gather'&&fight.campaign.frostwheel&&fight.bound(b)&&!s.player.attackCooldownMs){
      const high=b.kind==='halo',left=fight.duration(b)-b.ms;
      const ready=fight.canCueShot(left);
      const match=high!==s.player.grounded;
      const move=match?(high?'CUT HIGH':'CUT LOW'):(high?'JUMP + CUT':'LAND + CUT');
      if(left>=(match?130:330)){
        // Keep the ranged target named for the entire firing window. The
        // second choice can change as the player jumps or lands.
        if(ready)alternative='OR '+move;
        else caption=move;
      }
    }
    if(b.phase==='wheel'){
      const first=fight.wheelWisp(b);
      if(!castHit(b))wisp(g,first.x,first.y,b.kind,16,time);
      g.fillStyle(ink,.9).fillCircle(heart.x,heart.y,13);
      diamond(g,heart.x,heart.y,7,11,gold);
      diamond(g,heart.x,heart.y,3,6,pale);
      drawWheel(s,g,b,first,heart);
      caption=wheelCue(b).text.toUpperCase();
    }
    if(b.phase==='flight'){
      const wave=waveShape(fight,b,t);
      paintWave(g,wave,b.kind,t);
      const runnerLeft=window.GRIM_CORE.collisionBox(s.player.x,s.feetY,false).x;
      if(!b.hit&&wave.points.some((v,i)=>i%2===0&&v>=runnerLeft))
        caption=b.kind==='halo'?'HIGH SWEEP · HOLD SLIDE':'LOW WAVE · JUMP';
    }
    if(b.phase==='polar')fight.polar.draw(g,b,heart,p.floor);
    if(b.phase==='snowball')fight.snow.draw(g,b);
    if(b.phase==='return'){
      caption='WISP REFLECTED';
      const x0=s.player.x+b.returnFrom*s.width,y0=p.floor-b.returnY;
      const drift=ease(t), arc=Math.sin(Math.PI*drift);
      const x=mix(x0,heart.x,drift),y=mix(y0,heart.y,drift)-arc*p.size*.34;
      const previous=clamp(drift-.13);
      g.lineStyle(3,gold,.84).lineBetween(mix(x0,heart.x,previous),
        mix(y0,heart.y,previous)-Math.sin(Math.PI*previous)*p.size*.34,x,y);
      wisp(g,x,y,b.kind,14-5*t,-time);
      if(t>.76)diamond(g,heart.x,heart.y,5+8*(t-.76),10,gold,t);
    }
    if(fight.campaign.hard && b.paired && !b.follow && (b.phase==='flight'||b.phase==='return'||b.phase==='wheel') && t>.24){
      const kind=b.kind==='rake'?'halo':'rake', next=nextWisp(p,kind,ease((t-.24)/.76));
      wisp(g,next.x,next.y,kind,5+5*t,time,false);
    }
    if(b.phase==='quiver'&&!b.landed)caption='ICE QUIVER ×'+b.shards;
    if(b.phase==='saw')caption=fight.saw.draw(g,b,heart,p);
    if(b.phase==='open'){
      const pulse=.5+.5*Math.sin(time*9);
      g.fillStyle(gold,.18+.12*pulse).fillCircle(heart.x,heart.y,14+pulse*4);
      diamond(g,heart.x,heart.y,6+pulse,10+pulse,gold);
      diamond(g,heart.x-1,heart.y-1,2.8,5,pale);
      for(const side of [-1,1])g.lineStyle(1.7,gold,.84).beginPath()
        .moveTo(heart.x+side*12,heart.y-6).lineTo(heart.x+side*16,heart.y)
        .lineTo(heart.x+side*12,heart.y+6).strokePath();
      const ready=fight.canCueShot(fight.duration(b)-b.ms);
      caption=ready?'SHOOT THE HEART':'EXPOSED HEART';
      if(ready&&s.player.iceStock)caption='SHOOT HEART +'+s.player.iceStock;
      if(ready)fight.drawShotBrackets(g,heart.x,heart.y,21);
      if(!s.player.attackCooldownMs&&fight.saw.available(b)){
        if(ready)alternative='OR HOLD CUT';
        else caption='HOLD CUT TO SAW';
      }
    }
    if(!s.reducedMotion&&['fracture','fall','struck'].includes(b.phase))splinters(g,p,t,b.phase==='struck'?gold:ice);
    // Keep the caption with the fight on tall screens and below the HUD
    // on short ones. A steady anchor lets the Crown move beneath the words.
    const {lead,size,floor}=layout(s);
    const barX=s.player.x+lead*.54,barY=Math.max(s.renderCameraY+96,floor-size-17);
    const barW=b.maxHp*9;
    g.fillStyle(ink,.92*p.alpha).fillRoundedRect(barX-barW/2-4,barY-4,barW+8,9,4);
    for(let i=0;i<b.maxHp;i++)g.fillStyle(i<b.hp?(b.fractured?violet:ice):0x495270,p.alpha)
      .fillRoundedRect(barX-barW/2+i*9,barY-1,7,3,1.5);
    // Keep the choice and throttle prompts together, clear of pickup
    // notices and the moving Piercing Bolt diamond on short screens.
    const lowerPrompt=fight.campaign.crownSaw&&(b.phase==='open'||b.phase==='saw'||b.phase==='quiver');
    const cueY=lowerPrompt&&s.width>s.height?Math.min(floor+35,s.renderCameraY+s.height-6):barY-7;
    if(this.title.text!==caption)this.title.setText(caption);
    if(alternative){
      this.alternative??=s.add.text(0,0,'',{fontFamily:'Georgia, serif',fontStyle:'bold',fontSize:'14px',
        color:'#95edff',backgroundColor:'#172136',padding:{x:5,y:2}}).setOrigin(0,1).setDepth(12);
      if(this.alternative.text!==alternative)this.alternative.setText(alternative);
      this.alternative.setPosition(barX+(this.title.width-this.alternative.width)/2,cueY).setVisible(true);
    }else this.alternative?.setVisible(false);
    this.title.setPosition(barX-(alternative?this.alternative.width/2:0),cueY).setVisible(Boolean(caption));
  }
}
