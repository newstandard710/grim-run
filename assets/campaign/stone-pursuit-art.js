const textureKey = 'stone-pursuit';
const parts = {body:[0,0,248,270], upper:[272,0,220,146], fore:[544,0,250,130],
  fist:[0,272,192,170], thigh:[272,272,145,232], calf:[589,272,112,174], foot:[544,433,153,71]};
const clamp = n => Math.max(0,Math.min(1,n));
const ease = n => { const t=clamp(n); return t*t*(3-2*t); };
const mix = (a,b,t) => a+(b-a)*t;
const point = (x,y) => ({x,y});
const between = (a,b,t) => point(mix(a.x,b.x,t),mix(a.y,b.y,t));
const arm = (x,y,ex,ey,roll=0) => ({hand:point(x,y),elbow:point(ex,ey),roll});
const blendArm = (a,b,t) => ({hand:between(a.hand,b.hand,t),elbow:between(a.elbow,b.elbow,t),roll:mix(a.roll,b.roll,t)});
const stance = (arm, shift=0, sink=0, lean=0, plant=0, gap=0) => ({arm,shift,sink,lean,plant,gap});
function blend(a,b,t) {
  return stance(blendArm(a.arm,b.arm,t),mix(a.shift,b.shift,t),mix(a.sink,b.sink,t),
    mix(a.lean,b.lean,t),mix(a.plant,b.plant,t),mix(a.gap,b.gap,t));
}
function track(t,keys) {
  for(let i=1;i<keys.length;i++){
    const [end,to]=keys[i], [start,from]=keys[i-1];
    if(t<=end) return blend(from,to,ease((t-start)/(end-start)));
  }
  return keys[keys.length-1][1];
}

