import {wisp} from './frost-duel-art.js?v=23a1d6e87c4a';

// Length and distance use the same units. The arc ends exactly where the tip
// will land, even if the phone turns between letting go and striking the ice.
const rows=[[97],[60,159],[47,105,163],[68,112,161],[40,81,122,163]];
const fall=310, settle=235, limit=3600;
const ink=0x10203c, mint=0x87ffdf, blue=0x60c6ff, white=0xf5ffff, gold=0xffca52, red=0xff7765;
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);
const clamp=t=>Math.max(0,Math.min(1,t));
const tip=a=>a.pivot+a.dir*a.length;
const width=a=>a.track===0?22:16;
const present=(a,i)=>a.left&(1<<i);
const available=a=>rows[a.track].filter((_,i)=>present(a,i));
const shielded=(a,i)=>a.track>=2&&i===rows[a.track].length-2&&present(a,i+1);
const aim=a=>rows[a.track].findIndex((x,i)=>present(a,i)&&Math.abs(x-tip(a))<=width(a));
const ready=a=>{const i=aim(a);return i>=0&&!shielded(a,i);};

export class Icefall {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  track(){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    if(!this.f.campaign.icefall||p.icefall||p.hp<=0||!p.grounded||p.onSoulPlatform||
       p.twins||s.graveRush||p.attackCooldownMs>0)return;
    if(b)return b.wispDuel&&this.f.saw.available(b)?(s.campaign.hard?4:3):undefined;
    if(p.wispMs==null||p.wispMs>1050||p.icefallSpent===p.nextWisp||
       s.bullets.some(v=>!v.dead&&v.campaignTarget==='wisp'+p.nextWisp))return;
    // The Hard opening has one fewer solo wisp. The last two anchors
    // remain at 2340 and 3350 m on both routes.
    if(p.nextWisp===2)return 0;
    const left=s.forestRoute.wisps.length-p.nextWisp;
    if(left===2)return 1;
    if(left===0)return 2;
  }

  begin(){
    const s=this.s,p=s.player,b=this.f.campaign.guardian,track=this.track();
    if(track==null||!!b!==!!p.holdSlide)return false;
    if(b){b.phase='icefall';b.ms=0;}
    else{p.icefallSpent=p.nextWisp;p.wispMs=null;}
    p.icefall={track,pivot:0,dir:1,length:0,ms:0,left:(1<<rows[track].length)-1,paid:0};
    p.bufferJumpMs=0;
    s.puff(p.x+38,p.y-12,blue,7);
    sound('twins-rise');
    return true;
  }

  // Rewind holds shallow copies of player fields. Replace records on both
  // input and simulation ticks. Only an actual release commits the fall.
  release(){
    const p=this.s.player,a=p.icefall;
    if(a.fall!=null)return;
    p.icefall={...a,fall:0};
    sound('wheel-bend');
  }

  step(dt,b){
    const s=this.s,p=s.player,old=p.icefall,a=p.icefall={...old};
    if(a.fall==null){
      a.ms+=dt;
      if(s.ui.cutting)a.length+=dt*.098;
      if(!ready(old)&&ready(a))sound('twins-latch');
      const reach=Math.max(...available(a).map(x=>(x-a.pivot)*a.dir));
      if(a.length>reach+width(a)+5||a.ms>=limit){
        // No automatic hits from an interruption while the tip was lined up.
        a.expired=true;
        this.release();
      }
      return;
    }
    a.fall+=dt;
    if(old.fall<fall&&a.fall>=fall)this.impact(a,b);
    if(b&&a.hit)a.recoil=1-clamp((a.fall-fall)/settle);
    if(a.fall<fall+settle)return;
    if(a.hit&&a.left&&(!b||b.hp)){
      const pivot=rows[a.track][a.index];
      const dir=available(a).some(x=>(x-pivot)*a.dir>0)?a.dir:-a.dir;
      p.icefall={track:a.track,pivot,dir,length:0,ms:0,left:a.left,paid:a.paid};
      sound('twins-turn');
      return;
    }
    delete p.icefall;
    if(b){
      b.ms=0;b.phase=!b.hp?'fall':a.paid?'struck':'recover';
      if(!b.hp)sound('guardian-frost-break');
    }else if(!a.paid&&a.track){
      // Practice is safe. A later whiff gives the wisp its complete
      // windup back, with Shoot and the original dodge still available.
      p.wispMs=0;p.roadDodgeCalled=false;
      sound(p.nextWisp%2?'wisp-low':'wisp-high');
    }
    const result=a.paid?'Icefall · '+(b?a.paid+' damage':'+'+a.paid+' Gold'):
      a.blocked?'Shield · Reach past it':a.expired?'Icefall · Too late':'Icefall · Aim the tip';
    s.trailCounter(a.paid?'twins-gold':'wisp-pass',result);
  }

  impact(a,b){
    const s=this.s,p=s.player,{x,y,unit}=this.span();
    a.index=aim(a);
    a.blocked=a.index>=0&&!!shielded(a,a.index);
    a.hit=!a.expired&&a.index>=0&&!a.blocked;
    s.puff(x+tip(a)*unit,y,a.hit?gold:blue,a.hit?14:7);
    if(!a.hit){sound('twins-crack');return;}
    a.left&=~(1<<a.index);
    if(b){
      const n=Math.min(b.hp,a.left?1:2);
      b.hp-=n;a.paid+=n;
      p.icefallDamage=(p.icefallDamage||0)+n;
      const heart=this.f.currentHeart(b);
      s.puff(heart.x,heart.y,gold,n===2?19:10);
      sound('guardian-frost-crack');
    }else{
      a.paid++;s.goldCollected++;s.coinCount++;
      p.icefallGold=(p.icefallGold||0)+1;
      sound('wheel-hit');
    }
  }

