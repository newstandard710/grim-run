// The broken fang travels straight up from a fixed spot on the floor.
// Store fractions of the arena, so rotating or rewinding cannot steer a shot.
const flight=230, rise=650, turn=2120, back=2400, end=3390;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const ink=0x21152c, mint=0x98ffdf, gold=0xffc257, ivory=0xffefcf;
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);

export function lane(b,t){
  // Start on the side away from the pickup. The return covers the same
  // distance in less time and exposes the smaller, three-damage target.
  const out=clamp((t-rise)/(turn-rise)),reel=clamp((t-back)/(end-back));
  const u=.17+.51*(out-reel);
  return b.fang>.5?u:1-u;
}

// An early miss can end the shot before the queen has finished climbing.
export function ascent(b){
  const k=ease(b.ms/rise);
  return {k,u:b.landing+(lane(b,b.ms)-b.landing)*k};
}

export function aimAt(b,t,u){
  const at=t+flight,center=lane(b,at);
  const power=at>=rise&&at<=turn?2:at>=back&&at<=end?3:0;
  const radius=power===3?.071:.094;
  return {center,power,radius,hit:!!power&&Math.abs(u-center)<=radius};
}

export class FangShot {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  offer(b){
    if(!this.f.campaign.fangShot||!this.f.longPin(b)||b.cuts!==1||!b.hp)return;
    b.fang=b.landing<.5?.9:.1;
    b.brokenAt=b.ms;
  }

  near(b){
    const p=this.s.player;
    return p.grounded&&Math.abs(p.x-this.f.world(b,b.fang))<=Math.max(24,this.f.bounds(b).span*.074);
  }

  collect(b){
    if(b.fang==null||b.ms-b.brokenAt<260||!this.near(b)||!this.s.player.holdSlide)return;
    b.phase='fangAim';b.ms=0;b.podMs=0;
    this.s.puff(this.f.world(b,b.fang),this.s.player.y-16,mint,8);
    sound('silk-reel');
  }

  fire(b){
    if(b.phase!=='fangAim'||b.shotAt!=null||b.ms>end-flight)return false;
    b.shotAt=b.ms;
    b.shotLane=this.f.playerFraction(b);
    sound('bow-shot');
    return true;
  }

  duration(b){return b.shotAt==null?end:b.shotAt+flight;}

  resolve(b){
    const s=this.s,p=s.player;
    const aim=b.shotAt!=null&&aimAt(b,b.shotAt,b.shotLane);
    const damage=aim?.hit?Math.min(b.hp,aim.power):0;
    const pose=ascent(b);
    b.landing=pose.u;
    b.fangHeight=pose.k;
    b.hp-=damage;
    b.fangHit=damage;
    b.phase='fangFall';b.ms=0;
    if(damage){
      p.fangHits=(p.fangHits||0)+1;
      p.fangDamage=(p.fangDamage||0)+damage;
      sound('stitch-impact');
    }else sound('rider-slip');
  }

  reset(b){
    delete b.fang;delete b.brokenAt;delete b.shotAt;delete b.shotLane;delete b.fangHit;delete b.fangHeight;
  }

