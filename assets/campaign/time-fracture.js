import {drawShotBrackets} from './road-cues.js?v=d4452cbbda33';

// One window per gate or brace. Only the incoming attack stops. Movement,
// jump physics, the blade's actual sweep and the bow reload all keep running.
const middle=1,low=2,high=4,all=middle|low|high;
const patterns=[middle,middle|low,0,low|high,0,0,all];
const marks=[
  {bit:middle,dx:69,height:89,action:'STAND'},
  {bit:low,dx:51,height:31,action:'SLIDE'},
  {bit:high,dx:81,height:187,action:'JUMP'}
];
const ink=0x171426,mint=0x92ffed,gold=0xffcd66,white=0xfff1ce,glass=0x9a91ff;
const play=name=>window.GRIM_ACTION_AUDIO?.play('fracture-'+name);
const burstMs=380;
const lane=p=>p.grounded?(p.sliding?low:middle):p.airTuck?0:high;
const pattern=g=>g.arena?(g.court===3?all:middle|(g.high?low:high)):patterns[g.index];
const windowMs=(fight,g)=>(g.required===middle?1950:g.required===all?3300:2700)*(fight.campaign.hard?.87:1);

export function clockTarget(fight,g,inFlight){
  if(!fight.campaign.timeFracture||!g||g.triedClock||!pattern(g))return;
  const boss=g.arena;
  if(boss){
    if(g.phase!=='brace'||g.rung||g.returning)return;
  }else if(g.phase!=='arrival'&&!(inFlight&&g.phase==='warning'&&g.ms<240&&!g.sweepIndex&&g.cycle===1))return;
  const id=boss?'clock-'+g.court+'-'+g.exchange:'clock-gate-'+g.index;
  const x=boss?fight.world(g,g.keeper):g.anchor;
  const y=fight.scene.terrain.anchorAt(x)-(boss?136:83);
  if(boss&&!inFlight){
    const s=fight.scene;
    // Allow a winding shot from a jump, including one update at 30 Hz.
    if(fight.duration(g)-g.ms<1000*Math.hypot(Math.abs(x-s.player.x)+50,170)/window.GRIM_CONFIG.boltSpeed+65)return;
  }
  return {id,x,y,kind:'seal'};
}

// Road gates live in shallow player snapshots. Never mutate a previous frame.
function writable(fight,g){
  return g.arena?g:(fight.scene.player.gate={...g});
}

export function stopClock(fight,g,aim){
  if(!aim?.id||clockTarget(fight,g,aim.id)?.id!==aim.id)return false;
  const s=fight.scene;
  Object.assign(writable(fight,g),{triedClock:true,phase:'fracture',ms:0,required:pattern(g),
    cuts:0,lastSlash:s.swingSequence});
  s.puff(aim.x,aim.y,glass,10);
  play('stop');
  return true;
}

export function markCut(fight,g,hits){
  const s=fight.scene,p=s.player,bit=lane(p);
  if(s.graveRush||s.swingSequence===g.lastSlash)return;
  if(!(bit&g.required)||(bit&g.cuts)){
    writable(fight,g).lastSlash=s.swingSequence;
    return;
  }
  const m=marks.find(m=>m.bit===bit),y=s.terrain.anchorAt(p.x)-m.height;
  // Contact tests face right even when the arena art faces left.
  if(!hits({x:p.x+m.dx-16,y:y-23,width:32,height:46}))return;
  g=writable(fight,g);
  g.cuts|=bit;
  g.lastSlash=s.swingSequence;
  s.puff(p.x+(g.facing||1)*m.dx,y,gold,6);
  if(g.cuts===g.required){
    g.phase='shatter';g.ms=0;
    play('release');
  }else play('store');
}

export function advanceClock(fight,g){
  const s=fight.scene,p=s.player;
  if(g.phase==='fracture'){
    if(g.ms<windowMs(fight,g))return;
    // Give the entire original warning back. A late swing cannot accidentally
    // catch the returning chain or bind the shield on the way out.
    g.cuts=0;g.lastSlash=s.swingSequence;g.ms=0;
    play('miss');
    if(g.arena)g.phase='brace';
    else{
      g.phase='warning';g.links=0;g.cycle=1;p.roadDodgeCalled=false;
      window.GRIM_ACTION_AUDIO?.play(g.high?'gate-high':'gate-low');
    }
    return;
  }
  if(g.ms<burstMs)return;
  if(g.arena){
    p.fractureHits=(p.fractureHits||0)+1;
    const x=fight.world(g,g.keeper);
    play('break');
    fight.hitKeeper(g,x,s.terrain.anchorAt(x)-100);
  }else{
    const reward=g.required===all?2:1;
    g.phase='passage';g.ms=0;g.standX=g.anchor+27;
    p.fractureGold=(p.fractureGold||0)+reward;
    s.coinCount+=reward;s.goldCollected+=reward;
    s.puff(g.anchor,s.terrain.anchorAt(g.anchor)-83,gold,14);
    s.trailCounter('fracture-break','Time Fracture · +'+reward+' Gold');
  }
}

