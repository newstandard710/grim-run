// The charge has already met the blade. Keep both bodies on the same
// strip of ground and remember which notches the stag has crossed.
export const settle=340;
const shove=500, recoil=240, spacing=.115;
function beats(pushes,warning){
  let start=settle;
  return pushes.map((duration,i)=>{
    const stop=start+duration,kick=i===2?Infinity:stop+warning;
    const beat={i,start,stop,kick};
    start=kick+recoil;
    return beat;
  });
}
const normal=beats([960,850,820],490),hard=beats([830,730,680],390);
const pattern=f=>f.campaign.hard?hard:normal;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);

export function lockAntlers(f,b){
  const s=f.scene,p=s.player;
  if(!f.campaign.antlerLock||!s.ui.cutting||!p.grounded||p.holdSlide||s.lowProfile||s.graveRush)return;
  // A held counter trades the swinging thorn for direct control of the stag.
  // Leave enough room to push even if the blade caught it at takeoff.
  b.phase='lock';b.countered=false;
  b.lock={from:b.anchor,runner:(p.x-f.world(b,0))/f.span(),
    start:Math.max(.22,Math.min(.78,b.anchor)),travel:0,hits:0};
  f.trail.observe('Antlers locked','Guardian');
}

export function rhythm(f,ms){
  return pattern(f).find(r=>ms<r.kick+recoil);
}

export function lockDuration(f){
  return pattern(f)[2].stop;
}

export function placeLock(f,b,p){
  const a=b.lock,t=ease(b.ms/settle),{left,right}=f.bounds(b);
  const u=a.start-b.dir*spacing*a.travel;
  b.anchor=a.from+(u-a.from)*t;
  const x=f.world(b,b.anchor)+b.dir*(60+30*f.scale());
  p.x=Math.max(left,Math.min(right,f.world(b,a.runner)*(1-t)+x*t));
}

export function stepLock(f,b,previous){
  const s=f.scene,p=s.player,dir=s.ui.arenaDirection;
  // Split the tick at the push and recoil boundaries. Timers, movement
  // and the incoming blow all use the same (possibly slowed) boss clock.
  const a=b.lock={...b.lock};
  for(const r of pattern(f)){
    if(previous>=r.kick+recoil||b.ms<r.start)continue;
    const dt=Math.max(0,Math.min(b.ms,r.stop)-Math.max(previous,r.start));
    if(dir===-b.dir)a.travel=Math.min(r.i+1,a.travel+dt/shove);
    if(previous<r.stop&&b.ms>=r.stop&&r.i<2)sound('pendulum-tick');
    if(previous<r.kick&&b.ms>=r.kick){
      a.repelled=!!dir;
      a.loss=dir?Math.min(1,a.travel):0;
      sound(dir?'anvil-glance':'wall-plant');
    }
    if(b.ms>=r.kick){
      const change=ease((b.ms-r.kick)/recoil)-ease((previous-r.kick)/recoil);
      a.travel=Math.max(0,a.travel-a.loss*change);
    }
  }
  placeLock(f,b,p);
  if(a.travel+1e-7>=a.hits+1){
    a.hits++;a.hitAt=b.ms;
    b.hp--;b.flash=190;
    p.antlerDamage=(p.antlerDamage||0)+1;
    f.trail.observe('Antler Lock · '+a.hits,'Guardian');
    if(!s.reducedMotion)s.puff(f.world(b,b.anchor),p.y-67,0xffc756,9);
    sound('anvil-strike');
  }
  if(b.hp&&b.ms<f.duration(b))return;
  b.phase=b.hp?'open':'fall';b.ms=0;b.cuts=0;
  delete b.lock;
  window.GRIM_ACTION_AUDIO?.play(b.hp?'guardian-hart-open':'guardian-hart-release',2*b.anchor-1);
}

const ink=0x171b2c,mint=0x87ffda,gold=0xffc655,ivory=0xfff6d0,red=0xff765b;
export function drawLock(f,b,g,pose){
  const a=b.lock,r=rhythm(f,b.ms),s=f.scene,p=s.player,d=-b.dir;
  const brace=r.i<2&&b.ms>=r.stop,impact=b.ms>=r.kick,side=d>0?'right':'left';
  const color=brace?red:mint;
  // Gold teeth stay broken when the runner is driven back over them.
  const floor=pose.floor+6,x0=f.world(b,a.start),stride=spacing*f.span();
  for(const [w,c] of [[8,ink],[3,mint]])
    g.lineStyle(w,c,.95).lineBetween(x0,floor,x0+d*stride*3,floor);
  for(let i=1;i<=3;i++){
    const x=x0+d*stride*i;
    for(const [w,c] of [[6,ink],[3,i<=a.hits?gold:ivory]]){
      g.lineStyle(w,c,1).beginPath().moveTo(x-6,floor+6).lineTo(x,floor-(i<=a.hits?1:10))
        .lineTo(x+6,floor+6).strokePath();
    }
  }
  g.fillStyle(ink,1).fillCircle(pose.x,floor,7).fillStyle(gold,1).fillCircle(pose.x,floor,4);
  if(a.hits===3)return {text:'Armor broken · −3'};
  const x=p.x,y=p.y-Math.min(146,Math.max(101,s.height*.36));
  g.fillStyle(ink,.94).fillCircle(x,y,19);
  const left=brace?(r.kick-b.ms)/(r.kick-r.stop):(r.stop-b.ms)/(r.stop-r.start);
  g.lineStyle(3,color,1).beginPath().arc(x,y,18,-Math.PI/2,Math.PI*(2*clamp(left)-.5)).strokePath();
  if(brace){
    // The shield and closing rim telegraph the kick without sound or color.
    g.lineStyle(3,ivory,1).beginPath().moveTo(x-8,y-7).lineTo(x+8,y-7)
      .lineTo(x+7,y+3).lineTo(x,y+10).lineTo(x-7,y+3).closePath().strokePath();
  }else for(const dx of [-7,2]){
    const u=x+d*dx;
    g.lineStyle(3,ivory,1).beginPath().moveTo(u,y-7).lineTo(u+d*6,y).lineTo(u,y+7).strokePath();
  }
  if(impact)return {text:a.repelled?'Pushed back':'Braced'};
  if(brace)return {text:'Let go to brace'};
  return {text:'Push '+side+' · '+a.hits+'/3',control:side};
}
