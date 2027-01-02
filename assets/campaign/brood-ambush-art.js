import {ascent} from './fang-shot.js?v=43e827d6b23c';

// Each frame is cropped to its painted silhouette, with the lowest foot or fang
// as its registration point. The plunge collider follows this same point.
const frames = {
  watch:[2,2,434,294], coil:[442,2,381,387], dive:[882,2,249,402],
  pinned:[2,410,434,269], flinch:[442,410,401,402], fall:[882,410,434,260]
};
const key = 'brood-ambush';
const clamp = t => Math.max(0, Math.min(1, t));
const smooth = t => { t = clamp(t); return t*t*(3-2*t); };
const mix = (a,b,t) => a+(b-a)*t;
const ivory = 0xe5e8db, mint = 0xa7e6d9, amber = 0xffbc79, plum = 0x302637;
const bodyHeight = s => Math.min(216, s.width*.53, Math.max(158, s.height*.465));
export const webRadius = s => Math.min(31, bodyHeight(s)*.15);

export function ambushPose(fight, b, t) {
  const s = fight.scene, h = bodyHeight(s);
  const floor = s.terrain.anchorAt(b.standX);
  const viewFloor = s.height*(s.height > s.width ? .68 : .79);
  const lift = Math.max(64, Math.min(205, viewFloor - h - 37));
  const perch = fight.world(b,b.perch), land = fight.world(b,b.landing);
  const pulse = Math.sin((s.elapsed-b.musicStart)*3.1);
  let x = perch, bottom = floor-lift, height = h, frame = 'watch', angle = 0, alpha = 1;
  switch (b.phase) {
    case 'arrival':
      bottom -= (1-smooth(t/.78))*(h+lift);
      angle = 7*Math.sin(t*Math.PI*2)*(1-t);
      break;
    case 'stalk':
      bottom += pulse*4;
      angle = b.side*(b.slant ? 10 : 4)+pulse*2;
      break;
    case 'coil': {
      const pull = smooth(t/.4);
      frame = t < .12 ? 'watch' : 'coil';
      height *= 1-.085*pull;
      bottom -= 11*pull;
      angle = b.side*(b.slant ? 18 : 7)*pull;
      break;
    }
    case 'dive': {
      // Swing across the ceiling first. The fang stroke then travels vertically
      // inside the committed mark, including on shallow landscape screens.
      const drop = b.severed ? smooth(t) : clamp((t-.38)/.62)**1.65;
      x = mix(perch,land,b.severed?drop:smooth(t/.38));
      bottom = mix(floor-lift-11,floor-1,drop);
      frame = b.severed ? 'flinch' : 'dive';
      height *= b.severed ? mix(.95,.83,drop) : mix(.99,1.08,drop);
      angle = b.severed ? b.side*13*Math.sin(Math.PI*t) : b.side*(b.slant?18:7)*(1-smooth(t/.72));
      break;
    }
    case 'pinned':
      frame = b.flash > 0 ? 'flinch' : 'pinned';
      x = land; bottom = floor-1; height *= .78 + .035*Math.sin(Math.PI*t*2);
      if (b.mountAt != null) height = mix(height,96,smooth((b.ms-b.mountAt)/220));
      if (b.flash > 0) { height *= 1.14; angle = -b.facing*8*b.flash/265; }
      break;
    case 'blindside':
    case 'ambushCut':
      ({frame,x,height,bottom,angle}=fight.blindside.pose(b,floor,h));
      break;
    case 'spool':
    case 'spoolDrop': {
      const pose=fight.spool.pose(b,floor,h,lift);
      ({frame,x,height,bottom,angle}=pose);
      break;
    }
    case 'silkSpring':
    case 'wings':
    case 'slice': {
      const drop=s.reducedMotion?1:smooth(b.ms/310);
      frame=b.flash>0?'flinch':'watch';
      x=mix(fight.world(b,b.from),perch,drop);
      height=mix(h,Math.min(118,s.height*.24),drop);
      bottom=floor-mix(lift,4,drop);
      if(!s.reducedMotion)angle=b.side*b.flash*.06;
      break;
    }
    case 'recall':
      frame=b.flash>0?'flinch':'watch';
      height=Math.min(118,h*.67);
      bottom=floor-32;
      if(!s.reducedMotion)angle=b.side*b.flash*.06;
      break;
    case 'silkSwitch': {
      frame=b.flash>0?'flinch':'coil';
      height=Math.min(130,h*.72);
      const land=b.switchHits===4||!b.hp?smooth(1-(b.switchEnd-b.ms)/380):0;
      bottom=floor-85*(1-land);
      if(!s.reducedMotion)angle=b.facing*(b.flash>0?18*b.flash/250:-5);
      break;
    }
    case 'fangAim':
    case 'fangFall': {
      const aim=b.phase==='fangAim';
      const pose=aim?ascent(b):{k:b.fangHeight*(1-smooth(t)),u:b.landing};
      const k=pose.k;
      x=fight.world(b,pose.u);
      const size=Math.min(h*.62,124);
      height=mix(h*.78,size,k);
      bottom=floor-1-k*Math.min(210,Math.max(84,viewFloor-size-42));
      frame=!aim&&b.fangHit?'flinch':k<.25?'pinned':'watch';
      if(!s.reducedMotion)angle=aim?5*Math.sin(b.ms*.008):18*(1-t)*b.facing;
      break;
    }
    case 'broodRide':
      frame='pinned'; x=land; bottom=floor; height=96;
      if(!s.reducedMotion)angle=2*b.facing*Math.sin(b.ms*.019);
      break;
    case 'buck':
      frame=b.rideHit?'flinch':'watch'; x=land; bottom=floor;
      height=mix(96,h*.81,smooth(t));
      if(!s.reducedMotion)angle=-b.facing*10*Math.sin(Math.PI*t);
      break;
    case 'vault':
    case 'climb':
    case 'molt': {
      const liftAt = b.phase === 'molt' ? .36 : .12;
      const climb = smooth((t-liftAt)/(1-liftAt));
      x = mix(fight.world(b,b.from),perch,climb);
      bottom = floor-1-lift*climb-12*Math.sin(climb*Math.PI);
      height *= mix(.81,1,climb);
      frame = t < liftAt ? (b.flash||b.phase==='molt'?'flinch':'pinned') : climb<.65?'coil':'watch';
      angle = 11*Math.sin(climb*Math.PI)*Math.sign(perch-land);
      break;
    }
    case 'fall':
    case 'cleared':
      frame = t < .26 && b.phase==='fall' ? 'flinch' : 'fall';
      bottom = floor-1; x = land; height *= mix(.85,.64,smooth(t/.42));
      alpha = b.phase==='cleared' ? 0 : 1-smooth((t-.68)/.32);
      break;
  }
  const [, ,w,fh] = frames[frame];
  return {x,bottom,floor,h:height,w:height*w/fh,angle,alpha,frame};
}

