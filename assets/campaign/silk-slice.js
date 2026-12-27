// One coordinate space for the swipe, button sight, hit test and painted web.
// Cut pins the left end first. The right end sweeps the same three heights.
const ink=0x21162d,mint=0x95ffe3,gold=0xffc659,ivory=0xfff4ca,red=0xff7979;
const sound=id=>window.GRIM_ACTION_AUDIO?.play(id);
const settle=560, edge=104;
const layouts={
  straight:{pods:[[-52,0],[52,0]],thorns:[]},
  slope:{pods:[[-65,-30],[0,0],[65,30]],thorns:[[-65,10],[65,-10]]},
  cross:{pods:[[-65,-30],[65,30],[-65,30],[65,-30]],thorns:[[-65,0],[65,0]]}
};
const spot=(a,[x,y])=>({x,y:y*a.sign});
const count=a=>layouts[a.shape].pods.length;
const open=a=>a.done==null&&a.age<a.limit;
const cursor=a=>[0,-48,0,48][Math.floor((a.age-a.ready)/520)%4];

function trace(a,from,to){
  const dx=to.x-from.x,dy=to.y-from.y,d2=dx*dx+dy*dy;
  const touches=(point,r)=>{
    const {x,y}=spot(a,point),u=x-from.x,v=y-from.y;
    const t=Math.min(1,Math.max(0,(dx*u+dy*v)/(d2||1)));
    return (u-dx*t)**2+(v-dy*t)**2<=r*r;
  };
  const web=layouts[a.shape],blocked=web.thorns.some(p=>touches(p,12));
  const hits=[];
  if(!blocked&&d2>=28*28)web.pods.forEach((p,i)=>{
    if(!a.cut.includes(i)&&touches(p,16))hits.push(i);
  });
  return {from,to,blocked,hits};
}

export class SilkSlice {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  // A clean dodge leaves a loose end behind the runner. Before passing
  // the fangs, Slide + Cut still belongs to Silk Switch.
  shape(){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    if(b)return b.phase==='stalk'&&p.sliding?(this.f.campaign.hard?'cross':'slope'):null;
    const i=p.nextSpider,markers=s.forestRoute?.spiders;
    if(!markers||!i)return null;
    return i===1?'straight':i===2?'slope':i===markers.length?'cross':null;
  }

  offered(){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    if(!this.f.campaign.silkSlice||!p.grounded||s.graveRush||p.slice||!this.shape())return false;
    if(b)return true;
    const dx=p.x-s.forestRoute.spiders[p.nextSpider-1];
    return p.slidUnderSpider&&!p.spiderHit&&!p.silkWrap&&!p.flock&&dx>=36&&dx<=192&&
      !s.bullets.some(v=>!v.dead&&v.campaignTarget==='silk-'+p.nextSpider);
  }

  begin(){
    if(!this.offered())return false;
    const s=this.s,p=s.player,b=this.f.campaign.guardian,shape=this.shape();
    const shots=shape==='cross'?2:1,limit=shots===2?8200:4700;
    p.slice={shape,shots,sign:b&&b.pass%2?-1:1,age:0,ready:0,limit,cut:[]};
    if(b){
      b.from=b.perch;b.perch=this.f.playerFraction(b)<.5 ? .83 : .17;
      b.phase='slice';b.ms=0;b.sliceEnd=limit+settle;b.podMs=0;
    }else{
      p.spiderX=null;p.slidUnderSpider=false;
    }
    this.drag=null;
    sound('silk-reel');
    s.refreshTrailFeedback();
    return true;
  }

  pin(){
    const p=this.s.player,a=p.slice;
    if(!open(a)||a.age<a.ready||this.drag)return;
    if(a.left!=null)return this.slash({x:-edge,y:a.left},{x:edge,y:cursor(a)});
    p.slice={...a,left:cursor(a),ready:a.age};
    sound('stitch-peg');
    this.s.refreshTrailFeedback();
  }

  slash(from,to){
    const s=this.s,p=s.player,a=p.slice,b=this.f.campaign.guardian;
    if(!a||!open(a)||Math.hypot(to.x-from.x,to.y-from.y)<28)return;
    const line=trace(a,from,to),n=line.hits.length;
    const next={...a,line,left:null,at:a.age,ready:a.age+320,shots:a.shots-1,cut:[...a.cut,...line.hits]};
    if(b){
      const damage=Math.min(n,b.hp);
      b.hp-=damage;
      if(damage){b.flash=290;p.sliceDamage=(p.sliceDamage||0)+damage;}
    }else{
      s.coinCount+=n;s.goldCollected+=n;
      p.sliceGold=(p.sliceGold||0)+n;
    }
    if(!next.shots||b?.hp===0||next.cut.length===count(a)){
      next.done=a.age;
      if(b)b.sliceEnd=a.age+settle;
    }
    p.slice=next;
    sound(n?(b?'stitch-impact':'silk-crash'):'flock-miss');
    s.refreshTrailFeedback();
  }

