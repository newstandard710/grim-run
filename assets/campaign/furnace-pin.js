// Sliding through a quenched core kicks the Keeper along the furnace floor.
// Store positions as fractions of the room so the skid survives rotation.
const mint=0x83ffdf,gold=0xffce56,ink=0x191521,white=0xfff6dc;
const sound=(cue,u)=>window.GRIM_ACTION_AUDIO?.play('pin-'+cue,2*u-1);
const pinId=b=>'furnace-pin-'+b.cycle;
const inFlight=(s,b)=>s.bullets.some(v=>!v.dead&&v.campaignTarget===pinId(b));
export const skidMs=850;

function value(f,b,dir){
  const end=dir>0?2:0;
  const gap=dir*(f.hearth(b,end)-f.world(b,b.landing));
  if(gap<f.bounds(b).span*.1)return 0;
  return dir*(.5-b.landing)>0?4:2;
}

export function kick(f,b,core,previousX){
  const s=f.scene,p=s.player,dir=b.facing;
  if(!p.grounded||!p.sliding||!p.holdSlide||s.graveRush)return;
  // Sweep the leading boot. Backing away, ducking in place and running
  // through to set up a shot from the opposite side leave the core open.
  if(dir*(p.x-previousX)<=0||dir*(core.x-previousX)<0||dir*(core.x-p.x)>32)return;
  const power=value(f,b,dir);
  if(!power)return;
  b.pinPower=power;b.pinStart=f.fraction(b,core.x);
  b.destination=dir>0?2:0;b.hot=-1;b.via=-1;
  b.phase='skid';b.ms=0;
  s.puff(core.x,core.y,mint,10);
  sound('kick',b.pinStart);
}

export function pinTarget(f,b,lock){
  const id=pinId(b);
  if(b.phase!=='pin'&&!(b.phase==='pinFlight'&&lock===id))return null;
  const x=f.hearth(b,b.destination);
  return {kind:'ember',id,x,y:f.scene.terrain.anchorAt(x)-46};
}

export function settle(f,b,pinned=false){
  const s=f.scene,p=s.player,x=f.hearth(b,b.destination);
  b.ms=0;
  if(b.phase==='skid'){
    b.landing=f.fraction(b,x);
    b.phase='pin';
    sound(b.pinPower===4?'gold':'ready',b.landing);
    return;
  }
  // A shot launched in the ring has time to cross even the widest arena.
  // A stray bolt fired before the ring lit can never acquire this target.
  if(!pinned&&b.phase==='pin'&&inFlight(s,b)){b.phase='pinFlight';return;}
  b.pinned=pinned;
  b.hitValue=Math.min(b.hp,pinned?b.pinPower:1);
  b.hp-=b.hitValue;
  p.pinDamage=(p.pinDamage||0)+b.hitValue;
  b.phase=b.hp?'struck':'fall';
  s.puff(x,s.terrain.anchorAt(x)-46,pinned?gold:mint,pinned?18:8);
  sound(pinned?'drive':'bump',b.landing);
  if(!b.hp)window.GRIM_ACTION_AUDIO?.play('guardian-cinder-fall',2*b.landing-1);
}

export function clearPin(b){
  delete b.pinReady;delete b.pinStart;delete b.pinPower;delete b.pinned;
}

function socket(g,x,y,power,lit){
  const color=power===4?gold:mint;
  for(const [w,c] of [[6,ink],[2.5,lit?white:color]]){
    g.lineStyle(w,c);
    for(const d of [-1,1])g.beginPath().moveTo(x+d*26,y-18).lineTo(x+d*18,y-5)
      .lineTo(x-d*2,y-5).strokePath();
  }
  g.fillStyle(ink).fillRoundedRect(x-20,y+3,40,12,5);
  for(let i=0;i<power;i++){
    const cx=x+(i-(power-1)/2)*8;
    g.fillStyle(color).fillCircle(cx,y+9,2.8);
  }
}

export function drawPin(g,f,b,pose,t){
  const s=f.scene,y=pose.floor;
  if(b.phase==='open'&&b.pinReady){
    const dir=s.player.x<pose.x?1:-1;
    for(const d of [-1,1]){
      const power=value(f,b,d);
      if(!power)continue;
      socket(g,f.hearth(b,d>0?2:0),y,power,false);
      // A diagonal arrow points down and through the exposed boot.
      const x=pose.x-d*40;
      for(const [w,c] of [[6,ink],[2.5,power===4?gold:mint]])
        g.lineStyle(w,c).beginPath().moveTo(x-d*12,y-40).lineTo(x+d*4,y-24)
          .lineTo(x-d*7,y-24).moveTo(x+d*4,y-24).lineTo(x+d*4,y-35).strokePath();
    }
    if(!value(f,b,dir))return dir>0?'STEP RIGHT  ·  SLIDE LEFT':'STEP LEFT  ·  SLIDE RIGHT';
    return dir>0?'SLIDE RIGHT OR CUT':'SLIDE LEFT OR CUT';
  }
  if(!b.pinPower)return '';
  const x=f.hearth(b,b.destination),dir=b.destination===2?1:-1;
  const color=b.pinPower===4?gold:mint;
  if(b.phase==='skid'){
    socket(g,x,y,b.pinPower,false);
    if(!s.reducedMotion)for(let i=0;i<5;i++){
      const dx=(t*4+i*.2)%1,at=pose.x-dir*(14+dx*54);
      g.lineStyle(3,color,1-dx).lineBetween(at,y-6-i*4,at-dir*13,y-5-i*4);
    }
    return b.pinPower===4?'GOLD GRATE  ·  GET READY':'MINT GRATE  ·  GET READY';
  }
  if(b.phase==='pin'||b.phase==='pinFlight'){
    const flying=inFlight(s,b);
    socket(g,x,y,b.pinPower,true);
    g.lineStyle(6,ink).strokeCircle(x,y-46,21);
    g.lineStyle(3,color).strokeCircle(x,y-46,21);
    if(!flying)g.lineStyle(3,white).beginPath().arc(x,y-46,26,-Math.PI/2,(1.5-2*t)*Math.PI).strokePath();
    for(const d of [-1,1])g.lineStyle(3,white).lineBetween(x+d*12,y-46,x+d*28,y-46);
    if(flying)return 'FURNACE PIN';
    return s.gunCooldownMs>0?'RELOADING':'SHOOT  ·  PIN FOR '+b.pinPower;
  }
  if(b.phase==='struck'||b.phase==='fall'){
    if(b.pinned&&b.ms<360){
      g.lineStyle(5,ink).lineBetween(x,y-66,x,y-7);
      g.lineStyle(2.5,white).lineBetween(x,y-66,x,y-7);
      g.fillStyle(color).fillTriangle(x-9,y-19,x+9,y-19,x,y-4);
      g.lineStyle(3,color).strokeEllipse(x,y-7,s.reducedMotion?48:40+b.ms*.23,14);
    }
    return (b.pinned?'FURNACE PIN':'SLIDE KICK')+'  ·  −'+b.hitValue+' HP';
  }
  return '';
}
