// The wisp becomes a springboard. Holding Cut turns the tucked runner.
// Release with the marker inside the gold arc to commit to a landing.
const laps=[0,800,700,630], limit=.19, wind=110, settle=290;
const ink=0x10233e, ice=0x80ecff, gold=0xffc344, white=0xf8fffc, mint=0x83ffc6;
const tau=2*Math.PI;
const tracks=new Map([[0,1],[4,2],[7,3]]);
const clamp=t=>Math.min(1,Math.max(0,t));
const end=a=>wind+laps[a.max]*(a.max+limit)+settle;
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);

export class FrostFlip {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  get duration(){return end(this.s.player.flip);}

  available(){
    const s=this.s,p=s.player,b=s.campaign.guardian,a=p.twins;
    if(!s.campaign.frostFlip||p.flip||s.graveRush||!p.grounded||p.onSoulPlatform||
       p.attackCooldownMs>0||p.hp<=0)return;
    if(b)return b.phase==='return'&&b.wispDuel&&b.hp>1?(b.fractured||s.campaign.hard?3:2):0;
    if(a?.phase!=='return'||a.queued||a.inFlight||!tracks.has(a.index))return;
    // Leave room to stand and respond to the next hazard even after a very
    // late shot or a rush. The first Hard branch is only 97 m from the pair.
    const from=s.forestRoute.twins[a.index].x;
    if(p.x-from>(a.index===0&&s.campaign.hard?70:110)*window.GRIM_CONFIG.pxPerMeter)return;
    return tracks.get(a.index);
  }

  begin(){
    const max=this.available();
    if(!max)return false;
    const s=this.s,p=s.player;
    const base=p.twins?this.f.twins.reward:0;
    delete p.twins;
    p.flip={max,base,age:0,turn:0};
    Object.assign(p,{grounded:false,sliding:false,airTuck:true,velocityY:-430,jumpAgeMs:0,
      visualLaunchVelocity:430,visualFireMs:0,jumpsUsed:1,coyoteMs:0,jumpHeld:false,
      slideReleaseBufferMs:0,bufferJumpMs:0,hoverPressKind:'none'});
    p.y-=2;
    s.puff(p.x,p.y,ice,11);
    sound('guardian-frost-turn');
    return true;
  }

  ready(a){
    const n=Math.round(a.turn);
    return n>0&&n<=a.max&&Math.abs(a.turn-n)<=limit&&a.age<end(a)-settle?n:0;
  }

  release(){
    const p=this.s.player,a=p.flip,n=this.ready(a);
    if(!n||a.lock)return;
    p.flip={...a,lock:n,at:a.age};
    sound('twins-latch');
  }

  // Keep the arc and the rotation on the same clock as the returning wisp.
  // Replace the record each tick so earlier Rewind frames remain independent.
  ride(dt){
    const s=this.s,p=s.player,a={...p.flip},duration=end(a);
    const at=Math.min(a.age+dt,duration);
    if(!a.lock&&s.ui.cutting){
      const last=this.ready(a);
      const spin=Math.min(at,duration-settle)-Math.max(a.age,wind);
      a.turn+=Math.max(0,spin)/laps[a.max];
      if(!last&&this.ready(a))sound('twins-turn');
    }
    a.age=at;p.flip=a;
    const t=at/duration,h=104+9*a.max;
    const y=s.terrain.anchorAt(p.x)-2-4*h*t*(1-t);
    p.velocityY=(y-p.y)*1000/Math.max(1,dt);
    p.y=y;
    // Cross the ground once and let the normal contact path restore the
    // runner's wings, slide, boot effects and jump availability.
    if(at>=duration){p.y+=3;p.velocityY=355;}
  }

  land(){
    const s=this.s,p=s.player,a=p.flip,b=s.campaign.guardian;
    const n=a.lock?(b?Math.min(b.hp,a.lock):a.base+a.lock):0;
    if(n&&b)p.flipImpact={at:s.elapsed,hits:n};
    if(b){
      b.hp-=n;p.flipDamage=(p.flipDamage||0)+n;
      if(n){
        const heart=this.f.currentHeart(b);
        s.puff(heart.x,heart.y,gold,14);
      }
      b.ms=0;
      this.f.finishCast(b,true);
      if(b.phase==='recover'&&n)b.phase='struck';
    }else if(n){
      s.coinCount+=n;s.goldCollected+=n;
      p.twinFinishes=(p.twinFinishes||0)+1;
      p.twinGold=(p.twinGold||0)+n;
      p.flipGold=(p.flipGold||0)+a.lock;
    }
    delete p.flip;
    s.puff(p.x,p.y-4,n?gold:ice,n?16:8);
    s.trailCounter(n?'wheel-hit':'twins-crack',n?'Frost Flip ×'+a.lock+' · '+
      (b?n+' damage':'+'+n+' Gold'):'Ice shattered · Release on gold');
  }