// Heights in the choreography are measured up from the road. The damaging
// passage and wrist openings use Reaper-sized world units in every orientation.
export function pursuitPose(s,b,t) {
  const x=b.phase==='cliff'?s.player.stone.base:s.player.x,floor=s.terrain.anchorAt(x),ridge=b.attack==='ridge';
  const h=Math.min(438,s.height*.885), width=Math.min(h*.60,s.width*.50);
  const span=Math.min(327,s.width*.38), reach=Math.min(width*.64,span-.15*width);
  const handW=Math.min(98,Math.max(73,width*.45)),handH=handW*.81,foreH=handH*.77;
  const stride=Math.sin((s.elapsed-b.musicStart)*5.8);
  const waveStart=112, grounded=handH*.46, lane=78.5+handH*.465;
  const ready=arm(span-width*.36,h*.39+7*stride,span+width*.10,h*.53,-8);
  const rest=arm(span+width*.32,h*.39-7*stride,span+width*.26,h*.55,12);
  const raised=arm(span-reach,h*.80,span-width*.34,h*.88,-37);
  const planted=arm(waveStart,grounded,span-width*.20,h*.34,0);
  const waiting=attack=>attack==='ridge'
    ? arm(waveStart+width*.09,grounded+18,span+width*.10,h*.41,7)
    : arm(span-reach+12,h*.74,span-width*.26,h*.81,-23);
  const idle=stance(ready);
  const start=b.linked?stance(waiting(b.attack)):idle;
  const loaded=ridge ? stance(planted,-width*.13,h*.16,-22,1)
    : stance(raised,width*.05,-h*.015,15,1);
  const wrist=point(ridge?73:66,ridge?83:53);
  const exposed=stance(arm(wrist.x-20,wrist.y-11,span-width*.34,h*.39,18),-width*.10,h*.10,-17,.88,1);
  const braced=()=>stance(arm(span,72,span+width*.34,h*.46,18),width*.12,h*.025,0,1);
  const recoil=stance(arm(span-width*.57,h*.67,span+width*.02,h*.70,-33),width*.13,h*.06,19,.72);
  const guard=()=>stance(arm(span+width*.25,69,span+width*.33,h*.44,14),-width*.16,h*.08,-14,1);
  let pose=idle, entrance=0,collapse=0;
  switch(b.phase){
    case 'arrival': {
      entrance=(1-ease(t/.79))*Math.min(245,s.width*.65);
      pose=track(t,[[0,idle],[.46,idle],[.72,stance(ready,-width*.05,h*.075,-9,1)],[1,idle]]);
      break;
    }
    case 'wind': {
      if(ridge){
        const hammer=stance(arm(waveStart+width*.26,h*.47,span+width*.12,h*.64,-16),width*.03,-h*.02,7,.45);
        const bite=stance(arm(waveStart+width*.22,grounded,span-width*.06,h*.40),-width*.045,h*.14,-13,1);
        pose=track(t,[[0,start],[.20,b.linked?start:hammer],[.39,bite],[.78,loaded],[1,loaded]]);
      }else{
        const draw=stance(arm(span-width*.21,h*.64,span+width*.10,h*.71,-21),width*.02,h*.025,6,.70);
        pose=track(t,[[0,start],[.28,b.linked?start:draw],[.62,loaded],[1,loaded]]);
      }
      break;
    }
    case 'strike': {
      const end=b.follow?idle:exposed;
      if(ridge){
        const heave=stance(arm(waveStart-25,h*.48,span-width*.22,h*.63,-28),-width*.16,h*.04,-13,1);
        pose=track(t,[[0,loaded],[.28,heave],[.47,heave],[1,end]]);
      }else if(b.cast){
        // Punch the stone across the runner's path, stopping the fist well
        // behind it. Only the detached gold rim travels into contact.
        const cast=stance(arm(133,115,span-width*.10,h*.50,-12),-width*.06,h*.04,-12,1);
        pose=track(t,[[0,loaded],[.19,cast],[.57,cast],[1,end]]);
      }else{
        // The backhand comes down ahead of the runner before it travels across.
        // Keeping the knuckle's lower edge fixed makes the full-sized slide legible.
        const shelf=stance(arm(101,lane,span-width*.18,h*.62),-width*.04,h*.055,-8,1);
        const cross=stance(arm(-59,lane,49,lane+13),-width*.16,h*.13,-23,1);
        const lift=stance(arm(-11,lane+65,span-width*.43,h*.53,-25),-width*.10,h*.10,-17,1);
        pose=track(t,[[0,loaded],[.29,shelf],[.56,cross],[.64,cross],[.83,lift],[1,end]]);
      }
      break;
    }
    case 'clash': {
      // Brace the wrist within blade reach and lift the elbow to show the
      // path to the socket. Let the shoulder take the force of each hit.
      const q=b.clash,age=q.end==null?0:b.ms-q.end;
      const kick=q.damage&&!s.reducedMotion?Math.sin(Math.PI*clamp(age/310)):0;
      const brace=stance(arm(wrist.x-20,wrist.y-11,span*.61+30,h*(.46+.06*kick),18),
        width*(.04+.1*kick),h*.025,6+12*kick,1,1);
      const settle=q.end!=null&&(q.second||!b.hp)?ease((age-270)/270):0;
      pose=blend(exposed,brace,(q.second?1:ease(b.ms/310))*(1-settle));
      break;
    }
    case 'summit': {
      // Pull the guarding arm clear of both seals as the climber rises.
      pose=blend(exposed,guard(),b.tier===1?ease(b.ms/210):1);
      break;
    }
    case 'cliff': {
      const a=s.player.stone;
      pose=blend(recoil,guard(),a.mode==='catch'?ease(a.age/250):1);
      if(b.flash>0&&!s.reducedMotion)pose=blend(pose,recoil,.34*Math.sin(Math.PI*clamp(b.flash/230)));
      break;
    }
    case 'orbit': {
      // Bring the damaged fist under the orbit and flinch with each shattered pin.
      const orbitArm=stance(arm(Math.min(132,span),96,span+width*.29,h*.43,12),width*.12,h*.025,0,1);
      pose=blend(exposed,orbitArm,ease(s.player.stone.age/280));
      if(b.flash>0&&!s.reducedMotion)
        pose=blend(pose,recoil,.24*Math.sin(Math.PI*clamp(b.flash/220)));
      break;
    }
    case 'lode':
    case 'cairn':
    case 'sling': {
      // Plant the casting hand below the breastplate, in the two sight lines.
      const a=s.player.stone;
      const cast=stance(arm(133,115,span-width*.10,h*.50,-12),-width*.06,h*.04,-12,1);
      pose=blend(cast,braced(),a.phase==='aim'||a.phase==='cairn'||a.phase==='lode'?ease(a.age/210):1);
      if((b.phase==='cairn'||b.phase==='lode'||a.phase==='tilt'||a.phase==='mill')&&b.flash>0&&!s.reducedMotion)
        pose=blend(pose,recoil,.28*Math.sin(Math.PI*clamp(b.flash/210)));
      break;
    }
    case 'stagger': {
      const knocked=s.player.stone?.sling||b.cairnHit?braced():stance(arm(142,113,span-width*.12,h*.54,-12),-width*.045,h*.045,-9,1);
      pose=track(t,[[0,knocked],[.28,recoil],[.58,recoil],[1,exposed]]);
      break;
    }
    case 'link': pose=idle;break;
    case 'open': pose=exposed;break;
    case 'recover': pose=blend(exposed,b.linked?stance(rest):idle,ease(t));break;
    case 'fracture': pose=track(t,[[0,exposed],[.20,recoil],[.45,recoil],
      [.68,stance(ready,-width*.05,h*.17,-16,1)],[1,idle]]);break;
    case 'cleared':
    case 'fall': {
      collapse=b.phase==='cleared'?1:ease(t);
      pose=blend(exposed,stance(arm(28,15,83,40,36),-width*.42,h*.34,-63,1),collapse);
      break;
    }
  }

  if(b.leavingSummit){
    if(b.phase==='recover'&&b.leavingSummit==='hit')pose=track(t,[[0,guard()],[.25,recoil],[1,b.linked?stance(rest):idle]]);
    else pose=blend(guard(),pose,ease(b.ms/210));
  }

  // On a chained blow the far hand visibly stages, takes the weight through the
  // link, and delivers the next attack from its own shoulder.
  const preview=b.follow&&b.phase==='strike'?ease((t-.49)/.48):0;
  const balance=ridge ? arm(span+width*.27,h*.49,span+width*.16,h*.62,23)
    : arm(span+width*.22,h*.31,span+width*.32,h*.48,22);
  const counter=blendArm(rest,balance,pose.plant*.75);
  let near=pose.arm,far=blendArm(counter,waiting(b.follow),preview);
  if(b.phase==='link'){
    near=blendArm(ready,rest,ease(t));
    far=waiting(b.follow);
  }else if(b.linked){
    far=pose.arm;
    near=b.phase==='recover'?blendArm(counter,ready,ease(t)):counter;
  }
  const shift=pose.shift+entrance, bob=Math.abs(stride)*5*(1-pose.plant);
  const hip=point(x+span+shift,floor-h*.39+pose.sink+bob);
  const radians=pose.lean*Math.PI/180;
  const onBody=(dx,dy)=>point(hip.x+dx*Math.cos(radians)-dy*Math.sin(radians),hip.y+dx*Math.sin(radians)+dy*Math.cos(radians));
  const torso=onBody(-width*.035,-h*.265);
  const joint=q=>point(x+q.x+entrance,floor-q.y);
  const worldArm=(a,socket)=>({hand:joint(a.hand),elbow:joint(a.elbow),roll:a.roll,shoulder:socket});
  const front=worldArm(near,onBody(width*.07,-h*.35));
  const rear=worldArm(far,onBody(-width*.20,-h*.32));
  const active=b.linked?rear:front;
  return {x,floor,h,width,span,stride,waveStart,hip,torso,radians,front,rear,active,
    fist:active.hand,elbow:active.elbow,wrist:point(active.hand.x+20,active.hand.y-11),
    handW,handH,foreH,plant:pose.plant,gap:pose.gap,collapse,entrance};
}

