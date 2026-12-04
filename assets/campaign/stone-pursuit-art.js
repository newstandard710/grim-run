const textureKey = 'stone-pursuit';
// Calibrated from opaque sprite pixels over one stride at the same camera scale.
// The torso and legs set the 1.5× silhouette; combat heights stay in world units.
const figureScale = .977;
const parts = {body:[0,0,248,270], upper:[272,0,220,146], fore:[544,0,250,130],
  fist:[0,272,192,170], thigh:[272,272,145,232], shin:[544,272,157,232]};
const clamp = n => Math.max(0,Math.min(1,n));
const ease = n => { const t=clamp(n); return t*t*(3-2*t); };
const mix = (a,b,t) => a+(b-a)*t;
const point = (x,y) => ({x,y});
const between = (a,b,t) => point(mix(a.x,b.x,t),mix(a.y,b.y,t));
const arm = (x,h,ex,eh) => ({hand:point(x,h),elbow:point(ex,eh)});
const blend = (a,b,t) => ({hand:between(a.hand,b.hand,t),elbow:between(a.elbow,b.elbow,t)});

// Construct everything relative to the runner. The same knuckles, elbow and
// fault line drive the painter, the overhead contact and the vulnerable wrist.
export function pursuitPose(s,b,t) {
  const x=s.player.x, floor=s.terrain.anchorAt(x), ridge=b.attack==='ridge';
  const stride=Math.sin((s.elapsed-b.musicStart)*5.8);
  const shoulderDistance=Math.min(204,s.width*.413);
  const waveStart=108;
  const ready=arm(shoulderDistance-35,89+stride*6,shoulderDistance+10,122);
  const cocked=ridge ? arm(waveStart,21,shoulderDistance-1,85)
    : arm(shoulderDistance+10,145,shoulderDistance-34,174);
  const open=ridge ? arm(72,82,shoulderDistance-37,109)
    : arm(64,53,shoulderDistance-36,97);
  const extended=arm(-54,98.5,52,105);
  const lifted=arm(3,142,shoulderDistance-42,154);
  let active=ready, lean=0, offset=0, drop=0;
  switch (b.phase) {
    case 'arrival': offset=(1-ease(t))*Math.min(176,s.width*.42);break;
    case 'wind': {
      const load=ease(t/.68);
      active=blend(ready,cocked,load);
      lean=load*(ridge?-7:6);
      break;
    }
    case 'strike': {
      const end=b.follow?ready:open;
      if(ridge) {
        const release=ease((t-.18)/.82);
        active=blend(cocked,end,release);
        lean=-7*(1-release);
      } else {
        const travel=ease(t/.55);
        active=blend(cocked,extended,travel);
        // Drop to the lintel height before the fist reaches the runner.
        // Across a rotation the damaging passage uses the same world-space
        // path. Only the safe windup and the distant shoulder reframe.
        const level=ease(t/.28);
        active.hand.y=mix(cocked.hand.y,extended.hand.y,level);
        active.hand.x=t<.28?mix(cocked.hand.x,96,level):mix(96,extended.hand.x,ease((t-.28)/.29));
        lean=mix(6,-9,travel);
        if(t>.62) {
          const retract=ease((t-.62)/.21);
          active=blend(extended,lifted,retract);
          lean=-9*(1-retract);
          if(t>.83) active=blend(lifted,end,ease((t-.83)/.17));
        }
      }
      break;
    }
    case 'fracture': {
      const recoil=Math.sin(Math.PI*t);
      active=blend(open,ready,ease(t));lean=8*recoil;offset=29*recoil;
      break;
    }
    case 'open': active=open;break;
    case 'recover': active=blend(open,ready,ease(t));break;
    case 'fall':
    case 'cleared':
      active=blend(open,arm(23,15,93,43),ease(t));
      offset=-ease(t)*104;drop=ease(t)*97;lean=-ease(t)*44;
      break;
  }
  const bodyX=x+shoulderDistance+offset+Math.sin(lean*Math.PI/180)*22;
  const bob=3*Math.abs(stride);
  const hip=point(bodyX,floor-(86-bob)*figureScale+drop);
  const shoulder=point(bodyX+5,floor-(154-bob)*figureScale+drop);
  const joint=q=>point(x+q.x+offset,floor-q.y+drop);
  return {x,floor,stride,waveStart,hip,shoulder,lean,drop,
    fist:joint(active.hand),elbow:joint(active.elbow)};
}

