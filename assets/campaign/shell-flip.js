// A low cut slips the shell under the runner's boots. Each revolution
// passes through a level catch. Only a release can pin it for landing.
const ink=0x101b2c,jade=0x137d6a,mint=0x82ffcf,gold=0xffbf3e,cream=0xfff4cf,red=0xff6548;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);
const targets=[70,1375,1760];
const turn=.71,first=.78,drop=.29;
const end=n=>first+(n-1)*turn+.26;

// Ease past the top so the player can see the flat face before letting go.
// Input, the rim, the pips and the chime all sample this same pose.
export function pose(n,age){
  const phase=1+(age-first)/turn;
  const i=Math.round(phase),d=phase-i;
  const catchable=i>=1&&i<=n&&Math.abs(d)<=.24;
  const angle=(d-.81*Math.sin(2*Math.PI*d)/(2*Math.PI))*2*Math.PI;
  return {angle,count:catchable?i:0,spent:age>first+(n-1)*turn+.24*turn};
}

export class ShellFlip {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  cue(){
    const s=this.s,p=s.player,a=p.shellFlip;
    if(!a){
      // Once the shell pulls ahead, the rock or tree is already covered.
      // Keep the intervening knot's instructions while it trails behind.
      const b=p.shellShot;
      if(b&&b.hit==null&&this.shot(b).target-p.x<=418)
        return {text:b.goal===1760?'Shell heading for the tree':'Shell heading for the rock'};
      if(!p.sliding||!p.grounded||p.attackMs>0)return;
      const r=this.trail.spike.approach();
      if(r?.ready)return {text:'Hold Cut to flip',control:'attack'};
      if(r&&s.distance<r.m-5)return {text:'Hold Cut on gold'};
      return;
    }
    if(a.drop!=null)return {text:a.score?'Landing ×'+a.score:'Shell slipped'};
    const {count,spent}=pose(a.n,s.elapsed-a.at);
    if(spent)return {text:'Shell slipped'};
    if(count)return {text:(s.ui.cutting?'Release':'Tap')+' Cut · ×'+count,
      control:'attack',option:count<a.n?'Or hold for ×'+(count+1):''};
    return {text:s.ui.cutting?'Release Cut on gold':'Tap Cut on gold'};
  }

  cut(hits){
    const s=this.s,p=s.player;
    if(!p.grounded||!p.sliding||!s.ui.cutting||p.shellFlip)return;
    const r=this.trail.spike.approach();
    if(!r||s.distance>r.m+10)return;
    const y=s.terrain.anchorAt(r.x)-34;
    if(!hits({x:r.x-23,y:y-21,width:46,height:42}))return;
    p.lastShell=r.m;
    p.shellFlip={m:r.m,n:r.n,at:s.elapsed,from:r.x-p.x};
    Object.assign(p,{grounded:false,sliding:false,holdSlide:false,slideConsumed:false,
      slideRiseMs:0,jumpsUsed:1,coyoteMs:0,velocityY:-512,visualLaunchVelocity:512,
      jumpAgeMs:0,jumpHeld:false,hoverPressKind:'none',bufferJumpMs:0,slideReleaseBufferMs:0});
    p.y-=2;
    this.trail.bite.hit({x:r.x,y});
    this.trail.observe('Shell Flip launched',r.m);
    play('boulder-roll');
  }

  release(){
    const s=this.s,p=s.player,a=p.shellFlip;
    if(!a||a.drop!=null)return;
    const {count,angle}=pose(a.n,s.elapsed-a.at);
    p.shellFlip={...a,drop:s.elapsed,lift:s.terrain.anchorAt(p.x)-p.y,score:count,angle};
    if(count)play('boulder-drive');
  }

  ride(){
    const s=this.s,p=s.player,a=p.shellFlip,t=s.elapsed-a.at,floor=s.terrain.anchorAt(p.x);
    if(a.drop==null){
      const {count}=pose(a.n,t);
      if(count&&count!==a.chime){
        p.shellFlip={...a,chime:count};
        play('braid-cross');
      }
      const u=clamp(t/.47);
      p.y=floor-Math.max(2,117*(2*u-u*u)-17*clamp((t-.47)/(end(a.n)-.47))**2);
      p.velocityY=-498*(1-u)+18*clamp(t-.47);
      if(t>=end(a.n))this.release();
      return;
    }
    const u=clamp((s.elapsed-a.drop)/drop);
    // Stay above the 1.5 px ground tolerance until the final step, even at 90 Hz.
    p.y=floor-Math.max(2,a.lift*(1-u*u));
    p.velocityY=2*u*a.lift/drop;
    if(u<1)return;
    // Cross the ground once. The regular landing sweep restores flight,
    // and the usual collectible pass owns the Gold and the Rewind ledger.
    p.y=floor+1;p.velocityY=720;
    delete p.shellFlip;
    const score=a.score;
    if(score){
      p.flipGold=(p.flipGold||0)+score;
      for(let i=0;i<score;i++)s.coins.push({x:p.x,baseY:floor,offset:-43,kind:'shell',taken:false});
    }
    const full=score===a.n;
    if(full)p.shellShot={from:p.x,goal:targets[a.n-1]};
    const label=score?'Shell Flip ×'+score:'Shell slipped';
    this.trail.observe(label,a.m);
    s.trailCounter(full?'anvil-smash':score?'anvil-strike':'anvil-glance',label);
    if(!s.reducedMotion)s.puff(p.x,floor-8,score?gold:red,9);
  }

