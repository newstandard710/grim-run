// Anchor a low cut in front of the shield, then pull from the far side.
// Keep both ends in court coordinates so rotation preserves the wrap.
const mint=0x89ffe5,gold=0xffcc55,ivory=0xfff5d9,ink=0x171424;
const sound=name=>window.GRIM_ACTION_AUDIO?.play('wire-'+name);
const height=b=>b.court===3?85:24;
const heel=b=>b.keeper-b.dir*.07;
const clamp=t=>Math.max(0,Math.min(1,t));

function canPlant(fight,b){
  const s=fight.scene,p=s.player;
  return fight.campaign.tripwire&&b.arena&&b.phase==='brace'&&!b.rung&&!b.returning&&
    !b.triedWire&&!b.triedClock&&p.grounded&&!s.graveRush&&b.facing===-b.dir&&
    (p.x-fight.world(b,b.keeper))*b.dir>=78;
}

export function plantWire(fight,b,hits){
  const s=fight.scene,p=s.player;
  if(!p.sliding||!canPlant(fight,b))return false;
  const y=s.terrain.anchorAt(p.x)-28;
  // The registered sweep always tests right-facing contact.
  if(!hits({x:p.x+35,y:y-23,width:32,height:46}))return false;
  const x=p.x-b.dir*51;
  b.triedWire=true;
  b.stake=fight.fraction(b,x);
  b.taut=false;
  fight.phase(b,'wire');
  s.puff(x,y,mint,8);
  sound('plant');
  return true;
}

export function pullWire(fight,b){
  const s=fight.scene,p=s.player;
  const behind=(heel(b)-fight.fraction(b,p.x))*b.dir>=0;
  // A jump across the line leaves it slack. Get a boot down behind the
  // Keeper first. A short lift can be retried while the wire is attached.
  if(!behind)b.taut=false;
  if(behind&&p.grounded&&!b.taut){
    b.taut=true;
    sound('tight');
  }
  const lifting=b.taut&&!p.grounded&&p.velocityY<0;
  const left=fight.duration(b)-b.ms;
  // Honor a jump on the last lit frame, including at 30 Hz.
  if(lifting&&left>=-240){
    if(s.terrain.anchorAt(p.x)-p.y>=height(b)){
      fight.phase(b,'topple');
      sound('snap');
    }
    return;
  }
  if(left<=0){
    b.taut=false;
    fight.phase(b,'brace');
    sound('slack');
  }
}

export function topple(fight,b){
  if(b.ms<fight.duration(b))return;
  const s=fight.scene,p=s.player,x=fight.world(b,b.keeper);
  b.toppled=true;
  p.wireHits=(p.wireHits||0)+1;
  sound('crash');
  fight.hitKeeper(b,x,s.terrain.anchorAt(x)-28);
}

function pin(g,x,y,color){
  g.lineStyle(6,ink).lineBetween(x,y,x,y+24);
  g.lineStyle(3,color).lineBetween(x,y,x,y+24);
  g.fillStyle(ink).fillCircle(x,y,11);
  g.lineStyle(2.5,color).strokeCircle(x,y,9);
  g.lineStyle(2,ivory).lineBetween(x-4,y+4,x+4,y-4);
}

// The charge frame pivots from the front boot onto the shield rim.
// Those contacts are 21 px ahead and (99, 94) px ahead/above the floor.
// Keep the rim down through the hit, then let the surviving Keeper rise.
export function fallPose(b,t){
  const falling=b.phase==='topple';
  const amount=falling?t*t:b.phase==='struck'?1-clamp((t-.25)/.75)**2:1;
  const a=1.08*amount,sn=Math.sin(a),cs=Math.cos(a);
  const lift=falling?112*t*(1-t):0;
  const rise=Math.max(21*sn,99*sn-94*cs)+lift;
  const offset=-b.dir*14*amount;
  return {tilt:b.dir*a,offset,rise,
    footX:offset+b.dir*(21*cs+12*sn),footY:rise-21*sn+12*cs};
}

