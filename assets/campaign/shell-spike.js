// A beetle paces the runner, then dives into the soil. A standing hit
// lifts both into the air. The second swing pins the pack beneath it.
const packs=[{m:30,n:1},{m:1255,n:2},{m:1717,n:3}];
const ink=0x14172b, jade=0x1b8d7a, mint=0x82ffcf, gold=0xffbf3e, cream=0xfff4cf, red=0xf36747;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const limit=1.16, radius=51, drop=.17, reach=88;
const box=(x,y)=>({x:x-23,y:y-22,width:46,height:44});

// The small grubs scuttle in from opposite sides. Test their centers
// against the same patch of ground shown under the shell at button-down.
export function targets(n,t){
  const offsets=[0];
  if(n>1)offsets.push(34+83*ease((Math.abs(t-.78)-.18)/.33));
  if(n>2)offsets.push(-34-49*ease((Math.abs(t-.88)-.09)/.27));
  return offsets.map(dx=>({dx,hit:Math.abs(dx)<=radius}));
}

function height(t){
  // Float briefly at the top. A missed Cut drops the Reaper on solid ground.
  return 103*(1-(1-clamp(t/.5))**2)*(1-clamp((t-1)/.45)**2);
}

export class ShellSpike {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  approach(){
    const s=this.s,p=s.player;
    if(!s.campaign.shellSpike||s.campaign.guardian||s.graveRush||p.hp<=0||p.spike||p.shellFlip||
       p.heartCrow||p.onSoulPlatform||p.hare||p.hareLand||p.cast)return;
    const pack=packs.find(r=>Math.abs(s.distance-r.m)<15&&r.m!==p.lastShell);
    if(!pack)return;
    const d=s.distance-pack.m;
    if(d>11)return;
    const x=p.x+reach+158*ease((-d-5)/10);
    const y=s.terrain.anchorAt(x)-69-36*ease((-d-5)/10)+96*ease((d-9)/2);
    return {...pack,x,y,ready:d>=-5&&d<=5&&!p.attackCooldownMs};
  }

  cue(){
    const s=this.s,p=s.player,a=p.spike;
    if(!a){
      const r=this.approach();
      if(!r||!p.grounded||s.lowProfile||p.holdSlide||p.attackMs>0)return;
      const option=s.campaign.shellFlip?'Or Slide + hold Cut':'';
      if(r.ready)return {text:'Cut to launch the beetle',control:'attack',option};
      if(s.distance<r.m-5)return {text:'Beetle · Cut on gold',option};
      return;
    }
    const t=s.elapsed-a.at;
    if(a.press!=null||t>limit)return;
    if(p.attackCooldownMs>0)return {text:a.n===1?'Cut again in the air':'Wait for the grubs'};
    const hits=targets(a.n,t).filter(q=>q.hit).length;
    const text=hits===a.n||t>=.88?'Cut now · Spike ×'+hits:'Cut for '+hits+' or wait';
    return {text,control:'attack'};
  }

  begin(){
    const s=this.s,p=s.player,a=p.spike;
    if(!a||a.press!=null||s.elapsed-a.at>limit)return;
    // Keep the visible group on the input frame even at 30 Hz. A real
    // second blade contact must still occur before the shell can fall.
    p.spike={...a,press:s.elapsed-a.at,swing:s.swingSequence};
  }

  cut(hits){
    const s=this.s,p=s.player,a=p.spike;
    if(a){
      if(a.swing!==s.swingSequence||a.fall!=null||!hits(box(p.x+reach,p.y-67)))return;
      p.spike={...a,fall:s.elapsed,lift:s.terrain.anchorAt(p.x)-p.y};
      this.trail.bite.hit({x:p.x+reach,y:p.y-67});
      window.GRIM_ACTION_AUDIO?.play('dive-drop');
      return;
    }
    const r=this.approach();
    if(!r||!p.grounded||s.lowProfile||p.holdSlide||s.distance>r.m+10||!hits(box(r.x,r.y)))return;
    p.spike={m:r.m,n:r.n,at:s.elapsed,from:r.x-p.x};
    p.lastShell=r.m;
    Object.assign(p,{grounded:false,jumpsUsed:1,coyoteMs:0,velocityY:-412,visualLaunchVelocity:412,
      jumpAgeMs:0,jumpHeld:false,hoverPressKind:'none',bufferJumpMs:0,slideReleaseBufferMs:0});
    p.y-=2;
    this.trail.bite.hit(r);
    this.trail.observe('Beetle launched',r.m);
    window.GRIM_ACTION_AUDIO?.play('anvil-lift');
  }

  ride(){
    const s=this.s,p=s.player,a=p.spike,t=s.elapsed-a.at,floor=s.terrain.anchorAt(p.x);
    const u=a.fall==null?null:clamp((s.elapsed-a.fall)/drop);
    const h=u==null?height(t):a.lift*(1-u*u);
    p.y=floor-Math.max(2,h);
    p.velocityY=u==null?(height(t-.001)-h)*1000:2*u*a.lift/drop;
    if(u==null?t<1.45:u<1)return;
    // Cross the floor once. The normal terrain sweep handles landing,
    // restoring flight powers and resetting the jump counter this frame.
    p.y=floor+1;p.velocityY=720;
    delete p.spike;
    if(u==null){
      this.trail.observe('Beetle escaped',a.m);
      s.trailCounter('anvil-glance','Beetle escaped');
      return;
    }
    const count=targets(a.n,a.press).filter(q=>q.hit).length;
    p.shellBurst={at:s.elapsed,x:p.x+reach,n:a.n,press:a.press};
    p.shellGold=(p.shellGold||0)+count;
    for(let i=0;i<count;i++)s.coins.push({x:p.x,baseY:floor,offset:-43,kind:'shell',taken:false});
    if(!s.reducedMotion)s.puff(p.x+reach,s.terrain.anchorAt(p.x+reach)-12,gold,6+3*count);
    this.trail.observe('Shell Spike ×'+count,a.m);
    s.trailCounter(count===a.n?'anvil-smash':'anvil-strike','Shell Spike ×'+count);
  }

