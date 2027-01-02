// The two pedals are a Scythe's reach from the moving furnace. Keep that
// distance in weapon space, even as the arena changes width on rotation.
const clamp=t=>Math.min(1,Math.max(0,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const mix=(a,b,t)=>a+(b-a)*t;
const play=(name,pan=0)=>window.GRIM_ACTION_AUDIO?.play(name,pan);
const offset=60, half=23, travel=22, grace=225;
const ink=0x1d1420,iron=0x514052,brass=0xbb7746,fire=0xff683b,mint=0x80ffdf,gold=0xffc743,ivory=0xfff4d4;

export function viseTarget(f,b,lock,pose){
  if(!f.campaign.cinderVise||!b.pinReady||!b.quenched||b.phase!=='open')return null;
  const s=f.scene,p=s.player,id='vise-'+b.cycle,x=pose.x;
  if(lock!=null){
    if(lock!==id)return null;
  }else{
    if(!p.grounded||p.sliding||p.holdSlide||p.attackMs>0||s.graveRush)return null;
    // Enough time for the muzzle offset, a long frame and the full flight.
    if(f.duration(b)-b.ms<110+1000*Math.abs(x-p.x)/window.GRIM_CONFIG.boltSpeed)return null;
  }
  return {id,x,y:pose.floor-64,kind:'ember'};
}

export function startVise(f,b,aim){
  const side=f.scene.player.x<f.world(b,.5)?-1:1;
  b.vise={side,from:f.fraction(b,aim.x),back:false};
  delete b.pinReady;
  b.hot=-1;b.via=-1;b.ms=0;b.phase='vise';
  f.scene.puff(aim.x,aim.y,mint,10);
  play('pin-ready',side*.65);
}

// The return stalls once the Keeper is at half health. Only the piston
// pauses. The player can use the extra time to reach the second pedal.
function clock(f,b){
  const hard=f.campaign.hard,back=b.vise.back;
  const run=back?(hard?1070:1260):1630;
  const jam=back&&b.hp<=b.maxHp/2?490:0;
  const hold=Math.min(jam,Math.max(0,b.ms-700)),at=run+jam;
  const end=at+(back&&hard?360:480);
  return {at,end,stalled:hold>0&&hold<jam,progress:clamp((b.ms-hold)/run)};
}

export const viseDuration=(f,b)=>clock(f,b).end+grace;
const plate=(f,b)=>f.world(b,.5)+b.vise.side*offset;
function planted(f,b){
  const p=f.scene.player;
  return p.grounded&&!p.sliding&&!p.holdSlide&&Math.abs(p.x-plate(f,b))<=half;
}
const power=(f,b)=>b.vise.back?(f.campaign.hard?4:3):2;

export function visePose(f,b){
  const v=b.vise,mid=f.world(b,.5),x=mid-v.side*travel;
  if(b.phase==='viseImpact')return x;
  const start=v.back?mid+v.side*travel:f.world(b,v.from);
  return mix(start,x,ease(b.ms/(v.back?320:430)));
}

export function moveVise(f,b,dt){
  const s=f.scene,p=s.player,v=b.vise,dir=s.ui.arenaDirection;
  if(b.phase==='viseImpact'||v.swing===s.swingSequence&&p.attackMs>0)return;
  const {left,right,span}=f.bounds(b),goal=plate(f,b);
  if(dir){
    const next=Math.min(right,Math.max(left,p.x+dir*Math.min(500,span*1.15)*dt));
    // Stop on the pedal on the way across. A new push can step off it.
    if(v.brake!==dir&&dir*(goal-p.x)>0&&dir*(next-goal)>=0){
      p.x=goal;b.vise={...v,brake:dir};
    }else if(v.brake!==dir)p.x=next;
    b.facing=dir;
  }
  if(v.brake&&dir!==v.brake)b.vise={...v,brake:0};
  if(planted(f,b))b.facing=-v.side;
}

// Record the button edge, then leave up to one full active swing for the
// blade to arrive. An early swing cannot drift into the gold window.
export function armVise(f,b){
  const {at,end}=clock(f,b);
  if(b.ms<at||b.ms>end||!planted(f,b))return;
  b.facing=-b.vise.side;
  b.vise={...b.vise,swing:f.scene.swingSequence};
}

function settle(f,b,n){
  const s=f.scene,p=s.player,v=b.vise,x=f.world(b,.5)-v.side*travel;
  b.hitValue=Math.min(n,b.hp);
  b.hp-=b.hitValue;
  b.landing=f.fraction(b,x);
  b.phase='viseImpact';b.ms=0;
  if(n){
    p.viseDamage=(p.viseDamage||0)+b.hitValue;
    s.puff(x,s.terrain.anchorAt(x)-59,gold,18);
    play('coal-smash',-v.side*.35);
  }else play('flock-miss');
}

export function cutVise(f,b,hits){
  if(b.vise.swing==null||b.vise.swing!==f.scene.swingSequence||!planted(f,b))return;
  const x=visePose(f,b),p=f.scene.player;
  const cx=b.facing===-1?2*p.x-x:x;
  if(hits({x:cx-19,y:f.scene.terrain.anchorAt(x)-80,width:38,height:42}))
    settle(f,b,power(f,b));
}

export function passVise(f,b){
  const v=b.vise;
  if(v.back||!planted(f,b))return settle(f,b,0);
  // No damage on the shove. The other pedal must now be reached on foot.
  b.vise={back:true,side:-v.side};
  const x=visePose(f,b);
  f.scene.puff(x,f.scene.terrain.anchorAt(x)-59,fire,10);
  play('pin-kick',v.side*.6);
}

function reticle(g,x,y,color,r){
  g.fillStyle(ink,.82).fillCircle(x,y,15);
  g.lineStyle(6,ink).strokeCircle(x,y,r);
  g.lineStyle(2.5,color).strokeCircle(x,y,r);
  for(const d of [-1,1]){
    g.lineStyle(3,ivory).lineBetween(x+d*(r-6),y,x+d*(r+4),y);
    g.lineBetween(x,y+d*(r-6),x,y+d*(r+4));
  }
  g.fillStyle(color).fillTriangle(x-6,y,x,y-8,x+6,y).fillTriangle(x-6,y,x,y+8,x+6,y);
}

// One telescoping piston. The dark iron face stops just shy of the
// furnace until the Scythe connects or pushes it toward the other jaw.
function ram(g,x,y,d,length,color){
  g.save().translateCanvas(x,y).scaleCanvas(d,1);
  g.fillStyle(ink).fillRect(-length-29,-13,length+22,26);
  g.fillStyle(iron).fillRect(-length-29,-10,length+20,20);
  g.fillStyle(brass).fillRect(-length-29,-8,length+20,3);
  g.fillStyle(color).fillRect(-length-29,-2,length+20,4);
  for(let j=0;j<length;j+=18){
    g.fillStyle(ink).fillRoundedRect(-35-j,-14,8,28,2);
    g.fillStyle(brass).fillRect(-34-j,-12,3,22);
  }
  g.fillStyle(ink).fillRoundedRect(-34,-22,28,44,6).fillRoundedRect(-15,-32,19,64,4);
  g.fillStyle(iron).fillRoundedRect(-31,-19,20,38,4);
  g.fillStyle(brass).fillRoundedRect(-12,-29,13,58,2);
  g.fillStyle(color).fillRect(-6,-26,7,52);
  g.fillStyle(ivory).fillRect(-2,-22,3,44);
  for(const side of [-1,1]){
    g.fillStyle(ink).fillCircle(-23,side*13,4).fillStyle(ivory).fillCircle(-24,side*13-1,1.8);
    g.lineStyle(3,color).lineBetween(-27,side*7,-19,0);
  }
  g.restore();
}

export function drawVise(g,f,b,pose){
  const s=f.scene,p=s.player,v=b.vise;
  if(!v){
    const aim=viseTarget(f,b,null,pose);
    if(!aim||s.gunCooldownMs>0)return;
    reticle(g,aim.x,aim.y,mint,18);
    return 'SHOOT FOR VISE · OR CUT';
  }
  const d=v.side,x=pose.x,y=pose.floor-59,pad=plate(f,b),floor=pose.floor;
  const reach=Math.min(178,f.bounds(b).span*.45);
  if(b.phase==='viseImpact'){
    const t=clamp(b.ms/f.duration(b));
    if(!b.hitValue)return v.back?'RETURN MISSED':'PLATE EMPTY';
    ram(g,x-d*(18+reach*ease((t-.2)/.8)),y,d,reach*(1-t),fire);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,c=Math.cos(a),h=Math.sin(a),r=s.reducedMotion?27:13+55*t;
      g.lineStyle(4,i%2?gold:ivory,1-t).lineBetween(x+c*r,y+h*r,x+c*(r+14),y+h*(r+14));
    }
    return 'CINDER VISE  ·  −'+b.hitValue+' HP';
  }
  const {progress,at,end,stalled}=clock(f,b),on=planted(f,b);
  const live=b.ms>=at&&b.ms<=end,ready=live&&on&&p.attackCooldownMs<=0;
  const color=live?gold:stalled?fire:mint;
  const stop=f.world(b,.5)-d*(travel+34);
  const tip=stop-d*(reach-58)*(1-progress**2);
  // The previous ram follows through, then clears the crossing.
  if(v.back&&b.ms<340)ram(g,x+d*(25+ease(b.ms/340)*reach),y,-d,18,fire);
  ram(g,tip,y,d,(reach-59)*progress**2,color);
  const strip=on?color:mint;
  g.fillStyle(ink).fillRoundedRect(pad-half-5,floor-6,2*half+10,15,4);
  g.fillStyle(strip).fillRoundedRect(pad-half,floor-3,2*half,on?8:4,2);
  for(const sign of [-1,1]){
    const edge=pad+sign*half;
    g.lineStyle(5,ink).lineBetween(edge,floor-11,edge,floor+1);
    g.lineStyle(2,strip).lineBetween(edge,floor-11,edge,floor+1);
  }
  if(!on){
    for(const h of [12,21]){
      g.lineStyle(7,ink).beginPath().moveTo(pad-8,floor-h-6).lineTo(pad,floor-h).lineTo(pad+8,floor-h-6).strokePath();
      g.lineStyle(3,mint).beginPath().moveTo(pad-8,floor-h-6).lineTo(pad,floor-h).lineTo(pad+8,floor-h-6).strokePath();
    }
  }
  reticle(g,x,y,color,ready?22:16);
  if(ready)g.lineStyle(3,ivory).strokeCircle(x,y,27);
  if(b.ms<end){
    const left=b.ms<at?1-progress:(end-b.ms)/(end-at);
    g.lineStyle(3,color).beginPath().arc(x,y,30,-Math.PI/2,(left*2-.5)*Math.PI).strokePath();
  }
  const n=Math.min(b.hp,power(f,b));
  for(let i=0;i<n;i++){
    const cx=x+(i-(n-1)/2)*12;
    g.fillStyle(ink).fillCircle(cx,y-39,5.5).fillStyle(color).fillCircle(cx,y-39,3.3);
  }
  if(!on)return !p.grounded||p.sliding||p.holdSlide?'STAND ON THE PLATE':
    pad>p.x?'MOVE RIGHT  →':'←  MOVE LEFT';
  if(ready){
    if(v.back)return 'CUT NOW  ·  '+n+' HP';
    return 'CUT FOR '+n+(b.hp>2?'  ·  WAIT FOR '+Math.min(b.hp,f.campaign.hard?4:3):'');
  }
  if(stalled)return 'JAMMED  ·  WAIT FOR GOLD';
  if(b.ms>end||v.swing!=null)return v.back?'RETURN':'HOLD THE PLATE';
  return v.back?'RETURN  ·  CUT ON GOLD':'WAIT FOR THE RAM';
}