  // A double rides along behind the player through the knot. The target
  // is a route marker, never the first obstacle currently in memory.
  shot(a){
    const s=this.s,x=s.player.x,target=s.startX+a.goal*window.GRIM_CONFIG.pxPerMeter;
    const start=Math.max(a.from,target-418);
    const u=clamp((x-start)/Math.max(1,target-167-start));
    const cx=x-45*ease((x-a.from)/70)*(1-u)+151*u;
    return {x:cx,y:s.terrain.anchorAt(cx)-20-41*4*u*(1-u),target,u};
  }

  advance(){
    const s=this.s,p=s.player,a=p.shellShot;
    if(a.hit!=null){
      if(s.elapsed-a.hit>.38)delete p.shellShot;
      return;
    }
    const q=this.shot(a);
    if(q.u<1)return;
    delete p.shellShot;
    const ob=s.obstacles.find(o=>o.x===q.target&&o.type===(a.goal===1760?'bramble':'rock'));
    if(!ob||ob.dealtDamage||!s.destroyObstacle(ob,null,'area'))return;
    s.removeCutSign(ob);
    p.shellShot={...a,hit:s.elapsed,x:q.target};
    this.trail.observe('Shell smash',a.goal);
    s.trailCounter('boulder-break',a.goal===1760?'Shell broke the tree':'Shell broke the rock');
    if(!s.reducedMotion)s.puff(q.x,q.y,gold,14);
  }

  draw(g){
    const s=this.s,p=s.player,a=p.shellFlip,b=p.shellShot;
    if(b){
      if(b.hit!=null){
        const t=clamp((s.elapsed-b.hit)/.38),y=s.terrain.anchorAt(b.x)-19;
        for(let i=-3;i<=3;i++){
          const x=b.x+i*(s.reducedMotion?9:19*t),cy=y-(s.reducedMotion?22:t*(1-t)*(284-54*Math.abs(i)));
          g.fillStyle(i%2?gold:mint,1-t).fillTriangle(x-8,cy+5,x+7,cy,x-2,cy-13);
        }
        if(!s.reducedFlashes)g.lineStyle(3,cream,1-t).strokeCircle(b.x,y,19+47*t);
      }else{
        const q=this.shot(b);
        for(const d of [-1,1])g.lineStyle(3,gold,.83).lineBetween(q.x-36,q.y+d*6,q.x-13,q.y+d*4);
        deck(g,q.x,q.y,s.reducedMotion?0:(p.x-b.from)/19,gold,17);
      }
    }
    if(!a)return;
    const age=s.elapsed-a.at,t=clamp((s.elapsed-(a.drop??s.elapsed))/drop);
    const r=pose(a.n,age),count=a.score??r.count;
    const color=count?gold:a.drop!=null||r.spent?red:mint;
    const angle=a.drop==null?r.angle:a.score?a.angle*(1-ease(t*2)):a.angle+2.7*t;
    const open=ease(age/.28),x=p.x+a.from*(1-open);
    const y=p.y-34*(1-open)+open*(11+26*ease(age/.42)*(1-ease(t)))*(1-t);
    deck(g,x,y,angle,color,34);
    if(age<.2||a.drop!=null)return;
    const cx=p.x+83,cy=p.y+11;
    // A fixed sight beside the boots stays readable on a narrow screen.
    g.fillStyle(ink,.9).fillCircle(cx,cy,25);
    g.lineStyle(2,color,1).strokeCircle(cx,cy,21);
    g.lineStyle(5,gold,1).beginPath().arc(cx,cy,21,-2.28,-.86).strokePath();
    g.lineStyle(4,cream,1).lineBetween(cx,cy,cx+18*Math.sin(angle),cy-18*Math.cos(angle));
    g.fillStyle(color,1).fillCircle(cx,cy,5);
    for(let i=0;i<a.n;i++){
      const dx=cx+15*(i-(a.n-1)/2);
      g.fillStyle(ink,1).fillCircle(dx,cy+33,7);
      g.fillStyle(i<count?gold:i<(a.chime||0)?jade:cream,1).fillCircle(dx,cy+33,i<count?5:3);
    }
  }
}

// One rounded half-shell with a light, flat tread and a red underside.
function deck(g,x,y,angle,color,w){
  const c=Math.cos(angle),s=Math.sin(angle);
  const point=(u,v)=>[x+w*(c*u-s*v),y+w*(s*u+c*v)];
  for(const [scale,fill] of [[1,ink],[.87,jade]]){
    g.fillStyle(fill,1).beginPath().moveTo(...point(-scale,-.24*scale));
    for(let i=0;i<=12;i++){
      const t=i*Math.PI/12;
      g.lineTo(...point(-scale*Math.cos(t),scale*(.73*Math.sin(t)-.24)));
    }
    g.closePath().fillPath();
  }
  g.lineStyle(3,red,1).lineBetween(...point(-.25,.36),...point(.25,.36));
  for(const d of [-1,1]){
    g.fillStyle(color,1).fillTriangle(...point(.18*d,-.08),...point(.76*d,-.08),...point(.38*d,.23));
  }
  for(const [width,col] of [[8,ink],[4,color]])
    g.lineStyle(width,col,1).lineBetween(...point(-.94,-.24),...point(.94,-.24));
}