function hourglass(fx,x,y){
  fx.fillStyle(ink).fillCircle(x,y,19);
  fx.lineStyle(2,glass).strokeCircle(x,y,17);
  fx.lineStyle(2,white).lineBetween(x-8,y-10,x+8,y-10).lineBetween(x-8,y+10,x+8,y+10);
  fx.lineStyle(2,mint).lineBetween(x-6,y-9,x+6,y+9).lineBetween(x+6,y-9,x-6,y+9);
  fx.fillStyle(gold).fillTriangle(x-5,y-8,x+5,y-8,x,y).fillTriangle(x-4,y+8,x+4,y+8,x,y+5);
}

// The little sundial drains in world time. Uncut marks show the stance,
// stored marks carry a gold slash, then all slashes strike the seal together.
export function drawClock(fight,g,fx){
  const s=fight.scene,p=s.player,aim=clockTarget(fight,g);
  if(aim){
    hourglass(fx,aim.x,aim.y);
    if(s.gunCooldownMs<=0&&s.gunUnlocked){
      drawShotBrackets(fx,aim.x,aim.y,22);
      if(!g.arena)return 'SHOOT THE HOURGLASS';
    }
    return;
  }
  if(g.phase!=='fracture'&&g.phase!=='shatter')return;
  const floor=s.terrain.anchorAt(p.x),dir=g.facing||1;
  // Put the timer between the upper and middle marks even at phone width.
  const x=g.arena?fight.world(g,g.keeper):g.anchor;
  const burst=g.phase==='shatter',t=burst?Math.min(1,g.ms/burstMs):0;
  const y=floor-138+(g.arena?38:55)*t*t;
  const left=1-g.ms/windowMs(fight,g);
  if(!burst){
    hourglass(fx,x,y);
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12,dx=Math.sin(a),dy=-Math.cos(a);
      fx.lineStyle(3,ink).lineBetween(x+dx*18,y+dy*18,x+dx*27,y+dy*27);
      if(i<left*24)fx.lineStyle(2.5,left<.25?gold:mint).lineBetween(x+dx*19,y+dy*19,x+dx*26,y+dy*26);
    }
  }
  const open=[];
  for(const m of marks){
    if(!(g.required&m.bit))continue;
    const stored=g.cuts&m.bit,ready=lane(p)===m.bit&&p.attackCooldownMs<=0;
    const a=p.x+dir*m.dx,b=floor-m.height;
    const u=s.reducedMotion?0:t*t;
    const cx=a+(x-a)*u,cy=b+(y-b)*u;
    if(!burst)fx.lineStyle(1.7,glass,.82).lineBetween(cx,cy,x,y);
    else if(!s.reducedMotion)fx.lineStyle(3,gold,.7).lineBetween(a,b,cx,cy);
    fx.fillStyle(ink,.95).fillCircle(cx,cy,17);
    fx.lineStyle(2.5,stored?gold:ready?white:mint).strokeCircle(cx,cy,15);
    if(stored){
      const r=burst&&!s.reducedMotion?19+13*t:18;
      fx.lineStyle(5,gold).lineBetween(cx-r,cy+r*.6,cx+r,cy-r*.6);
      fx.lineStyle(2,white).lineBetween(cx-r,cy+r*.6,cx+r,cy-r*.6);
    }else{
      open.push(m);
      if(ready)fx.lineStyle(2,mint).strokeCircle(cx,cy,20);
      const d=m.bit===middle?0:m.bit===low?1:-1;
      fx.lineStyle(3,white).lineBetween(cx-7,cy-4*d,cx,cy+4*d).lineBetween(cx,cy+4*d,cx+7,cy-4*d);
    }
  }
  if(burst)return 'TIME FRACTURE';
  if(open.length===1&&open[0].bit===middle)return 'CUT WHILE STANDING';
  if(open.length===1)return open[0].action+' + CUT';
  return 'CUT EACH MARK · ANY ORDER';
}
