// Glassfall uses the same local units for the swinging weight, its flight
// and each pane. Camera movement and screen rotation only change the projection.
import {clearGlass} from './glass-twin.js?v=96a1b849ae0e';

const ink=0x17132d,mint=0x70ffe2,gold=0xffba46,pearl=0xfff8df,violet=0xbf98ff;
const sound=id=>window.GRIM_ACTION_AUDIO?.play(id);
const gravity=250,length=66,anchor=46,limit=7200;
const clamp=t=>Math.min(1,Math.max(0,t));

// Integrate one pendulum once at fixed 2 ms intervals. Reflecting the
// support flips both position and velocity. Don't integrate on render frames.
const angles=new Float64Array(limit/2+2);
const start=-Math.asin(anchor/length);
angles[0]=start;
angles[1]=start-.5*.002**2*gravity/length*Math.sin(start);
for(let i=1;i<angles.length-1;i++)
  angles[i+1]=2*angles[i]-angles[i-1]-.002**2*gravity/length*Math.sin(angles[i]);

export function swing(side,ms){
  const t=Math.min(limit,ms)/2,i=Math.floor(t),u=t-i;
  const angle=angles[i]+u*(angles[i+1]-angles[i]);
  const w=(angles[i+1]-angles[i])/.002+(.001-.002*u)*gravity/length*Math.sin(angle);
  const dx=length*Math.sin(angle),y=length*Math.cos(angle);
  return {x:side*(anchor+dx),y,vx:side*y*w,vy:-dx*w};
}

// A pane breaks as the tip crosses its top face. The moving pane must
// meet the tip at impact, not where it was when the player cut the chain.
const rows=[[],[[85,134,30]],[[73,99,23],[103,155,23]],
  [[64,94,21],[50,129,21],[35,164,21]],
  [[67,86,20],[55,113,20],[44,140,20],[33,167,20]]];
const paneX=(a,i,ms)=>a.sign*(rows[a.n][i][0]+
  (a.n>=3&&i===a.n-1?14*Math.sin(ms*Math.PI/1100):0));
const fall=(o,t)=>({x:o.x+o.vx*t,y:o.y+o.vy*t+.5*gravity*t*t});
const crossing=(o,y)=>(Math.sqrt(o.vy*o.vy+2*gravity*(y-o.y))-o.vy)/gravity;

export function trace(a){
  const at=a.drop??a.ms;
  const o=swing(a.side,at-a.began);
  const panes=rows[a.n].map(([,y,r],i)=>{
    const t=crossing(o,y),ms=at+t*1000,x=paneX(a,i,ms);
    return {x,y,r,ms,hit:Math.abs(o.x+o.vx*t-x)<=r};
  });
  return {o,panes,total:panes.filter(q=>q.hit).length};
}

export class Glassfall {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  offered(){
    const s=this.s,p=s.player,c=this.f.campaign,b=c.guardian,h=b||p;
    if(!c.glassfall||!h.glassCount||h.stolenLight||h.hookSpent||s.graveRush||
      s.bullets.some(v=>!v.dead&&v.kind==='prism'&&v.campaignTarget))return false;
    if(b)return b.mirrorDuel&&b.phase==='facet'&&b.chainStart!=null&&!b.hit&&b.hp>0;
    return p.prismPhase==='open'&&!p.prismRepeat&&
      (p.nextPrism<=2||p.nextPrism===s.forestRoute.prisms.length);
  }

  // Only the idle middle stance is free. A high or low swing still belongs
  // to Glass Twin. Require a new blade through the link after the beam ends.
  catch(hits){
    const s=this.s,p=s.player,c=this.f.campaign,b=c.guardian;
    if(!this.offered()||!p.grounded||p.sliding||p.holdSlide||p.onSoulPlatform||
        !(s.swingSequence>(b?b.chainStart:p.glassStart)))return false;
    const x=p.x+66,y=s.terrain.anchorAt(p.x)-73;
    if(!hits({x:x-17,y:y-23,width:34,height:46}))return false;
    const n=b?Math.min(b.hp,c.hard?4:3):p.nextPrism===1?1:p.nextPrism===2?2:3;
    p.glassfall={n,sign:(b?b.high:n===2)?-1:1,ms:0,side:0,hits:0};
    clearGlass(b||p);
    if(b){b.phase='glassfall';b.ms=0;}
    else{p.prismPhase='glassfall';p.prismMs=0;}
    s.puff(x,y,mint,9);sound('glass-link');
    s.refreshTrailFeedback();
    return true;
  }

  press(cut){
    const p=this.s.player,a=p.glassfall;
    if(a.drop!=null||a.closed!=null)return false;
    if(!a.side){
      p.glassfall={...a,side:cut?1:-1,began:a.ms};
      sound('hook-cut');
    }else if(cut){
      p.glassfall={...a,drop:a.ms};
      sound('sling-hook');
    }else{
      // Rehang without resetting the countdown, even after a wrong turn.
      p.glassfall={...a,side:0};
      sound('glass-link');
    }
    this.s.refreshTrailFeedback();
    return true;
  }