export function ridgeOutline(p,t) {
  const x=p.x+mix(p.waveStart,-89,t),y=p.floor;
  const height=42*(.18+.82*ease(t/.27))*(1-.68*ease((t-.84)/.16));
  return [[-31,0],[-21,-.23],[-14,-.56],[-5,-.47],[6,-1],[12,-.64],
    [18,-.71],[27,-.18],[33,0]].map(([dx,h])=>point(x+dx,y+height*h));
}
function knuckles(p) {
  const f=p.fist;
  return [[-.46,-.14],[-.36,-.38],[.04,-.45],[.39,-.28],[.48,-.09],[.43,.26],[.22,.44],[-.20,.465],[-.46,.23]]
    .map(([dx,dy])=>point(f.x+dx*p.handW,f.y+dy*p.handH));
}
export function sweepOutlines(p,t) {
  if(t>.82) return [];
  const f=p.fist,e=p.elbow,h=p.foreH;
  return [knuckles(p),[point(f.x,f.y-h*.29),point(e.x,e.y-h*.41),point(e.x+4,e.y+h*.41),point(f.x+5,f.y+h*.32)]];
}

const palette={shadow:0x252534,slate:0x58546a,facet:0x8e8995,edge:0xe7d4b8,gold:0xefb76b};

export class PursuitArt {
  constructor(scene) { this.s=scene; }

