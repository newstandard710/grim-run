// The bolt owns the choice from launch through impact. A thumb can leave
// Slide while the shot is travelling, including across a save and resume.
const ink=0x102338, ice=0x7beaff, white=0xf4ffff, gold=0xffce54;
const clamp=t=>Math.max(0,Math.min(1,t));
const mix=(a,b,t)=>a+(b-a)*clamp(t);
const sound=name=>window.GRIM_ACTION_AUDIO?.play('ice-'+name);

export function marked(f,b){
  if(!f.campaign.frostBolt)return false;
  // Leave enough flight time for a shot across the widest furnace.
  if(b)return b.hearthHunt&&b.phase==='carry'&&f.duration(b)-b.ms>=520;
  const s=f.scene,p=s.player;
  return p.ashPhase==='travel'&&p.ashVent&&p.ashMs<=800&&
    [1,f.campaign.hard?3:2,s.forestRoute.embers.length].includes(p.nextEmber);
}

export function frostId(f,b,id,lock){
  const s=f.scene,p=s.player;
  if(lock)return f.campaign.frostBolt&&lock==='ice-'+id?lock:id;
  return marked(f,b)&&p.grounded&&p.sliding&&!s.graveRush?'ice-'+id:id;
}

export function freeze(f,b,aim){
  const s=f.scene,p=s.player,v=b||p;
  v.icePass=0;
  v.iceStart=b?f.fraction(b,aim.x):aim.x-p.x;
  v.iceHeight=s.terrain.anchorAt(aim.x)-aim.y;
  if(b){
    b.hot=-1;b.via=-1;b.quenched=true;
    b.landing=f.fraction(b,p.x)<.5 ? .88 : .12;
    b.phase='skate';b.ms=0;
  }else{
    p.ashPhase='skate';p.ashMs=0;
  }
  s.puff(aim.x,aim.y,ice,10);sound('freeze');
}

export function clearIce(v){
  delete v.icePass;delete v.iceStart;delete v.iceHeight;
}

// Track the ice in runner space on the road and in fractions of the arena
// in the furnace. The same crossing drives the hit, the arrow and the sound.
export function track(f,b){
  const s=f.scene,p=s.player,v=b||p,ms=b?b.ms:p.ashMs;
  const back=v.icePass===1;
  let x,eta,dir;
  if(b){
    const right=b.landing>.5, start=right?1.04:-.04, end=1-start;
    const outbound=1160, inbound=f.campaign.hard?920:1100, turn=320+outbound+1130;
    const u=f.fraction(b,p.x),cross=(u-start)/(end-start);
    eta=(back?turn+inbound*(1-cross):320+outbound*cross)-ms;
    dir=(right?-1:1)*(ms>=320+outbound?-1:1);
    const at=ms<320?mix(v.iceStart,start,ms/320):
      ms<turn?mix(start,end,(ms-320)/outbound):mix(end,start,(ms-turn)/inbound);
    x=f.world(b,at);
  }else{
    const reach=Math.min(158,s.width*.46),wall=Math.min(86,s.width*.24);
    // Leave a full landing and second takeoff, including on the last downslope.
    const turn=1040,second=p.nextEmber===s.forestRoute.embers.length?2110:1980;
    const offset=ms<160?mix(v.iceStart,reach,ms/160):
      ms<740?mix(reach,0,(ms-160)/580):
      ms<turn?mix(0,-wall,(ms-740)/300):mix(-wall,0,(ms-turn)/(second-turn));
    x=p.x+offset;
    eta=(back?second:740)-ms;
    dir=ms>=turn?1:-1;
  }
  const t=clamp(ms/(b?320:160));
  const y=s.terrain.anchorAt(x)-mix(v.iceHeight,13,t)-Math.sin(t*Math.PI)*(b?42:16);
  return {x,y,eta,dir};
}

// A pass is scored exactly once as the center crosses the boots. On a miss
// the ice crumbles safely. A first clear remains banked on a missed return.
export function skate(f,b){
  const s=f.scene,p=s.player,v=b||p;
  const {eta,x,y}=track(f,b);
  if(eta>0)return;
  const over=!s.graveRush&&!p.grounded&&s.feetY<=s.terrain.anchorAt(p.x)-27;
  if(over){
    ++v.icePass;
    if(!b){
      p.iceGold=(p.iceGold||0)+1;
      s.coinCount++;s.goldCollected++;
    }
    sound(v.icePass===1?'skip':'double');
    s.puff(x,y,gold,8);
    if(v.icePass===1&&(b||p.nextEmber!==1))return;
  }else s.puff(x,y,ice,6);
  if(b){
    b.ms=0;
    if(b.icePass){
      b.iceStart=f.fraction(b,x);
      b.phase='ricochet';
    }else{
      b.landing=f.fraction(b,x);
      clearIce(b);b.phase='surface';
    }
  }else{
    p.ashPhase='thaw';p.ashMs=0;
  }
}