  cue(){
    const s=this.s,p=s.player,a=p.glassfall;
    if(!a){
      if(this.offered()&&p.attackCooldownMs<=0){
        const b=this.f.campaign.guardian;
        if((b?this.f.duration(b)-b.ms:1500-p.prismMs)<140)return;
        const ready=p.grounded&&!p.sliding&&!p.holdSlide;
        return {text:ready?'Cut the chain · Glassfall':'Stand and Cut for Glassfall',control:ready?'attack':'',sweep:true};
      }
      return;
    }
    if(a.closed!=null||a.drop!=null)return {text:a.closed!=null&&!a.hits?'Miss · try the next beam':''};
    if(!a.side)return {text:'Cut → right    Shoot ← left',control:a.sign>0?'attack':'crossbow'};
    const {total}=trace(a);
    if(total===a.n)return {text:'Cut now · ×'+total,control:'attack'};
    if(a.side!==a.sign)return {text:'Shoot to rehang',control:'crossbow'};
    if(total)return {text:'Cut for '+total+' or wait for '+a.n,control:'attack'};
    return {text:a.n>=3?'Wait for the backswing':'Cut when the path turns gold'};
  }

  step(dt){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    // Never mutate an earlier Rewind frame. Each pane has one crossing
    // and all crossings inside a long frame resolve in order.
    const prev=p.glassfall,a=p.glassfall={...prev,ms:prev.ms+dt};
    if(a.closed==null){
      if(a.drop!=null){
        const {panes}=trace(a);
        for(const q of panes){
          if(!q.hit||prev.ms>=q.ms||a.ms<q.ms)continue;
          a.hits++;a.impact=q.ms;
          if(b){
            b.hp--;p.glassfallDamage=(p.glassfallDamage||0)+1;
            s.trailCounter(b.hp?'guardian-prism-crack':'guardian-prism-break','Glassfall · −'+a.hits+' HP');
          }else{
            s.coinCount++;s.goldCollected++;p.glassfallGold=(p.glassfallGold||0)+1;
            s.trailCounter('glass-split','Glassfall · +'+a.hits+' Gold');
          }
        }
        if(a.ms>=panes.at(-1).ms)a.closed=panes.at(-1).ms;
      }else if(a.ms>=limit)a.closed=limit;
      if(a.closed!=null&&!a.hits)sound('flock-miss');
    }
    if(a.closed==null||a.ms-a.closed<430)return;
    delete p.glassfall;
    // The clean dodge already earned safety. A miss only spends the opening.
    if(b){b.phase=!b.hp?'fall':a.hits?'struck':'recover';b.ms=0;}
    else{p.prismPhase=null;p.prismMs=0;}
  }

