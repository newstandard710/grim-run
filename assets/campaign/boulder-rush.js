// Slide the blade under the stone, then strike its exposed face on the hop.
// Travel, not a timer, moves the stone. Slow roads stretch the same arc.
const marks=[70,1375,2318];
const ink=0x15242c,mint=0x82ffcd,gold=0xffbf43,light=0xfff2c5;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const unit=()=>window.GRIM_CONFIG.pxPerMeter;
const opening=a=>a.drives?196:132;
const closing=a=>opening(a)+(a.m===70?100:a.m===1375?88:78);
const live=s=>s.campaign.boulderRush&&!s.campaign.guardian&&!s.graveRush&&s.player.hp>0;
const onFoot=p=>p.grounded&&!p.onSoulPlatform;
const boost=.34;

export class BoulderRush {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  rock(){
    const s=this.s,p=s.player;
    if(!live(s)||!onFoot(p)||p.boulder)return;
    return s.obstacles.find(o=>o.type==='rock'&&!o.destroyed&&!o.dealtDamage&&
      o.x>p.x&&o.x-p.x<=320&&marks.includes((o.x-s.startX)/unit()));
  }

  ready(a){
    const s=this.s,p=s.player,d=p.x-a.from;
    return live(s)&&!a.sent&&!a.burst&&onFoot(p)&&!s.lowProfile&&
      d>=opening(a)&&d<=closing(a);
  }

  // Sample the gold window on press. Only the ensuing blade sweep can
  // supply the impulse. Replacing each record keeps older Rewind frames intact.
  aim(){
    const s=this.s,p=s.player,a=p.boulder;
    if(this.ready(a))p.boulder={...a,swing:s.swingSequence};
  }

  point(a){
    const s=this.s,d=s.player.x-a.from;
    if(a.sent){
      const t=clamp(d/a.length),x=a.start+t*(a.end-a.start);
      const h=a.height+(a.target-a.height)*t+4*t*(1-t)*(a.gate?57:25);
      return {x,y:s.terrain.anchorAt(x)-h};
    }
    const open=opening(a),crest=clamp((d-open+64)/(closing(a)-open+156));
    // Pull away, then lose ground as the rock bounces up into a standing cut.
    const reach=d<open?a.lead+(142-a.lead)*ease(d/open):142-.39*(d-open);
    const x=s.player.x+reach;
    const height=28+(a.height-28)*(1-clamp(d/94))**2+44*4*crest*(1-crest);
    return {x,y:s.terrain.anchorAt(x)-height};
  }

  cut(hits){
    const s=this.s,p=s.player,a=p.boulder;
    if(!live(s)||!onFoot(p))return;
    if(!a){
      if(!p.sliding)return;
      const o=this.rock();
      if(!o||!hits(o))return;
      const m=(o.x-s.startX)/unit(),center=o.x+o.width/2;
      s.destroyObstacle(o,null,'area');
      s.removeCutSign(o);
      p.boulder={m,from:p.x,lead:center-p.x,height:o.height/2,drives:0};
      if(m===1375)p.boulderChase=true;
      // This route takes the stone out from under the last wind seed.
      if(p.gale?.x===o.x)p.gale={...p.gale,missed:true};
      this.trail.observe('Boulder loose',m);
      window.GRIM_ACTION_AUDIO?.play('boulder-roll');
      return;
    }
    if(a.sent||a.burst||a.swing!==s.swingSequence||s.lowProfile)return;
    const q=this.point(a);
    if(!hits({x:q.x-26,y:q.y-26,width:52,height:52}))return;
    const drives=a.drives+1,again=a.m===1375&&drives===1;
    const height=s.terrain.anchorAt(q.x)-q.y;
    const next={m:a.m,from:p.x,lead:q.x-p.x,drives,at:s.elapsed,height};
    if(!again){
      // Only the final stone can reach a branch. Keep the collision on the
      // visible leading edge and resolve it while the runner can still slide.
      const gate=a.m===2318?s.startX+2354*unit():null;
      const end=gate?gate-26:q.x+232;
      Object.assign(next,{sent:true,start:q.x,gate,end,target:gate?99:28,
        length:gate?Math.max(48,gate-p.x-152):146});
      p.boulderRushes=(p.boulderRushes||0)+1;
    }
    p.boulder=next;
    this.trail.observe(again?'First drive':'Boulder Rush',a.m);
    s.trailCounter('boulder-drive',again?'Boulder Rush · One more':'Boulder Rush');
  }

  // Integrate a five-metre surge over the actual frame, including its tail.
  speed(dt){
    const s=this.s,t=s.elapsed-s.player.boulder.at;
    if(dt<=0||t-dt>=boost||!live(s))return 1;
    return 1+5*unit()*(ease(t/boost)-ease((t-dt)/boost))/(dt*s.speed);
  }

  step(){
    const s=this.s,p=s.player,a=p.boulder,d=p.x-a.from;
    if(!live(s)){delete p.boulder;return;}
    if(a.burst){
      if(s.elapsed-a.burst>.38)delete p.boulder;
      return;
    }
    if(a.sent?d<a.length:d<=closing(a)+96)return;
    const q=this.point(a);
    p.boulder={...a,burst:s.elapsed,x:q.x,h:s.terrain.anchorAt(q.x)-q.y};
    if(!a.gate)return;
    const branch=s.obstacles.find(o=>o.x===a.gate&&o.type==='branch'&&!o.destroyed&&!o.dealtDamage);
    if(!branch)return;
    s.destroyObstacle(branch,null,'area');
    s.removeCutSign(branch);
    if(p.gale?.gate===a.gate)p.gale={...p.gale,done:true};
    this.trail.observe('Boulder broke the branch',a.m);
    s.trailCounter('boulder-break','Branch smashed');
  }

