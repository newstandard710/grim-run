// Beneath the planted hand, the floor stays solid and the arm becomes a
// ceiling. All positions are relative to the same hand used by the climb.
const mint=0x85ffdf,gold=0xffcf58,hot=0xff8747,ivory=0xfff3cf,ink=0x201923;
const clamp=t=>Math.max(0,Math.min(1,t));
const sound=name=>window.GRIM_ACTION_AUDIO?.play('anvil-'+name);
const rise=24,hood=79;
const face=rise+hood;
const reach=31,late=14;

export class AnvilRun {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  enter(b){
    const s=this.s,p=s.player,dx=p.x-b.handX;
    if(b.boarded||!p.grounded||!p.sliding||s.graveRush||dx < -18||dx>8)return false;
    b.phase='anvil';b.ms=0;b.scrollRate=this.f.campaign.hard?.44:.38;
    b.anvil=true;b.firstRivet=false;b.anvilHits=0;b.impactAt=null;
    sound('lift');
    return true;
  }

  // A short tap and a long press both reach the underside. The lit strip
  // leaves room for the horizontal travel of the slowest rising tap.
  rivet(b,second){return second?b.shoulderX:b.elbowX-(b.hinge?5:22);}

  ready(b,second){
    const p=this.s.player,d=this.rivet(b,second)-p.x;
    return b.phase==='anvil'&&p.grounded&&(second||!b.firstRivet)&&d<=reach&&d>=-late;
  }

  cue(b){
    if((b.phase==='plant'||b.phase==='bridge')&&!b.boarded&&this.s.player.grounded&&
       this.s.player.x<=b.handX+8)return {text:'Jump on or slide under'};
    if(b.phase!=='anvil')return;
    const second=b.firstRivet||this.s.player.x>this.rivet(b,false)+reach;
    if(this.ready(b,second))return {text:b.firstRivet?'Jump · smash gold!':'Jump · hit the rivet',control:'jump'};
    if(!second)return {text:'Jump under each rivet'};
    return {text:b.firstRivet?'One hit · aim for gold':'Aim for the last rivet'};
  }

  finish(b){
    b.phase=!b.hp?'fall':b.anvilHits?'struck':'recover';
    b.ms=0;b.scrollRate=b.hp?.42:.31;b.missed=!b.anvilHits;
    if(!b.hp)window.GRIM_ACTION_AUDIO?.play('guardian-basalt-fall');
  }

  step(b){
    const s=this.s,p=s.player,y=this.f.floor();
    // Resolve the first upward crossing, then kick the boots back down.
    // Even a miss rebounds, so a held Jump can't skim along the ceiling.
    if(!p.grounded&&p.velocityY<0&&p.y<=y-rise){
      p.y=y-rise;p.velocityY=182;p.jumpHeld=false;p.hovering=false;
      p.hoverPressKind='none';p.airTuck=false;
      const second=p.x>b.elbowX+reach,x=this.rivet(b,second);
      if(Math.abs(x-p.x)<=reach&&(second||!b.firstRivet)){
        const linked=second&&b.firstRivet;
        const damage=Math.min(b.hp,linked?3:1);
        b.hp-=damage;b.anvilHits+=damage;
        p.anvilDamage=(p.anvilDamage||0)+damage;
        b.impactX=x;b.impactY=y-face;b.impactAt=s.elapsed;
        b.hitPart='rivet';
        s.puff(x,y-face,linked?gold:mint,linked?18:10);
        sound(linked?'smash':'strike');
        if(!second)b.firstRivet=true;
        if(!b.hp||second)return this.finish(b);
      }else{
        s.puff(p.x,y-face,hot,4);
        sound('glance');
      }
    }
    if(p.x>b.shoulderX+reach)this.finish(b);
  }

  // Register the moving stone arm to the same ceiling the hood meets.
  lift(b){
    const t=clamp((this.s.player.x-b.handX+18)/64);
    return t*(1-clamp(b.phase==='anvil'?0:b.ms/460));
  }