export function anchorPoint(fight,b) {
  const p=ambushPose(fight,b.phase==='coil'?b:{...b,phase:'coil'},1), side=b.perch>.5?-1:1;
  const x=fight.world(b,b.perch)+side*(p.w*.49+15);
  return {x, y:p.bottom-p.h*.59};
}

export function bellyPoint(fight,b) {
  const p=ambushPose(fight,b,b.ms/fight.duration(b));
  const exposed=p.frame==='flinch';
  return {x:p.x+p.w*(exposed?.066:.035),y:p.bottom-p.h*(exposed?.32:.235)};
}

function strand(g, x1,y1,x2,y2, sag, color, alpha, width=1) {
  const mx=(x1+x2)/2, my=(y1+y2)/2+sag;
  g.lineStyle(width,color,alpha).beginPath().moveTo(x1,y1)
    .lineTo(mix(x1,mx,.58),mix(y1,my,.58)+sag*.12).lineTo(mx,my)
    .lineTo(mix(mx,x2,.42),mix(my,y2,.42)+sag*.12).lineTo(x2,y2).strokePath();
}

function nursery(g,x,floor,burst,pulse) {
  if (burst) {
    for(let i=-2;i<=2;i++) {
      const at=x+i*7, h=32-Math.abs(i)*5;
      g.fillStyle(0x693e4b,.96).fillTriangle(at-6,floor,at+i*2,floor-h,at+7,floor);
      g.lineStyle(1.8,amber,.92).lineBetween(at-5,floor,at+i*2,floor-h);
    }
    return;
  }
  const y=floor-24-pulse*2;
  g.lineStyle(1,ivory,.6).lineBetween(x,y-29,x,floor-83);
  g.fillStyle(0x493340,.96).fillEllipse(x,y,29,40);
  g.lineStyle(2,0xcf9d91,.9).strokeEllipse(x,y,28,40);
  for(let i=-1;i<=1;i++) {
    g.lineStyle(1.6,ivory,.9).lineBetween(x-11,y+i*8-5,x+11,y+i*8+4);
  }
  for(const side of [-1,1]) g.fillStyle(0xd3a5bb).fillTriangle(x+side*8,y-8,x+side*21,y-18,x+side*12,y+1);
  g.fillStyle(0xef9baa,.95).fillTriangle(x-3,y-6,x+4,y-1,x,y+8);
}

