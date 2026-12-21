// The thorn keeps rolling. Trade the rest of Slow Time for a single
// crossing and a short opening at the shoulder. No invulnerability frames.
const mint=0x86ffe6,gold=0xffc341,cream=0xfff2bf,ink=0x142133;
const clamp=t=>Math.max(0,Math.min(1,t));
const play=name=>window.GRIM_ACTION_AUDIO?.play('step-'+name);
const landing=f=>31*f.scale()+74;

export function stepWindow(f,b){
  const s=f.scene,p=s.player;
  if(!f.campaign.timeStep||b.phase!=='burr'||b.hit||b.armed>=0||s.graveRush||
    !p.grounded||p.holdSlide||s.lowProfile||p.hp<=0||p.attackCooldownMs>0||p.invulMs>0)return;
  const q=f.rollingThorn(b),start=f.world(b,b.anchor),dir=b.dir;
  const to=start+dir*landing(f);
  // Gold needs room for both bodies. Derive lead time from the current
  // roll so the timing is the same on a tablet and a folded phone.
  const box=window.GRIM_CORE.collisionBox(0,0,false);
  const reach=q.radius+(dir>0?-box.x:box.x+box.width);
  const gap=(p.x-q.x)*dir-reach;
  if(gap<=0||(p.x-to)*dir<reach+q.radius+36)return;
  const speed=(f.rollingThorn({...b,ms:b.ms+1}).x-q.x)*dir;
  const lead=gap/speed;
  if(lead>690)return;
  const clear=(q.x-to)*dir>=q.radius+32;
  return {q,to,lead,ready:clear&&lead<=290&&p.focusMs>0};
}

export function timeStep(f,b){
  const a=stepWindow(f,b);
  if(!a?.ready)return false;
  const s=f.scene,p=s.player;
  b.step={from:(p.x-f.world(b,0))/f.span(),roll:b.ms/f.burrDuration()};
  b.phase='timeStep';b.ms=0;b.facing=-b.dir;
  delete b.loft;
  p.focusMs=0;p.x=a.to;p.y=s.terrain.anchorAt(p.x);
  p.timeSteps=(p.timeSteps||0)+1;
  f.trail.observe('Time Step','Guardian');
  play('through');
  return true;
}

// Keep the original path and rate. A narrower viewport must never put
// a thorn that cleared the destination back inside the Reaper's boots.
export function passingThorn(f,b){
  const ms=b.step.roll*f.burrDuration()+b.ms;
  if(ms>=f.burrDuration())return;
  const q=f.rollingThorn({...b,phase:'burr',ms});
  const origin=f.world(b,b.anchor);
  q.x=origin+b.dir*Math.max((q.x-origin)*b.dir,landing(f)+q.radius+32);
  return q;
}

export function stepCut(f,b,hits){
  const s=f.scene,p=s.player,a=b.step;
  if(a.damage||s.graveRush||b.facing!==-b.dir)return;
  const pt=f.heart(b);
  if(!hits(f.cutBox(pt,b.facing)))return;
  const damage=Math.min(2,b.hp);
  b.lastSwing=s.swingSequence;b.hp-=damage;b.flash=190;
  b.step={...a,damage};
  p.stepDamage=(p.stepDamage||0)+damage;
  f.trail.bite.hit(pt,damage);
  f.trail.observe('Time Step · '+damage+' damage','Guardian');
  s.puff(pt.x,pt.y,gold,12);play('strike');
  if(!b.hp){
    b.phase='fall';b.ms=0;
    window.GRIM_ACTION_AUDIO?.play('guardian-hart-release',2*b.anchor-1);
  }
}

function dial(g,x,y,r,color,remaining){
  g.lineStyle(5,ink,.9).strokeCircle(x,y,r);
  g.lineStyle(3,color,1).beginPath().arc(x,y,r,-Math.PI/2,Math.PI*(2*remaining-.5)).strokePath();
  for(let i=0;i<12;i++){
    const u=Math.cos(i*Math.PI/6),v=Math.sin(i*Math.PI/6);
    g.lineStyle(2,cream,1).lineBetween(x+u*(r-2),y+v*(r-2),x+u*(r+(i%3?2:5)),y+v*(r+(i%3?2:5)));
  }
}

export function drawStep(f,b,g){
  const s=f.scene,p=s.player,d=b.dir,a=b.step;
  if(b.phase==='hoof'){
    if(!b.second&&b.armed<0&&f.trail.available()&&f.duration(b)-b.ms>360){
      const side=d===1?'right':'left';
      if((p.x-f.world(b,b.anchor))*d<landing(f)+134)return {text:'Move '+side+' for Time Step',control:side};
      return {text:'Slow Time as it rolls'};
    }
    return;
  }
  if(!a){
    const cue=stepWindow(f,b);
    if(!cue||!(p.focusMs>0||f.trail.available()))return;
    const {q,ready,lead}=cue;
    if(!(p.focusMs>0)){
      // Leave the urgent jump cue alone if the player has not slowed time.
      if(lead>355&&lead<=565)return {text:'Slow Time to step through',control:'time'};
      return;
    }
    const c=ready?gold:mint;
    dial(g,q.x,q.y,q.radius+6,c,ready?1:clamp(1-(lead-290)/400));
    for(const i of [0,11]){
      const x=q.x+d*(i-6);
      for(const [w,color] of [[7,ink],[3,c]])
        g.lineStyle(w,color,1).beginPath().moveTo(x+d*5,q.y-9).lineTo(x-d*5,q.y).lineTo(x+d*5,q.y+9).strokePath();
    }
    return ready?{text:'Tap Time Step',control:'time'}:{text:'Step on gold'};
  }
  const q=f.heart(b);
  if(b.phase==='timeStep'){
    const r=passingThorn(f,b);
    if(r)f.grove.burr(r,d*(b.step.roll+b.ms/f.burrDuration())*545);
    const t=clamp(b.ms/385);
    if(t<1){
      // Paired clock faces mark departure and arrival. Trails shrink
      // towards the exit while the thorn passes between the two gates.
      const to=f.world(b,b.anchor)+d*landing(f),from=f.world(b,a.from);
      const y=s.terrain.anchorAt(to)-44;
      for(const x of [from,to]){
        g.lineStyle(5,ink,.8*(1-t)).strokeEllipse(x,y,33,99);
        g.lineStyle(3,mint,1-t).strokeEllipse(x,y,33,99);
        for(let i=0;i<12;i++){
          const u=Math.cos(i*Math.PI/6),v=Math.sin(i*Math.PI/6);
          g.lineStyle(2,gold,1-t).lineBetween(x+14*u,y+46*v,x+19*u,y+55*v);
        }
      }
      if(!s.reducedMotion)for(let i=-3;i<=3;i++){
        const x=to+(from-to)*(1-t*t)*(1-.09*Math.abs(i)),h=y+i*11;
        g.fillStyle(i%2?mint:cream,.89*(1-t)).fillTriangle(to,h-2,to,h+2,x,h+i*3);
      }
    }
  }
  if(a.damage)return {text:'Time Step · −'+a.damage};
  const left=f.duration(b)-b.ms;
  dial(g,q.x,q.y,23,gold,left/f.duration(b));
  if(left<220)return {text:'Heartwood closing'};
  if(p.attackMs>0)return {text:'Time Step'};
  if(!s.lowProfile&&p.grounded&&!s.graveRush&&b.facing===-d&&f.canReachWithScythe(b,q,-d))
    return {text:'Cut the heart · ×2',control:'cut'};
  return {text:'Time Step · Reach the heart'};
}