  prepare() {
    const s=this.s;
    if(this.loading||s.textures.exists(textureKey)) return;
    this.loading=true;
    const image=new Image();
    image.onload=()=>{
      this.loading=false;
      if(!s.sys.isActive()||s.textures.exists(textureKey)) return;
      const texture=s.textures.addImage(textureKey,image);
      for(const [name,frame] of Object.entries(parts)) texture.add(name,0,...frame);
    };
    image.onerror=()=>{this.loading=false;};
    image.src=new URL('./stone-pursuit.webp?v=5a7dd27dbe8a',import.meta.url).href;
  }

  init() {
    const s=this.s;
    this.back=s.add.graphics().setDepth(7.44).setVisible(false);
    this.edge=s.add.graphics().setDepth(7.94);
    this.pieces=new Map();
    this.label=s.add.text(0,0,'STONE GUARDIAN',{fontFamily:'Georgia, serif',fontSize:'14px',fontStyle:'bold',
      color:'#fff0cc',stroke:'#1b1824',strokeThickness:4}).setOrigin(.5,1).setDepth(12);
  }

  hide() {
    if(!this.back?.visible) return;
    document.getElementById('game').classList.remove('stone-pursuit');
    this.back.setVisible(false);this.edge.setVisible(false);this.label.setVisible(false);
    for(const image of this.pieces.values()) image.setVisible(false);
  }

  piece(slot,frame,at,w,h,angle,shade,depth) {
    if(!this.s.textures.exists(textureKey)) {
      const g=this.back,c=frame==='fist'?0xab9173:0x686876;
      g.save().translateCanvas(at.x,at.y).rotateCanvas(angle).fillStyle(c,this.alpha);
      g.fillPoints([point(-w*.48,-h*.18),point(-w*.23,-h*.45),point(w*.34,-h*.49),
        point(w*.48,h*.18),point(w*.12,h*.49),point(-w*.4,h*.33)],true).restore();
      return;
    }
    let sprite=this.pieces.get(slot);
    if(!sprite) {
      sprite=this.s.add.image(0,0,textureKey,frame);
      this.pieces.set(slot,sprite);
    }
    sprite.setVisible(true).setPosition(at.x,at.y).setDisplaySize(w,h).setRotation(angle)
      .setDepth(depth).setTint(shade).setAlpha(this.alpha);
  }

