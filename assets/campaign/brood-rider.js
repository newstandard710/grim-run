// The shell is a one-way landing surface only for jumps begun during this pin.
// Distance along the arena and balance on the shell are separate coordinates.
// Keep both on the boss as numbers so Rewind never shares a mutable ride.
const height=96, rail=34;
const ink=0x211523, mint=0x97f7da, gold=0xffc36e, ivory=0xfff3cd;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const sound=(id,side=0)=>window.GRIM_ACTION_AUDIO?.play('rider-'+id,side*.65);

export class BroodRider {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  get run(){return this.f.campaign.hard?720:880;}
  get turn(){return 460+this.run;}
  get finish(){return this.turn+360+this.run;}
  get duration(){return this.finish+800;}

  jump(b){
    if(b.phase==='pinned'&&!b.cuts)b.mountAt=b.ms;
  }

  floor(b){return this.s.terrain.anchorAt(b.standX)-height;}

  land(b,from,to,priorY,y){
    if(b.phase!=='pinned'||b.mountAt==null||b.cuts)return;
    const s=this.s,p=s.player,top=this.floor(b);
    if(priorY>top||y<top||p.holdSlide||p.attackMs||p.airTuck)return;
    const x=from+(to-from)*(top-priorY)/(y-priorY||1);
    const dx=x-this.f.world(b,b.landing);
    if(Math.abs(dx)>rail+10)return;
    b.phase='broodRide';b.ms=0;b.rideStart=b.landing;
    b.rideSide=b.landing<.5?1:-1;b.facing=b.rideSide;
    b.lean=dx/(rail+10)*.28;b.power=1;b.podMs=0;
    delete b.mountAt;
    p.rides=(p.rides||0)+1;
    this.seat(b,p);
    sound('mount',b.facing);
    s.puff(p.x,top,mint,8);
    return top;
  }

  seat(b,p,width=this.s.width){
    const {left,span}=this.f.bounds(b,width);
    p.x=left+Math.max(0,Math.min(span,b.landing*span+rail*b.lean));
  }

  // Sample Cut on press. A turn or a slip during blade windup can't change
  // the promised damage. The blow itself still needs a real Scythe contact.
  arm(b){
    b.strikeSwing=this.s.swingSequence;
    b.strikeAt=b.ms;
  }

  step(b,previous){
    const s=this.s,p=s.player;
    if(b.strikeAt!=null){
      if(b.ms-b.strikeAt>=300)this.drop(b,0);
      return;
    }
    const first=t=>clamp((t-460)/this.run);
    const last=t=>clamp((t-this.turn-360)/this.run);
    const a=first(b.ms),z=last(b.ms);
    const out=a-first(previous),back=z-last(previous);
    // Lean into each acceleration. Integrate only the part of the frame
    // inside a dash. A grace beat at each turn lets a thumb cross the stick.
    b.lean+=1.7*s.ui.arenaDirection*(out+back)-1.5*b.rideSide*(out-back);
    const far=b.rideSide>0?.82:.18;
    b.landing=b.rideStart+(far-b.rideStart)*ease(a)-b.rideSide*.64*ease(z);
    this.seat(b,p);
    if(Math.abs(b.lean)>=1){this.drop(b,0);return;}
    if(previous<this.turn&&b.ms>=this.turn){
      b.power=2;b.facing=-b.rideSide;sound('turn',b.facing);
    }
    if(previous<this.finish&&b.ms>=this.finish){
      b.power=3;sound('ready');
      s.puff(p.x,p.y,gold,8);
    }
  }

  cut(b,hits){
    const s=this.s,p=s.player;
    if(b.strikeSwing!==s.swingSequence)return;
    // The anchored silk loop rises beside the hand, mirrored by the arena.
    if(hits({x:p.x+33,y:p.y-102,width:50,height:74}))this.drop(b,b.power);
  }

