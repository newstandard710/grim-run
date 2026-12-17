// The same shot and recoil drive the Cinder Road and the furnace. Only the
// player and guardian own timers, so a restored frame never replays a hit.
const ink=0x221721,ice=0x78fff0,pale=0xfff2cd,fire=0xff853b,gold=0xffc64f;
const clamp=t=>Math.max(0,Math.min(1,t));
export const liftMs=700;

// The hot end of a Hard pair can be safe even if its lead ember isn't.
// Reserve travel, the full shot window, flight, landing and the next input.
export function roadValue(s,index){
  const r=s.forestRoute,x=r.embers[index],unit=window.GRIM_CONFIG.pxPerMeter;
  const m=(x-s.startX)/unit;
  const shop=(Math.floor(m/r.vendorInterval)+1)*r.vendorInterval-25;
  const stop=Math.min(r.end,shop,...[...r.encounters.keys(),...r.gaps.map(g=>g.x),r.embers[index+1]]
    .filter(v=>v>x).map(v=>(v-s.startX)/unit));
  if((stop-m)*unit<3.05*window.GRIM_CORE.runSpeed(stop))return 0;
  // The first plume teaches the lift. A split crest sweeps into reach later.
  const crossing=index===r.embers.length-1||index%2===1||(index===2&&s.campaign.hard);
  return crossing?2:1;
}

export function draftTarget(fight,lock){
  const c=fight.campaign,b=c.guardian,s=fight.scene,p=s.player;
  if(!c.backdraft||s.graveRush||p.grounded)return null;
  if(b?(!b.hearthHunt||b.phase!=='blast'||b.blastHit):(!p.ashVent||p.ashPhase!=='erupt'))return null;
  const x=b?fight.hearth(b,b.destination):p.x, floor=s.terrain.anchorAt(x);
  const id=b?'furnace-'+b.cycle:'draft-'+p.nextEmber;
  // A bolt already in flight can finish after the aiming window closes.
  if(lock!==id&&((b?b.ms:p.ashMs)>340||Math.abs(p.x-x)>100||s.feetY>floor-31))return null;
  return {x,y:floor-28,kind:'ember',id};
}

export function launch(s,aim){
  const p=s.player,gravity=window.GRIM_CONFIG.gravity;
  // Launch to a consistent ceiling from either side of the jump apex.
  // Preserve wing uses and never turn an existing higher jump downward.
  const rise=Math.max(0,158-(s.terrain.anchorAt(p.x)-s.feetY));
  p.velocityY=Math.min(p.velocityY,-Math.sqrt(2*gravity*rise));
  p.jumpAgeMs=Math.max(p.jumpAgeMs,window.GRIM_CONFIG.jumpCutWindowMs+1);
  p.hovering=false;
  s.puff(aim.x,aim.y,ice,12);
  window.GRIM_ACTION_AUDIO?.play('draft-lift');
}

// A two-pronged crown starts beyond the ordinary sweep. Both the blade
// test and the painted crest follow this trajectory in simulation time.
export function crest(fight,b){
  const s=fight.scene,p=s.player;
  const ms=b?b.crestBreakMs??b.ms:p.ashPhase==='split'?p.crestBreakMs:p.ashMs;
  const root=b?fight.hearth(b,b.destination):p.x;
  const offset=b?b.crestOffset:78+(p.ashVent===2?112*(1-clamp(ms/295)):0);
  const rise=1-Math.pow(1-clamp(ms/185),2);
  return {x:root+offset,y:s.terrain.anchorAt(root)-52-151*rise,root,ms};
}

export function cutCrest(fight,b,hits){
  const s=fight.scene,p=s.player;
  if(p.grounded||s.graveRush||s.lowProfile)return false;
  const {x,y,ms}=crest(fight,b);
  const mirrored=b?.facing===-1?2*p.x-x:x;
  if(ms<95||!hits({x:mirrored-22,y:y-20,width:44,height:40}))return false;
  (b||p).crestBreakMs=ms;
  s.puff(x,y,gold,15);
  return true;
}

export function vent(g,x,y,ready){
  g.lineStyle(5,ink).strokeEllipse(x,y,46,12);
  g.lineStyle(2,ice).strokeEllipse(x,y,46,12);
  for(const sign of [-1,1]){
    const at=x+sign*19;
    g.lineStyle(3,ice).beginPath().moveTo(at,y-6).lineTo(at+sign*5,y-18).lineTo(at,y-15).strokePath();
  }
  if(ready){
    g.lineStyle(5,ink).lineBetween(x,y-53,x,y-32);
    g.lineStyle(2,ice).lineBetween(x,y-53,x,y-32);
    g.fillStyle(ink).fillTriangle(x-11,y-42,x+11,y-42,x,y-26);
    g.fillStyle(pale).fillTriangle(x-8,y-40,x+8,y-40,x,y-29);
  }
}

export function drawCrest(g,fight,b,split=false){
  const s=fight.scene,p=s.player,{x,y,root}=crest(fight,b),ms=b?b.ms:p.ashMs;
  const floor=s.terrain.anchorAt(root),t=clamp(ms/liftMs);
  const pair=!b&&p.ashVent===2;
  if(!split){
    // Taper the two streams as they wind around the rising column.
    const phase=s.steadyCues||s.reducedMotion?0:ms*.009;
    for(const sign of [-1,1]){
      let last;
      for(let i=0;i<=14;i++){
        const u=i/14, wave=Math.sin(u*Math.PI);
        const cx=root+(x-root)*u*u*(3-2*u)+sign*(14-6*u)*Math.cos(u*6+phase);
        const cy=floor-4+(y-floor+4)*u;
        const w=(8-5*u)*(1+.24*Math.sin(phase*2+sign+10*u));
        if(last){
          for(const [k,color,opacity] of [[1.6,fire,.31],[.83,ice,.84],[.28,pale,1]]){
            g.fillStyle(color,opacity*(1-t)).fillTriangle(last.x-k*last.w,last.y,last.x+k*last.w,last.y,cx+k*w,cy)
              .fillTriangle(last.x-k*last.w,last.y,cx+k*w,cy,cx-k*w,cy);
          }
          if(!s.reducedMotion&&i%3===1){
            const px=cx+sign*(13+7*Math.sin(phase+i));
            g.lineStyle(1.6,gold,wave*(1-t)).lineBetween(px,cy,px-sign*3,cy+6);
          }
        }
        last={x:cx,y:cy,w};
      }
    }
    g.lineStyle(5,ink).strokeCircle(x,y,22);
    g.lineStyle(2.5,ice).beginPath().arc(x,y,22,-Math.PI/2,Math.PI*(1.5-2*t)).strokePath();
    g.fillStyle(ink).fillCircle(x,y,19);
  }
  for(const sign of [-1,1]){
    const dx=split?sign*(6+clamp(ms/280)*(s.reducedMotion?6:33)):0;
    const dy=split&&!s.reducedMotion?ms*ms*.00045:0;
    const a=split?1-clamp(ms/320):1,cx=x+dx,cy=y+dy;
    g.fillStyle(gold,a).fillTriangle(cx,cy+10,cx+sign*13,cy+8,cx+sign*16,cy-8)
      .fillTriangle(cx,cy+10,cx+sign*10,cy+8,cx+sign*(pair?7:0),cy-15);
    g.lineStyle(2,pale,a).lineBetween(cx,cy+10,cx+sign*12,cy+8);
  }
}