  bone(slot,frame,from,to,h,shade,depth) {
    const dx=from.x-to.x,dy=from.y-to.y;
    this.piece(slot,frame,between(from,to,.5),Math.hypot(dx,dy)+h*.35,h,Math.atan2(dy,dx),shade,depth);
  }

  leg(p,far) {
    const {hip,width,h,floor,plant,collapse}=p,side=far?1:-1,step=far?-p.stride:p.stride;
    const lift=Math.max(0,-step)*(1-plant),legWidth=width*(far?.31:.36);
    const footW=legWidth*1.16,footH=footW*71/153;
    const soleY=floor-h*.115*lift;
    const spread=Math.min(width*.24,14+(p.span-p.waveStart)*.45);
    const ankle=point(p.x+p.span+p.entrance+side*(width*.105+spread*plant)+width*step*.26*(1-plant),
      soleY-footH*.70);
    const knee=point(ankle.x-width*(.08+.11*plant)+step*9*(1-plant),
      mix(hip.y,ankle.y,.43)-lift*h*.045+collapse*12);
    const angle=(a,b)=>Math.atan2(a.x-b.x,b.y-a.y);
    const shade=far?0xacabb7:0xffffff,key=far?'far':'near',depth=far?7.46:7.54;
    this.piece(key+'thigh','thigh',between(hip,knee,.52),legWidth,Math.hypot(knee.x-hip.x,knee.y-hip.y)+h*.09,
      angle(hip,knee),shade,depth);
    this.piece(key+'shin','calf',between(knee,ankle,.52),legWidth*.76,Math.hypot(ankle.x-knee.x,ankle.y-knee.y)+legWidth*.34,
      angle(knee,ankle),shade,depth+.01);
    const tilt=step*.19*(1-plant)+side*collapse*.28;
    const foot=point(ankle.x-footW*.14,soleY-footH*.5-Math.abs(Math.sin(tilt))*footW*.35);
    this.piece(key+'boot','foot',foot,footW,footH,tilt,shade,depth+.015);
    return point(foot.x-footW*.34,soleY);
  }

  drawArm(p,far,emphasis,flash) {
    const a=far?p.rear:p.front,active=a===p.active;
    const scale=far?mix(.87,1,emphasis):1, gap=active?p.gap:0;
    const dx=a.elbow.x-a.hand.x,dy=a.elbow.y-a.hand.y,d=Math.max(1,Math.hypot(dx,dy));
    // The fist drops away from the bracer in recovery. The exposed amber
    // bearing between those two painted slabs is the actual Scythe target.
    const gapLength=gap*(p.handW*.46+16);
    const foreTip=point(a.hand.x+dx/d*gapLength,a.hand.y+dy/d*gapLength);
    const shade=active&&flash>135?0xffddb0:far&&emphasis<.5?0x9596a4:0xffffff;
    const depth=active?7.82:far&&emphasis>.25?7.75:7.49;
    const high=a.hand.y<p.floor-p.h*.67;
    // The upper arm seats under the shoulder plate. A chambered forearm
    // crosses behind the face, leaving both the eye and the raised fist visible.
    this.bone(far?'farUpper':'upper','upper',a.shoulder,a.elbow,p.foreH*1.33*scale,shade,Math.min(depth,7.62));
    this.bone(far?'farFore':'fore','fore',a.elbow,foreTip,p.foreH*scale,shade,high?Math.min(depth,7.64):depth+.012);
    this.piece(far?'farHand':'hand','fist',a.hand,p.handW*scale,p.handH*scale,a.roll*Math.PI/180,shade,depth+.022);
  }