  // Copy on write. A past frame must retain both its pinned end and the
  // cocoons that were still intact before a stroke.
  step(dt){
    const s=this.s,p=s.player,b=this.f.campaign.guardian,a=p.slice;
    const age=b?b.ms:a.age+dt;
    if(a.done==null&&age>=a.limit){
      p.slice={...a,age,done:a.limit};this.drag=null;sound('flock-miss');
    }else if(!b&&a.done!=null&&age>=a.done+settle){
      delete p.slice;
      s.trailCounter(a.cut.length?'flock-clear':'flock-miss','Silk Slice · '+a.cut.length+' Gold');
    }else p.slice={...a,age};
  }

  finish(b){
    const p=this.s.player,a=p.slice;
    delete p.slice;
    if(b.hp&&a.cut.length<count(a))return this.f.startCoil(b);
    b.landing=b.perch;
    if(!b.hp){b.phase='fall';sound('guardian-brood-fall');}
    else this.f.beginClimb(b);
  }

  cue(){
    const a=this.s.player.slice;
    if(this.drag)return 'Release to slice';
    if(a.done!=null||a.age<a.ready){
      if(a.done===a.limit)return 'Time up · '+a.cut.length+' of '+count(a);
      if(a.line.blocked)return 'Thorn · stroke lost';
      if(!a.line.hits.length)return 'Missed the silk';
      return 'Silk Slice · '+a.cut.length+' of '+count(a);
    }
    return a.left==null?'Swipe gold or Cut to pin':'Cut to slice · avoid red';
  }

  frame(){
    const {width:w,height:h}=this.s;
    const scale=Math.min(1.5,(w-36)/248,Math.max(.72,(h-132)/210));
    return {x:w/2,y:h>w?h*.4:Math.max(50+64*scale,h*.34),scale};
  }

  // A captured pointer is transient. A save or resize never commits an
  // unfinished gesture. Keyboard and touch buttons share the same slash.
  bind(listen){
    const s=this.s,canvas=s.game.canvas;
    const live=()=>s.state==='playing'&&s.player.slice&&open(s.player.slice)&&s.practiceScale()>0;
    const point=e=>{
      const r=canvas.getBoundingClientRect(),f=this.frame();
      return {x:((e.clientX-r.left)*s.width/r.width-f.x)/f.scale,
        y:((e.clientY-r.top)*s.height/r.height-f.y)/f.scale};
    };
    listen(canvas,'pointerdown',e=>{
      if(e.button!==0||this.drag||!live())return;
      const from=point(e);
      if(Math.abs(from.x)>130||Math.abs(from.y)>77)return;
      canvas.setPointerCapture(e.pointerId);
      this.drag={id:e.pointerId,from,to:from};
    });
    listen(canvas,'pointermove',e=>{
      if(this.drag?.id===e.pointerId)this.drag.to=point(e);
    });
    listen(canvas,'pointerup',e=>{
      if(this.drag?.id!==e.pointerId)return;
      const {from}=this.drag;this.drag=null;
      if(live())this.slash(from,point(e));
    });
    const cancel=e=>{if(this.drag?.id===e.pointerId)this.drag=null;};
    listen(canvas,'pointercancel',cancel);
    listen(canvas,'lostpointercapture',cancel);
    listen(window,'resize',()=>{this.drag=null;});
    listen(window,'blur',()=>{this.drag=null;});
  }

  hide(){
    this.ink?.setVisible(false);
    if(this.s.state!=='playing'||!this.s.player?.slice)this.drag=null;
  }

