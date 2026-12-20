// A Scythe cut leaves the free end on the far side of the post. The
// Guardian's usual catch and both heart cuts still work without the jump.
const gold=0xffbd44,light=0xfff4c9,mint=0x83f9db,ink=0x211628;
const play=name=>window.GRIM_ACTION_AUDIO?.play('snare-'+name);
const height=s=>s.terrain.anchorAt(s.player.x)-s.player.y;
const firstPress=160,lastPress=560;

export function atLoop(f,b){
  const s=f.scene,p=s.player;
  if(!f.campaign.snareSlam||!b.looseEnd||b.armed<0||s.graveRush||!p.grounded||s.lowProfile||p.holdSlide||p.hp<=0)return false;
  const gap=(p.x-f.vinePoint(b,b.armed).x)*b.dir;
  return gap>=12&&gap<=180;
}

export function liftVine(f,b){
  if(b.phase!=='snag'||!b.caught||!atLoop(f,b))return;
  delete b.looseEnd;
  b.liftAt=f.scene.elapsed;
  play('lift');
}

function taut(s){
  const p=s.player;
  return !p.grounded&&!p.airJumpUsed&&!s.graveRush&&p.jumpAgeMs>=firstPress&&
    p.jumpAgeMs<=lastPress&&height(s)>=60;
}

export function pullVine(f,b){
  const s=f.scene,p=s.player;
  if(b.liftAt==null||b.plunge)return;
  if(!taut(s)){delete b.liftAt;return;}
  // The normal swept ground test owns touchdown. A quick joystick flick
  // keeps the tuck through the dive even when the thumb has lifted.
  b.plunge=true;
  p.hovering=false;p.hoverPressKind='none';p.airTuck=true;p.velocityY=860;
  play('pull');
}

export function stepSlam(f,b){
  const s=f.scene,p=s.player,age=s.elapsed-b.liftAt;
  const landed=b.plunge&&p.grounded&&!s.graveRush&&p.hp>0;
  // Time on the line belongs to the jumping player, even during Death's
  // Delay. Never let a hover, extra jump or dash hold the snare open.
  if(!p.grounded&&!s.graveRush&&!p.airJumpUsed&&age<=(b.plunge ? .9 : lastPress/1000)){
    b.ms=Math.min(b.ms,f.duration(b));
    return true;
  }
  delete b.liftAt;delete b.plunge;
  if(!landed)return false;
  b.hp--;b.flash=190;b.slamHit=s.elapsed;b.slamHp=b.hp;
  p.snareSlams=(p.snareSlams||0)+1;
  f.trail.observe('Snare Slam','Guardian');
  const x=f.world(b,b.anchor);
  s.puff(x,s.terrain.anchorAt(x)-4,gold,14);
  play('slam');
  if(!b.hp){
    b.phase='fall';b.ms=0;
    window.GRIM_ACTION_AUDIO?.play('guardian-hart-release',2*b.anchor-1);
  }else f.transition(b);
  return true;
}

// Both ends move with the actual boots and antlers. No stored screen
// coordinates to drift across a rotation, a Rewind or a suspended jump.
export function paintSlam(f,b,pose,g){
  const s=f.scene,p=s.player;
  const stroke=(ax,ay,bx,by,tint,alpha=1)=>{
    g.lineStyle(5,ink,alpha).lineBetween(ax,ay,bx,by);
    g.lineStyle(2,tint,alpha).lineBetween(ax,ay,bx,by);
  };
  if(b.slamHit!=null){
    const t=(s.elapsed-b.slamHit)/.43;
    if(t>=1)return;
    const x=f.world(b,b.anchor),y=s.terrain.anchorAt(x);
    const r=s.reducedMotion?42:20+70*(1-(1-t)**3);
    g.lineStyle(3,gold,1-t).strokeEllipse(x,y,2*r,r*.25);
    for(const d of [-1,1])for(let i=0;i<3;i++){
      const a=x+d*(r-12*i),h=9+6*i;
      stroke(a,y-5,a+d*14,y-h,gold,1-t);
    }
    return;
  }
  if(b.phase!=='snag'||!b.caught)return;
  const lifting=b.liftAt!=null;
  if(!lifting&&!atLoop(f,b))return;
  const down=lifting&&taut(s),x=p.x,y=p.y-5;
  const hx=pose.x+b.dir*48*pose.scale,hy=pose.y-100*pose.scale;
  const tint=down||b.plunge?gold:mint;
  const mid=(hx+x)/2,slack=lifting?3:27;
  const bend=Math.min(p.y-3,(hy+y)/2+slack);
  stroke(hx,hy,mid,bend,tint);stroke(mid,bend,x,y,tint);
  for(const [width,color] of [[6,ink],[3,tint]])
    g.lineStyle(width,color,1).strokeEllipse(x,y,36,13);
  if(b.plunge){
    if(!s.reducedMotion){
      // Streaks belong behind the cloak, leaving the blade silhouette clear.
      for(const d of [-1,1]){
        const a=x+d*22;
        f.grove.ink.fillStyle(light,.85).fillTriangle(a-2,y-21,a+2,y-21,a,y-99);
      }
    }
    return 'Snare Slam';
  }
  if(lifting&&!down)return 'Hold Up · Tighten the vine';
  const d=down?1:-1;
  const remaining=down?(lastPress-p.jumpAgeMs)/(lastPress-firstPress):1-b.ms/f.duration(b);
  const {left,right}=f.bounds(b);
  const cx=Math.max(left,Math.min(right,x+b.dir*35)),cy=y-33;
  g.fillStyle(ink,.9).fillCircle(cx,cy,17);
  if(remaining>0)g.lineStyle(3,tint,1).beginPath().arc(cx,cy,16,-Math.PI/2,Math.PI*(2*remaining-.5)).strokePath();
  for(const q of [-1,1])stroke(cx+q*8,cy-d*4,cx,cy+d*4,light);
  return down?'Flick Down · Snare Slam':'Hold Up · Lift the vine';
}
