// Only the run toward a live, untrapped charge builds momentum. Measure
// ground actually covered in clearing units, independent of the boss clock.
const ink=0x102337,mint=0x62f4d8,gold=0xffc44a,cream=0xfff5c7;
const power=u=>u>=.21?3:u>=.10?2:u>0?1:0;

function ready(f,b){
  const s=f.scene,p=s.player;
  return f.campaign.burrRam&&p.guardShell&&b.armed<0&&!b.hit&&!s.graveRush&&!s.godMode&&
    p.grounded&&!s.lowProfile&&!p.holdSlide&&!p.attackMs&&p.hp>0&&!p.invulMs;
}

export function stride(f,b,dx){
  const advance=-b.dir*dx;
  if(b.phase!=='bound'||advance<=0||!ready(f,b)){
    delete b.runUp;return;
  }
  b.runUp=(b.runUp||0)+advance/f.span();
}

// Called only at the existing standing body / thorn overlap. A dodge, a
// blade interrupt, or a shield spent against another hazard can't score.
export function ram(f,b,q,from){
  const s=f.scene,p=s.player;
  if(b.phase!=='bound'||!b.runUp||!ready(f,b)||s.ui.arenaDirection!==-b.dir)return false;
  const damage=Math.min(b.hp,power(b.runUp));
  const {left,right}=f.bounds(b);
  const x=Math.max(left,Math.min(right,p.x-b.dir*(31*f.scale()+48+damage*10)));
  b.ramFrom=from;
  b.ramPoint=(q.x-f.world(b,0))/f.span();
  b.anchor=(x-f.world(b,0))/f.span();
  b.ramDamage=damage;
  b.hp-=damage;b.flash=190;b.ms=0;
  b.phase=b.hp?'snag':'fall';b.caught=true;b.ramPlant=true;
  delete b.runUp;delete b.runIn;delete p.guardShell;
  p.ramDamage=damage;
  f.trail.observe('Burr Ram · '+damage+' damage','Guardian');
  s.puff(q.x,q.y,mint,12);
  window.GRIM_ACTION_AUDIO?.play('burr-ram');
  if(!b.hp)window.GRIM_ACTION_AUDIO?.play('guardian-hart-release',2*from-1);
  return true;
}

// Hold the impact stance through recoil only. A change of direction or
// stance breaks the plant immediately and lets the player chase the heart.
export function planted(f,b){
  const s=f.scene;
  if(b.phase==='snag'&&s.ui.arenaDirection===-b.dir&&s.player.grounded&&
     !s.lowProfile&&!s.player.holdSlide&&!s.graveRush)return true;
  delete b.ramPlant;
  return false;
}

export function drawRam(f,b,g){
  const s=f.scene,p=s.player,d=-b.dir;
  if(b.ramDamage&&(b.phase==='snag'||b.phase==='fall')&&b.ms<480){
    const x=f.world(b,b.ramPoint),y=s.terrain.anchorAt(x)-92;
    const t=b.ms/480,r=s.reducedMotion?28:17+49*(1-(1-t)**3);
    for(const side of [-1,1]){
      const cx=x+side*r*.42;
      g.lineStyle(4,ink,1-t).beginPath().arc(cx,y,r*.65,side*1.57-1.2,side*1.57+1.2).strokePath();
      g.lineStyle(2,mint,1-t).beginPath().arc(cx,y,r*.65,side*1.57-1.2,side*1.57+1.2).strokePath();
    }
    for(let i=0;i<10;i++){
      const a=i*2.4,dx=Math.cos(a),dy=Math.sin(a),h=r*(.65+i%3*.2);
      const u=x+h*dx,v=y+h*dy+(s.reducedMotion?0:64*t*t);
      g.fillStyle(i%2?mint:gold,1-t).fillTriangle(u-dy*4,v+dx*4,u+dy*4,v-dx*4,u+dx*14,v+dy*14);
    }
    return {text:'Burr Ram · −'+b.ramDamage};
  }
  if(!ready(f,b))return;
  const control=d>0?'right':'left';
  if(b.phase==='wind'&&f.duration(b)-b.ms<760&&f.chargeTarget({...b,phase:'bound',ms:0}))
    return {text:'Run '+control+' at takeoff'};
  if(!f.chargeTarget(b))return;
  const level=power(b.runUp);
  const x=p.x+d*23,y=p.y-53;
  // Fill one arrowhead per point of damage. Mirror them on a return charge.
  for(let i=0;i<3;i++){
    const u=x-d*i*13;
    for(const [w,c] of [[8,ink],[4,i<level?gold:mint]]){
      g.lineStyle(w,c,i<level?1:.72).beginPath().moveTo(u-d*6,y-8)
        .lineTo(u+d*2,y).lineTo(u-d*6,y+8).strokePath();
    }
  }
  if(level&&!s.reducedMotion){
    for(let i=0;i<level;i++){
      const u=p.x-d*(15+i*6),v=p.y-7-i*11;
      g.fillStyle(i===2?gold:cream,.84).fillTriangle(u,v+2,u,v-2,u-d*(35+i*10),v+3);
    }
  }
  return {text:level?'Keep running · Ram ×'+level:'Hold '+control+' to ram',control};
}
