// Each pursuer enters on clear ground. Read the chase in metres so the
// wraith, the road and the gold window slow together. The blade keeps its
// usual clock. The third mask crosses over the hood for a forward strike.
const waves=[{m:154},{m:456,low:true},{m:1395,double:true}];
// The optional second bounce needs the forward swing at 1,395 m.
// Leave both mask strikes between the last surge and the 1,480 m shop.
const afterRush=[{m:1416,double:true}];
const ink=0x19152c,plum=0x633977,lilac=0xe0afff,ivory=0xfff5cb,gold=0xffbc43;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const live=(s,a)=>s.campaign.backcut&&!s.campaign.guardian&&!s.graveRush&&
  !s.player.heartCrow&&a&&a.done==null;

export class Backcut {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  advance(previousX){
    const s=this.s,p=s.player,a=p.wraith;
    if(a){
      // Keep a short retreat or burst, but never re-arm a missed chase.
      if(s.graveRush||p.heartCrow||(a.done!=null?s.elapsed-a.done>.3:
        s.distance>(a.hit??a.m)+31))delete p.wraith;
      return;
    }
    if(s.graveRush||p.heartCrow)return;
    const row=(p.boulderChase?afterRush:waves).find(r=>s.distance>=r.m&&s.distance<r.m+11&&
      previousX<s.startX+r.m*window.GRIM_CONFIG.pxPerMeter);
    if(!row)return;
    delete p.boulderChase;
    p.wraith={...row};
    window.GRIM_ACTION_AUDIO?.play('wraith-call');
    this.trail.observe('Wraith behind',row.m);
  }

  // Both rings use the same nine metres. Keep six more for the whole
  // registered blade sweep even on a 30 Hz frame at capped Forest speed.
  age(a){return this.s.distance-(a.hit??a.m);}

  ready(a){
    const s=this.s,p=s.player,t=this.age(a);
    return t>=11&&t<20&&p.grounded&&!!p.sliding===!!a.low&&!p.attackCooldownMs;
  }

  cue(){
    const s=this.s,p=s.player,a=p.wraith;
    if(!live(s,a)||this.age(a)>=20)return;
    if(this.ready(a))return {text:a.hit!=null?'Cut ahead for another Gold':'Cut behind you',control:'attack'};
    if(p.backSwing===s.swingSequence&&p.attackMs>0)return;
    if(a.hit!=null)return {text:'Watch the mask fly over'};
    if(a.low&&!p.sliding&&p.holdSlide)return {text:'Release Slide, then hold again'};
    if(a.low&&!p.sliding)return {text:'Hold Slide for a low cut',control:'slide'};
    return {text:'Behind you · Cut on gold'};
  }

  begin(){
    const s=this.s,p=s.player,a=p.wraith;
    if(!live(s,a)||!this.ready(a))return;
    // Lock direction to this press. A previous swing entering the ring
    // or a single sweep touching both sides must never score twice.
    if(a.hit==null)p.backSwing=s.swingSequence;
    p.wraith={...a,swing:s.swingSequence};
  }

  point(a){
    const s=this.s,p=s.player,t=this.age(a);
    const escape=ease((t-26)/5);
    const y=s.terrain.anchorAt(p.x);
    if(a.hit!=null){
      const u=clamp(t/11);
      return {x:p.x-a.from+(a.from+92)*ease(u)+65*escape,
        y:y-77-104*4*u*(1-u)-55*escape};
    }
    // Keep the face inside the left edge even on the narrow cover display.
    const approach=ease(t/11);
    const dx=Math.min(s.width*window.GRIM_CONFIG.reaperXRatio-29,
      155-71*approach-21*clamp((t-11)/15));
    return {x:p.x-dx-78*escape,y:y-(a.low?32:77)-(1-approach)*(a.low?14:39)-54*escape};
  }