export function drawWire(fight,b,g,floor,t){
  const s=fight.scene,p=s.player,dir=-b.dir;
  if(canPlant(fight,b)&&fight.duration(b)-b.ms>180){
    const x=p.x+dir*51;
    if(p.sliding){
      pin(g,x,floor-28,mint);
      if(p.attackCooldownMs<=0)return 'CUT TO PLANT TRIPWIRE';
    }else if(b.ms<450){
      g.lineStyle(2,mint).lineBetween(x-6,floor-29,x,floor-23).lineBetween(x,floor-23,x+6,floor-29);
    }
    return;
  }
  if(b.toppled&&(b.phase==='struck'||b.phase==='fall')){
    const u=clamp(b.ms/400),x=fight.world(b,b.keeper)+b.dir*120;
    const r=s.reducedMotion?30:18+56*u;
    if(u<1)g.lineStyle(4,gold,1-u).strokeEllipse(x,floor-4,r*2,r*.4);
    return b.hp?'TRIPWIRE · SEAL BROKEN':'THE SOULS ARE FREE';
  }
  if(!b.triedWire)return;
  if(b.phase==='brace'&&b.ms<390)return b.high?'WIRE LOOSE · SLIDE':'WIRE LOOSE · JUMP';
  const snap=b.phase==='topple';
  if(!snap&&b.phase!=='wire')return;
  const post=fight.world(b,b.stake),body=fight.world(b,b.keeper);
  const goal=fight.world(b,heel(b)),end=fight.world(b,dir>0?1:0);
  const lit=b.taut?gold:mint;
  const pose=snap&&!s.reducedMotion?fallPose(b,t):null;
  const foot=body+(pose?.footX??0),ankle=floor-(pose?.footY??12),hand=p.y-14;
  pin(g,post,floor-28,lit);
  for(const [w,c] of [[5,ink],[2,lit]]){
    g.lineStyle(w,c).lineBetween(post,floor-28,foot,ankle).lineBetween(foot,ankle,p.x,hand);
    g.strokeCircle(foot,ankle,10);
  }
  if(snap){
    if(!s.reducedMotion)for(let i=0;i<7;i++){
      const a=Math.PI*i/6,r=14+56*t;
      g.lineStyle(3,ivory,1-t).lineBetween(foot+Math.cos(a)*r,ankle-Math.sin(a)*r,
        foot+Math.cos(a)*(r+12),ankle-Math.sin(a)*(r+12));
    }
    return 'TRIPWIRE';
  }
  // The lit floor is the entire takeoff zone. The vertical tick shows
  // how high the boots must pull, independent of jump upgrades.
  g.lineStyle(8,ink).lineBetween(goal,floor-3,end,floor-3);
  g.lineStyle(4,lit).lineBetween(goal,floor-3,end,floor-3);
  const x=end+dir*9;
  if(b.taut){
    const y=floor-height(b);
    g.lineStyle(5,ink).lineBetween(x,floor-3,x,y);
    g.lineStyle(2,gold).lineBetween(x,floor-3,x,y);
    g.lineStyle(4,ink).lineBetween(x-7,y+7,x,y).lineBetween(x,y,x+7,y+7);
    g.lineStyle(2,ivory).lineBetween(x-7,y+7,x,y).lineBetween(x,y,x+7,y+7);
  }else{
    for(let i=0;i<3;i++){
      const a=goal-dir*(8+12*i);
      g.lineStyle(3,mint).lineBetween(a,floor-31,a+dir*6,floor-24).lineBetween(a+dir*6,floor-24,a,floor-17);
    }
  }
  const y=floor-48;
  g.lineStyle(6,ink).lineBetween(post-28,y,post+28,y);
  g.lineStyle(3,t>.75?gold:mint).lineBetween(post-28,y,post+28-56*t,y);
  if(!b.taut)return p.grounded?(dir>0?'RUN RIGHT PAST THE KEEPER':'RUN LEFT PAST THE KEEPER'):'LAND BEHIND THE KEEPER';
  return b.court===3?'HOLD UP · LIFT THE WIRE':'JUMP · LIFT THE WIRE';
}