  draw(){
    const s=this.s,a=s.player.slice;
    if(!a)return;
    this.ink??=s.add.graphics().setScrollFactor(0).setDepth(14);
    const {x,y,scale}=this.frame();
    const g=this.ink.clear().setVisible(true).setPosition(x,y).setScale(scale);
    const web=layouts[a.shape],active=open(a)&&(this.drag||a.age>=a.ready);
    const sight=active&&!this.drag&&cursor(a);
    const aim=!active?null:this.drag?trace(a,this.drag.from,this.drag.to):
      a.left!=null?trace(a,{x:-edge,y:a.left},{x:edge,y:sight}):null;
    const fade=a.done==null?1:Math.min(1,(a.done+settle-a.age)/140);
    g.setAlpha(fade);
    // Taut spokes converge on the knots. Outline the venom with barbs so
    // the safe line is legible without color or animation.
    const rim=[[-104,-48],[-52,-58],[0,-64],[52,-58],[104,-48],[115,0],
      [104,48],[52,58],[0,64],[-52,58],[-104,48],[-115,0]];
    const loop=k=>rim.map(([x,y])=>({x:x*k,y:y*k}));
    g.fillStyle(ink,.91).fillPoints(loop(1),true);
    for(const [u,v] of rim)g.lineStyle(1,0xbc9ebe,.41).lineBetween(0,0,u,v);
    for(const k of [.31,.59,.81,1])
      g.lineStyle(k===1?1.8:1,0xe2cbef,k===1?.75:.38).strokePoints(loop(k),true);
    for(const side of [-1,1]){
      const u=side*edge;
      g.lineStyle(2,ivory,.66).lineBetween(u,-48,u,48);
      for(const v of [-48,0,48]){
        const fixed=side<0&&a.left===v;
        const lit=active&&!this.drag&&(side<0)===(a.left==null)&&sight===v;
        g.fillStyle(ink,1).fillCircle(u,v,6).lineStyle(1.5,mint,.9).strokeCircle(u,v,5);
        if(fixed||lit){
          g.fillStyle(fixed?gold:mint,1).fillCircle(u,v,6);
          g.lineStyle(2,ivory,1).strokeCircle(u,v,10);
          if(lit)g.fillTriangle(u+side*13,v,u+side*22,v-6,u+side*22,v+6);
        }
      }
    }
    for(const point of web.thorns){
      const {x:u,y:v}=spot(a,point);
      g.fillStyle(ink,1).fillCircle(u,v,13);
      for(let i=0;i<8;i++){
        const t=i*Math.PI/4,c=Math.cos(t),d=Math.sin(t);
        g.fillStyle(red,1).fillTriangle(u+13*c,v+13*d,u+6*c-3*d,v+6*d+3*c,u+6*c+3*d,v+6*d-3*c);
      }
      g.lineStyle(2,red,1).strokeCircle(u,v,7);
      for(const d of [-1,1])g.lineStyle(2,ivory,1).lineBetween(u-3,v+d*3,u+3,v-d*3);
    }
    web.pods.forEach((point,i)=>{
      const {x:u,y:v}=spot(a,point);
      if(a.cut.includes(i)){
        if(a.line.hits.includes(i)){
          const t=Math.min(1,(a.age-a.at)/settle);
          const b=this.f.campaign.guardian;
          const dest=b?this.f.world(b,b.perch):s.player.x;
          const floor=s.terrain.anchorAt(s.player.x);
          const k=s.reducedMotion?0:t*t;
          const px=u+((dest-s.cameraX-x)/scale-u)*k;
          const py=v+((floor-(b?48:66)-s.renderCameraY-y)/scale-v)*k;
          g.lineStyle(2,gold,1-t).strokeCircle(u,v,13+19*t);
          g.fillStyle(ivory,1-t).fillCircle(px,py,6);
        }
        return;
      }
      const lit=aim?.hits.includes(i);
      g.fillStyle(ink,1).fillEllipse(u,v,26,29);
      g.lineStyle(2,lit?mint:gold,1).strokeEllipse(u,v,21,25);
      g.fillStyle(lit?mint:gold,1).fillTriangle(u-7,v,u,v-10,u+7,v).fillTriangle(u-7,v,u,v+10,u+7,v);
      g.lineStyle(1.4,ivory,1).lineBetween(u-10,v+6,u+9,v-4).lineBetween(u-9,v-5,u+10,v+5);
      if(lit)g.lineStyle(2,mint,1).strokeCircle(u,v,15);
    });
    const line=aim||a.line;
    if(line){
      const {from,to,blocked,hits}=line,color=blocked?red:hits.length?mint:ivory;
      const opacity=aim?1:Math.max(0,1-(a.age-a.at)/440);
      for(const [w,tint] of [[7,ink],[4,color],[1,ivory]])
        g.lineStyle(w,tint,opacity).lineBetween(from.x,from.y,to.x,to.y);
    }
    const end=-edge+2*edge*Math.max(0,1-a.age/a.limit);
    g.lineStyle(6,ink,1).lineBetween(-edge,72,edge,72);
    g.lineStyle(3,gold,1).lineBetween(-edge,72,end,72);
    for(let i=0;i<(a.shape==='cross'?2:1);i++){
      const u=edge-10*i;
      g.fillStyle(ink,1).fillCircle(u,61,5).lineStyle(1.5,mint,1).strokeCircle(u,61,4);
      if(i<a.shots)g.fillStyle(mint,1).fillCircle(u,61,2.6);
    }
  }
}