  draw(g,b,p,caption){
    const f=this.f,s=this.s,floor=p.floor;
    if(b.phase==='pinned'&&b.fang!=null){
      const t=clamp((b.ms-b.brokenAt)/260);
      const x=f.world(b,b.landing+(b.fang-b.landing)*ease(t));
      const y=floor-15-39*(1-t)-(s.reducedMotion?0:51*Math.sin(Math.PI*t));
      const near=t===1&&this.near(b);
      tooth(g,x,y,near?gold:mint);
      g.lineStyle(3,near?gold:mint,1).strokeEllipse(x,floor-3,44,9);
      for(const d of [0,7])g.lineStyle(3,ivory,1).beginPath().moveTo(x-7,y-33-d)
        .lineTo(x,y-27-d).lineTo(x+7,y-33-d).strokePath();
      return near?'DOWN TO LOAD FANG':b.fang>.5?'CUT OR RUN RIGHT FOR FANG':'CUT OR RUN LEFT FOR FANG';
    }
    if(b.phase==='fangFall'){
      const t=clamp(b.ms/480);
      if(b.fangHit){
        const y=p.bottom-p.h*.38;
        g.lineStyle(4,gold,1-t).strokeCircle(p.x,y,s.reducedMotion?31:18+45*t);
        if(!s.reducedMotion)for(let i=0;i<9;i++){
          const a=i*Math.PI*2/9,dx=Math.cos(a),dy=Math.sin(a),r=18+56*t;
          g.lineStyle(3,i%2?mint:ivory,1-t).lineBetween(p.x+r*dx,y+r*dy,p.x+(r+12)*dx,y+(r+12)*dy);
        }
      }
      return b.fangHit?'FANG SHOT −'+b.fangHit:'FANG MISSED';
    }
    if(b.phase!=='fangAim')return caption;
    const fired=b.shotAt!=null,u=fired?b.shotLane:f.playerFraction(b);
    const aim=aimAt(b,b.shotAt??b.ms,u),x=f.world(b,u);
    const ready=aim.hit&&(fired||!s.gunCooldownMs),color=ready?gold:mint;
    const y=p.bottom-p.h*.38;
    const target=f.world(b,aim.center),r=f.bounds(b).span*aim.radius;
    // The silk runs to the future position. The vertical line is the real
    // firing lane and stays put if the player runs after pressing Shoot.
    g.lineStyle(4,ink,.86).lineBetween(p.x,y,target,y);
    g.lineStyle(2,ivory,.93).lineBetween(p.x,y,target,y);
    if(aim.power||fired){
      g.fillStyle(ink,.72).fillRoundedRect(target-r,y-7,r*2,14,6);
      for(const d of [-1,1]){
        const edge=target+r*d;
        g.lineStyle(3,color,1).beginPath().moveTo(edge-d*7,y-10).lineTo(edge,y-10)
          .lineTo(edge,y+10).lineTo(edge-d*7,y+10).strokePath();
      }
      for(let i=0;i<aim.power;i++)g.fillStyle(color,1).fillCircle(target+(i-(aim.power-1)/2)*9,y,3);
    }
    if(aim.power&&!fired){
      const dir=(aim.power===2?1:-1)*(b.fang>.5?1:-1),edge=target+dir*(r+6);
      g.lineStyle(2.5,color,1).beginPath().moveTo(edge,y-6).lineTo(edge+dir*6,y)
        .lineTo(edge,y+6).strokePath();
    }
    const t=fired?clamp((b.ms-b.shotAt)/flight):0;
    const tip=floor-17+(y-floor+17)*t;
    g.lineStyle(4,ink,.48).lineBetween(x,floor-4,x,y);
    g.lineStyle(fired?3:1.8,color,fired?.94:.7).lineBetween(x,floor-4,x,y);
    g.lineStyle(2.5,color,1).strokeCircle(x,y,ready?14:9);
    if(fired&&!s.reducedMotion){
      for(const d of [-1,1])g.lineStyle(2,ivory,1-t).lineBetween(x+d*5,tip+14,x+d*12,tip+44);
    }
    tooth(g,x,tip,color);
    if(fired)return 'FANG AWAY';
    if(s.gunCooldownMs>0)return 'RELOADING';
    if(ready&&b.hp<=2)return 'SHOOT NOW · FINISH';
    if(ready)return aim.power===2?'SHOOT FOR 2 · WAIT FOR 3':'SHOOT NOW · 3 HITS';
    if(b.ms>end-flight)return 'TOO LATE';
    if(!aim.power)return b.ms<rise?'MOVE UNDER THE QUEEN':'RETURN · 3 HITS';
    return (u<aim.center?'MOVE RIGHT':'MOVE LEFT')+' · SHOOT ON GOLD';
  }
}

function tooth(g,x,y,color){
  g.fillStyle(ink,1).fillTriangle(x-10,y+12,x+2,y-21,x+10,y+12);
  g.fillStyle(ivory,1).fillTriangle(x-7,y+9,x+2,y-17,x+7,y+9);
  g.fillStyle(0xbb8a8a,1).fillTriangle(x,y+8,x+2,y-13,x+7,y+9);
  g.fillStyle(ink,1).fillRoundedRect(x-11,y+5,22,9,3);
  g.fillStyle(color,1).fillRoundedRect(x-9,y+7,18,5,2);
}
