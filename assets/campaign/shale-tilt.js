// A hooked skystone becomes a roller. Positions and velocity are in percent
// of a half slab, so turning the phone never changes the stopping distance.
const trail={0:[48],3:[46,-54],8:[72,-66,43]};
const normal=[62,-28,-70,42],hard=[26,72,-28,-68,48];
const acceleration=120,speed=86,drop=420,exit=420;
const ink=0x171425,slate=0x48435d,mint=0x78ffdc,gold=0xffba39,ivory=0xfff4ca,red=0xff7060;
const unit=t=>Math.min(1,Math.max(0,t));
const play=id=>window.GRIM_ACTION_AUDIO?.play(id);
const stop=a=>a.pos+a.velocity*Math.abs(a.velocity)/(2*acceleration);

export class ShaleTilt {
  constructor(scene){this.s=scene;}
  get a(){return this.s.player.stone;}
  get course(){
    const a=this.a;
    return a.boss?(this.s.campaign.hard?hard:normal):trail[a.index];
  }
  target(i){return this.course[i]*this.a.mirror;}

  marked(){return this.s.campaign.shaleTilt&&!!this.course;}

  available(){
    const s=this.s;
    return this.a.phase==='aim'&&this.marked()&&
      s.player.grounded&&!s.graveRush&&!s.lowProfile;
  }

  begin(){
    if(!this.available())return false;
    const s=this.s,a=this.a;
    // Keep the captured throw and its spent low pickup. It no longer counts
    // as a missed Sling shot. Only scalar fields enter the Rewind history.
    s.player.slingCatches--;
    const mirror=a.boss&&s.campaign.guardian.pass>2?-1:1;
    Object.assign(a,{phase:'tilt',start:s.elapsed,age:0,pos:0,velocity:0,paid:0,mirror,
      slope:this.course.length===1?-1:mirror,limit:drop+(a.boss?9100:3000+this.course.length*1700)});
    play('stone-lift');
    s.refreshTrailFeedback();
    return true;
  }

  reverse(){
    const a=this.a;
    if(a.end!=null)return;
    a.slope=-a.slope;
    a.tipped=a.age;
    this.s.refreshTrailFeedback();
  }

  // Show the turn *before* contact. On the long slab the stone has to
  // coast through the outer crystal while already climbing uphill.
  advice(){
    const a=this.a,d=a.slope;
    const reach=(stop(a)-a.pos)*d;
    // An outward roll can still collect every remaining crystal on that
    // side. Warn only if an unavoidable fall would leave one behind.
    if(Math.abs(stop(a))>=100){
      const dir=Math.sign(a.velocity);
      for(let j=a.paid;j<this.course.length;j++){
        const previous=j===a.paid?a.pos:this.target(j-1);
        if((this.target(j)-previous)*dir<0)return 'lost';
      }
      return 'coast';
    }
    let i=a.paid;
    if((this.target(i)-a.pos)*d<0){
      if(reach<0&&(this.target(i)-stop(a))*d>=0)return 'coast';
      return 'tip';
    }
    while(i+1<this.course.length&&(this.target(i+1)-this.target(i))*d>0)i++;
    if(i+1<this.course.length&&reach>0&&(stop(a)-this.target(i))*d>=0)return 'brake';
    return 'roll';
  }

  cue(){
    const s=this.s,a=this.a;
    if(a.end!=null)return {text:a.loss||'Slab cleared'};
    const action=this.advice();
    if(action==='lost')return {text:'Too late to brake'};
    if(s.player.attackCooldownMs&&a.age<drop)return {text:'Stone dropping'};
    if(action==='brake')return {text:'Cut now · brake',control:'attack'};
    if(action==='tip')return {text:a.slope<0?'Cut · tip right':'Cut · tip left',control:'attack'};
    if(action==='coast')return {text:'Let it coast'};
    return {text:'Roll through gold',option:a.paid?'':'Cut to reverse'};
  }