  draw(g){
    const s=this.s,p=s.player,a=p.spike,b=p.shellBurst;
    if(b){
      const t=clamp((s.elapsed-b.at)/.42),y=s.terrain.anchorAt(b.x);
      for(const {dx,hit} of targets(b.n,b.press)){
        const x=b.x+dx;
        if(!hit){grub(g,x,s.terrain.anchorAt(x)+28*t,false);continue;}
        for(let i=-2;i<=2;i++){
          const cx=x+i*(5+(s.reducedMotion?0:22*t));
          const cy=y-12-(s.reducedMotion?12:4*t*(1-t)*(57-8*Math.abs(i)));
          g.fillStyle(i%2?mint:gold,1-t).fillTriangle(cx-7,cy,cx+6,cy+4,cx+3,cy-13);
        }
      }
      if(!s.reducedFlashes)g.lineStyle(4,cream,1-t).strokeEllipse(b.x,y-5,104+56*t,20+12*t);
    }
    if(!a){
      const r=this.approach();
      if(!r)return;
      const low=s.campaign.shellFlip&&p.grounded&&p.sliding;
      beetle(g,r.x,low?s.terrain.anchorAt(r.x)-34:r.y,r.ready&&p.grounded&&(low||!s.lowProfile&&!p.holdSlide),0);
      return;
    }
    const t=s.elapsed-a.at,x=p.x+reach,floor=s.terrain.anchorAt(x);
    const pack=targets(a.n,a.press??t),full=pack.every(q=>q.hit);
    const lit=full&&(a.press!=null||p.attackCooldownMs<=0&&t<=limit);
    const color=lit?gold:mint;
    const u=a.fall==null?0:clamp((s.elapsed-a.fall)/drop);
    const y=p.y-67+(floor-p.y+51)*u;
    g.fillStyle(ink,.76).fillEllipse(x,floor-4,2*radius+8,19);
    g.lineStyle(3,color,1).strokeEllipse(x,floor-4,2*radius,15);
    for(const q of pack){
      const cx=x+q.dx;
      grub(g,cx,s.terrain.anchorAt(cx)+32*(1-ease(t/.25)),q.hit);
    }
    if(t<=limit||a.press!=null){
      for(let by=y+38;by<floor-32;by+=22){
        for(const [w,c] of [[6,ink],[3,color]])
          g.lineStyle(w,c,1).beginPath().moveTo(x-8,by-5).lineTo(x,by+2).lineTo(x+8,by-5).strokePath();
      }
    }
    const escape=a.press==null?ease((t-limit)/.29):0;
    beetle(g,x+(a.from-reach)*(1-ease(t/.23))+100*escape,y-85*escape,lit,t);
  }
}

function grub(g,x,y,hit){
  g.fillStyle(ink,1).fillEllipse(x,y-11,30,24);
  g.fillStyle(hit?gold:red,1).fillEllipse(x,y-12,24,17);
  for(const d of [-1,1]){
    g.fillStyle(ink,1).fillTriangle(x+d*3,y-18,x+d*13,y-26,x+d*11,y-13)
      .fillCircle(x+d*5,y-11,3);
  }
  g.lineStyle(3,ink,1).lineBetween(x-14,y-2,x+14,y-2);
}

// A forked horn and two hard wing cases distinguish the launcher from
// the small, unarmored targets. The paired chevrons point up, then down.
function beetle(g,x,y,lit,t){
  const edge=lit?gold:mint;
  for(const d of [-1,1]){
    g.fillStyle(ink,1).fillTriangle(x+d*14,y+2,x+d*41,y-13,x+d*32,y+3);
    g.fillStyle(mint,1).fillTriangle(x+d*15,y,x+d*37,y-10,x+d*30,y+1);
  }
  g.fillStyle(ink,1).fillEllipse(x,y,49,39);
  for(const d of [-1,1]){
    g.lineStyle(4,ink,1).beginPath().moveTo(x+d*9,y+11).lineTo(x+d*18,y+15).lineTo(x+d*23,y+22).strokePath();
    g.fillStyle(jade,1).fillEllipse(x+d*10,y-1,18,30);
    g.fillStyle(edge,1).fillTriangle(x+d*18,y-4,x+d*4,y-11,x+d*7,y+5);
    g.lineStyle(5,ink,1).lineBetween(x,y-15,x+d*9,y-26);
    g.lineStyle(2,cream,1).lineBetween(x,y-15,x+d*9,y-26);
  }
  g.fillStyle(ink,1).fillEllipse(x,y+9,26,16);
  for(const d of [-1,1])g.fillStyle(cream,1).fillCircle(x+d*5,y+8,2.5);
  const dir=t>0?1:-1;
  for(const [w,c] of [[6,ink],[lit?3:2,edge]]){
    g.lineStyle(w,c,1).strokeCircle(x,y,28);
    if(lit)g.beginPath().moveTo(x-10,y+dir*31).lineTo(x,y+dir*39).lineTo(x+10,y+dir*31).strokePath();
  }
}