  draw(g){
    const s=this.s,p=s.player,a=p.boulder;
    if(!a){
      const o=this.rock();
      if(!o)return;
      const dx=o.x-p.x,x=o.x+5,y=o.y+o.height-10;
      const lit=p.sliding&&dx>=78&&dx<=147&&!p.attackCooldownMs;
      for(const [w,c] of [[8,ink],[3,lit?gold:mint]]){
        g.lineStyle(w,c,1).beginPath().moveTo(x-16,y-6).lineTo(x+9,y-4)
          .lineTo(x+19,y-10).lineTo(x+32,y-9).strokePath();
        if(lit)g.beginPath().moveTo(x-12,y-13).lineTo(x-4,y-5).lineTo(x-12,y+2).strokePath();
      }
      return;
    }
    if(a.burst){
      const t=clamp((s.elapsed-a.burst)/.38),y=s.terrain.anchorAt(a.x)-a.h;
      for(let i=0;i<12;i++){
        const angle=i*2.4,r=s.reducedMotion?32:22+t*(32+17*(i%4));
        const x=a.x+r*Math.cos(angle),v=y+r*Math.sin(angle)+(s.reducedMotion?0:t*t*36);
        g.fillStyle(ink,1-t).fillTriangle(x-10,v,x+4,v-8,x+7,v+6);
        g.fillStyle(i%3===0?gold:a.gate?0xca8860:0x93aab9,1-t).fillTriangle(x-7,v,x+3,v-6,x+5,v+4);
      }
      return;
    }
    const {x,y}=this.point(a),d=p.x-a.from;
    const ready=this.ready(a)&&p.attackCooldownMs<=0,lit=ready||a.sent;
    const rest=s.reducedMotion,angle=rest?0:(x-a.from-a.lead)/27;
    const col=lit?gold:mint;
    g.fillStyle(ink,.43).fillEllipse(x,s.terrain.anchorAt(x)-2,48,8);
    if(!rest)for(let i=-1;i<=1;i++){
      const wide=a.drives?68:33;
      g.fillStyle(col,.75).fillTriangle(x-22,y+i*13-2,x-22,y+i*13+2,x-wide-21+i*10,y+i*14+4);
      if(a.drives&&s.elapsed-a.at<boost){
        const u=(s.elapsed-a.at)/boost;
        g.fillStyle(i?mint:light,1-u).fillTriangle(p.x-16,p.y-13+i*9,p.x-16,p.y-8+i*9,
          p.x-45-87*u,p.y-8+i*13);
      }
    }
    // Nine uneven facets turn with ground travel. A bright vein and the
    // strip of moss stay attached to the same stone throughout the roll.
    const face=(i,r)=>{
      const t=angle+i*2*Math.PI/9;
      return [x+r*Math.cos(t),y+r*Math.sin(t)];
    };
    for(let i=0;i<9;i++){
      g.fillStyle(ink,1).fillTriangle(x,y,...face(i,31),...face(i+1,31));
      const c=i<3?0x5d984c:[0x54707e,0x93abba,0x354954][i%3];
      g.fillStyle(c,1).fillTriangle(x,y,...face(i,27),...face(i+1,27));
      if(i<3)g.fillStyle(0xb8de66,1).fillEllipse(...face(i+.5,25),12,8);
    }
    g.fillStyle(0x263541,1).fillCircle(x,y,17);
    for(const [w,c] of [[7,ink],[3,col]]){
      g.lineStyle(w,c,1).beginPath().moveTo(...face(5,25)).lineTo(...face(6,7))
        .lineTo(...face(2,6)).lineTo(...face(1,23)).strokePath();
    }
    if(a.sent)return;
    const r=35+12*clamp(1-d/opening(a));
    for(const [w,c] of [[6,ink],[2.5,col]]){
      g.lineStyle(w,c,1).strokeCircle(x,y,r);
      if(ready)g.beginPath().moveTo(x-16,y+17).lineTo(x+16,y-17).strokePath();
    }
    if(ready){
      const frac=(closing(a)-d)/(closing(a)-opening(a));
      g.lineStyle(4,light,1).beginPath().arc(x,y,r,-Math.PI/2,(2*frac-.5)*Math.PI).strokePath();
    }
  }

  cue(){
    const s=this.s,p=s.player,a=p.boulder;
    if(a){
      if(a.gate&&!a.burst)return {text:'Boulder Rush'};
      if(a.sent||a.burst||!onFoot(p)||p.x-a.from>closing(a))return;
      if(s.lowProfile&&p.holdSlide)return {text:'Release Slide'};
      if(this.ready(a)&&p.attackCooldownMs<=0)return {text:'Cut the stone now',control:'attack'};
      return {text:'Cut on the gold bounce'};
    }
    const o=this.rock();
    if(!o||p.attackCooldownMs>0)return;
    const dx=o.x-p.x;
    if(p.sliding){
      if(dx>=78&&dx<=147)return {text:'Cut under the rock',control:'attack'};
      if(dx>147)return {text:'Cut when the wedge turns gold'};
    }else if(dx>=174&&dx<=290){
      const jump=s.forestOpeningCue();
      return {...(jump||{text:'Jump over the rock'}),option:'Or slide and Cut below'};
    }
  }
}