  draw(b,t) {
    if(!this.back) this.init();
    if(!this.back.visible) document.getElementById('game').classList.add('stone-pursuit');
    const g=this.back.setVisible(true).clear(),ink=this.edge.setVisible(true).clear();
    const p=pursuitPose(this.s,b,t),{floor,fist,hip,torso}=p;
    const farLead=b.linked?(b.phase==='recover'?1-ease(t):1)
      :b.phase==='link'?1:b.follow&&b.phase==='strike'?ease((t-.49)/.48):0;
    this.alpha=1-ease((p.collapse-.62)/.38);
    g.fillStyle(0x171826,.36*this.alpha).fillEllipse(hip.x,floor-1,p.width*(1.03+p.plant*.14),p.h*.044);
    this.leg(p,true);
    const boot=this.leg(p,false);
    if(b.phase==='arrival'&&t>.5&&t<.88) this.debris(g,boot.x,floor,(t-.5)/.38,1,60);
    const tintMs=this.s.reducedFlashes?0:b.flash;
    this.drawArm(p,true,farLead,tintMs);
    this.piece('torso','body',torso,p.width,p.h*.61,p.radians,tintMs>135?0xffddb0:0xffffff,7.66);
    this.drawArm(p,false,0,tintMs);

    if(b.phase==='wind'&&b.attack==='ridge'&&t>=.36) {
      const drag=ease((t-.36)/.42),start=p.x+p.waveStart+p.width*.22;
      g.lineStyle(3,0x463a36,.83).lineBetween(fist.x-7,floor-1,start+13,floor-1);
      g.lineStyle(1.6,palette.edge,.75).lineBetween(fist.x,floor-2,start+8,floor-2);
      // Loose flakes lever out of the road against the moving knuckles.
      for(let i=0;i<3;i++){
        const px=fist.x-p.handW*.36-i*9, lift=(5+(i===1?6:1))*drag;
        const top=point(px+4,floor-lift);
        ink.fillStyle(palette.slate,.96).fillTriangle(px-8,floor,top.x,top.y,px+9,floor);
        ink.lineStyle(1.7,palette.edge,.88).lineBetween(px-8,floor,top.x,top.y);
      }
      this.debris(ink,fist.x-9,floor,(t-.36)*2.45,.86,38+drag*24);
    }
    if(b.phase==='strike'&&b.attack==='ridge') {
      const rock=ridgeOutline(p,t),tip=rock[4];
      ink.fillStyle(palette.shadow).fillPoints(rock,true);
      ink.fillStyle(palette.slate).fillTriangle(rock[1].x,rock[1].y,tip.x,tip.y,tip.x-5,floor);
      ink.fillStyle(palette.facet).fillTriangle(tip.x,tip.y,rock[5].x,rock[5].y,tip.x-5,floor);
      ink.lineStyle(2,palette.edge,.94).strokePoints(rock.slice(1,-1),false);
      this.debris(g,tip.x+12,floor,t,1,43);
      if(t<.49) this.debris(ink,p.x+p.waveStart,floor,t/.49,1,77);
    }
    if(b.phase==='strike'&&b.attack==='sweep'&&!b.cast&&t>.29&&t<.74) {
      const trail=57*Math.sin(Math.PI*clamp((t-.29)/.45));
      g.lineStyle(3,palette.edge,.55).lineBetween(fist.x+10,fist.y-18,fist.x+trail+15,fist.y-22);
      ink.lineStyle(2,palette.edge,.85).strokePoints(knuckles(p).slice(5),false);
    }
    if(p.gap>.03) this.bearing(ink,p,b);
    if(b.split) this.fracture(ink,p,b,t);
    if(p.collapse>0) this.debris(g,hip.x+30,floor,t,1-p.collapse*.4,102);
    this.health(b,t);
    return p;
  }