  cue(){
    const s=this.s,a=s.player.flip,n=this.ready(a),b=s.campaign.guardian;
    if(a.lock)return {text:'Landing ×'+a.lock};
    if(a.age>=end(a)-settle)return {text:'Missed landing'};
    if(!s.ui.cutting)return {text:'Hold Cut to spin',control:'attack'};
    const amount=b?Math.min(n,b.hp):n+a.base;
    return {text:n?'Release Cut · '+amount+(b?' damage':' Gold'):'Hold Cut · '+a.max+(a.max===1?' turn':' turns'),
      option:n?(n<a.max?'Or risk another turn':'Last turn'):'Release on gold',control:'attack'};
  }

  angle(a){
    if(a.lock)return tau*(a.turn+(a.lock-a.turn)*clamp((a.age-a.at)/150));
    return tau*a.turn;
  }

  // Keep both the blade grip and the boots attached to the painted tuck.
  pose(body,weapon){
    const s=this.s,p=s.player,a=p.flip;
    if(!body?.visible||s.reducedMotion)return;
    const angle=this.angle(a),x=p.x,y=p.y-47,cos=Math.cos(angle),sin=Math.sin(angle);
    for(const part of [body,weapon]){
      if(!part?.visible)continue;
      const dx=part.x-x,dy=part.y-y;
      part.setPosition(x+cos*dx-sin*dy,y+sin*dx+cos*dy).setRotation(part.rotation+angle);
    }
  }

  impact(g,b){
    const s=this.s,p=s.player,hit=p.flipImpact;
    const t=clamp((s.elapsed-hit.at)/.36),heart=this.f.currentHeart(b);
    const x=p.x+16,y=s.terrain.anchorAt(p.x)-4;
    for(let i=0;i<hit.hits;i++){
      const u=(i+1)/(hit.hits+1),dx=x+(heart.x-x)*u;
      const h=(y-heart.y)*u+18;
      const tip=y-h*(s.reducedMotion?1:1-.8*t*t);
      g.fillStyle(ink,.9*(1-t)).fillTriangle(dx-17,y,dx+21,y,dx+21,tip-5);
      g.fillStyle(ice,1-t).fillTriangle(dx-12,y,dx+16,y,dx+19,tip);
      g.fillStyle(white,1-t).fillTriangle(dx-12,y,dx,y,dx+19,tip);
    }
    g.lineStyle(4,gold,1-t).strokeCircle(heart.x,heart.y,s.reducedMotion?20:12+36*t);
  }

  draw(g){
    const s=this.s,p=s.player,a=p.flip,x=p.x,y=p.y-47;
    const angle=this.angle(a)+Math.PI/2,lit=this.ready(a)||a.lock;
    const color=a.lock?mint:lit?gold:ice,r=57;
    const floor=s.terrain.anchorAt(x),left=clamp(1-a.age/end(a));
    // Throw a fan of ice up from the takeoff point, then draw the
    // shrinking landing shadow on the surface below the boots.
    if(!s.reducedMotion&&a.age<380){
      const t=a.age/380;
      for(let i=-3;i<=3;i++){
        const tip=x-44*t+i*16*t;
        const height=(68-10*Math.abs(i))*Math.sin(Math.PI*t);
        g.fillStyle(i%2?ice:white,1-t).fillTriangle(x-11+i*4,floor,x+i*4,floor,tip,floor-height);
      }
    }
    g.fillStyle(ink,.78).fillEllipse(x,floor,96,10);
    g.fillStyle(color,1).fillEllipse(x,floor,90*left,5);
    const arc=(width,tint,from,to)=>g.lineStyle(width,tint,1).beginPath().arc(x,y,r,from,to).strokePath();
    arc(6,ink,0,tau);arc(2,ice,0,tau);
    arc(9,ink,Math.PI/2-tau*limit,Math.PI/2+tau*limit);
    arc(5,a.lock?mint:gold,Math.PI/2-tau*limit,Math.PI/2+tau*limit);
    const px=x+r*Math.cos(angle),py=y+r*Math.sin(angle);
    g.fillStyle(ink,1).fillCircle(px,py,10).fillStyle(color,1).fillCircle(px,py,7);
    g.fillStyle(white,1).fillCircle(px-1,py-2,3);
    // A pair of ticks marks the exact entry and exit of the scoring arc.
    for(const sign of [-1,1]){
      const edge=Math.PI/2+sign*limit*tau,u=Math.cos(edge),v=Math.sin(edge);
      g.lineStyle(3,white,1).lineBetween(x+u*(r-6),y+v*(r-6),x+u*(r+6),y+v*(r+6));
    }
    for(let i=0;i<a.max;i++){
      const dx=x+(i-(a.max-1)/2)*17,dy=y-62;
      g.fillStyle(ink,1).fillCircle(dx,dy,8);
      g.fillStyle(i<(a.lock||this.ready(a)||Math.floor(a.turn))?gold:0x486079,1).fillCircle(dx,dy,5);
    }
  }
}
