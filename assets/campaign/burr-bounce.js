// One loose seed, then a long skip, then a shorter third beat.
// All positions are measured along the trail or above the local ground.
const counts=new Map([[294,1],[1302,2],[1657,3]]);
const gold=0xffc944,cream=0xfff7d8,ink=0x25192b,mint=0x79ffe0;
const clamp=t=>Math.min(1,Math.max(0,t));
const arc=t=>4*t*(1-t);
const phase=(b,x)=>clamp((x-b.from)/(b.to-b.from));
const play=name=>window.GRIM_ACTION_AUDIO?.play('bounce-'+name);

export class BurrBounce {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  loose(){
    const a=this.s.player.thorn;
    return a?.paired&&a.action==='evade'&&!a.burr&&counts.has(a.meters);
  }

  ready(){
    const s=this.s,p=s.player,b=p.bounce;
    if(!s.campaign.burrBounce||s.graveRush||s.campaign.guardian||p.hp<=0||p.grounded||
       p.holdSlide||p.hovering||p.airJumpUsed||p.vine||p.thread||p.sail)return false;
    if(b){
      const t=phase(b,p.x);
      return !b.dive&&t>=.26&&t<=.81;
    }
    if(!this.loose()||p.jumpsUsed!==1||s.terrain.anchorAt(p.x)-p.y<55)return false;
    const {lead}=this.trail.roller(p.thorn);
    return lead<=s.speed*.36&&lead>=-12;
  }

  // A new press commits the dive. Holding the original slide through
  // takeoff, or holding the first stomp, cannot play the next beat.
  press(){
    if(!this.ready())return false;
    const s=this.s,p=s.player,b=p.bounce,a=p.thorn;
    const q=b?this.seed(b):this.trail.roller(a);
    const to=b?b.to:p.x+q.lead;
    // A late dive nudges the seed forward so the feet still have a
    // visible descent. Keep it out of the ordinary damage test from here.
    if(!b)a.burr='bounce';
    p.bounce={m:b?.m??a.meters,count:b?.count??0,dive:true,from:p.x,to:Math.max(p.x+55,to),
      height:s.terrain.anchorAt(p.x)-p.y,seedX:q.x,lift:s.terrain.anchorAt(q.x)-q.y};
    p.jumpHeld=false;p.hoverPressKind='none';p.bufferJumpMs=0;p.airTuck=true;
    play('dive');
    return true;
  }

  seed(b){
    const s=this.s,t=phase(b,s.player.x);
    // The kicked seed leads the runner, loses speed and meets the boots.
    const x=b.dive?b.seedX+(b.to-b.seedX)*t:b.from+(b.to-b.from)*t*(2-t);
    const lift=b.dive?18+(b.lift-18)*(1-t):18+24*arc(t);
    return {x,y:s.terrain.anchorAt(x)-lift};
  }

  ride(){
    const s=this.s,p=s.player,b=p.bounce,t=phase(b,p.x);
    const h=b.dive?(b.height-36)*(1-t*t):94*arc(t);
    p.y=s.terrain.anchorAt(p.x)-36-h;
    p.velocityY=(b.dive?2*t*(b.height-36):376*(2*t-1))*s.speed/(b.to-b.from);
    if(t<1)return;
    delete p.bounce;
    if(!b.dive){
      this.trail.observe('Let the seed go',b.m);
      return;
    }
    const count=b.count+1;
    p.airTuck=false;p.jumpAgeMs=220;
    p.bounceHit={x:p.x,at:s.elapsed,count};
    p.bounceGold=(p.bounceGold||0)+1;
    p.bounceBest=Math.max(p.bounceBest||0,count);
    // Grant the pickup only at contact. Replace flight records so a
    // Rewind taken mid-dive cannot inherit a later hit or its reward.
    s.coins.push({x:p.x,baseY:p.y,offset:-30,kind:'bounce',taken:false});
    s.puff(p.x,p.y+11,gold,10);
    play(count);
    this.trail.observe('Burr Bounce ×'+count,b.m);
    if(count<counts.get(b.m)){
      const length=count===1?186:162;
      p.bounce={m:b.m,count,from:p.x,to:p.x+length};
      p.velocityY=-376*s.speed/length;
    }else p.velocityY=-310;
  }