// An amber clutch stays rooted at this ledge until a committed plunge crushes it.
function clutch(g,x,floor,b,pulse) {
  if (b.crushed) {
    const t=1-b.burstMs/460;
    for(let i=0;i<7;i++) {
      const dx=(i-3)*5.4, y=floor-3-Math.sin(Math.PI*t)*(9+i%3*6);
      g.fillStyle(i%2?0xf2c895:0x9e674f,.88).fillTriangle(x+dx-3,y,x+dx,y-4,x+dx+3,y+1);
    }
    return;
  }
  g.fillStyle(0x2e202b,.88).fillEllipse(x,floor-4,62,12);
  for(const [dx,dy,r] of [[-13,-12,8],[12,-12,9],[-2,-23,11],[-2,-9,8]]) {
    const y=floor+dy;
    g.fillStyle(0x5f3f3d,1).fillEllipse(x+dx,y,r*2+3,r*2.6+2);
    g.fillStyle(0xbb7e50,1).fillEllipse(x+dx,y,r*2,r*2.5);
    g.fillStyle(0xffcf83,.86+.12*pulse).fillEllipse(x+dx-1,y-1,r*1.18,r*1.7);
    g.fillStyle(0xffedd1,.9).fillEllipse(x+dx-3,y-4,2.4,4.5);
    strand(g,x+dx-r,y-4,x+dx+r,y+2,4,ivory,.8);
  }
  for(const side of [-1,1]) strand(g,x+side*33,floor-1,x+side*6,floor-26,7,ivory,.72,1.4);
}

export class AmbushArt {
  constructor(scene) { this.scene=scene; }

  prepare() {
    const s=this.scene;
    if(this.loading||s.textures.exists(key)) return;
    this.loading=true;
    const image=new Image();
    image.onload=()=>{
      this.loading=false;
      if(!s.sys.isActive()||s.textures.exists(key)) return;
      const texture=s.textures.addImage(key,image);
      for(const [name,rect] of Object.entries(frames)) texture.add(name,0,...rect);
    };
    image.onerror=()=>{ this.loading=false; };
    image.src=new URL('./brood-ambush.webp?v=ad6996ebc070',import.meta.url).href;
  }

  hide() {
    if (!this.back?.visible) return;
    document.getElementById('game').classList.remove('brood-ambush');
    for(const view of [this.back,this.front,this.hud,this.title,this.sprite]) view?.setVisible(false);
  }

  ceiling(g,left,top,width,depth) {
    // Two torn fan webs frame the nest; keep the middle clear for the live strand.
    for(const side of [-1,1]) {
      const edge=side<0?left:left+width, inward=-side;
      const radius=Math.min(width*.25,146);
      const spokes=[[0,depth],[.29,depth*.78],[.62,depth*.53],[1,depth*.15]];
      for(let i=0;i<spokes.length;i++){
        const [u,v]=spokes[i];
        g.lineStyle(1.25,ivory,.32).lineBetween(edge,top,edge+inward*radius*u,top+v);
        if(!i) continue;
        const [a,d]=spokes[i-1];
        for(const f of [.27,.54,.85]) strand(g,edge+inward*radius*a*f,top+d*f,
          edge+inward*radius*u*f,top+v*f,3.5,ivory,.31);
      }
    }
  }

