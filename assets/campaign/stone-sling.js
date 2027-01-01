import {Millstone} from './millstone.js?v=dc9ae2726068';
import {ShaleTilt} from './shale-tilt.js?v=2fd746152d06';

// The sight and the projectile share one vertical scale. Keep only numbers
// on the stone so pause, Rewind and rotation preserve the exact shot.
const ink=0x21192b,light=0xfff5cf,mint=0x7cffe1,brass=0xffb64c;
const clamp=t=>Math.max(0,Math.min(1,t));
const point=(x,y)=>({x,y});
const low=51,high=144,limit=1850,flight=270;
const play=name=>window.GRIM_ACTION_AUDIO?.play('sling-'+name);

export class StoneSling {
  constructor(pass){this.pass=pass;this.s=pass.s;this.tilt=new ShaleTilt(pass.s);this.mill=new Millstone(pass.s);}
  get stone(){return this.s.player.stone;}

  ready(){
    const s=this.s,p=s.player,ms=this.pass.remaining();
    // Contact is later than the press. Leave at least one full 30 Hz
    // frame between the last highlighted input and a shoulder collision.
    const rate=p.slowMs>0?s.powerManager.slowEffect().multiplier:1;
    const lead=(this.stone.high?610:675)-190*(1-rate);
    return p.grounded&&!p.attackCooldownMs&&!s.graveRush&&!s.lowProfile&&ms<=lead&&ms>=375;
  }
  hook(hits){
    const s=this.s,p=s.player,a=p.stone,b=s.campaign.guardian;
    if(a?.phase!=='glide'||!p.grounded||s.lowProfile||s.graveRush)return false;
    // Portrait compresses distant stones into the visible lane. A swing
    // still has to wait until the cast reaches the near part of its path.
    if(this.pass.remaining()>650)return false;
    const dx=this.pass.dx(),y=p.y-this.pass.top();
    // Include the small brass loop riveted to the incoming edge.
    if(dx<=0||!(hits({x:p.x+dx-32,y,width:64,height:32})||
      hits({x:p.x+dx-57,y:y+5,width:25,height:22})))return false;
    a.phase='aim';a.sling=true;a.start=s.elapsed;a.age=0;
    a.hookX=dx;a.hookHeight=this.pass.top()-16;
    // First practice shot is low, second shot high. The paired caps offer
    // both. Higher caps start at the top and sweep down.
    a.descending=!!a.high;
    p.slingCatches=(p.slingCatches||0)+1;
    if(a.boss){
      b.phase='sling';b.ms=0;b.hit=true;
    }else{
      const coin=s.coins.find(c=>c.kind==='low'&&c.x===a.x);
      if(coin)coin.taken=true;
    }
    s.puff(p.x+dx-22,y+14,mint,8);
    play('hook');
    return true;
  }

  height(){
    const a=this.stone;
    const rise=180*clamp((a.age-300)/1500);
    return a.descending?180-rise:rise;
  }
  targets(){
    const a=this.stone;
    return a.paired?[low,high]:[a.index===0?low:high];
  }
  target(){
    const aim=this.height();
    return this.targets().find(h=>Math.abs(aim-h)<=(h===low?24:17));
  }
  cue(){
    const a=this.stone;
    if(a.phase==='mill')return this.mill.cue();
    if(a.phase==='tilt')return this.tilt.cue();
    if(a.phase!=='aim')return;
    const offer=this.tilt.available()&&(!this.mill.offered()||a.age<500)?{priority:true,option:'Slide · tip the slab'}:
      this.mill.offered()?{priority:true,option:'Jump · ride the wheel'}:{};
    const h=this.target();
    if(h){
      const text=a.boss?(h===low?'Cut · fist ×1':'Cut · heart ×3'):
        h===low?'Cut · 1 Gold':'Cut · 2 Gold';
      return {...offer,text,control:'attack'};
    }
    return {...offer,text:a.descending?'Aim falls · Cut on a ring':'Aim rises · Cut on a ring'};
  }
  fire(){
    const a=this.stone;
    if(a?.phase!=='aim')return;
    a.aim=this.height();a.hit=this.target()||0;
    a.phase='throw';a.start=this.s.elapsed;a.age=0;
    play('cast');
  }
  step(){
    const s=this.s,p=s.player,a=this.stone;
    a.age=(s.elapsed-a.start)*1000;
    if(a.phase==='mill')return this.mill.step();
    if(a.phase==='tilt')return this.tilt.step();
    if(a.phase==='impact'){
      if(a.age>=400)delete p.stone;
      return;
    }
    if(a.age<(a.phase==='aim'?limit:flight))return;
    const b=s.campaign.guardian;
    a.phase='impact';a.start=s.elapsed;a.age=0;
    if(a.boss){
      b.cast=false;b.ms=0;b.cuts=0;
      b.phase=a.hit?'stagger':b.follow?'link':'open';
    }
    if(!a.hit){
      s.trailCounter('stone-skim',a.aim==null?'Stone dropped':'Missed the ring');
      return;
    }
    p.slingHits=(p.slingHits||0)+1;
    const upper=a.hit===high;
    let result;
    if(a.boss){
      const damage=Math.min(b.hp,upper?3:1);
      b.hp-=damage;b.flash=230;b.follow='';
      p.slingDamage=(p.slingDamage||0)+damage;
      result=(upper?'Heart':'Fist')+' · '+damage+' damage';
      window.GRIM_ACTION_AUDIO?.play('guardian-stone-crack');
    }else{
      const gold=upper?2:1;
      p.slingGold=(p.slingGold||0)+gold;
      s.coinCount+=gold;s.goldCollected+=gold;
      result='Ring split · +'+gold+' Gold';
    }
    const {x,y}=this.frame();
    s.puff(x,y(a.hit),brass,upper?15:8);
    s.trailCounter('sling-split',result);
  }