  step(){
    const s=this.s,p=s.player,a=this.a,b=s.campaign.guardian;
    if(a.end!=null){
      if(a.age-a.end<exit)return;
      if(a.boss){
        b.cast=false;b.ms=0;b.cuts=0;b.lastSwing=s.swingSequence;
        b.phase=a.paid?'stagger':b.follow?'link':'open';
        if(a.paid)b.follow='';
      }
      delete p.stone;
      const reward=a.paid?(a.boss?a.paid+' damage':'+'+a.paid+' Gold'):'No crystals';
      s.trailCounter(a.paid?'sling-split':'stone-skim',(a.loss||'Shale Tilt')+' · '+reward);
      return;
    }
    const elapsed=Math.min(a.limit,Math.max(drop,a.age));
    let dt=(elapsed-(a.lastRoll??drop))/1000;
    a.lastRoll=elapsed;
    // Integrate exactly to each turning point and speed cap. A near-edge
    // crystal can be crossed twice inside one frame, but only pays once.
    while(dt>1e-9){
      const d=a.slope,v=a.velocity*d,goal=v<0?0:speed;
      const span=v>=speed?dt:Math.min(dt,(goal-v)/acceleration);
      const next=Math.min(goal,v+acceleration*span);
      const from=a.pos;
      a.pos+=d*(v+next)*span/2;
      a.velocity=next*d;
      dt-=span;
      const target=this.target(a.paid);
      if((target-from)*(target-a.pos)<=0){
        a.paid++;a.hitAt=a.age;a.hitPos=target;
        if(a.paid===this.course.length||b?.hp===1)a.end=a.age;
        if(a.boss){
          b.hp--;b.flash=210;p.tiltDamage=(p.tiltDamage||0)+1;
          s.trailCounter('guardian-stone-crack','Shale Tilt · '+a.paid+' damage');
        }else{
          s.coinCount++;s.goldCollected++;p.tiltGold=(p.tiltGold||0)+1;
          s.trailCounter('stone-seal','Shale Tilt · +'+a.paid+' Gold');
        }
        if(a.end!=null)return;
      }
      if(Math.abs(a.pos)>=100){
        a.loss='Over the edge';a.end=a.age;play('stone-skim');return;
      }
    }
    if(a.age>=a.limit){a.loss='Time up';a.end=a.age;}
  }