  tick(){
    const s=this.s,p=s.player;
    if(p.bounce&&(p.grounded||s.graveRush||s.campaign.guardian||p.hp<=0))delete p.bounce;
    if(p.bounceHit&&s.elapsed-p.bounceHit.at>.48)delete p.bounceHit;
  }

  cue(){
    const s=this.s,p=s.player,b=p.bounce;
    if(s.graveRush||s.campaign.guardian)return;
    if(b?.dive)return {text:'Burr Bounce'};
    if(this.ready())return {text:b?'Tap Slide again':'Tap Slide to stomp',control:'slide'};
    if(b&&phase(b,p.x)>.81)return {text:'Burr Bounce ×'+b.count};
    if(b)return {text:p.holdSlide?'Release Slide':'Stomp again on gold'};
    if(p.bounceHit)return {text:'Burr Bounce ×'+p.bounceHit.count};
    if(!this.loose())return;
    const {lead}=this.trail.roller(p.thorn);
    if(lead<0||p.airJumpUsed||p.hovering)return;
    if(!p.grounded)return {text:p.holdSlide?'Release Slide':'Stomp on gold'};
    // The shield catch owns the earlier Cut prompt.
    if(lead<=s.speed*this.trail.worldMs(480)/1000)
      return {text:'Hold Jump · Slide above seed',control:'jump'};
  }

  draw(g){
    const s=this.s,p=s.player,b=p.bounce,hit=p.bounceHit;
    if(hit){
      const u=clamp((s.elapsed-hit.at)/.36),x=hit.x,y=s.terrain.anchorAt(x)-18;
      for(const d of [-1,1]){
        const r=s.reducedMotion?27:14+54*u;
        g.lineStyle(4,ink,1-u).lineBetween(x+d*8,y+6,x+d*r,y-10);
        g.lineStyle(2,gold,1-u).lineBetween(x+d*8,y+6,x+d*r,y-10);
        if(!s.reducedMotion)for(let i=0;i<3;i++){
          const dx=d*(14+(36+i*16)*u),dy=86*u*u-(94+i*23)*u;
          this.trail.sprite('bounce'+d+'-'+i,'leaves',x+dx,y+dy,22-11*u,d*u*210,15)
            ?.setTint(gold).setAlpha(1-u);
        }
      }
      if(!s.reducedFlashes)g.lineStyle(3,cream,1-u).strokeEllipse(x,y+9,38+84*u,20+24*u);
    }
    if(!b&&(!this.loose()||p.grounded||p.airJumpUsed||p.hovering))return;
    const q=b?this.seed(b):this.trail.roller(p.thorn);
    if(!b&&q.lead< -12)return;
    const {x,y}=q,lit=this.ready()||b?.dive,c=lit?gold:mint;
    if(b){
      g.fillStyle(ink,.44).fillEllipse(x,s.terrain.anchorAt(x),42,7);
      this.trail.sprite('skip','burr',x,y,42,s.reducedMotion?0:3*(x-b.from),14.8);
      if(b.dive&&!s.reducedMotion)for(const d of [-1,1])
        g.lineStyle(3,cream,.78).lineBetween(p.x+d*18,p.y-12,p.x+d*24-16,p.y-64);
    }
    const r=lit?22:26;
    for(const [w,color] of [[6,ink],[3,c]]){
      g.lineStyle(w,color,1).strokeCircle(x,y,r);
      for(const h of [0,10])g.beginPath().moveTo(x-10,y-39-h).lineTo(x,y-31-h)
        .lineTo(x+10,y-39-h).strokePath();
    }
    if(lit)g.fillStyle(cream,1).fillTriangle(x-8,y-4,x+8,y-4,x,y+6);
  }
}
