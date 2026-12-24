// Zero is the bottom of the ring. Positive turns carry the shard left.
// The spike crown cuts the circle open, so a reversal retraces the same arc.
const tau=2*Math.PI,spike=.435,windup=310;
const gold=0xffbf43,mint=0x74ffdd,ivory=0xfff4c3,ink=0x201a2d,red=0xff6458;
const point=(x,y)=>({x,y});
const sound=id=>window.GRIM_ACTION_AUDIO?.play(id);
const road={0:1,4:2,9:3};
const left=1,right=2;

export class OrbitBreak {
  constructor(owner){this.owner=owner;this.s=owner.scene;}
  get stone(){return this.s.player.stone;}
  marked(){
    const a=this.stone;
    return a.boss||!!road[a.index];
  }
  ready(){
    const s=this.s,p=s.player,a=p.stone,b=s.campaign.guardian;
    return a.phase==='bounce'&&!a.diving&&!p.grounded&&!s.graveRush&&a.age<=480&&
      (!a.boss||b.phase==='stagger'&&b.hp>0);
  }
  swing(){
    const s=this.s,a=this.stone,b=s.campaign.guardian;
    if(!this.marked()||s.graveRush||a.orbitSwing===s.swingSequence)return;
    if(a.phase==='orbit'){
      a.orbitSwing=s.swingSequence;
      a.dir*=-1;
      a.turned=a.age;
      sound('sling-cast');
      return;
    }
    if(!this.ready())return;
    // The rebound has already paid and stopped the cast. An airborne Cut
    // spends the optional dive, never that first Gold or point of damage.
    const count=a.boss?Math.min(b.hp,s.campaign.hard?4:3):road[a.index];
    if(a.boss){b.phase='orbit';b.ms=0;b.cast=false;b.flash=0;}
    Object.assign(a,{phase:'orbit',start:s.elapsed,age:0,turn:0,dir:1,orbitSwing:s.swingSequence,
      pins:count===1?right:left|right,count,broken:0,
      period:a.boss&&s.campaign.hard?1860:2180,
      limit:a.boss?5800:count===3?4800:2750});
    s.puff(s.player.x+34,s.player.y-50,mint,7);
    sound('sling-hook');
  }

  pin(side){
    const a=this.stone;
    // The closer pin can be taken on the return trip. On the last climb
    // the first side lights again after the runner clears both sides.
    const near=a.boss&&a.high?right:left;
    return (side===left?1:-1)*(side===near?.135:.195);
  }
  cue(){
    const s=this.s,p=s.player,a=this.stone;
    if(a.phase==='glide'&&!p.grounded&&!p.hovering&&this.owner.pass.approachMs()<=this.owner.pass.takeoff()+110&&
      !(p.jumpHeld&&p.hoverBudgetMs>0))return {text:'Land on gold · then Cut'};
    if(this.ready()&&!p.attackCooldownMs)
      return {text:a.paired?'Cut to orbit · Slide to dive':'Cut to orbit',control:'attack'};
    if(a.phase!=='orbit')return;
    const ahead=a.pins&(a.dir===1?left:right);
    if(p.attackCooldownMs>0&&!ahead)return {text:'Steer clear of spikes'};
    if(!ahead)return {text:'Cut to reverse · avoid spikes',control:'attack'};
    return {text:a.pins===(left|right)?'Break both · Cut reverses':'Keep going · hit gold'};
  }

  step(){
    const s=this.s,p=s.player,a=p.stone,b=s.campaign.guardian;
    const age=Math.min(a.limit,(s.elapsed-a.start)*1000);
    const from=a.turn;
    a.turn+=a.dir*Math.max(0,age-Math.max(windup,a.age))/a.period;
    a.age=age;
    if(s.graveRush)return this.finish('Left the ring');
    // Sweep the travelled arc, including the last fraction before timeout.
    // Scalar masks keep previously captured Rewind frames independent.
    for(const side of [left,right]){
      if(!(a.pins&side))continue;
      const t=this.pin(side);
      if((t-from)*(t-a.turn)>0)continue;
      a.pins^=side;
      a.broken++;a.hitAt=age;a.hitTurn=t;
      const {x,y}=this.frame().at(t);
      s.puff(x,y,gold,10);
      if(a.boss){
        b.hp--;b.flash=220;
        p.orbitDamage=(p.orbitDamage||0)+1;
        s.trailCounter('guardian-stone-crack','Orbit Break · '+a.broken+' damage');
      }else{
        s.coinCount++;s.goldCollected++;
        p.orbitGold=(p.orbitGold||0)+1;
        s.trailCounter('stone-seal','Orbit Break · +'+a.broken+' Gold');
      }
      if(a.broken===a.count)return this.finish();
      if(!a.pins)a.pins=side===left?right:left;
    }
    if(Math.abs(a.turn)>=spike)return this.finish('Spikes');
    if(age>=a.limit)this.finish('Ring faded');
  }

