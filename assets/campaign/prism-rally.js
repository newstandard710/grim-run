// A clean reflection knocks a shard loose. It skips once off the road,
// then the Sentinel lobs it above the Reaper. Keep only scalar coordinates
// relative to the runner so Rewind and a change of orientation agree.
const mint=0x81ffed,gold=0xffc557,ink=0x1b142e,pearl=0xfffae1;
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=t=>Math.min(1,Math.max(0,t));
export const flightMs=320;
export const incomingMs=b=>b.lob?1060:1190;

export function serve(s,b,lob){
  b.phase='rally';b.descended=false;
  b.lob=lob;
  b.rallySwing=s.swingSequence;
  window.GRIM_ACTION_AUDIO?.play(lob?'rally-lob':'rally-skip');
}

// On all screens the shard crosses the same final stretch of blade space.
// The bounce and the high arc are in world units, independent of screen width.
function incoming(s,b,shell,t){
  const x=s.player.x,floor=s.terrain.anchorAt(x);
  const u=clamp(t/.62),v=(t-.62)/.38;
  const dx=t<.62?mix(shell.x-x,108,u):108-(b.lob?40:79)*v;
  const start=floor-shell.y;
  let h;
  if(b.lob)h=mix(start,155,t)+202*t*(1-t);
  else if(t<.42)h=mix(start,14,(t/.42)**2);
  else{
    const bounce=(t-.42)/.58;
    h=14+203*bounce*(1-bounce);
  }
  return {x:x+dx,y:floor-h};
}

function outgoing(s,b,shell,t){
  const p=s.player;
  return {x:mix(p.x+b.returnX,shell.x,t),
    y:mix(s.terrain.anchorAt(p.x)-b.returnHeight,shell.y,t)-76*t*(1-t)};
}

export function rallyCue(s,b){
  if(b.phase!=='rally'||s.graveRush)return;
  const t=b.ms/incomingMs(b),p=s.player;
  if(p.attackMs>0||p.attackCooldownMs>0)return;
  if(b.lob&&p.grounded){
    if(t>=.41&&t<=.62)return {control:'jump',text:'Jump for the lob'};
  }else if(t>=.54&&t<=.81&&(b.lob||p.grounded&&!s.lowProfile)){
    return {control:'attack',text:b.lob?'Cut in the air':'Cut the shard'};
  }
}

export function bat(s,b,shell,hits){
  const t=b.ms/incomingMs(b),p=s.player;
  if(t<.55||s.swingSequence<=b.rallySwing||s.graveRush)return;
  const floor=s.terrain.anchorAt(p.x);
  if(b.lob?p.grounded||floor-s.feetY<32:!p.grounded||s.lowProfile)return;
  const {x,y}=incoming(s,b,shell,t);
  if(!hits({x:x-19,y:y-19,width:38,height:38}))return;
  b.returnX=x-p.x;b.returnHeight=floor-y;
  b.ms=0;b.phase='smash';
  s.puff(x,y,b.lob?gold:mint,9);
  window.GRIM_ACTION_AUDIO?.play('rally-bat');
}

// Called once at the far end of the return, never on the player's swing.
export function resolveRally(s,b,shell){
  const lob=b.lob,hit=b.phase==='smash';
  delete b.rallySwing;delete b.lob;delete b.returnX;delete b.returnHeight;
  if(!hit){
    b.phase='recover';
    s.trailCounter('rally-drop','Rally over');
    return;
  }
  const p=s.player;
  b.hp--;
  if(lob||!b.hp)b.rallyImpact=true;
  p.rallyDamage=(p.rallyDamage||0)+1;
  s.puff(shell.x,shell.y,lob?gold:mint,16);
  s.trailCounter(lob?'rally-finish':'rally-hit','Prism Rally · −1 HP');
  if(!b.hp){
    b.phase='fall';
    window.GRIM_ACTION_AUDIO?.play('guardian-prism-break');
  }else if(!lob)serve(s,b,true);
  else b.phase='struck';
}

export function drawRally(g,s,b,shell,t){
  const smashing=b.phase==='smash',color=b.lob?gold:mint;
  const at=u=>smashing?outgoing(s,b,shell,u):incoming(s,b,shell,u);
  const q=at(t),cue=rallyCue(s,b);
  if(!smashing){
    const mark=at(.795),ready=cue?.control==='attack';
    // A broken ring shows the meeting point. The arrow sits on the side
    // away from the approaching projectile and distinguishes the lob.
    const r=ready?22:25;
    for(const [w,c] of [[6,ink],[2.5,ready?pearl:color]]){
      g.lineStyle(w,c,.96);
      for(const a of [.4,Math.PI+.4])
        g.beginPath().arc(mark.x,mark.y,r,a,a+Math.PI-.8).strokePath();
      if(b.lob&&cue?.control==='jump')g.beginPath().moveTo(mark.x-33,mark.y+6).lineTo(mark.x-26,mark.y-3)
        .lineTo(mark.x-19,mark.y+6).strokePath();
    }
    if(!b.lob&&t>.42&&t<.6&&!s.reducedMotion){
      const bounce=at(.42),a=(t-.42)/.18;
      g.lineStyle(2,mint,1-a).strokeEllipse(bounce.x,bounce.y+12,14+42*a,8);
    }
  }
  if(!s.reducedMotion){
    for(let i=1;i<=7;i++){
      const a=at(Math.max(0,t-i*.026)),z=at(Math.max(0,t-(i-1)*.026));
      g.lineStyle(14-i,color,(8-i)*.105).lineBetween(a.x,a.y,z.x,z.y);
    }
  }
  g.save().translateCanvas(q.x,q.y).rotateCanvas(s.reducedMotion?0:(smashing?1:-1)*t*6);
  g.fillStyle(ink).fillCircle(0,0,16);
  for(let i=0;i<4;i++){
    g.rotateCanvas(Math.PI/2);
    g.fillStyle(i%2?color:pearl).fillTriangle(-10,-10,10,-10,0,0);
    g.fillStyle(color).fillTriangle(-8,-10,8,-10,0,-14);
  }
  g.fillStyle(ink).fillCircle(0,0,5);
  g.fillStyle(pearl).fillCircle(0,0,3);
  g.restore();
  // On short screens the button highlight and the main HUD carry the
  // instruction, keeping the shard and the health diamonds unobstructed.
  if(s.height<=450&&cue)return '';
  if(smashing)return 'PRISM RALLY';
  if(cue)return cue.control==='jump'?'JUMP THEN CUT':'CUT';
  if(t>.8)return '';
  return b.lob?'HIGH RETURN':'WATCH THE BOUNCE';
}