  landingMark(g,x,floor,r,t) {
    // The two loops tighten over a fixed patch of ground as soon as she commits.
    const w=r+15*(1-smooth(t/.65));
    g.fillStyle(0x291d32,.55).fillEllipse(x,floor-2,w*2+8,13);
    g.lineStyle(2,0xe2a794,.94).strokeEllipse(x,floor-4,w*2,10);
    for(const side of [-1,1]) {
      g.lineStyle(2.5,ivory,.95).beginPath().moveTo(x+side*(w+6),floor-17)
        .lineTo(x+side*w,floor-6).lineTo(x+side*(w-9),floor-5).strokePath();
    }
  }

  fallback(g,p) {
    // Keep the same coil, fangs and vulnerable breast readable during image decoding.
    const x=p.x,y=p.bottom-p.h*.48,w=p.w*.49,h=p.h;
    for(const side of [-1,1]) for(let i=0;i<4;i++) {
      const knee=x+side*w*(.45+i*.10), foot=x+side*w*(.57+i*.14);
      g.lineStyle(4,0x9586a0,1).beginPath().moveTo(x,y).lineTo(knee,y-h*(.39-i*.08))
        .lineTo(foot,p.bottom-h*i*.085).strokePath();
    }
    g.fillStyle(plum).fillEllipse(x,y-h*.12,w*.88,h*.66);
    g.lineStyle(3,ivory,.9).strokeEllipse(x,y-h*.12,w*.88,h*.66);
    g.fillStyle(0x282034).fillEllipse(x,y+h*.14,w*.7,h*.40);
    for(const side of [-1,1]) {
      g.fillStyle(amber).fillCircle(x+side*6,y+h*.11,3);
      g.fillStyle(ivory).fillTriangle(x+side*9,y+h*.17,x+side*16,y+h*.15,x+side*8,p.bottom-3);
    }
    if(p.frame==='pinned') g.fillStyle(amber).fillEllipse(x,y+h*.23,w*.42,h*.16);
  }