  draw(g){
    const s=this.s,a=this.a,p=s.player,still=s.reducedMotion;
    const w=Math.min(134,s.width*.26),x=Math.min(p.x+w+48,s.cameraX+s.width-w-18);
    const y=p.y-Math.min(118,s.height*.32);
    const t=a.end==null?0:unit((a.age-a.end)/exit);
    const angle=a.slope*.21*(still||a.tipped==null?1:2*unit((a.age-a.tipped)/118)-1);
    const cos=Math.cos(angle),sin=Math.sin(angle);
    const at=(u,v=0)=>({x:x+cos*u*w/100-sin*v,y:y+cos*v+sin*u*w/100});
    const polygon=(c,points,alpha=1)=>g.fillStyle(c,alpha).fillPoints(points,true);
    const line=(c,width,points,alpha=1)=>g.lineStyle(width,c,alpha).strokePoints(points,false);
    const ready=a.end==null&&this.advice()==='brake';
    const color=ready?gold:mint;
    // A cast-iron fulcrum, a chain to the Scythe and a chipped shale deck.
    const foot=p.y-8;
    for(const [width,c] of [[5,ink],[2,color]]){
      g.lineStyle(width,c,.9).lineBetween(p.x+15,p.y-48,x,y+12);
      g.lineStyle(width,c).lineBetween(x-26,foot,x+26,foot);
    }
    g.fillStyle(ink,.92).fillTriangle(x-22,foot,x,y-6,x+22,foot);
    g.fillStyle(slate).fillTriangle(x-17,foot-3,x,y+8,x+5,foot-3);
    for(const side of [-1,1]){
      g.lineStyle(2,0xba9363).lineBetween(x+side*18,foot-3,x,y+10);
    }
    const rim=[at(-100),at(100),at(95,14),at(70,17),at(24,14),at(0,19),at(-44,16),at(-94,14)];
    polygon(ink,rim);g.lineStyle(5,ink).strokePoints(rim,true);
    for(let i=-100;i<100;i+=20){
      polygon((i/20)%2?0x59536d:0x827986,[at(i),at(i+20),at(i+14,12),at(i+6,10)]);
      line(0xbfb3a0,1,[at(i,3),at(i+6,9),at(i+12,8)]);
    }
    line(color,3,[at(-99),at(99)]);
    for(const side of [-1,1]){
      for(const c of [90,97])line(red,3,[at(side*c,3),at(side*(c-5),12)]);
      const q=at(side*100);
      g.fillStyle(red).fillCircle(q.x,q.y,3);
    }
    g.fillStyle(ink).fillCircle(x,y+10,12).lineStyle(2,color).strokeCircle(x,y+10,10);
    const d=a.slope;
    g.fillStyle(color).fillTriangle(x+d*6,y+10,x-d*4,y+4,x-d*4,y+16);
    // Only the bright crystal is solid. The empty sockets preview the return.
    for(let i=this.course.length-1;i>=a.paid;i--){
      const u=this.target(i),live=i===a.paid;
      const q=at(u,-13),r=live?9:5;
      const shard=[{x:q.x-r,y:q.y},{x:q.x,y:q.y-r*1.5},{x:q.x+r,y:q.y},{x:q.x,y:q.y+r*1.5}];
      g.lineStyle(5,ink).strokePoints(shard,true);
      polygon(live?gold:ink,shard);
      if(live)polygon(ivory,[shard[0],shard[1],q]);
      g.lineStyle(live?2:1.5,live?ivory:0xc3af94).strokePoints(shard,true);
    }
    if(!t){
      const to=Math.min(100,Math.max(-100,stop(a)));
      if(Math.abs(to-a.pos)>8){
        const q=at(to,-34);
        for(const [width,c] of [[5,ink],[2,color]]){
          line(c,width,[at(a.pos,-34),q]);
          line(c,width,[at(to,-40),at(to,-28)]);
        }
      }
      g.fillStyle(ink).fillRoundedRect(x-48,foot-14,96,9,4);
      g.fillStyle(a.limit-a.age<1200?red:mint).fillRect(x-45,foot-11,90*(1-a.age/a.limit),3);
    }
    const q=at(a.pos,-13),fall=!still&&a.loss==='Over the edge'?t:0;
    const k=still?1:unit(a.age/drop);
    const cx=q.x*k+(p.x+52)*(1-k)+a.slope*fall*26;
    const cy=q.y*k+(p.y-70)*(1-k)-58*Math.sin(k*Math.PI)+fall*fall*106;
    const r=12*(still?1:1-t*.45);
    const ball=Array.from({length:9},(_,i)=>{
      const z=i*Math.PI*2/9+(still?0:a.pos*w/1200);
      return {x:cx+r*Math.cos(z),y:cy+r*Math.sin(z)};
    });
    g.lineStyle(5,ink,1-t).strokePoints(ball,true);
    for(let i=0;i<9;i++)polygon([0x887898,0x544664,0xceb7a5][i%3],[{x:cx,y:cy},ball[i],ball[(i+1)%9]],1-t);
    g.lineStyle(2,color,1-t).strokePoints(ball,true);
    g.fillStyle(ink,1-t).fillCircle(cx,cy,5).fillStyle(color,1-t).fillCircle(cx,cy,2);
    if(a.hitAt!=null){
      const v=unit((a.age-a.hitAt)/360),h=at(a.hitPos,-13);
      g.lineStyle(3,ivory,1-v).strokeCircle(h.x,h.y,still?16:10+24*v);
      if(!still&&v<1){
        const tx=a.boss?p.x+Math.min(327,s.width*.38):p.x;
        const ty=a.boss?p.y-Math.min(438,s.height*.885)*.61:p.y-54;
        for(let i=-2;i<=2;i++){
          const dx=h.x+(tx-h.x)*v+i*8*Math.sin(v*Math.PI);
          const dy=h.y+(ty-h.y)*v-(48-i*9)*Math.sin(v*Math.PI);
          g.fillStyle(i?gold:ivory,1-v*.5).fillTriangle(dx-4,dy,dx+4,dy+3,dx,dy-7);
        }
      }
    }
  }
}
