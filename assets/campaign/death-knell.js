// The far bank rings only after a jump across an open split. All times are
// on the player's clock, even if Death's Delay slows the causeway beneath it.
const mint=0x84ffdc,gold=0xffcf52,ivory=0xfff6d8,ink=0x211925,ember=0xff854b;
const early=.20,late=.25;
const clamp=t=>Math.max(0,Math.min(1,t));
const power=(k,offset)=>offset < -early-1e-6 || offset > late+1e-6 ? 0 :
  k.double && offset>=-.105 && offset<=.130 ? 2 : 1;

function road(s,gap){
  if(gap?.kind!=='gap')return;
  const gaps=s.forestRoute.gaps,x=gap.start;
  if(x===gaps[0].x||x===gaps[1].x||x===gaps.at(-1).x)
    return {left:x,right:gap.end,double:x!==gaps[0].x,boss:false};
}

function split(b){
  if(b.causeway && b.phase==='break' && (!b.double||b.slab))
    return {left:b.left,right:b.right,double:true,boss:true};
}

export class DeathKnell {
  constructor(fight){this.fight=fight;this.s=fight.scene;}

  cut(){
    const s=this.s,p=s.player,k=p.knell;
    if(!k||p.sliding||s.graveRush||(k.landed!=null&&!p.grounded))return;
    // Snapshots share the old value. Never stamp a press onto an older jump.
    p.knell={...k,cut:s.elapsed};
    if(k.landed!=null)this.ring(p.knell);
  }

  step(from){
    const s=this.s,p=s.player,b=s.campaign.guardian;
    if(p.knellWave&&s.elapsed-p.knellWave.at>(s.campaign.meteorHammer?.66:.52))delete p.knellWave;
    if(s.graveRush||p.slab){delete p.knell;return;}
    if(!p.knell&&!p.grounded&&p.jumpsUsed>0){
      const k=b?split(b):road(s,s.terrain.sectionAt(p.x));
      if(k&&from<=k.left&&p.x>=k.left)p.knell=k;
    }
    const k=p.knell;
    if(!k)return;
    if(k.landed!=null){
      if(!p.grounded||s.elapsed-k.landed>late)delete p.knell;
      return;
    }
    // A rescue, bridge, long hover past the bank or missed jump can't ring.
    if(p.x>k.right+225||p.y>this.floor(k)+2||
      (k.boss?!b||b.phase!=='break':s.terrain.sectionAt(k.left+1)?.kind!=='gap')){
      delete p.knell;return;
    }
    if(!p.grounded)return;
    if(p.x<k.right||p.onSoulPlatform){delete p.knell;return;}
    p.knell={...k,landed:s.elapsed,x:p.x};
    if(k.cut!=null)this.ring(p.knell);
  }

  ring(k){
    const s=this.s,p=s.player,b=s.campaign.guardian;
    const n=power(k,k.cut-k.landed);
    if(!n)return;
    delete p.knell;
    let reward;
    if(k.boss){
      const damage=Math.min(n,b.hp);
      b.hp-=damage;p.knellDamage=(p.knellDamage||0)+damage;
      reward=damage+' damage';
      // Leave the hand climb intact on a nonlethal strike.
      if(!b.hp){
        b.phase='fall';b.ms=0;b.hitPart='knell';b.scrollRate=.31;
        window.GRIM_ACTION_AUDIO?.play('guardian-basalt-fall');
      }
    }else{
      p.knellGold=(p.knellGold||0)+n;s.coinCount+=n;s.goldCollected+=n;
      reward='+'+n+' Gold';
    }
    p.knellWave={...k,n,at:s.elapsed,swing:s.swingSequence};
    s.puff(k.x,this.floor(k)-6,n===2?gold:mint,6+n*4);
    s.trailCounter(n===2?'knell-double':'knell-hit','Death Knell · '+reward);
  }

  floor(k){return k.boss?this.fight.floor():this.s.terrain.anchorAt(k.right);}