  bearing(ink,p,b) {
    const {wrist:w,gap}=p,light=this.s.steadyCues ? .90 : b.flash>0?1:.85+.12*Math.sin(b.ms/105);
    const size=13*gap;
    const shell=[point(w.x-size*1.35,w.y+size*.36),point(w.x-size*.58,w.y-size*.74),
      point(w.x+size*.36,w.y-size),point(w.x+size*1.3,w.y-size*.12),
      point(w.x+size*.47,w.y+size*.77),point(w.x-size*.55,w.y+size*.88)];
    ink.fillStyle(0x4d3c40,gap*this.alpha).fillPoints(shell,true);
    ink.fillStyle(0x9d7754,gap*this.alpha).fillTriangle(shell[0].x,shell[0].y,shell[1].x,shell[1].y,w.x,w.y);
    ink.fillStyle(0x746369,gap*this.alpha).fillTriangle(shell[3].x,shell[3].y,shell[4].x,shell[4].y,w.x,w.y);
    ink.lineStyle(2,0xdab68b,gap*this.alpha).strokePoints(shell.slice(0,3),false);
    const seam=[point(w.x-size,w.y+size*.41),point(w.x-size*.31,w.y-size*.26),point(w.x+size*.15,w.y+size*.14),point(w.x+size*.85,w.y-size*.52)];
    ink.lineStyle(6,0xd77c32,gap*light*this.alpha).strokePoints(seam,false);
    ink.lineStyle(2.4,0xffe8a7,gap*light*this.alpha).strokePoints(seam,false);
    if(b.flash>0) this.debris(ink,w.x,w.y,1-b.flash/230,1,47);
  }

  fracture(ink,p,b,t) {
    const {torso,h,radians}=p;
    const chest=(dx,dy)=>point(torso.x+h*(dx*Math.cos(radians)-dy*Math.sin(radians)),
      torso.y+h*(dx*Math.sin(radians)+dy*Math.cos(radians)));
    const seam=[chest(-.07,-.16),chest(-.022,-.07),chest(-.042,-.025),chest(.012,.06),chest(-.015,.11),chest(.04,.17)];
    ink.lineStyle(5,0x633f35,this.alpha).strokePoints(seam,false);
    ink.lineStyle(2.5,0xffcf83,this.alpha*.91).strokePoints(seam,false);
    if(b.phase==='fracture'||p.collapse>0){
      const crown=chest(0,-.18),fade=1-ease((t-.62)/.38);
      for(let i=0;i<8;i++){
        const px=crown.x+(i-3.5)*h*.095*t,py=crown.y+h*(.68*t*t-(.26+i%3*.12)*t),r=3+i%4;
        ink.fillStyle(i%2?palette.edge:palette.slate,fade).fillTriangle(px-r,py+r,px+r,py-r*2,px+r+2,py);
      }
    }
  }

  debris(g,x,y,t,alpha,reach) {
    if(this.s.reducedMotion)return;
    for(let i=0;i<8;i++){
      const life=clamp(t*1.3-i*.055);
      if(life<=0||life>=1)continue;
      const dx=life*reach*(.52+i*.073)*(i%3===0?1:-1),dy=Math.sin(life*Math.PI)*(12+(i%4)*8);
      const size=2+i%3;
      g.fillStyle(i%3===0?palette.edge:palette.slate,(1-life)*alpha);
      g.fillTriangle(x+dx,y-dy,x+dx+size,y-dy-size,x+dx+size+1,y-dy);
    }
  }

  health(b,t) {
    const s=this.s,ink=this.edge,portrait=s.height>s.width;
    // The center of the landscape HUD carries the movement cue. In
    // portrait the same stack runs down from the upper left instead.
    const x=s.cameraX+(portrait?s.width*.5:78);
    const y=s.renderCameraY+(portrait?Math.min(177,s.height*.25):48);
    this.label.setVisible(b.phase==='arrival').setPosition(s.cameraX+s.width*.5,
      s.renderCameraY+(portrait?114:61)).setAlpha(1-ease((t-.74)/.26));
    const space=10,start=x-b.maxHp*space/2;
    ink.fillStyle(0x211e2a,.84*this.alpha).fillRoundedRect(start-3,y-2,b.maxHp*space+5,8,3);
    for(let i=0;i<b.maxHp;i++){
      ink.fillStyle(i<b.hp?0xf5c37c:0x514b52,this.alpha);
      ink.fillPoints([point(start+i*space+2,y),point(start+i*space+9,y),
        point(start+i*space+7,y+4),point(start+i*space,y+4)],true);
    }
  }
}