  cut(hits){
    const s=this.s,p=s.player,a=p.wraith;
    if(!live(s,a)||a.swing!==s.swingSequence||!p.grounded||!!a.low!==!!p.sliding||
      this.age(a)>26)return;
    const q=this.point(a),rear=a.hit==null;
    const x=rear?2*p.x-q.x:q.x;
    if(!hits({x:x-21,y:q.y-23,width:42,height:46}))return;
    // Replace the record shared with Rewind. The flying mask must wait
    // for its own input, even if the first swing is still active.
    p.wraith=rear&&a.double?{m:a.m,hit:s.distance,from:p.x-q.x}:
      {...a,done:s.elapsed,dx:q.x-p.x,height:p.y-q.y};
    if(s.campaign.wraithLoop)this.trail.loop.offer(a);
    if(rear)p.backcuts=(p.backcuts||0)+1;
    else p.maskSplit=true;
    s.coins.push({x:p.x,baseY:p.y,offset:a.low?-27:-46,kind:'backcut',taken:false});
    this.trail.bite.hit(q);
    s.puff(q.x,q.y,lilac,9);
    this.trail.observe(rear?'Backcut':'Mask split',a.m);
    s.trailCounter(rear?'wraith-cut':'mask-split',rear?'Backcut':'Mask split');
  }

  draw(g){
    const s=this.s,p=s.player,a=p.wraith;
    if(!a)return;
    if(a.done!=null){
      const t=clamp((s.elapsed-a.done)/.3),x=p.x+a.dx,y=s.terrain.anchorAt(p.x)-a.height;
      for(let i=0;i<8;i++){
        const r=s.reducedMotion?18:14+36*t,theta=i*Math.PI/4;
        const u=Math.cos(theta),v=Math.sin(theta),cx=x+u*r,cy=y+v*r;
        g.fillStyle(i%2?lilac:gold,1-t).fillTriangle(cx,cy,cx-u*13-v*4,cy-v*13+u*4,cx-u*7+v*3,cy-v*7-u*3);
      }
      return;
    }
    const {x,y}=this.point(a),t=this.age(a),lit=this.ready(a);
    const color=lit?gold:lilac,alpha=1-clamp((t-26)/5);
    if(a.hit==null){
      const beat=s.reducedMotion?0:Math.sin(t*.86);
      for(let i=-1;i<=1;i++){
        const tail=x-48-16*(1-Math.abs(i)),dy=17*i+beat*6;
        g.fillStyle(ink,alpha).fillTriangle(x,y-19,x,y+19,tail,y+dy);
        g.fillStyle(plum,alpha).fillTriangle(x-6,y-12,x-6,y+12,tail+6,y+dy);
        g.lineStyle(2,color,.83*alpha).lineBetween(x-16,y+i*9,tail+6,y+dy);
      }
    }
    // An owl mask with split horns. The two halves of the ring close
    // on approach, then drain during the actual input window.
    g.fillStyle(ink,alpha).fillCircle(x,y,20);
    for(const d of [-1,1]){
      g.fillStyle(ink,alpha).fillTriangle(x,y-8,x+d*22,y-23,x+d*17,y+8);
      g.fillStyle(ivory,alpha).fillTriangle(x,y-7,x+d*18,y-17,x+d*11,y+12)
        .fillTriangle(x,y-7,x+d*13,y+9,x,y+19);
      g.fillStyle(ink,alpha).fillTriangle(x+d*2,y+5,x+d*14,y-7,x+d*12,y+6);
      g.fillStyle(gold,alpha).fillCircle(x+d*9,y+2,2.6);
    }
    g.fillStyle(plum,alpha).fillTriangle(x-4,y+7,x+4,y+7,x,y+16);
    const span=Math.PI*(t<11?clamp(t/11):clamp((20-t)/9));
    if(span>0)for(const angle of [-Math.PI/2,Math.PI/2]){
      for(const [w,c] of [[6,ink],[lit?3.5:2,color]])
        g.lineStyle(w,c,alpha).beginPath().arc(x,y,25,angle,angle+span).strokePath();
    }
    if(lit){
      const d=a.hit==null?-1:1;
      for(const [w,c] of [[8,ink],[4,gold]])g.lineStyle(w,c,1).beginPath()
        .moveTo(x-d*39,y-8).lineTo(x-d*30,y).lineTo(x-d*39,y+8).strokePath();
    }
  }
}