  // The two pins use the same places as the joystick test. When the queen
  // marks a wall, only draw the end the player can actually reach.
  stitch(g,fight,b,pose,caption) {
    const s=this.scene, floor=pose.floor, x=fight.world(b,b.mark), y=floor-24;
    const coil=b.phase==='coil', dive=b.phase==='dive', k=b.stitch;
    if (b.phase==='arrival'||b.phase==='stalk') return 'CUT THE WEB · RUN TO A PEG';
    if (b.severed||b.hit) return caption;
    if (b.phase==='pinned'&&k) {
      if (b.ms<360) {
        const t=b.ms/360;
        for (const side of [-1,1]) {
          const at=fight.peg(b,side);
          if(at==null||k!==2&&side!==k)continue;
          strand(g,at,y,mix(x,at,t),floor-68+27*t,14*t,k===2?amber:mint,1-t,3);
        }
      }
      return (k===2?'CROSS STITCH':'WEB TRAP')+' −'+b.webHit+' · CUT';
    }
    if (b.phase==='fall' && b.webHit && !b.cuts)
      return (k===2?'CROSS STITCH':'WEB TRAP')+' −'+b.webHit;
    if (!coil&&!dive) return caption;
    if (k==null) {
      if (!fight.hooking(b)&&(!fight.canHook(b)||fight.duration(b)-b.ms<180||s.player.attackCooldownMs>0)) return caption;
      const a=s.player.x+b.facing*58, h=floor-65;
      strand(g,x,floor-8,a,h,9,plum,.9,5);
      strand(g,x,floor-8,a,h,9,mint,1,2);
      g.lineStyle(5,plum,.92).strokeEllipse(a,h,20,55);
      g.lineStyle(2.5,mint,1).strokeEllipse(a,h,20,55);
      for(const side of [-1,1])g.lineStyle(2,ivory,1).lineBetween(a-8,h+side*7,a+8,h-side*7);
      return caption==='DOWN + SHOOT'?'CUT WEB  /  DOWN + SHOOT':'CUT WEB';
    }
    const cross=k===2, color=cross?0xffce72:0x9bffdc;
    const left=fight.peg(b,-1), right=fight.peg(b,1);
    const goal=k===1?left:right, {span}=fight.bounds(b);
    const canCross=goal!=null&&b.weaveEnd-b.ms>=1000*Math.abs(goal-s.player.x)/fight.pace(span)+70;
    if (coil&&!cross) {
      const fraction=clamp((b.weaveEnd-b.ms)/(b.weaveEnd-b.hookAt));
      const spool=s.player.x;
      strand(g,x,floor-80,spool,floor-43,10,ivory,.9,1.6);
      g.lineStyle(5,plum,1).strokeCircle(x,floor-80,13);
      g.lineStyle(3,fraction<.25?0xff9c87:color,1).beginPath()
        .arc(x,floor-80,13,-Math.PI/2,Math.PI*(2*fraction-.5)).strokePath();
    }
    for (const side of [-1,1]) {
      const at=side<0?left:right;
      if (at==null) continue;
      const tied=cross||side===k;
      if (!tied&&(!coil||k&&!canCross))continue;
      if (tied) {
        const end=x-side*32;
        strand(g,at,y,end,floor-89,0,plum,.94,6);
        strand(g,at,y,end,floor-89,0,color,1,3);
        strand(g,at,y+5,end,floor-89,5,ivory,.8,1);
      } else {
        for (let n=0;n<2;n++) {
          const tip=at-side*(19+n*11);
          g.lineStyle(3,color,1).beginPath().moveTo(tip-side*6,y-6)
            .lineTo(tip,y).lineTo(tip-side*6,y+6).strokePath();
        }
      }
      g.lineStyle(5,plum,1).lineBetween(at,y,at,floor);
      g.lineStyle(2,ivory,1).lineBetween(at,y,at,floor);
      g.fillStyle(plum,1).fillCircle(at,y,12);
      g.lineStyle(2.5,color,1).strokeCircle(at,y,10);
      if(tied)g.fillStyle(color,1).fillCircle(at,y,6);
      else g.fillStyle(ivory,1).fillTriangle(at-4*side,y-6,at+5*side,y,at-4*side,y+6);
    }
    if(cross)return 'CROSS STITCH · STAY CLEAR';
    if(dive)return 'DODGE THE FANGS';
    if(!k)return left==null?'RUN RIGHT':right==null?'RUN LEFT':'RUN TO EITHER PEG';
    if(!canCross)return 'WEB SET · DODGE';
    return k===1?'CROSS LEFT FOR TWO':'CROSS RIGHT FOR TWO';
  }

