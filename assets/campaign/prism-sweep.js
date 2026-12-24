// A sliding shot fixes the far end of a ray. The near end moves with the
// Reaper. Use the very same segment for contact and paint, even on rotation.
const ink=0x201634, mint=0x80ffeb, gold=0xffc24c, ivory=0xfff6d7, violet=0xc3a1ff;
const mix=(a,b,t)=>a+(b-a)*t;
const meltMs=75;
export const sweepSpan=c=>c.hard?950:1050;
const high=(b,i)=>i%2===Number(Boolean(b?.cycle%2));

export function startSweep(fight,h){
  const s=fight.scene,b=fight.campaign.guardian;
  h.sweepCount=b?3:Math.min(3,h.nextPrism);
  h.sweepHits=0;
  h.sweepHeat=0;
  if(b){b.phase='sweep';b.ms=0;}
  else{h.prismPhase='sweep';h.prismMs=0;}
  window.GRIM_ACTION_AUDIO?.play('glass-link');
  s.puff(s.player.x+27,s.feetY-23,mint,5);
}

function geometry(fight,target,ms){
  const c=fight.campaign,s=fight.scene,b=c.guardian,p=s.player;
  const span=sweepSpan(c),i=Math.floor(ms/span),t=(ms-i*span)/span;
  const floor=s.terrain.anchorAt(p.x),up=high(b,i);
  const origin={x:p.x+27,y:s.feetY-(s.lowProfile?23:60)};
  // Each jewel drifts in from the lantern. Neither a standing ray nor an
  // idle crouch can reach the high track. A short hop passes underneath.
  // Slide can trigger Death’s Delay. Start low jewels closer so a slide
  // still crosses them while the world advances at the slowest rate.
  const u=up?.69-.48*t:.54-.33*t;
  const x=mix(origin.x,target.x,u),y=floor-(up?132:48);
  const contact=!s.graveRush&&Math.abs(mix(origin.y,target.y,u)-y)<=13;
  return {i,t,up,origin,x,y,contact};
}

export function sweepCue(fight){
  const c=fight.campaign,s=fight.scene,b=c.guardian,h=b||s.player;
  const ms=b?b.ms:h.prismMs;
  const i=Math.floor(ms/sweepSpan(c));
  if(h.sweepHits&(1<<i))return {text:i+1===h.sweepCount?'':
    high(b,i+1)?'Next · high crystal':'Next · low crystal'};
  return high(b,i)?{text:'Hold Jump · high crystal',control:'jump'}:
    {text:'Slide · low crystal',control:'slide'};
}

// Only scalar fields go in the snapshots. A bit per jewel records even a
// nonconsecutive hit, so resuming in the burst can never pay it twice.
export function sweepStep(fight,target,ms,dt){
  const c=fight.campaign,s=fight.scene,b=c.guardian,p=s.player,h=b||p;
  const {i,x,y,contact}=geometry(fight,target,ms),bit=1<<i;
  if(h.sweepHits&bit)return;
  if(h.sweepIndex!==i){
    h.sweepHeat=0;
    h.sweepIndex=i;
  }
  h.sweepHeat=contact?h.sweepHeat+dt:0;
  if(h.sweepHeat<meltMs)return;
  h.sweepHits|=bit;h.sweepHeat=0;h.sweepAt=ms;
  s.puff(x,y,gold,9);
  if(b){
    b.hp--;p.sweepDamage=(p.sweepDamage||0)+1;
    s.trailCounter('prism-break','Prism Sweep · −1 HP');
    window.GRIM_ACTION_AUDIO?.play(b.hp?'guardian-prism-crack':'guardian-prism-break');
    if(!b.hp){b.phase='fall';b.ms=0;}
  }else{
    s.coinCount++;s.goldCollected++;p.sweepGold=(p.sweepGold||0)+1;
    s.trailCounter('prism-break','Prism Sweep · +1 Gold');
  }
}

export function finishSweep(h){
  const hit=!!h.sweepHits;
  delete h.sweepHits;delete h.sweepCount;delete h.sweepIndex;delete h.sweepHeat;delete h.sweepAt;
  return hit;
}

function jewel(g,x,y,r,color){
  const w=r*.76;
  g.fillStyle(ink).fillTriangle(x-w-3,y,x,y-r-4,x+w+3,y).fillTriangle(x-w-3,y,x,y+r+4,x+w+3,y);
  g.fillStyle(color).fillTriangle(x-w,y,x,y-r,x+w,y).fillTriangle(x-w,y,x,y+r,x+w,y);
  g.fillStyle(ivory).fillTriangle(x-w,y,x,y-r,x+1,y-2);
  g.fillStyle(ink,.55).fillTriangle(x,y,x+w,y,x,y+r);
}

export function drawSweep(g,fight,target){
  const c=fight.campaign,s=fight.scene,b=c.guardian,h=b||s.player,ms=b?b.ms:h.prismMs;
  const {i,t,up,origin,x,y,contact}=geometry(fight,target,ms);
  const cut=h.sweepHits&(1<<i),lit=contact&&!cut,color=lit?gold:mint;
  for(const [width,tint] of [[8,ink],[5,color],[1.8,s.reducedFlashes?ink:ivory]])
    g.lineStyle(width,tint,.97).lineBetween(origin.x,origin.y,target.x,target.y);
  for(const end of [origin,target])jewel(g,end.x,end.y,7,color);
  // A shrinking ring is the remaining crossing time. Fill the inner arc
  // only while the actual ray passes through the crystal.
  if(!cut){
    const a=-Math.PI/2,dir=up?-1:1;
    g.lineStyle(5,ink,.96).strokeCircle(x,y,18);
    g.lineStyle(2.6,lit?gold:violet).beginPath().arc(x,y,18,a,a+Math.PI*2*(1-t)).strokePath();
    jewel(g,x,y,13,lit?gold:violet);
    if(lit)g.lineStyle(3,ivory).beginPath().arc(x,y,14,a,a+Math.PI*2*h.sweepHeat/meltMs).strokePath();
    else for(const [w,c] of [[6,ink],[3,ivory]])g.lineStyle(w,c).beginPath()
      .moveTo(x-6,y+dir*22).lineTo(x,y+dir*28).lineTo(x+6,y+dir*22).strokePath();
  }
  if(h.sweepAt!=null&&ms-h.sweepAt<300){
    const u=(ms-h.sweepAt)/300,at=geometry(fight,target,h.sweepAt);
    const r=s.reducedMotion?21:12+26*(1-(1-u)**3);
    g.lineStyle(3,gold,1-u).strokeCircle(at.x,at.y,r);
    if(!s.reducedMotion)for(let k=0;k<7;k++){
      const a=k*Math.PI*2/7;
      jewel(g,at.x+r*Math.cos(a),at.y+r*Math.sin(a)+u*u*11,4*(1-u),k%2?mint:gold);
    }
  }
  // Show the whole pattern, including any missed jewels, at the pinned end.
  for(let k=0;k<h.sweepCount;k++){
    const dx=(k-(h.sweepCount-1)/2)*15;
    jewel(g,target.x+dx,target.y-(high(b,k)?55:42),k===i?7:5,
      (h.sweepHits&(1<<k))?gold:k<i?0x544564:k===i?mint:violet);
  }
  // The HUD already names the move. Avoid a second label under Pause.
  if(s.height<=430&&s.width>s.height)return '';
  return cut?(b?'−1 HP':'+1 GOLD'):up?'HOLD JUMP':'SLIDE';
}
