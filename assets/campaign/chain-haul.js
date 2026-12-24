// The winch and the returning shocks share the slab's clock. One link of
// travel fills a socket. Clamping the drum stops both gain and kickback.
const link=820, warning=530, cast=180, rush=350;
const ink=0x211926, brass=0xc97f3b, hot=0xff5935, gold=0xffcc54, mint=0x7ff5df, white=0xfff4d7;
const clamp=x=>Math.max(0,Math.min(1,x));
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);
const load=h=>Math.floor(h.travel/link);
const danger=h=>h.pulls[h.next]-h.ms<=warning;
const limit=h=>h.capacity*link+630*h.pulls.length+280;

export class ChainHaul {
  constructor(fight){this.s=fight.scene;}

  ready(){
    const s=this.s,p=s.player,r=p.slab;
    return s.campaign.chainHaul&&r?.targets&&p.holdSlide&&!s.graveRush&&
      !r.wheel&&!r.haul&&!r.release&&s.gunCooldownMs<=0;
  }

  shoot(){
    if(!this.ready())return false;
    const s=this.s,p=s.player,r=p.slab,b=s.campaign.guardian;
    // Only the three marked crossings and the final split of a punch
    // carry a winch. The last crossing teaches the short double pull.
    const pulls=b?(b.pass%2?[1510,2410,4010]:[1480,3060,3940]):
      r.left===s.forestRoute.gaps[0].x?[1500]:
      r.left===s.forestRoute.gaps[1].x?[1480,2850]:[1510,2410,4010];
    p.slab={...r,haul:{start:p.x,travel:0,ms:-cast,next:0,pulls,capacity:pulls.length+1}};
    play('bow-shot');
    return true;
  }

  cut(){
    const p=this.s.player,r=p.slab,h=r.haul;
    if(h.finish!=null||!load(h))return;
    p.slab={...r,haul:{...h,finish:p.x,flight:0}};
    play('fault-snap');
  }

  move(r,dt){
    const s=this.s,p=s.player,h={...r.haul};
    // Replace both objects. A suspended run or Rewind frame can point to
    // the previous instant on either side of a tug, Cut or impact.
    p.slab={...r,haul:h};
    if(h.finish!=null){
      h.flight+=dt;
      const t=clamp(h.flight/rush);
      p.x=h.finish+(r.right-h.finish)*t*t;
      if(t===1)this.land(r,h);
      return;
    }
    const before=h.ms,old=load(h),end=limit(h);
    h.ms=Math.min(end,before+dt);
    const pull=h.pulls[h.next],braced=p.holdSlide;
    // Split the step at the instant of contact, including at low frame rates.
    const gain=until=>Math.max(0,until-Math.max(0,before));
    if(before<pull-warning&&danger(h))play('fault-sweep');
    if(h.ms>=pull){
      h.next++;
      h.blocked=braced;
      if(!braced){
        const sockets=Math.floor((h.travel+gain(pull))/link);
        h.travel=Math.max(0,sockets-1)*link+(h.ms-pull);
      }
      play(braced?'guardian-basalt-knock':'slab-land');
    }else if(!braced)h.travel=Math.min(link*h.capacity,h.travel+gain(h.ms));
    if(load(h)>old)play('slab-ring');
    p.x=h.start+(r.right-h.start)*.62*clamp(h.ms/end);
    if(h.ms>=end||load(h)===h.capacity){
      h.finish=p.x;h.flight=0;
      if(load(h))play('fault-snap');
    }
  }

  land(r,h){
    const s=this.s,p=s.player,b=s.campaign.guardian;
    delete p.slab;
    p.x=r.right;
    const n=r.boss?Math.min(load(h),b.hp):load(h);
    if(!n){
      s.trailCounter('slab-land','Chain Haul · release to reel');
      return;
    }
    if(r.boss){
      b.hp-=n;p.haulDamage=(p.haulDamage||0)+n;
      if(!b.hp){
        b.phase='fall';b.ms=0;b.hitPart='fist';b.scrollRate=.31;
        play('guardian-basalt-fall');
      }
    }else{
      s.coinCount+=n;s.goldCollected+=n;p.haulGold=(p.haulGold||0)+n;
    }
    p.slabImpact={boss:r.boss,x:p.x,at:s.elapsed,haul:n};
    s.puff(p.x+10,p.y-8,gold,7+3*n);
    s.trailCounter('slab-smash','Chain Haul · '+(r.boss?n+' damage':'+'+n+' Gold'));
  }

  cue(h){
    const held=this.s.player.holdSlide;
    if(h.finish!=null)return load(h)?'RAM ×'+load(h):'COASTING';
    if(danger(h))return held?'BRACED · HOLD':'HOLD SLIDE TO BRACE';
    if(!held&&h.blocked===false&&h.ms-h.pulls[h.next-1]<540)return 'SLIPPED · REELING';
    return held?'RELEASE TO REEL':'REELING · '+load(h)+' / '+h.capacity;
  }

  prompt(h,boss){
    const n=load(h),cut=n&&h.finish==null;
    const option=cut?'Cut for '+(boss?Math.min(n,boss.hp)+' damage':n+' Gold'):'';
    const control=h.finish!=null?'':danger(h)||this.s.player.holdSlide?'slide':cut?'attack':'';
    this.s.ui.showTrailFeedback(boss?'':this.cue(h),option,control);
  }