  cue(){
    const a=this.s.player.icefall;
    if(a.fall!=null)return {text:a.hit?'Icefall ×'+a.paid:a.blocked?'Shield blocked it':a.expired?'Ice cracked':'Icefall'};
    const shield=rows[a.track].some((_,i)=>shielded(a,i));
    const option=shield?'Reach past red':a.dir<0?'Back to the left':a.track>=3?'Last hit deals two':'Tip hits only';
    if(!this.s.ui.cutting)return {text:'Hold Cut to grow',control:'attack',option};
    if(ready(a))return {text:'Release Cut now',control:'attack',option};
    return {text:shielded(a,aim(a))?'Keep holding':'Release on gold',option};
  }

  span(){
    const s=this.s,p=s.player;
    return {x:p.x+38,y:s.terrain.anchorAt(p.x)-(s.width<s.height?38:23),
      unit:Math.min(1.12,(s.width*.60-44)/190,(s.height*.79-78)/190)};
  }

  draw(g,b){
    const s=this.s,a=s.player.icefall,{x,y,unit}=this.span(),row=rows[a.track];
    const cx=x+a.pivot*unit,r=a.length*unit,dx=a.dir,landing=cx+dx*r;
    const fraction=clamp((a.fall||0)/fall),angle=fraction*fraction*Math.PI/2;
    const lit=a.hit||(!a.expired&&ready(a)),color=lit?gold:mint;
    const line=(x1,y1,x2,y2,w,tint,alpha=1)=>g.lineStyle(w,tint,alpha).lineBetween(x1,y1,x2,y2);
    const time=s.steadyCues?0:s.elapsed;
    // A dark ledge separates the live targets from snow and boss effects.
    line(x-8,y+5,x+row.at(-1)*unit+15,y+5,10,ink,.92);
    line(x-8,y+2,x+row.at(-1)*unit+15,y+2,2,blue);
    for(const [i,pos] of row.entries()){
      if(!present(a,i))continue;
      const tx=x+pos*unit,guard=shielded(a,i),hot=lit&&aim(a)===i;
      const tint=guard?red:hot?gold:blue;
      const half=width(a)*unit;
      line(tx-half,y+4,tx+half,y+4,5,tint);
      g.fillStyle(ink,.97).fillCircle(tx,y-5,14);
      wisp(g,tx,y-5,'halo',10,time,false);
      g.lineStyle(hot?3:1.6,tint).strokeCircle(tx,y-5,13);
      if(guard){
        g.fillStyle(ink).fillTriangle(tx-16,y-16,tx-16,y+6,tx-6,y-5);
        line(tx-16,y-17,tx-16,y+6,5,red);
        line(tx-16,y-17,tx-7,y-20,4,red);
      }
      if(hot)g.fillStyle(gold).fillTriangle(tx-6,y-29,tx+6,y-29,tx,y-21);
    }
    if(a.fall==null){
      for(let t=0;t<1.56;t+=8/Math.max(8,r)){
        const u=cx+dx*r*Math.sin(t),v=y-r*Math.cos(t);
        g.fillStyle(ink,.8).fillCircle(u,v,2.7).fillStyle(color).fillCircle(u,v,1.5);
      }
      line(landing,y+10,landing,y+17,5,ink);
      line(landing,y+10,landing,y+17,3,color);
    }
    if(fraction<1){
      const u=dx*Math.sin(angle),v=-Math.cos(angle),tx=cx+u*r,ty=y+v*r;
      const wx=-v*7,wy=u*7,mx=cx+u*r*.58,my=y+v*r*.58;
      // Two facets share a bright ridge. The actual point, never the
      // shaft, is what can pierce a wisp.
      line(cx,y,tx,ty,9,ink);
      g.fillStyle(color).fillTriangle(cx,y,mx+wx,my+wy,tx,ty);
      g.fillStyle(lit?0xe17e2b:0x338bdb).fillTriangle(cx,y,mx-wx,my-wy,tx,ty);
      line(cx,y,tx,ty,2,white);
    }else{
      const fade=1-clamp((a.fall-fall)/settle);
      line(cx,y,landing,y,7,color,fade);
      g.lineStyle(3,a.hit?gold:blue,fade).strokeCircle(landing,y,s.reducedMotion?15:12+19*(1-fade));
      if(a.hit&&b){
        const heart=this.f.currentHeart(b);
        line(landing,y,heart.x,heart.y,6,ink,fade);
        line(landing,y,heart.x,heart.y,3,gold,fade);
      }
    }
    g.fillStyle(ink).fillCircle(cx,y,11);
    g.lineStyle(2.5,color).beginPath().arc(cx,y,10,-Math.PI/2,Math.PI*(1.5-2*clamp(a.ms/limit))).strokePath();
    g.fillStyle(white).fillTriangle(cx-dx*3,y-5,cx-dx*3,y+5,cx+dx*5,y);
  }
}