  draw(g,target){
    const s=this.s,p=s.player,a=p.glassfall;
    if(!a){
      if(!this.offered()||!p.grounded||p.sliding)return;
      const x=p.x+66,y=s.terrain.anchorAt(p.x)-73;
      chain(g,x,y,target.x,target.y,mint);
      link(g,x,y,mint);
      return;
    }
    const scale=Math.max(.5,Math.min(1.42,(s.width-20)/314,(s.height-128)/195));
    const ox=s.cameraX+s.width*.5,oy=s.renderCameraY+
      (s.height<460?Math.max(75,(s.height-175*scale)/2):s.height*.46-80*scale);
    const aiming=a.drop==null,age=aiming?0:(a.ms-a.drop)/1000;
    const {o,panes,total}=a.side?trace(a):{o:swing(1,0),total:0};
    const tip=fall(o,age),col=total===a.n?gold:mint;
    g.save().translateCanvas(ox,oy).scaleCanvas(scale,scale);
    const rim=[[-149,5],[-119,-19],[119,-19],[149,5],[149,152],[115,182],[-115,182],[-149,152]].map(([x,y])=>({x,y}));
    g.fillStyle(ink,.81).fillPoints(rim,true);
    for(const d of [-1,1]){
      g.fillStyle(0x674589,.4).fillTriangle(119*d,-19,149*d,5,143*d,59);
      g.fillStyle(0x366383,.53).fillTriangle(149*d,152,115*d,182,143*d,116);
      g.lineStyle(1,mint,.42).lineBetween(d*149,5,d*96,-12).lineBetween(d*149,152,d*94,177);
      for(let j=-1;j<=1;j++){
        const x=142*d,y=81+j*13,k=j?3:5;
        g.fillStyle(j?violet:pearl,.72).fillTriangle(x-k,y,x,y-k-2,x+k,y).fillTriangle(x-k,y,x,y+k+2,x+k,y);
      }
    }
    g.lineStyle(1.5,violet,.85).strokePoints(rim,true);
    if(aiming){
      const left=clamp(1-a.ms/limit);
      g.lineStyle(4,left<.2?0xff785a:mint).lineBetween(-119,-19,-119+238*left,-19);
      for(const d of [-1,1]){
        const x=d*anchor;
        if(!a.side||a.side===d){
          chain(g,x,0,o.x,o.y-16,pearl);
          link(g,x,0,a.side?col:violet);
        }
        if(!a.side){
          const c=d===a.sign?gold:violet;
          g.lineStyle(3,c).lineBetween(40*d,42,84*d,42);
          g.fillStyle(c).fillTriangle(92*d,42,79*d,34,79*d,50);
        }
      }
    }
    if(a.side){
      const end=Math.min(crossing(o,175),aiming?Infinity:age);
      for(let t=aiming?0:Math.max(0,end-.26);t<=end;t+=.047){
        const pt=fall(o,t);
        if(Math.abs(pt.x)<145)g.fillStyle(col,.95).fillCircle(pt.x,pt.y,aiming?2:3);
      }
    }
    rows[a.n].forEach(([,y,r],i)=>{
      const x=paneX(a,i,a.ms),q=panes?.[i],lit=q?.hit;
      if(!aiming&&lit&&a.ms>=q.ms){
        const u=clamp((a.ms-q.ms)/360);
        if(u<1){
          g.lineStyle(3,gold,1-u).strokeCircle(q.x,y,s.reducedMotion?16:9+31*u);
          for(let j=0;j<9&&!s.reducedMotion;j++){
            const angle=j*Math.PI*2/9,dx=q.x+Math.cos(angle)*(6+u*44),dy=y+Math.sin(angle)*u*29+17*u*u;
            g.fillStyle(j%2?mint:gold,1-u).fillTriangle(dx-5,dy,dx+3,dy-5,dx+1,dy+6);
          }
        }
        return;
      }
      const color=lit?gold:violet;
      if(a.n>=3&&i===a.n-1){
        const mid=a.sign*rows[a.n][i][0];
        g.lineStyle(2,pearl,.46).lineBetween(mid-14-r,y+5,mid+14+r,y+5);
      }
      g.fillStyle(ink).fillRoundedRect(x-r-2,y-2,2*r+4,12,4);
      g.fillStyle(color,lit?1:.68).fillRoundedRect(x-r,y,2*r,7,2);
      g.lineStyle(2,pearl).lineBetween(x-r,y,x+r,y);
      g.lineStyle(2,ink).beginPath().moveTo(x-6,y).lineTo(x+1,y+4).lineTo(x-2,y+8).strokePath();
      if(lit)g.lineStyle(2,gold).strokeCircle(q.x,y,11);
    });
    if(a.closed==null&&Math.abs(tip.x)<149){
      const {x,y}=tip;
      g.save().translateCanvas(x,y);
      g.fillStyle(ink).fillTriangle(-17,-19,17,-19,0,3).fillTriangle(-17,-19,0,-34,17,-19);
      g.fillStyle(col).fillTriangle(-14,-18,14,-18,0,0).fillTriangle(-14,-18,0,-31,14,-18);
      g.fillStyle(0x352861,.55).fillTriangle(-14,-18,-4,-17,0,0).fillTriangle(4,-17,14,-18,0,0);
      g.fillStyle(pearl).fillTriangle(-14,-18,0,-31,-5,-18).fillTriangle(0,-31,5,-18,12,-18);
      g.lineStyle(1.5,pearl).beginPath().moveTo(-14,-18).lineTo(-4,-17).lineTo(0,0).lineTo(4,-17).lineTo(14,-18).strokePath();
      g.fillStyle(ink).fillCircle(0,-19,5);
      g.fillStyle(col).fillCircle(0,-19,3);
      g.restore();
    }
    g.restore();
    if(a.impact!=null&&a.ms-a.impact<320){
      const u=(a.ms-a.impact)/320,q=panes.find(q=>q.ms===a.impact);
      g.lineStyle(s.reducedFlashes?2:4,gold,1-u).lineBetween(ox+scale*q.x,oy+scale*q.y,target.x,target.y);
      g.lineStyle(3,mint,1-u).strokeCircle(target.x,target.y,s.reducedMotion?21:14+30*u);
    }
  }
}

function chain(g,x,y,u,v,c){
  const n=Math.max(1,Math.round(Math.hypot(u-x,v-y)/8));
  g.save().translateCanvas(x,y).rotateCanvas(Math.atan2(v-y,u-x));
  const step=Math.hypot(u-x,v-y)/n;
  g.lineStyle(6,ink,.9).lineBetween(0,0,n*step,0);
  for(let i=0;i<n;i++){
    if(i%2)g.lineStyle(2,c).lineBetween(i*step-1,0,i*step+step+1,0);
    else g.lineStyle(1.6,c).strokeEllipse((i+.5)*step,0,step+1,4);
  }
  g.restore();
}

function link(g,x,y,c){
  g.fillStyle(ink).fillCircle(x,y,12);
  g.lineStyle(3,c).strokeCircle(x,y,9);
  g.lineStyle(2,pearl).lineBetween(x-6,y+6,x+6,y-6);
}