  frame(){
    const s=this.s,a=this.stone,p=s.player,floor=s.terrain.anchorAt(p.x);
    const x=p.x+(a.boss?Math.min(327,s.width*.38):Math.min(316,s.width*.51));
    const peak=a.boss?Math.min(438,s.height*.885)*.55:Math.min(194,s.height*.47);
    const base=a.boss?72:66;
    // At either edge of a ring, the crosshair must touch the painted rim.
    // Stretch only the space between rings when the viewport changes.
    const y=h=>{
      if(h<=low+24)return floor-base-(h-low);
      if(h>=high-17)return floor-peak-(h-high);
      return floor-base-24-(h-low-24)*(peak-base-41)/(high-low-41);
    };
    return {x,y,floor};
  }
  mark(g,x,y){
    const on=this.ready(),cx=x-46,cy=y+16;
    for(const [w,c] of [[7,ink],[3,on?mint:brass]])g.lineStyle(w,c)
      .lineBetween(cx+10,cy,x-26,cy).strokeCircle(cx,cy,10);
    if(on){
      g.fillStyle(mint).fillCircle(cx,cy,4);
      for(const side of [-1,1])g.fillTriangle(cx,cy+side*15,cx-6,cy+side*22,cx+6,cy+side*22);
    }
  }
  draw(g){
    const s=this.s,p=s.player,a=this.stone,{x,y,floor}=this.frame();
    if(a.phase==='mill')return this.mill.draw(g);
    if(a.phase==='tilt')return this.tilt.draw(g);
    if(a.phase==='impact'){
      if(!a.hit)return;
      const t=clamp(a.age/400),r=s.reducedMotion?23:18+t*33;
      g.lineStyle(4,light,1-t).strokeCircle(x,y(a.hit),r);
      if(!s.reducedMotion)for(let i=0;i<10;i++){
        const theta=i*Math.PI/5,dx=Math.cos(theta),dy=Math.sin(theta);
        const u=x+r*dx,v=y(a.hit)+r*dy+32*t*t;
        g.fillStyle(i%2?brass:mint,1-t).fillTriangle(u-4,v+3,u+4,v-3,u+dx*14,v+dy*14);
      }
      return;
    }
    const aiming=a.phase==='aim',h=aiming?this.height():a.aim;
    const hit=aiming?this.target():a.hit;
    const t=aiming?0:clamp(a.age/flight);
    const endY=y(h),blend=aiming?clamp(a.age/230):1;
    const u=p.x+a.hookX*(1-blend)+(52+9*Math.sin(h*Math.PI/180))*blend;
    const v=floor-a.hookHeight*(1-blend)-(59+h*.25)*blend;
    const path=k=>point(u+(x-u)*k,v+(endY-v)*k-36*k*(1-k));
    for(const target of this.targets()){
      const active=hit===target,upper=target===high,cy=y(target),r=upper?17:24;
      const color=active?mint:upper?brass:light;
      g.fillStyle(ink,.82).fillCircle(x,cy,r+3);
      g.lineStyle(active?4:2,color).strokeCircle(x,cy,r);
      g.lineStyle(1.4,color,.78).strokeCircle(x,cy,r-5);
      const count=upper?(a.boss?3:2):1;
      for(let i=0;i<count;i++){
        const cx=x+(i-(count-1)/2)*7;
        g.fillStyle(color).fillPoints([point(cx-3,cy),point(cx,cy-6),point(cx+3,cy),point(cx,cy+6)],true);
      }
      if(active)for(const side of [-1,1]){
        const tx=x+side*(r+5);
        g.fillStyle(mint).fillTriangle(tx,cy,tx+side*7,cy-5,tx+side*7,cy+5);
      }
    }
    if(aiming){
      for(const [w,c] of [[5,ink],[2,brass]])g.lineStyle(w,c,.93).lineBetween(p.x+14,p.y-55,u,v);
      const n=Math.max(3,Math.round(Math.hypot(x-u,endY-v)/15));
      for(let i=1;i<n;i++){
        const q=path(i/n);
        g.fillStyle(ink,.9).fillCircle(q.x,q.y,3.7).fillStyle(hit?mint:light).fillCircle(q.x,q.y,2);
      }
      for(const [w,c] of [[6,ink],[3,hit?mint:light]])g.lineStyle(w,c)
        .lineBetween(x-9,endY,x+9,endY).lineBetween(x,endY-9,x,endY+9);
    }else if(!s.reducedMotion){
      const tail=path(Math.max(0,t-.32)),head=path(t);
      g.lineStyle(7,brass,.68).lineBetween(tail.x,tail.y,head.x,head.y);
    }
    const q=path(t),r=13+(1-blend)*9;
    const facets=Array.from({length:6},(_,i)=>{
      const angle=i*Math.PI/3+(s.reducedMotion?0:t*4+blend*1.5);
      return point(q.x+Math.cos(angle)*r,q.y+Math.sin(angle)*r);
    });
    g.lineStyle(5,ink).strokePoints(facets,true);
    facets.forEach((f,i)=>{
      const next=facets[(i+1)%6];
      g.fillStyle([0x55516b,0x393546,0x8b8193,0xe9c18f,0xa09591,0x756677][i])
        .fillTriangle(q.x,q.y,f.x,f.y,next.x,next.y);
    });
    g.lineStyle(2,hit?mint:brass).strokePoints(facets,true);
  }
}