  drop(b,power){
    const s=this.s,p=s.player,damage=Math.min(b.hp,power);
    b.hp-=damage;
    if(damage){
      p.rideDamage=(p.rideDamage||0)+damage;
      b.lastSwing=s.swingSequence;
      b.cuts++;
      sound('strike');
    }else sound('slip');
    b.rideHit=damage;
    b.phase=b.hp?'buck':'fall';b.ms=0;b.podMs=0;
    delete b.strikeAt;delete b.strikeSwing;
    p.grounded=false;p.coyoteMs=0;p.jumpsUsed=1;p.jumpAgeMs=250;
    p.velocityY=damage?-210:-90;
    s.puff(p.x,p.y,damage?gold:ivory,damage?14:5);
    if(!b.hp)window.GRIM_ACTION_AUDIO?.play('guardian-brood-fall');
  }

  draw(g,b,p,caption){
    const s=this.s,x=p.x,y=p.floor-height;
    if(b.phase==='pinned'&&!b.cuts){
      if(b.mountAt==null&&this.f.duration(b)-b.ms<600)return caption;
      const crown=p.bottom-p.h;
      for(const [w,color] of [[6,ink],[2.5,mint]]){
        g.lineStyle(w,color,1).lineBetween(x-rail,crown,x+rail,crown);
        for(const d of [-1,1])g.lineBetween(x,crown-22,x+d*9,crown-13);
      }
      return b.mountAt!=null?'LAND ON THE SHELL':'HOLD UP TO RIDE · OR CUT';
    }
    if(b.phase==='buck'||b.phase==='fall'&&b.rideHit!=null){
      if(!b.rideHit)return 'THROWN OFF';
      const t=clamp(b.ms/390);
      for(let i=0;i<b.rideHit;i++){
        const a=x+(i-(b.rideHit-1)/2)*22;
        g.lineStyle(5,gold,1-t).lineBetween(a+22,y-19,a-20,p.floor-32);
        g.lineStyle(2,ivory,1-t).lineBetween(a+22,y-19,a-20,p.floor-32);
      }
      return 'BROOD RIDER  −'+b.rideHit;
    }
    if(b.phase!=='broodRide')return caption;
    // Ground grit trails the moving legs and settles during the turn.
    const age=b.power===1?b.ms-460:b.ms-this.turn-360;
    if(!s.reducedMotion&&b.power<3&&age>=0&&age<this.run){
      for(let i=0;i<6;i++){
        const t=(age/320+i/6)%1;
        const at=x-b.facing*(45+60*t),h=(9+6*(i%3))*4*t*(1-t);
        g.fillStyle(i%2?0x998494:ivory,.68*(1-t)).fillEllipse(at,p.floor-4-h,8-4*t,4);
      }
    }
    const color=b.power===3?gold:mint;
    const ready=b.power===3, tx=s.player.x+b.facing*54,ty=y-55;
    for(const [w,tint] of [[5,ink],[2,color]]){
      g.lineStyle(w,tint,.94).lineBetween(x,y+16,tx,ty+11).strokeEllipse(tx,ty,16,24);
      g.lineBetween(x-rail,y+7,x+rail,y+7);
    }
    for(const d of [-1,1]){
      g.fillStyle(0xff997d,1).fillTriangle(x+d*rail,y+1,x+d*rail,y+13,x+d*(rail-5),y+7);
    }
    g.fillStyle(ink,1).fillCircle(x+b.lean*rail,y+7,6);
    g.fillStyle(ivory,1).fillCircle(x+b.lean*rail,y+7,4);
    for(let i=0;i<3;i++){
      const a=x+(i-1)*17;
      g.fillStyle(ink,1).fillCircle(a,y+32,7);
      g.lineStyle(1.5,gold,1).strokeCircle(a,y+32,5);
      if(i<b.power)g.fillStyle(gold,1).fillCircle(a,y+32,4);
    }
    if(ready){
      const left=clamp((this.duration-b.ms)/800);
      g.lineStyle(3,gold,1).beginPath().arc(tx,ty,18,-Math.PI/2,(2*left-.5)*Math.PI).strokePath();
      return 'CUT NOW  ×3';
    }
    for(const dx of [44,55]){
      const at=x+dx*b.facing;
      for(const [w,tint] of [[6,ink],[3,mint]])g.lineStyle(w,tint,1).beginPath()
        .moveTo(at,y-1).lineTo(at+b.facing*7,y+7).lineTo(at,y+15).strokePath();
    }
    return (b.facing>0?'LEAN RIGHT':'LEAN LEFT')+'  ·  CUT ×'+b.power;
  }
}
