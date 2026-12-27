// The thrown crescent and the Reaper are the two ends of one cutting edge.
// All positions are world pixels from the planted boot, even after rotation.
const ink=0x150e24,ivory=0xfff8d7,gold=0xffcc54,mint=0x8affdc,red=0xff655b,lilac=0xd5bbff;
const clamp=t=>Math.max(0,Math.min(1,t));
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);
const flight=3400,windup=270,settle=540;
const flights={0:1,2:2,5:3};

// The same intersections drive the glow, the prompt and the strike. A red
// skull cuts the entire thread, even with a gold target closer to the player.
function thread(a,age){
  const t=clamp((age-windup)/flight);
  const dx=34+150*Math.sin(Math.PI*t);
  const masks=[];
  let caught=0,blocked=false;
  function mask(x,side,enter,leave,danger=false){
    // Slow down as the mask crosses the thread, then accelerate away.
    const offset=age<enter?16+(enter-age)*.10:age>leave?-16-(age-leave)*.10:
      16-32*(age-enter)/(leave-enter);
    const y=side*Math.max(-53,Math.min(53,offset));
    const inside=x<=dx&&Math.abs(y)<=16;
    if(inside){
      if(danger)blocked=true;
      else caught++;
    }
    masks.push({x,y,inside,danger});
  }
  mask(53,1,830,3020);
  if(a.n>1)mask(114,-1,1440,2750);
  if(a.n===3){
    mask(149,1,a.early?1460:1990,2630);
    if(a.early)mask(84,-1,2100,3030,true);
    else mask(84,-1,1060,1940,true);
  }
  return {dx,masks,caught,blocked,returning:t>.5};
}

export class GhostStep {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  offer(g){
    const s=this.s,p=s.player;
    if(!g||g.triedGhost||s.graveRush||!p.grounded||p.onSoulPlatform||p.hp<=0||
      s.bullets.some(b=>!b.dead&&b.campaignTarget))return;
    if(g.gatehouse){
      if(g.arena||g.phase!=='approach'||g.unlocked||p.x<g.standX-.5)return;
      return g.court===1?2:3;
    }
    if(g.phase==='seal')return flights[g.index];
  }

  cut(g,hits){
    const s=this.s,p=s.player;
    if(p.ghost)return true;
    if(!p.sliding)return;
    const n=this.offer(g);
    if(!n||!hits({x:p.x+35,y:p.y-54,width:32,height:46}))return;
    if(!g.gatehouse)g=p.gate={...g};
    g.triedGhost=true;g.phase='ghost';g.ms=0;
    p.ghost={origin:p.x,n,early:g.court===3,age:0};
    p.slideReleaseBufferMs=0;
    s.puff(p.x+51,p.y-31,mint,7);
    play('bell-snap');
    return true;
  }

  // Capture the visible line on the input frame, before world time advances.
  blink(){
    const s=this.s,p=s.player,a=p.ghost;
    if(a.at!=null||p.attackCooldownMs>0)return;
    const line=thread(a,a.age);
    const incomplete=s.campaign.guardian&&line.caught!==a.n;
    const gain=line.blocked||incomplete||a.age>=windup+flight?0:line.caught;
    p.ghost={...a,at:(s.campaign.guardian||p.gate).ms,dx:line.dx,gain};
    if(!gain){play('fracture-miss');return;}
    p.sliding=false;p.holdSlide=false;p.slideConsumed=false;p.slideReleaseBufferMs=0;
    s.swing();
    play('rush');
  }

  advance(g){
    const s=this.s,p=s.player,a=p.ghost;
    if(a.at==null){
      const age=g.ms*(s.campaign.hard?1.18:1);
      const line=thread(a,age);
      const lit=line.blocked?-1:line.caught;
      p.ghost={...a,age,lit};
      if(lit&&lit!==a.lit)play(lit<0?'guardian-gate-chain':'fracture-store');
      if(age>=windup+flight)this.blink();
      return;
    }
    const ms=g.ms-a.at;
    if(a.gain){
      const t=clamp(ms/160);
      const x=a.origin+a.dx*t*t*(3-2*t);
      if(t===1&&p.x!==x){
        s.puff(x,p.y-65,gold,12);
        play('guardian-gate-shatter');
      }
      g.standX=p.x=x;
      p.y=s.terrain.anchorAt(x);
    }
    if(ms<settle)return;
    delete p.ghost;
    g.ms=0;
    if(g.gatehouse){
      if(!a.gain){
        g.phase='approach';g.lockWaitMs=0;
        return;
      }
      g.unlocked=true;
      p.ghostHits=(p.ghostHits||0)+1;
      this.f.hitKeeper(g,g.anchor,p.y-108);
    }else if(a.gain){
      g.phase='passage';g.standX=Math.max(p.x,g.anchor+27);
      p.ghostGold=(p.ghostGold||0)+a.gain;
      s.coinCount+=a.gain;s.goldCollected+=a.gain;
      s.trailCounter('seal-break','Ghost Step · +'+a.gain+' Gold');
    }else{
      g.phase='seal';play('seal-open');
    }
  }