export function impact(f,b){
  const s=f.scene,p=s.player,x=f.world(b,b.landing);
  b.hitValue=Math.min(b.hp,b.icePass===2?3:1);
  b.hp-=b.hitValue;
  p.iceDamage=(p.iceDamage||0)+b.hitValue;
  b.phase=b.hp?'struck':'fall';
  s.puff(x,s.terrain.anchorAt(x)-65,gold,18);
  sound('break');
  if(!b.hp)window.GRIM_ACTION_AUDIO?.play('guardian-cinder-fall',2*b.landing-1);
}

export function snowflake(g,x,y){
  g.fillStyle(ink,.93).fillCircle(x,y,12);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3,dx=Math.sin(a),dy=Math.cos(a);
    g.lineStyle(1.8,ice).lineBetween(x,y,x+10*dx,y+10*dy);
    for(const k of [-1,1])g.lineBetween(x+6*dx,y+6*dy,x+8*dx+3*k*dy,y+8*dy-3*k*dx);
  }
}

function puck(g,x,y,color,dir){
  // Keep the silhouette and travel direction clear against the furnace.
  g.fillStyle(ink).fillEllipse(x,y+2,39,26);
  for(let i=0;i<3;i++){
    const a=x-dir*(8+5*i),h=y-4+i*4;
    g.fillStyle(ink).fillTriangle(a,h+6,a-14*dir,h-13,a+8*dir,h-3);
    g.fillStyle(color).fillTriangle(a,h+4,a-11*dir,h-10,a+6*dir,h-3);
    g.fillStyle(white).fillTriangle(a,h-3,a-11*dir,h-10,a+6*dir,h-3);
  }
  g.fillStyle(color).fillEllipse(x,y+2,34,21);
  for(let k=-2;k<=2;k++){
    const a=x+6*k;
    g.fillStyle(0x0c3961,.45).fillTriangle(a-3,y+3,a+3,y+4,a-1,y+12-Math.abs(k)*2);
  }
  g.fillStyle(0x17416a).fillEllipse(x,y-2,32,14);
  g.lineStyle(2,white).strokeEllipse(x,y-2,32,14);
  g.fillStyle(white).fillTriangle(x-dir*6,y-6,x-dir*6,y+2,x+dir*8,y-2);
}

export function jumpReady(s,eta){
  // Jump physics run at real speed even when Death's Delay slows the ice.
  const p=s.player,rate=p.slowMs>0?s.powerManager.slowEffect().multiplier:1;
  return eta<=540-(1-rate)*Math.min(540,p.slowMs||0);
}

export function drawIce(g,f,b){
  const s=f.scene,p=s.player,v=b||p,n=v.icePass;
  if(b?.phase==='ricochet'){
    const t=clamp(b.ms/f.duration(b)),x=f.world(b,mix(b.iceStart,b.landing,t));
    const y=s.terrain.anchorAt(x)-mix(13,65,t)-84*Math.sin(Math.PI*t);
    puck(g,x,y,gold,Math.sign(b.landing-b.iceStart)||1);
    return n===2?'DOUBLE RETURN':'RETURN';
  }
  if(!b&&p.ashPhase==='thaw')return n?'FROST BOLT  ·  +'+n+' GOLD':'ICE MELTED';
  const {x,y,eta,dir}=track(f,b);
  const ready=jumpReady(s,eta), color=n?gold:ice;
  const floor=s.terrain.anchorAt(p.x);
  g.lineStyle(4,ink).strokeEllipse(p.x,floor-3,50,10);
  g.lineStyle(2,ready?white:color).strokeEllipse(p.x,floor-3,50,10);
  if(ready&&p.grounded){
    for(const dy of [0,9]){
      const h=floor-105+dy;
      for(const [w,c] of [[6,ink],[3,color]])
        g.lineStyle(w,c).beginPath().moveTo(p.x-10,h).lineTo(p.x,h-8).lineTo(p.x+10,h).strokePath();
    }
  }
  if(!s.reducedMotion&&!s.steadyCues){
    for(let i=1;i<=3;i++)g.lineStyle(2,color,.8-i*.15)
      .lineBetween(x-dir*15,y+i*3,x-dir*(26+i*6),y+i*3);
  }
  puck(g,x,y,color,dir);
  if(ready)return p.grounded?(n?'JUMP AGAIN':'JUMP THE ICE'):'HOLD JUMP';
  return n?(b?'1 HIT  ·  WATCH THE RETURN':'+1 GOLD  ·  RETURN'):'FROST BOLT';
}