  draw(fight,b) {
    const s=this.scene;
    if(!this.back) {
      this.back=s.add.graphics().setDepth(7.4).setVisible(false);
      this.front=s.add.graphics().setDepth(8.1);
      this.hud=s.add.graphics().setScrollFactor(0).setDepth(15);
      this.title=s.add.text(0,0,'THE BROODMOTHER',{fontFamily:'Georgia, serif',fontSize:'16px',
        fontStyle:'bold',color:'#f7ead4',stroke:'#201b29',strokeThickness:4}).setScrollFactor(0).setOrigin(.5,0).setDepth(15);
    }
    if(!this.back.visible || !this.hud.visible) document.getElementById('game').classList.add('brood-ambush');
    const g=this.back.clear().setVisible(true), fg=this.front.clear().setVisible(true);
    // The floor-mounted fang must remain visible at the Reaper's feet.
    const hunting=b.phase==='blindside'||b.phase==='ambushCut';
    const depth=b.fang==null&&!hunting?8.1:14;
    if(fg.depth!==depth)fg.setDepth(depth);
    const hud=this.hud.clear().setVisible(true);
    // Stretch the remaining windup without jumping back to an earlier pose.
    const t=b.phase==='coil'&&b.weaveEnd ?
      mix(b.coilProgress,1,clamp((b.ms-b.hookAt)/(b.weaveEnd-b.hookAt))) : clamp(b.ms/fight.duration(b));
    const p=ambushPose(fight,b,t),top=s.renderCameraY,left=s.cameraX;
    const phase=b.phase,coiling=phase==='coil', diving=phase==='dive';
    const pulse=s.steadyCues?0:Math.sin(s.elapsed*8), r=webRadius(s), mark=fight.world(b,b.mark);
    const socketX=p.x, socketY=p.bottom-p.h*.87;
    this.ceiling(g,left,top,s.width,Math.min(s.height*.38,148));
    const shadow=clamp(1-(p.floor-p.bottom)/260);
    g.fillStyle(0x211a2c,.22+shadow*.27).fillEllipse(p.x,p.floor-2,p.w*(.34+.32*shadow),7+7*shadow);
    if(!hunting&&phase!=='silkSpring')clutch(g,fight.world(b,b.clutch),p.floor,b,pulse);
    if((coiling||diving)&&!b.severed) {
      const aim=anchorPoint(fight,b), taut=coiling?smooth(t/.55):1;
      strand(g,aim.x-26,top-4,aim.x,aim.y,7*(1-taut),ivory,.8,1.8);
      strand(g,aim.x+27,top-4,aim.x,aim.y,5*(1-taut),mint,.72,1.6);
      strand(g,aim.x,aim.y,socketX,socketY,15*(1-taut),ivory,.95,2.8);
      strand(g,socketX,socketY,mark,p.floor-7,17*(1-taut),ivory,.24+.45*taut,2);
      this.landingMark(g,mark,p.floor,r,coiling?t:1);
      if(coiling && b.ms>=160) {
        const {x,y}=aim, radius=8+3*taut;
        fg.fillStyle(0x292034,1).fillCircle(x,y,radius+3);
        fg.lineStyle(2.7,mint,1).beginPath().moveTo(x,y-radius-4).lineTo(x+radius,y)
          .lineTo(x,y+radius+4).lineTo(x-radius,y).closePath().strokePath();
        fg.lineStyle(2,ivory,1).lineBetween(x-radius+2,y+2,x+radius-2,y-3);
        fg.lineStyle(1.6,ivory,.9).lineBetween(x-radius+3,y-2,x+radius-3,y-6);
        fg.fillStyle(0xffe0ac,1).fillCircle(x,y,2.6+pulse*.65);
      }
    } else if(b.severed && diving) {
      const at=fight.world(b,b.perch), recoil=(1-t)*14;
      for(const side of [-1,1]) strand(g,at+side*31,top-3,at+side*(22+recoil),socketY-19,12+recoil,ivory,1-t,1.8);
    } else if(phase==='fangAim'||phase==='fangFall') {
      for(const d of [-1,1])strand(g,p.x+d*50,top,p.x+d*18,socketY,7,ivory,.72,1.6);
    } else if(phase==='spool') {
      for(const d of [-1,1])strand(g,p.x+d*32,top,p.x+d*9,socketY,7,ivory,.76,2);
    } else if(!hunting&&!['spoolDrop','pinned','broodRide','buck','fall','cleared'].includes(phase)) {
      const root=fight.world(b,b.perch);
      strand(g,root-16,top-6,socketX,socketY,11,ivory,.8,2.1);
      strand(g,root+19,top-6,socketX+5,socketY,5,mint,.48);
    }
    if(((coiling||diving)&&fight.hasPod(b))||b.podMs>0)
      nursery(fg,fight.world(b,b.pod),p.floor,b.podMs>0,pulse);

    if(s.textures.exists(key)) {
      if(!this.sprite) this.sprite=s.add.image(0,0,key,p.frame).setDepth(7.8).setOrigin(.5,1);
      this.sprite.setFrame(p.frame).setPosition(p.x,p.bottom).setDisplaySize(p.w,p.h)
        .setAngle(p.angle).setAlpha(p.alpha).setVisible(true);
    } else this.fallback(g,p);
    if(phase==='pinned' && b.flash<=0) {
      const at=bellyPoint(fight,b), w=p.w*.16;
      fg.lineStyle(1.6,0xffdc99,.61+.21*pulse).beginPath()
        .arc(at.x,at.y,w*.49,.20,2.92).strokePath();
    }
    if(!s.reducedMotion&&(phase==='pinned'||phase==='vault')&&b.ms<260) {
      const k=clamp(b.ms/260),at=fight.world(b,b.landing);
      fg.lineStyle(2,ivory,.7*(1-k)).strokeEllipse(at,p.floor-3,22+78*k,7+9*k);
    }
    let caption='THE BROODMOTHER';
    if(fight.campaign.silkDraw){
      const canShoot=coiling&&b.ms>=160&&fight.duration(b)-b.ms>=300&&!s.gunCooldownMs;
      const ready=canShoot&&fight.target()?.drawn;
      if(canShoot)caption=ready?'SHOOT TO PULL':'DOWN + SHOOT';
      if(diving&&b.drawn)caption='SILK DRAW';
      if(phase==='pinned'&&b.drawn)caption='PINNED · CUT';
      if(ready||diving&&b.drawn){
        const x=fight.world(b,b.clutch),y=p.floor-21;
        const from=ready?anchorPoint(fight,b):{x:p.x,y:p.bottom-p.h*.42};
        strand(fg,from.x,from.y,x,y,ready?11:0,plum,.9,5);
        strand(fg,from.x,from.y,x,y,ready?11:0,mint,.94,2.4);
        fg.lineStyle(2.5,amber,1).strokeEllipse(x,y,56+4*pulse,49+4*pulse);
        for(const side of [-1,1])fg.fillStyle(ivory,1)
          .fillTriangle(x+side*9,y-36,x,y-27,x,y-34);
      }
    }
    if(fight.campaign.crossStitch)caption=this.stitch(fg,fight,b,p,caption);
    if(fight.campaign.broodRider)caption=fight.rider.draw(fg,b,p,caption);
    if(fight.campaign.fangShot)caption=fight.fang.draw(fg,b,p,caption);
    if(fight.campaign.silkSwitch){
      if(phase==='stalk')caption='WATCH FOR THE LOW LOOP';
      if(phase==='silkSwitch')caption=fight.pair.cue().text.replace('Jump','Up').toUpperCase();
      else if(fight.pair.marked())caption=s.player.sliding?'CUT TO PAIR  /  SHOOT TO PULL':'CUT WEB  /  DOWN + CUT TO PAIR';
    }
    if(fight.campaign.batRecall){
      if(phase==='arrival')caption='WATCH FOR BATS';
      if(phase==='stalk'&&fight.recall.offered())caption='CUT NOW · BAT RECALL';
      if(phase==='recall')caption=fight.recall.cue().toUpperCase();
    }
    if(fight.campaign.silkSlice){
      if(phase==='arrival')caption='DOWN + CUT AS SHE STALKS';
      if(phase==='stalk'&&fight.slice.offered())caption='CUT NOW · SILK SLICE';
      if(phase==='slice')caption=fight.slice.cue().toUpperCase();
    }
    if(fight.campaign.twinWings){
      if(phase==='arrival')caption='SHOOT AS SHE STALKS';
      if(phase==='stalk'&&!s.gunCooldownMs&&fight.wings.target())caption='SHOOT · TWIN WINGS';
      if(phase==='wings')caption=fight.wings.cue().toUpperCase();
    }
    if(fight.campaign.silkSpool)caption=fight.spool.draw(fg,b,p,caption);
    if(fight.campaign.blindside)caption=fight.blindside.draw(fg,b,p,caption);
    if(fight.campaign.silkSpring){
      if(phase==='silkSpring')caption=fight.spring.cue()[0].replace('Jump','Up').toUpperCase();
      else if(fight.spring.offered())caption='SHOOT · SILK SPRING';
    }
    if(this.title.text!==caption)this.title.setText(caption);
    const lowCue=phase==='silkSpring'||hunting||fight.campaign.blindside&&phase==='pinned'||fight.campaign.twinWings&&['arrival','stalk','wings','spool','spoolDrop'].includes(phase)||
      fight.campaign.silkSpool&&coiling;
    const cx=s.width/2, cy=s.height>s.width?(fight.campaign.crossStitch?84:48):lowCue?s.height-42:8;
    const barY=cy+20;
    this.title.setVisible(true).setPosition(cx,cy);
    const width=Math.min(112,s.width*.23);
    hud.fillStyle(0x251c2b,.9).fillRoundedRect(cx-width/2-3,barY-3,width+6,9,4);
    const part=width/b.maxHp;
    for(let i=0;i<b.maxHp;i++) hud.fillStyle(i<b.hp?amber:0x5d4d5f,1)
      .fillRect(cx-width/2+i*part,barY,part-2,3);
  }
}