  prompt(){
    const s=this.s,p=s.player,a=p.ghost,g=s.campaign.guardian||p.gate;
    if(!a){
      if(!this.offer(g)||p.attackCooldownMs>0||(!g.gatehouse&&g.ms>1530))return;
      return {text:p.sliding?'Cut for Ghost Step':'Slide + Cut for Ghost Step',control:p.sliding?'attack':'slide'};
    }
    if(a.at!=null)return;
    const line=thread(a,a.age);
    if(line.blocked)return {text:a.early?'Red blocked the lock':'Wait for red to clear'};
    if(!line.caught)return {text:'Wait for gold'};
    if(g.gatehouse&&line.caught<a.n)return {text:'Wait for all '+a.n};
    return {text:'Cut to blink through '+line.caught,control:'attack'};
  }

  draw(g,fx){
    const s=this.s,p=s.player,a=p.ghost;
    if(!a){
      if(!this.offer(g)||(!g.gatehouse&&g.ms>1530))return;
      const x=p.x+51,y=s.terrain.anchorAt(p.x)-31;
      fx.lineStyle(2,mint,.7).lineBetween(x,y,g.anchor,y);
      fx.fillStyle(ink,.94).fillCircle(x,y,15);
      fx.lineStyle(2,mint).strokeCircle(x,y,15);
      crescent(fx,x,y,0,mint,10);
      return;
    }
    const x=a.origin,y=s.terrain.anchorAt(x)-69;
    const {dx,masks,caught,blocked,returning}=thread(a,a.age);
    const end=x+dx,done=a.at!=null;
    const t=done?clamp((g.ms-a.at)/settle):0;
    const color=blocked?red:caught?gold:mint;
    if(!done){
      fx.lineStyle(9,ink,.9).lineBetween(x+12,y,end,y);
      fx.lineStyle(4,color).lineBetween(x+12,y,end,y);
      fx.lineStyle(1,ivory).lineBetween(x+12,y,end,y);
      // Keep the skull silhouette visible as the tip crosses it on return.
      crescent(fx,end,y,s.reducedMotion?0:a.age*.009,color,19);
      const d=returning?-1:1;
      fx.lineStyle(2,mint).lineBetween(end-6*d,y+28,end+3*d,y+23).lineBetween(end+3*d,y+23,end-6*d,y+18);
    }
    for(const m of masks){
      const u=x+m.x,v=y+m.y;
      if(done&&a.gain&&m.inside&&p.x+36>=u){
        const r=s.reducedMotion?18:12+32*t;
        fx.lineStyle(3,gold,1-t).strokeCircle(u,v,r);
        fx.lineStyle(3,ivory,1-t).lineBetween(u-r,v+r,u+r,v-r);
      }else if(!done||t<.39)skull(fx,u,v,m);
    }
    if(!done)return 'GHOST STEP   '+(blocked?'×':caught)+' / '+a.n;
    if(a.gain){
      for(const d of [-1,1]){
        const h=s.reducedMotion?8:4+32*t;
        fx.lineStyle(5,gold,1-t).lineBetween(x,y+d*h,end,y-d*h);
        fx.lineStyle(2,ivory,1-t).lineBetween(x,y+d*h,end,y-d*h);
      }
      if(!g.gatehouse)return 'GHOST STEP · +'+a.gain+' GOLD';
      if(a.gain===a.n)return 'GHOST STEP · SEAL BROKEN';
    }
    return g.gatehouse?'LOCK HELD · SHOOT':'MISSED · SHOOT THE SEAL';
  }
}

function crescent(fx,x,y,angle,color,r){
  fx.fillStyle(ink).fillCircle(x,y,r);
  for(const d of [angle,angle+Math.PI]){
    fx.lineStyle(3,color).beginPath().arc(x,y,r-2,d,d+2.4).strokePath();
    fx.fillStyle(ivory).fillTriangle(x+(r-1)*Math.cos(d),y+(r-1)*Math.sin(d),
      x+(r-4)*Math.cos(d+.7),y+(r-4)*Math.sin(d+.7),x,y);
  }
  fx.fillStyle(color).fillCircle(x,y,3);
}

function skull(fx,x,y,{inside,danger}){
  const c=danger?red:inside?gold:lilac;
  fx.fillStyle(ink,.96).fillCircle(x,y,15);
  if(inside)fx.lineStyle(2,c).strokeCircle(x,y,15);
  fx.fillStyle(c).fillEllipse(x,y-2,19,16).fillRect(x-5,y+2,10,8);
  fx.fillStyle(ink).fillCircle(x-4,y-2,2.6).fillCircle(x+4,y-2,2.6);
  for(const d of [-1,1]){
    fx.fillStyle(ink).fillRect(x+2*d-1,y+6,2,4);
    if(danger)fx.fillStyle(red).fillTriangle(x+5*d,y-7,x+10*d,y-4,x+13*d,y-16);
  }
  if(danger&&inside)fx.lineStyle(3,red).lineBetween(x-12,y+12,x+12,y-12);
}