  draw(g,b){
    const s=this.s,y=this.f.floor(),a=b.handX;
    if(!b.anvil){
      if(b.boarded||!['plant','bridge'].includes(b.phase)||s.player.x>a+8)return;
      g.lineStyle(6,ink).lineBetween(a-39,y-3,a+22,y-3);
      g.lineStyle(2,mint).lineBetween(a-39,y-4,a+22,y-4);
      for(let i=-2;i<=1;i++){
        const x=a+15*i;
        g.lineStyle(3,mint).lineBetween(x-4,y-17,x+2,y-12).lineBetween(x+2,y-12,x-4,y-7);
      }
      return;
    }
    const age=b.impactAt==null?1:s.elapsed-b.impactAt;
    if(b.phase==='anvil'){
      const top=y-face-25,load=this.lift(b);
      const first=this.rivet(b,false),last=this.rivet(b,true);
      if(b.firstRivet){
        const u=clamp(age/.28),end=first+(last-first)*u;
        let x=first,h=top;
        for(let i=1;i<=9;i++){
          const next=first+(last-first)*i/9,tip=top-(i%2?5:0)-(i%3)*2;
          g.lineStyle(5,ink).lineBetween(x,h,next,tip);
          if(end>x)g.lineStyle(2,i%2?hot:gold).lineBetween(x,h,Math.min(end,next),tip);
          x=next;h=tip;
        }
        g.fillStyle(ivory).fillCircle(end,top,4);
      }
      for(const second of [false,true]){
        const x=second?last:first;
        if(!second&&b.firstRivet)continue;
        const lit=this.ready(b,second),color=second&&b.firstRivet?gold:mint;
        const past=s.player.x>x+reach;
        const rim=past?0x967f77:color;
        const h=y-face+(1-load)*42;
        // A flanged iron pin, with a matching launch strip at boot level.
        g.fillStyle(ink).fillRoundedRect(x-9,h-36,18,30,3);
        g.fillStyle(0x83533e).fillRect(x-7,h-34,14,25);
        g.fillStyle(0xd69455).fillRect(x-5,h-34,6,23);
        g.lineStyle(2,0x533631).lineBetween(x-7,h-20,x+7,h-26).lineBetween(x-7,h-26,x+7,h-32);
        g.fillStyle(ink).fillRoundedRect(x-22,h-13,44,15,5);
        g.fillStyle(0x745041).fillRoundedRect(x-20,h-11,40,11,3);
        g.lineStyle(2,0xd6a66e).lineBetween(x-18,h-10,x+17,h-10);
        g.lineStyle(3,rim).lineBetween(x-18,h-2,x+18,h-2);
        for(const side of [-1,1])g.fillStyle(0xffdf9c).fillCircle(x+side*15,h-7,1.5);
        g.fillStyle(lit?ivory:rim).fillTriangle(x-7,h-9,x+7,h-9,x,h-2);
        if(past)continue;
        const l=x-reach,r=x+late;
        g.lineStyle(9,ink).lineBetween(l,y,r,y);
        g.lineStyle(lit?5:2,rim).lineBetween(l,y,r,y);
        for(const side of [l,r])g.lineStyle(2,ivory).lineBetween(side,y-6,side,y+4);
        for(let i=0;i<(lit?2:1);i++){
          const k=h+12+i*9;
          g.lineStyle(6,ink).lineBetween(x-9,k+6,x,k).lineBetween(x,k,x+9,k+6);
          g.lineStyle(3,lit?ivory:rim).lineBetween(x-9,k+6,x,k).lineBetween(x,k,x+9,k+6);
        }
      }
    }
    if(age>=0&&age<.42){
      const t=age/.42,x=b.impactX,h=b.impactY,r=s.reducedMotion?27:12+t*42;
      g.lineStyle(4,b.anvilHits>1?gold:mint,1-t).strokeCircle(x,h,r);
      if(!s.reducedMotion)for(let i=-3;i<=3;i++){
        const dx=i*(5+t*14),dy=(1-t)*t*(210-9*i*i);
        g.lineStyle(4,i%2?ivory:hot,1-t).lineBetween(x+dx,h-dy,x+dx*.88,h-dy+10);
      }
    }
  }
}