  finish(reason){
    const s=this.s,p=s.player,a=p.stone,b=s.campaign.guardian;
    const {x,y}=this.frame().at(a.turn);
    s.puff(x,y,reason?red:mint,reason?8:15);
    if(a.boss){
      b.phase='stagger';b.ms=0;b.lastSwing=s.swingSequence;
    }
    delete p.stone;
    if(reason)s.trailCounter('stone-skim',reason+(a.broken?' · '+a.broken+(a.boss?' damage':' Gold'):' · rebound kept'));
    else sound('sling-split');
  }

  frame(){
    const s=this.s,p=s.player;
    const x=p.x+Math.min(132,s.width*.38),y=s.terrain.anchorAt(p.x)-96;
    const radius=Math.min(68,s.width*.19);
    const at=(turn,r=radius)=>point(x-r*Math.sin(turn*tau),y+r*Math.cos(turn*tau));
    return {x,y,radius,at};
  }

  mark(g,x,y){
    g.lineStyle(7,ink).strokeEllipse(x,y+17,46,21);
    g.lineStyle(2.5,mint).strokeEllipse(x,y+17,46,21);
    g.fillStyle(ivory).fillCircle(x+22,y+14,4);
  }

  draw(g){
    const s=this.s,a=this.stone,{x,y,radius,at}=this.frame();
    const line=(points,w,c,opacity=1)=>g.lineStyle(w,c,opacity).strokePoints(points,false);
    const arc=(lo,hi,r,w,c,alpha=1)=>{
      const n=Math.max(2,Math.ceil(Math.abs(hi-lo)*64)),points=[];
      for(let i=0;i<=n;i++)points.push(at(lo+(hi-lo)*i/n,r));
      line(points,w,c,alpha);
    };
    // A bronze setting on the moving fist. Its inner rim counts down,
    // while the outer channel and teeth show exactly where the shard runs.
    g.fillStyle(ink,a.boss?.37:.62).fillCircle(x,y,radius);
    if(!a.boss){
      // The six broken faces follow the brass seam of the original cap.
      for(let i=0;i<6;i++){
        const u=i/6,v=(i+1)/6;
        const face=[at(u,38),at(v,38),at(v,23),at(u,23)];
        g.fillStyle([0x69617b,0x494462,0x988674,0xb09f87,0x7c7388,0x494462][i]).fillPoints(face,true);
        g.lineStyle(2.5,ink).strokePoints(face,true);
        line(face.slice(0,2),1,ivory,.65);
      }
    }
    g.lineStyle(12,ink,.94).strokeCircle(x,y,radius);
    g.lineStyle(2,0xbe966d).strokeCircle(x,y,radius+5);
    arc(-spike,spike,radius,2,ivory,.8);
    arc(-.5,.5-a.age/a.limit,radius-11,3,a.age>a.limit-800?red:mint);
    for(let i=-2;i<=2;i++){
      const t=.5+i*.029;
      const tooth=[at(t-.017,radius+8),at(t,radius-14),at(t+.017,radius+8)];
      g.fillStyle(red).fillPoints(tooth,true);
      line(tooth,2,ivory);
    }
    for(let i=0;i<a.count;i++){
      const u=x+12*(i-(a.count-1)/2);
      g.fillStyle(ink).fillCircle(u,y,6);
      g.fillStyle(i<a.broken?gold:0x645b73).fillCircle(u,y,4);
    }
    for(const side of [left,right]){
      if(!(a.pins&side))continue;
      const {x:u,y:v}=at(this.pin(side));
      const diamond=[point(u-11,v),point(u,v-15),point(u+11,v),point(u,v+15)];
      g.fillStyle(gold).fillPoints(diamond,true);
      g.lineStyle(4,ink).strokePoints(diamond,true);
      g.fillStyle(ivory).fillTriangle(u-8,v,u,v-11,u,v+2);
      g.fillStyle(0xc35f28).fillTriangle(u,v,u+8,v,u,v+11);
    }
    const t=a.turn,k=a.dir,q=at(t);
    if(!s.reducedMotion){
      arc(t-k*.085,t,radius,9,mint,.34);
      if(a.hitAt!=null&&a.age-a.hitAt<270){
        const u=(a.age-a.hitAt)/270,h=at(a.hitTurn);
        g.lineStyle(4,gold,1-u).strokeCircle(h.x,h.y,12+24*u);
      }
    }
    const tip=t+k*.076;
    const arrow=[at(tip-k*.019,radius+6),at(tip),at(tip-k*.019,radius-6)];
    line(arrow,8,ink);line(arrow,4,mint);
    const shard=[at(t+k*.034),at(t-k*.008,radius-11),at(t-k*.025),at(t-k*.008,radius+11)];
    g.fillStyle(mint).fillPoints(shard,true);
    g.lineStyle(3,ink).strokePoints(shard,true);
    g.fillStyle(ivory).fillTriangle(shard[0].x,shard[0].y,shard[1].x,shard[1].y,q.x,q.y);
    if(a.turned!=null&&a.age-a.turned<160)g.lineStyle(2,mint).strokeCircle(q.x,q.y,15);
  }
}