  draw(g,h){
    const s=this.s,p=s.player,n=load(h),held=p.holdSlide;
    const t=clamp((h.ms+cast)/cast),flight=clamp((h.flight||0)/rush);
    const age=h.ms-h.pulls[h.next-1],hit=age<270?1-age/270:0;
    const recoil=s.reducedMotion?0:hit*(h.blocked?-4:9);
    const length=1-h.travel/(link*h.capacity);
    const x=p.x+35,y=p.y-42,dx=(31+109*length+recoil)*t,dy=-(11+48*length)*t;
    const at=u=>[x+dx*u,y+dy*u+Math.sin(u*Math.PI)*(held?1:6)];
    const warn=danger(h),color=warn?held?mint:hot:gold;
    // Haul a claw of black basalt along the chain. The teeth on its jaw
    // close against the brake when the returning wave meets the drum.
    if(h.finish==null){
      const [a,b]=at(1);
      g.lineStyle(3,ink).lineBetween(x,y,...at(.5)).lineBetween(...at(.5),a,b);
      for(let i=0;i<Math.ceil(dx/9);i++){
        const [u,v]=at(i*9/dx),[l,m]=at(Math.min(1,(i*9+7)/dx));
        g.lineStyle(6,ink).lineBetween(u,v,l,m);
        g.lineStyle(i%2?2:4,i%2?white:brass).lineBetween(u,v,l,m);
      }
      g.fillStyle(ink).fillCircle(a,b,19);
      g.fillStyle(0x756077).fillTriangle(a-14,b-4,a+3,b-16,a+14,b+6);
      g.fillStyle(0x493547).fillTriangle(a-14,b-4,a+14,b+6,a-3,b+16);
      g.lineStyle(3,color).lineBetween(a-5,b-10,a+3,b-3).lineBetween(a+3,b-3,a-3,b+5).lineBetween(a-3,b+5,a+4,b+11);
      for(const side of [-1,1]){
        const u=a-17,v=b+side*13;
        g.lineStyle(4,brass).lineBetween(a-19,b,u,v).lineBetween(u,v,a+4,v+side*4);
        g.fillStyle(white).fillTriangle(a+3,v+side*6,a+3,v+side,a+13,v);
      }
      if(warn){
        const u=clamp((h.pulls[h.next]-h.ms)/warning),[ox,oy]=at(u);
        for(const w of [8,4])for(const j of [0,10]){
          const z=ox+j;
          g.lineStyle(w,w===8?ink:hot).lineBetween(z+4,oy-10,z-6,oy).lineBetween(z-6,oy,z+4,oy+10);
        }
      }
      if(hit){
        const r=s.reducedMotion?20:14+25*(1-hit);
        g.lineStyle(3,h.blocked?mint:hot,hit).strokeCircle(x,y,r);
        if(!h.blocked)g.lineBetween(x-12,y-12,x+12,y+12).lineBetween(x-12,y+12,x+12,y-12);
      }
      g.fillStyle(ink).fillCircle(x,y,14);
      g.lineStyle(3,held?mint:brass).strokeCircle(x,y,10);
      if(held){
        for(const i of [-1,1])g.fillStyle(mint).fillRect(x+3*i-1.5,y-5,3,10);
      }else{
        const angle=h.travel*.011,l=8*Math.cos(angle),m=8*Math.sin(angle);
        g.lineStyle(3,white).lineBetween(x-l,y-m,x+l,y+m);
      }
      // A shrinking line counts down the crossing independently of load.
      g.fillStyle(ink).fillRoundedRect(x-10,y+13,86,24,6);
      g.fillStyle(mint).fillRect(x-5,y+31,76*(1-clamp(h.ms/limit(h))),2);
    }else if(n&&!s.reducedMotion){
      // The broken links fly off as the ore folds into a battering ram.
      for(let i=0;i<5;i++){
        const u=(i+1)/6,[ax,ay]=at(u);
        const a=ax+flight*u*36,b=ay-flight*(i%2?43:19)+flight*flight*37;
        g.lineStyle(2,i%2?brass:white,1-flight).strokeCircle(a,b,3);
      }
      g.lineStyle(3,white,1-flight).lineBetween(x-16,y+10,x+26,y-28);
    }
    for(let i=0;i<h.capacity;i++){
      if(h.finish!=null&&i>=n)continue;
      const a=x+9+i*17-(9+i*17)*flight,b=y+22+flight*(i-(n-1)/2)*17;
      const r=6+flight*3;
      g.fillStyle(ink).fillCircle(a,b,r+2);
      g.lineStyle(1.5,i<n?gold:0xaa8691).strokeCircle(a,b,r);
      if(i<n){
        g.fillStyle(gold).fillTriangle(a-r,b,a,b-r,a+r,b).fillTriangle(a-r,b,a,b+r,a+r,b);
        g.fillStyle(white).fillTriangle(a-r,b,a,b-r,a,b);
      }else if(i===n){
        g.lineStyle(2,gold).beginPath().arc(a,b,r,-Math.PI/2,-Math.PI/2+Math.PI*2*(h.travel/link-n)).strokePath();
      }
    }
  }
}