export function ridgeOutline(p,t) {
  const x=p.x+mix(p.waveStart,-89,t), y=p.floor;
  const height=42*(.18+.82*ease(t/.27))*(1-.68*ease((t-.84)/.16));
  return [[-31,0],[-21,-.23],[-14,-.56],[-5,-.47],[6,-1],[12,-.64],
    [18,-.71],[27,-.18],[33,0]].map(([dx,h])=>point(x+dx,y+height*h));
}

function bottomOfFist(f) {
  return [[-23,-6],[-18,-16],[2,-19],[20,-12],[25,-4],[22,11],[11,19],[-10,20],[-23,10]]
    .map(([dx,dy])=>point(f.x+dx,f.y+dy));
}
export function sweepOutlines(p,t) {
  if(t>.82) return [];
  const f=p.fist,e=p.elbow;
  return [bottomOfFist(f),[point(f.x,f.y-9),point(e.x,e.y-14),point(e.x+4,e.y+15),point(f.x+5,f.y+12)]];
}

const palette={shadow:0x252534, slate:0x58546a, facet:0x8e8995, edge:0xe7d4b8, gold:0xefb76b};
const attackCue = (b,t) => {
  if(b.phase==='arrival') return 'STONE GUARDIAN';
  if(b.phase==='wind'&&t<(b.attack==='ridge'?.90:.81)) return b.attack==='ridge'?'FIST DRAGS':'ELBOW RISES';
  if(b.phase==='wind'||b.phase==='strike') return b.attack==='ridge'?'RIDGE  ·  JUMP':'SWEEP  ·  SLIDE';
  if(b.phase==='fracture') return 'KEYSTONE SPLITS';
  if(b.phase==='link') return b.follow==='ridge'?'RETURN  ·  RIDGE':'RETURN  ·  SWEEP';
  if(b.phase==='open') return 'CRACKED WRIST  ·  CUT';
  return '';
};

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
    this.back=s.add.graphics().setDepth(7.45);
    this.edge=s.add.graphics().setDepth(7.92);
    this.pieces=new Map();
    this.label=s.add.text(0,0,'',{fontFamily:'Georgia, serif',fontSize:'14px',fontStyle:'bold',
      color:'#fff0cc',stroke:'#1b1824',strokeThickness:4}).setOrigin(.5,1).setDepth(12);
  }

  hide() {
    if(!this.back?.visible) return;
    this.back.setVisible(false);this.edge.setVisible(false);this.label.setVisible(false);
    for(const image of this.pieces.values()) image.setVisible(false);
  }

  piece(slot,frame,at,w,h,angle=0,shade=0xffffff) {
    if(!this.s.textures.exists(textureKey)) {
      // Keep the silhouette and both arm tells while the cutouts are streaming.
      const g=this.back,c=frame==='fist'?0xab9173:0x686876;
      g.save().translateCanvas(at.x,at.y).rotateCanvas(angle).fillStyle(c,this.alpha);
      g.fillPoints([point(-w*.48,-h*.18),point(-w*.23,-h*.45),point(w*.34,-h*.49),
        point(w*.48,h*.18),point(w*.12,h*.49),point(-w*.4,h*.33)],true).restore();
      return;
    }
    let sprite=this.pieces.get(slot);
    if(!sprite) {
      sprite=this.s.add.image(0,0,textureKey,frame).setDepth(7.5+this.pieces.size*.022);
      this.pieces.set(slot,sprite);
    }
    sprite.setVisible(true).setPosition(at.x,at.y).setDisplaySize(w,h).setRotation(angle)
      .setTint(shade).setAlpha(this.alpha);
  }

  bone(slot,frame,from,to,h,shade) {
    const dx=from.x-to.x,dy=from.y-to.y;
    this.piece(slot,frame,between(from,to,.5),Math.hypot(dx,dy)+11,h,Math.atan2(dy,dx),shade);
  }

  leg(slot,hip,stride,p,far,fall) {
    const lift=Math.max(0,-stride);
    const knee=point(hip.x-10+stride*17+(far?13:-12),p.floor-(52+lift*10)*figureScale+fall*29);
    const ankle=point(hip.x+stride*35+(far?18:-9),p.floor-(13+lift*16)*figureScale+fall*5);
    const shade=far?0x9092a0:0xffffff;
    const angle=(a,b)=>Math.atan2(a.x-b.x,b.y-a.y);
    this.piece(slot+'thigh','thigh',between(hip,knee,.55),40*figureScale,Math.hypot(knee.x-hip.x,knee.y-hip.y)+23*figureScale,angle(hip,knee),shade);
    this.piece(slot+'boot','shin',between(knee,ankle,.6),40*figureScale,Math.hypot(ankle.x-knee.x,ankle.y-knee.y)+20*figureScale,angle(knee,ankle),shade);
  }

  draw(b,t) {
    const s=this.s;
    if(!this.back) this.init();
    const g=this.back.setVisible(true).clear(),ink=this.edge.setVisible(true).clear();
    const p=pursuitPose(s,b,t),{fist,elbow,shoulder,hip,floor}=p;
    const fall=b.phase==='fall'?ease(t):0, ridge=b.attack==='ridge';
    this.alpha=1-ease((fall-.55)/.45);
    const nearTint=b.flash>135?0xffddb0:0xffffff;
    const far=point(shoulder.x-27,shoulder.y+7);
    const braced=b.follow&&(b.phase==='wind'||b.phase==='strike'||b.phase==='link');
    const preview=braced?(b.phase==='wind'?ease((t-.48)/.52):1):0;
    const farElbow=point(far.x-20-p.stride*12,far.y+31+preview*(b.follow==='sweep'?-59:21));
    const farHand=point(farElbow.x-24,farElbow.y+30+preview*(b.follow==='sweep'?-26:18));
    g.fillStyle(0x171826,.30*this.alpha).fillEllipse(hip.x,floor-1,103,12);
    this.leg('far',hip,-p.stride,p,true,fall);
    this.bone('farUpper','upper',far,farElbow,32,0x9193a0);
    this.bone('farFore','fore',farElbow,farHand,29,0x9193a0);
    this.piece('farHand','fist',farHand,38,35,0,0x9596a4);
    this.leg('near',hip,p.stride,p,false,fall);
    const torso=point(hip.x-3,hip.y-66*figureScale);
    this.piece('torso','body',torso,125*figureScale,136*figureScale,p.lean*Math.PI/180,nearTint);
    this.bone('upper','upper',shoulder,elbow,43,nearTint);
    this.bone('fore','fore',elbow,fist,35,nearTint);
    this.piece('hand','fist',fist,51,43,0,nearTint);

    if(b.phase==='wind'&&ridge) this.gravel(g,fist.x-5,floor,t*1.3,clamp(t*2));
    if(b.phase==='strike'&&ridge) {
      const rock=ridgeOutline(p,t),tip=rock[4];
      ink.fillStyle(palette.shadow).fillPoints(rock,true);
      ink.fillStyle(palette.slate).fillTriangle(rock[1].x,rock[1].y,tip.x,tip.y,tip.x-5,floor);
      ink.fillStyle(palette.facet).fillTriangle(tip.x,tip.y,rock[5].x,rock[5].y,tip.x-5,floor);
      ink.lineStyle(2,palette.edge,.93).strokePoints(rock.slice(1,-1),false);
      this.gravel(g,tip.x+15,floor,t,1);
    }
    if(b.phase==='strike'&&!ridge&&t<.76) {
      const hull=bottomOfFist(fist);
      ink.lineStyle(2.2,palette.edge,.94).strokePoints(hull.slice(5),false);
      const trail=32*Math.sin(Math.PI*clamp(t/.76));
      g.lineStyle(2,0xe1c28b,.65).lineBetween(fist.x+5,fist.y-11,fist.x+trail+12,fist.y-14);
    }
    if(b.phase==='open'||b.flash>0) {
      const glow=b.flash>0?1:.70+.24*Math.sin(b.ms/95);
      const path=[point(fist.x-3,fist.y-14),point(fist.x+4,fist.y-7),
        point(fist.x-2,fist.y),point(fist.x+5,fist.y+7),point(fist.x+2,fist.y+14)];
      ink.lineStyle(7,0xde8f39,glow*.52*this.alpha).strokePoints(path,false);
      ink.lineStyle(2.7,0xffebaf,glow*this.alpha).strokePoints(path,false);
      if(b.flash>0) this.gravel(ink,fist.x+12,fist.y+6,1-b.flash/230,.95);
    }
    if(b.split) {
      const chest=point(torso.x-5,torso.y+12);
      ink.lineStyle(2,0xf2bd76,this.alpha*.82).strokePoints([point(chest.x-15,chest.y-14),
        point(chest.x-6,chest.y-10),point(chest.x-9,chest.y-4),chest,
        point(chest.x-3,chest.y+7),point(chest.x+6,chest.y+12)],false);
      if(b.phase==='fracture'||fall>0) {
        const travel=clamp(t),fade=1-ease((t-.63)/.37);
        for(let i=0;i<7;i++) {
          const dx=(i-2)*19*travel,dy=132*travel*travel-(65+i%3*24)*travel;
          const px=torso.x+dx,py=torso.y-45+dy,r=3+i%3;
          ink.fillStyle(i%2?palette.edge:palette.slate,fade).fillTriangle(px-r,py+r,px+r,py-r*2,px+r+2,py);
        }
      }
    }
    if(fall>0) this.gravel(g,hip.x+30,floor,t,1-fall*.6);
    this.caption(b,p,t);
  }

  gravel(g,x,y,t,alpha) {
    for(let i=0;i<7;i++) {
      const life=(t*1.75+i*.173)%1;
      const dx=life*(22+i*6),dy=Math.sin(life*Math.PI)*(10+(i%3)*9);
      const size=2+i%3;
      g.fillStyle(i%3===0?palette.edge:palette.slate,(1-life)*alpha);
      g.fillTriangle(x-dx,y-dy,x-dx+size,y-dy-size,x-dx+size+1,y-dy);
    }
  }

  caption(b,p,t) {
    const s=this.s,ink=this.edge,cue=attackCue(b,t);
    const x=Math.max(s.cameraX+79,Math.min(s.cameraX+s.width-82,(p.x+p.hip.x)*.5+16));
    const y=Math.max(s.renderCameraY+68,p.floor-230);
    this.label.setVisible(Boolean(cue)).setPosition(x,y).setAlpha(this.alpha);
    if(this.label.text!==cue) this.label.setText(cue);
    const step=11,start=x-b.maxHp*step/2;
    for(let i=0;i<b.maxHp;i++) {
      ink.fillStyle(i<b.hp?0xf5c37c:0x514b52,this.alpha);
      ink.fillPoints([point(start+i*step+2,y+3),point(start+i*step+10,y+3),
        point(start+i*step+8,y+7),point(start+i*step,y+7)],true);
    }
  }
}