  // Predict the cue only. Scoring uses the actual frame of boot contact.
  offset(k){
    const s=this.s,p=s.player;
    if(k.landed!=null)return s.elapsed-k.landed;
    if(p.hovering||p.velocityY<=0)return -1;
    const v=p.velocityY,g=window.GRIM_CONFIG.gravity,h=Math.max(0,this.floor(k)-p.y);
    // Allow one frame for discrete gravity and the crossing test, so
    // reacting on the first lit frame also works at 30 Hz.
    return (v-Math.sqrt(v*v+2*g*h))/g-.05;
  }

  cue(){
    const s=this.s,p=s.player,k=p.knell;
    if(!k||p.attackCooldownMs>0||p.hovering)return;
    const n=power(k,this.offset(k));
    if(n===2)return {text:'Cut now · double',control:'attack'};
    if(n===1&&(!k.double||k.landed!=null))return {text:'Cut now',control:'attack'};
    return {text:k.double?'Cut on gold at landing':'Cut as you land'};
  }

  draw(g,b){
    const s=this.s,p=s.player,k=p.knell,w=p.knellWave;
    if(w&&w.boss===!!b)this.burst(g,w);
    if(!k){
      if(p.slab||s.graveRush)return;
      const next=b?split(b):road(s,s.terrain.nextOpenGap(p.x,p.x+s.width));
      if(!next||next.left<p.x)return;
      const y=this.floor(next)-16;
      for(let i=0;i<(next.double?2:1);i++)cinder(g,next.right+15+i*19,y,8,i?gold:mint);
      return;
    }
    const y=this.floor(k),x=k.x??p.x,dt=this.offset(k),n=power(k,dt);
    const color=n===2?gold:n?mint:ivory;
    const spread=clamp((-dt-.105)/.42);
    // The descending arcs meet two notches at the moment of impact. Shape,
    // count and the Cut prompt carry the timing even with effects muted.
    const r=28+spread*42;
    g.lineStyle(6,ink,.89).lineBetween(x-31,y,x+31,y);
    g.lineStyle(2,color).lineBetween(x-30,y,x+30,y);
    for(const side of [-1,1]){
      const a=x+side*28;
      g.lineStyle(3,color).lineBetween(a-side*6,y-7,a,y).lineBetween(a,y,a+side*6,y-7);
      for(let i=0;i<(k.double?2:1);i++){
        const lit=n>i;
        const cx=x+side*(r+i*26),cy=y-19-i*19-spread*25;
        g.lineStyle(2,lit?color:ember,.9).lineBetween(cx,cy-4,cx+side*5,cy-17);
        cinder(g,cx,cy,lit?10:8,lit?color:ember);
      }
    }
  }

  burst(g,w){
    const s=this.s,t=clamp((s.elapsed-w.at)/.52),x=w.x,y=this.floor(w),alpha=1-t;
    const color=w.n===2?gold:mint;
    for(let i=0;i<w.n;i++){
      const u=s.reducedMotion?.65:clamp(t*1.36-i*.14),r=(i?89:128)*(1-(1-u)**3);
      g.lineStyle(5,ink,alpha*.7).beginPath().arc(x,y,r,Math.PI,2*Math.PI).strokePath();
      g.lineStyle(2.5,i?ivory:color,alpha).beginPath().arc(x,y,r,Math.PI,2*Math.PI).strokePath();
      g.lineStyle(3,i?color:ivory,alpha).lineBetween(x-r,y,x+r,y);
    }
    for(const side of [-1,1]){
      if(w.double&&w.n===1&&t<.65)cinder(g,x+side*54,y-38+28*t,7*(1-t),ember);
      if(s.reducedMotion)continue;
      for(let i=0;i<4*w.n;i++){
        const dx=side*(31+i%3*10+t*(45+i*9)),dy=-18-(i%4+2)*50*t+135*t*t;
        g.lineStyle(3,i%2?color:ivory,alpha).lineBetween(x+dx,y+dy,x+dx-side*6,y+dy+5);
      }
    }
  }
}

function cinder(g,x,y,r,color){
  g.fillStyle(ink).fillCircle(x,y,r+2);
  g.fillStyle(color).fillTriangle(x-r,y,x+r,y,x,y-r-2).fillTriangle(x-r,y,x+r,y,x,y+r);
  g.fillStyle(ink).fillTriangle(x-r*.65,y,x+r*.45,y,x,y+r*.7);
  g.lineStyle(1.7,ivory).lineBetween(x-r+2,y-1,x,y-r);
}
