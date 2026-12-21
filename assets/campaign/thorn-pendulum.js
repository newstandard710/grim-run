// The severed thorn swings on the Guardian's clock. Spending a stored
// slowdown cuts the cord on the input frame. The drop runs on player time.
const first=460, halfPeriod=840, windowMs=180, second=first+halfPeriod, fall=.21;
const mint=0x95ffed,gold=0xffc653,ivory=0xfff4d1,ink=0x15202a;
const clamp=t=>Math.max(0,Math.min(t,1));
const play=name=>window.GRIM_ACTION_AUDIO?.play('pendulum-'+name);

function hanging(b){
  return b.phase==='open'&&b.caught&&b.countered&&!b.cuts&&!b.pendulum&&b.ms<=second+windowMs;
}

function pass(ms){
  if(Math.abs(ms-first)<=windowMs)return 1;
  if(Math.abs(ms-second)<=windowMs)return 2;
  return 0;
}

// Called only from a successful Slow Time spend. Missing the crossing
// still grants the full slowdown. A normal heart hit ends the choice.
export function dropThorn(s,b){
  if(!hanging(b))return;
  const power=pass(b.ms);
  if(power)b.pendulum={at:s.elapsed,ms:b.ms,power};
}

export function stepPendulum(f,b,previousMs){
  const s=f.scene,p=s.player,a=b.pendulum;
  if(!a){
    const power=pass(b.ms);
    if(power&&power!==pass(previousMs)&&hanging(b)&&f.trail.available())
      play(power===2?'tock':'tick');
    return;
  }
  if(a.hit!=null||b.phase!=='open'||s.elapsed-a.at<fall)return;
  // The player can still swing while the thorn falls. Never spend a
  // heart strike, consume a moth or award more damage than remains.
  const q=f.heart(b),damage=Math.min(b.hp,a.power);
  b.hp-=damage;b.flash=190;
  b.pendulum={...a,hit:s.elapsed,damage,hp:b.hp};
  p.pendulumHits=(p.pendulumHits||0)+1;
  p.pendulumDamage=(p.pendulumDamage||0)+damage;
  f.trail.observe('Thorn Pendulum · '+(a.power===2?'return':'first pass'),'Guardian');
  s.puff(q.x,q.y,gold,8+damage*5);
  play('strike');
  if(!b.hp){
    b.phase='fall';b.ms=0;
    window.GRIM_ACTION_AUDIO?.play('guardian-hart-release',2*b.anchor-1);
  }
}

function line(g,x,y,tx,ty,color,alpha=1){
  g.lineStyle(5,ink,alpha).lineBetween(x,y,tx,ty);
  g.lineStyle(2,color,alpha).lineBetween(x,y,tx,ty);
}

export function drawPendulum(f,b,g,barX,barY,w){
  const s=f.scene,p=s.player,a=b.pendulum;
  if(a?.hit!=null){
    const t=clamp((s.elapsed-a.hit)/.46);
    if(t>=1)return;
    const {x,y}=f.heart(b),r=s.reducedMotion?26:12+26*t;
    f.grove.hud.fillStyle(gold,1-t).fillRect(barX+w*a.hp/b.maxHp,barY,w*a.damage/b.maxHp,5);
    for(let i=0;i<10;i++){
      const u=Math.cos(i*Math.PI/5),v=Math.sin(i*Math.PI/5);
      line(g,x+r*u,y+r*v,x+(r+10)*u,y+(r+10)*v,i%2?gold:ivory,1-t);
    }
    return {caption:'THORN PENDULUM · −'+a.damage};
  }
  if(a&&b.phase!=='open')return;
  if(!a&&(!b.countered||!p.focusReady))return;
  const snag=b.phase==='snag';
  if(!a&&!snag&&!hanging(b))return;
  const q=f.heart(b),ms=a?.ms??(snag?0:b.ms),ready=!snag&&f.trail.available()&&pass(ms);
  const power=a?.power??(ms>first+windowMs?2:1);
  const color=ready||a?gold:mint;
  // Sample the cord from the moving heart on every draw, including on
  // rotation. The same two crossings light the socket and enable the tap.
  const unit=Math.min(1,f.scale()+.14);
  const length=74*unit,angle=b.dir*.79*Math.cos(Math.PI*Math.max(0,ms-first+halfPeriod/2)/halfPeriod);
  const swing=s.reducedMotion?angle*.64:angle;
  const lift=snag?clamp(b.ms/f.duration(b)):1;
  const y0=q.y-128*unit;
  const t=a?clamp((s.elapsed-a.at)/fall):0;
  const x=q.x+length*Math.sin(swing)*lift*(1-t);
  const y=q.y+(y0+length*Math.cos(swing)-q.y)*lift*(1-t*t);
  if(!a){
    const pivot=q.y+(y0-q.y)*lift;
    line(g,q.x,pivot,x,y,color);
    g.fillStyle(ink,1).fillCircle(q.x,pivot,6).fillStyle(color,1).fillCircle(q.x,pivot,3);
    if(!snag){
      // One or two teeth indicate the stake even with audio muted.
      for(let i=0;i<power;i++){
        const h=q.y-20-i*9;
        line(g,q.x-8,h-5,q.x,h,color);
        line(g,q.x,h,q.x+8,h-5,color);
      }
    }
  }else if(!s.reducedMotion)line(g,x,y-22,x,y,ivory);
  f.grove.burr({x,y,radius:15},s.reducedMotion?0:angle*85+t*180);
  g.lineStyle(5,ink,1).strokeCircle(x,y,17);
  g.lineStyle(ready?4:2,color,1).strokeCircle(x,y,17);
  if(a)return {text:'Thorn falling'};
  if(snag)return {text:'Charge broken · Watch the thorn'};
  if(ready)return {text:ready===1?'Slow Time · 1 now, 2 on return':'Tap Slow Time · 2 damage',control:'time'};
  if(!f.trail.available())return;
  return {text:power===1?'Slow Time on gold · or Cut':'Wait for gold · 2 damage'};
}
