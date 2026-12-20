// The opening rock, branch and bramble have room for a recovery jump.
// The crow flies relative to the runner, on the same clock as the blade.
// Its arc can be reconstructed from one timestamp after a resize or Rewind.
const ink=0x18132c,indigo=0x594982,lilac=0xdacaff,red=0xff415b,cream=0xfff2cb;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const rise=.42;

function heart(g,x,y,r,alpha){
  for(const edge of [3,0]){
    const size=r+edge;
    g.fillStyle(edge?ink:red,alpha)
      .fillCircle(x-size*.43,y-size*.24,size*.57)
      .fillCircle(x+size*.43,y-size*.24,size*.57)
      .fillTriangle(x-size*.91,y,x+size*.91,y,x,y+size);
  }
  g.fillStyle(cream,alpha).fillCircle(x-r*.5,y-r*.42,r*.18);
}

function crow(g,x,y,beat,alpha){
  // Sweep the wrists back on the upstroke, then fan the primary feathers.
  for(const d of [1,-1]){
    const wrist=x+d*17-4*beat,tip=wrist+d*21;
    const h=y-9-12*beat;
    g.fillStyle(ink,alpha).fillTriangle(x-9,y+6,x+7,y+3,wrist,h-5)
      .fillTriangle(x,y+4,wrist,h-5,tip,h-8*beat);
    for(let i=0;i<4;i++){
      const tx=tip-d*i*4-4,ty=h-11*beat+i*5;
      g.fillStyle(i%2?indigo:ink,alpha)
        .fillTriangle(x,y+3,wrist,h+i*2,tx,ty);
    }
    g.lineStyle(2,lilac,alpha).lineBetween(wrist,h-5,tip,h-10*beat);
  }
  g.fillStyle(ink,alpha).fillTriangle(x-10,y-4,x-29,y+8,x,y+4)
    .fillEllipse(x,y,29,17).fillCircle(x+11,y-6,9);
  g.fillStyle(indigo,alpha).fillEllipse(x-3,y-2,18,6);
  g.fillStyle(cream,alpha).fillTriangle(x+18,y-8,x+28,y-3,x+18,y-3)
    .fillCircle(x+13,y-8,2.3);
  g.lineStyle(2,cream,alpha).lineBetween(x-4,y+6,x-5,y+12).lineBetween(x+3,y+6,x+2,y+12);
}

export class HeartReap {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  offer(ob){
    const s=this.s,p=s.player;
    if(!s.campaign.heartReap||s.campaign.guardian||s.graveRush||p.heartReaped||p.hp<=0||
      !s.forestRoute.openingLessons.some(o=>o.x===ob.x&&o.type===ob.type))return;
    // Leave room for the knot at 111 m and the vine at 257 m.
    p.heartCrow={at:s.elapsed,until:ob.type==='branch'?1.65:1.26,
      swing:s.swingSequence,meters:Math.floor(s.distance)};
    this.trail.observe('Crow took a heart',p.heartCrow.meters);
  }

  tick(){
    const s=this.s,p=s.player,a=p.heartCrow;
    if(s.graveRush||s.campaign.guardian||p.hp<=0){delete p.heartCrow;return;}
    if(a.hit!=null){
      if(s.elapsed-a.hit>=.35)delete p.heartCrow;
    }else if(s.elapsed-a.at>a.until+.26){
      this.trail.observe('Crow escaped',a.meters);
      delete p.heartCrow;
    }
  }

  point(age){
    const s=this.s,p=s.player;
    const lift=ease(age/rise),swoop=ease((age-rise)/.45);
    return {x:p.x+24+104*lift-46*swoop,
      y:s.terrain.anchorAt(p.x)-68-112*lift+14*swoop};
  }

  cut(hits){
    const s=this.s,p=s.player,a=p.heartCrow,age=s.elapsed-a.at;
    if(a.hit!=null||age<rise||age>a.until||p.grounded||!p.jumpsUsed||s.lowProfile||
      s.graveRush||p.hp<=0||p.hp>=p.maxHp||s.swingSequence===a.swing)return;
    const {x,y}=this.point(age);
    if(!hits({x:x-22,y:y-28,width:44,height:47}))return;
    // Never mutate a flight shared with an earlier frame or re-credit a swing.
    p.heartCrow={...a,hit:s.elapsed};
    p.heartReaped=true;
    p.hp++;
    s.ui.updateHealth(p.hp,p.maxHp);
    s.confirmHealthFeedback('heart-reap','Heart Reap · +1 HP','playing');
    this.trail.observe('Heart Reap',a.meters);
  }

  cue(){
    const s=this.s,p=s.player,a=p.heartCrow,age=s.elapsed-a.at;
    if(a.hit!=null||age>=a.until-.08)return;
    if(age<.32)return {text:'Crow stole your heart'};
    if(p.grounded){
      if(age>a.until-.27)return;
      if(p.holdSlide)return {text:'Release Slide, then Jump'};
      if(p.slideReleaseBufferMs>0)return {text:'Get ready to jump'};
      return {text:'Hold Jump for your heart',control:'jump'};
    }
    if(p.attackMs>0||p.attackCooldownMs>0||s.lowProfile)return {text:'Catch the crow'};
    if(p.jumpAgeMs<135)return {text:'Keep holding Jump'};
    return {text:'Cut the crow',control:'attack'};
  }

  draw(g){
    const s=this.s,p=s.player,a=p.heartCrow;
    const age=(a.hit??s.elapsed)-a.at,hit=a.hit!=null;
    const t=hit?clamp((s.elapsed-a.hit)/.35):clamp((age-a.until)/.26);
    const q=this.point(age),escape=s.reducedMotion?0:t*t;
    const x=q.x+escape*92,y=q.y-escape*110;
    const beat=s.reducedMotion ? .5 : Math.sin(age*19);
    crow(g,x,y-23,beat,1-t);
    if(hit){
      const pull=s.reducedMotion?0:ease(t);
      const hx=q.x+(p.x-q.x)*pull,hy=q.y+(p.y-61-q.y)*pull;
      g.lineStyle(3,cream,1-t).lineBetween(q.x-24,q.y+17,q.x+24,q.y-31);
      g.lineStyle(2,lilac,1-t).strokeCircle(hx,hy,19+escape*19);
      heart(g,hx,hy,13,1-t);
      return;
    }
    if(age>=rise){
      const ready=this.cue()?.control==='attack';
      const left=clamp((a.until-age)/(a.until-rise));
      for(const [w,c] of [[6,ink],[ready?4:2,ready?cream:lilac]])
        g.lineStyle(w,c,1-t).beginPath().arc(x,y,19,-Math.PI/2,Math.PI*(2*left-.5)).strokePath();
    }
    heart(g,x,y,13,1-t);
  }
}
