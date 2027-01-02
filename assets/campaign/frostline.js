// Each pair describes the high and low sockets in one column. A red shell
// hides a gold ring. There is only one swing for the entire rail.
const courses=[
  ['o.'],
  ['.o','x.'],
  ['o.','xo','.x'],
  ['ox','x.','.o'],
  ['.o','x.','ox','.o']
];
const ink=0x0e1b38,ice=0x68cbff,mint=0x7bffdd,white=0xf3ffff,gold=0xffc446,red=0xff675f;
const stride=84,beat=780,windowMs=515,limit=7000;
const sound=id=>window.GRIM_ACTION_AUDIO?.play(id);
const clamp=t=>Math.min(1,Math.max(0,t));
const height=lane=>lane==='H'?126:lane==='L'?62:0;
function socket(a,i,lane=a.path[i]){
  const low=a.invert?lane==='H':lane==='L';
  return courses[a.track][i]?.[low?1:0];
}
const reach=a=>a.ride==null?0:Math.min(a.ride/beat,a.path.length+1);
const incoming=a=>!a.stop&&socket(a,a.next)==='x'&&(a.next+1)*beat-a.ride<=windowMs;

// Use the same curve under the boots and in the drawing. A broken rail
// descends from the point of contact, with no snap to the ground.
function elevation(path,u){
  const i=Math.floor(u),t=u-i,from=height(path[i-1]);
  return from+(height(path[i])-from)*t*t*(3-2*t);
}

export class Frostline {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  offer(){
    const s=this.s,p=s.player,b=s.campaign.guardian;
    if(!s.campaign.frostline||p.frostline||p.hp<=0||!p.grounded||p.onSoulPlatform||
      p.twins||p.attackMs>0||p.echo||s.graveRush||s.gunCooldownMs>0)return;
    if(b){
      if(!b.wispDuel||!this.f.bound(b))return;
    }else{
      if(p.wispMs==null||p.wispMs>1050||p.frostlineSpent===p.nextWisp)return;
      const x=s.forestRoute.wisps[p.nextWisp-1];
      // A rush through a marker must still leave time for the next dodge.
      if(x==null||p.x-x>29*window.GRIM_CONFIG.pxPerMeter)return;
    }
    const aim=this.f.target();
    if(!aim||s.bullets.some(v=>!v.dead&&v.campaignTarget===aim.id))return;
    if(b)return s.campaign.hard?4:3;
    if(p.nextWisp===1)return 0;
    const left=s.forestRoute.wisps.length-p.nextWisp;
    if(left===3)return 1;
    if(left===1)return 2;
  }

  begin(){
    const s=this.s,p=s.player,b=s.campaign.guardian;
    if(!p.holdSlide)return false;
    const track=this.offer();
    if(track==null)return false;
    const at=this.f.target();
    p.frostline={track,invert:!!b?.fractured,base:p.x,ms:0,path:'',next:0,paid:0};
    if(b){b.phase='frostline';b.ms=0;}
    else{p.wispMs=null;p.frostlineSpent=p.nextWisp;}
    Object.assign(p,{sliding:false,holdSlide:false,slideConsumed:false,slideReleaseBufferMs:0,
      jumpHeld:false,bufferJumpMs:0,visualLandingMs:0});
    this.drag=null;
    s.puff(at.x,at.y,mint,12);
    sound('twins-rise');
    s.refreshTrailFeedback();
    return true;
  }

  choose(lane){
    const a=this.s.player.frostline;
    if(!this.drag&&a.ride==null)this.plot(a.path+lane);
  }

  plot(path){
    const s=this.s,p=s.player,a=p.frostline;
    const go=path.length===courses[a.track].length;
    p.frostline=go?{...a,path,ride:0}:{...a,path};
    if(go){p.sliding=true;p.slideMs=0;}
    sound(go?'guardian-frost-turn':'twins-latch');
    s.refreshTrailFeedback();
  }

  cut(){
    const s=this.s,p=s.player,a=p.frostline;
    if(a.ride==null){
      if(!this.drag&&a.path)this.plot(a.path.slice(0,-1));
      return;
    }
    if(a.cut!=null||a.stop||a.next>=a.path.length)return;
    // An early swing really spends the blade. Never retarget it on reload.
    p.frostline={...a,cut:incoming(a)?a.next:-1,slash:a.ride};
    s.swing();
    s.refreshTrailFeedback();
  }

  // The road advances in world pixels, independent of the width available
  // for the touch targets. Replace state on each tick for Rewind snapshots.
  move(dt){
    const p=this.s.player,a=p.frostline;
    if(a.ride==null)return;
    p.frostline={...a,ride:a.ride+dt};
    p.x=a.base+stride*reach(p.frostline);
    p.sliding=true;
  }

  floor(){
    const p=this.s.player,a=p.frostline;
    return this.s.terrain.anchorAt(p.x)-elevation(a.path,reach(a));
  }

  step(dt,b){
    const s=this.s,p=s.player,old=p.frostline;
    const a=p.frostline={...old,ms:old.ms+dt};
    if(a.ride==null){
      if(a.ms>=limit)this.finish(a,b);
      return;
    }
    if(!a.stop&&a.next<a.path.length){
      const i=a.next;
      if(a.ride<(i+1)*beat){
        if(incoming(a)&&a.cut==null&&!a.rang){a.rang=true;sound('twins-latch');}
        return;
      }
      const kind=socket(a,i);
      a.next++;a.rang=false;
      if(kind==='x'&&a.cut!==i){
        a.blocked=true;
        s.puff(p.x,p.y,red,12);sound('twins-crack');
      }else if(kind!=='.'){
        const complete=a.next===a.path.length&&a.paid===i;
        const n=b?Math.min(b.hp,complete?2:1):1;
        a.paid+=n;a.hit=a.ride;
        s.puff(p.x,p.y,gold,10);
        if(b){
          b.hp-=n;p.frostlineDamage=(p.frostlineDamage||0)+n;
          const at=this.f.currentHeart(b);
          s.puff(at.x,at.y,gold,12);sound('guardian-frost-crack');
        }else{
          s.coinCount++;s.goldCollected++;p.frostlineGold=(p.frostlineGold||0)+1;
          sound('pierce-glass');
        }
      }
      if(a.blocked||b?.hp===0){
        a.stop=true;
        a.path=a.path.slice(0,a.next);
        p.y=this.floor();
      }
    }
    if(a.ride>=(a.path.length+1)*beat)this.finish(a,b);
  }

  finish(a,b){
    const s=this.s,p=s.player;
    delete p.frostline;this.drag=null;
    p.sliding=false;p.slideMs=0;p.y=s.terrain.anchorAt(p.x);
    if(b){
      b.ms=0;
      if(!b.hp){b.phase='fall';sound('guardian-frost-break');}
      else if(a.paid)b.phase='struck';
      else this.f.finishCast(b,true);
    }else if(!a.paid&&a.track){
      p.wispMs=0;p.roadDodgeCalled=false;
      sound(p.nextWisp%2?'wisp-low':'wisp-high');
    }
    const label=a.blocked?'Shell stopped you':a.ride==null?'Rail melted':'Frostline';
    s.trailCounter(a.paid?'twins-gold':'wisp-pass',label+' · '+a.paid+(b?' damage':' Gold'));
  }

  cue(){
    const a=this.s.player.frostline;
    if(a.ride==null){
      const path=this.drag?.path??a.path;
      const text=path.length===courses[a.track].length?'Lift to ride':
        a.track>=2?'Trace gold · one Cut':'Trace the gold rings';
      return [text,this.drag?'':a.path?'Cut to undo':'Jump ↑ or Slide ↓',''];
    }
    if(a.blocked)return ['Shell hit',a.cut==null?'Cut on approach':'One Cut per ride',''];
    if(a.next>=a.path.length)return [a.paid?'Frostline ×'+a.paid:'Missed the gold','',''];
    if(a.cut===-1)return ['Early Cut · blade spent','',''];
    if(incoming(a)&&a.cut==null)return ['Cut now · break red','','attack'];
    return [a.cut!=null?'Blade spent':a.track?'Cut near red':'Ride the ice',a.paid?'×'+a.paid:'',''];
  }

  // Keep the plan between the Reaper and the right-hand controls. All
  // contacts are in course space so rotating mid-ride cannot change the path.
  spacing(a){
    const s=this.s,edge=s.width>s.height?Math.min(146,s.width*.24):29;
    return Math.min(114,(s.width*(1-window.GRIM_CONFIG.reaperXRatio)-edge)/courses[a.track].length);
  }

  point(a,u,y){
    const s=this.s;
    return {x:s.player.x+(u-reach(a))*this.spacing(a),y:s.terrain.anchorAt(a.base+stride*u)-y};
  }

  bind(listen){
    const s=this.s,canvas=s.game.canvas;
    const live=()=>s.state==='playing'&&s.player?.frostline&&s.player.frostline.ride==null&&s.practiceScale()>0;
    const sample=e=>{
      const r=canvas.getBoundingClientRect(),a=s.player.frostline;
      const x=s.cameraX+(e.clientX-r.left)*s.width/r.width;
      const y=s.renderCameraY+(e.clientY-r.top)*s.height/r.height;
      const u=(x-s.player.x)/this.spacing(a);
      const h=s.terrain.anchorAt(a.base+stride*u)-y;
      return {u,h};
    };
    // A fast stroke can cross several columns between pointer events.
    // Interpolate every crossing. Backtracking lets a thumb revise a fork.
    const sweep=e=>{
      const d=this.drag;
      if(!d||d.id!==e.pointerId||!live())return;
      const {u,h}=sample(e),n=courses[s.player.frostline.track].length;
      const end=Math.min(n,Math.max(0,Math.round(u)));
      // Once past a socket, changing height for the next one must not
      // move the contact we just drew. Revisit its center to change it.
      d.path=d.path.slice(0,Math.max(0,end-Number(Math.abs(u-end)<.28)));
      while(d.path.length<end){
        const t=u===d.u?1:clamp((d.path.length+1-d.u)/(u-d.u));
        d.path+=d.h+(h-d.h)*t>94?'H':'L';
      }
      d.u=u;d.h=h;
    };
    listen(canvas,'pointerdown',e=>{
      if(e.button!==0||this.drag||!live())return;
      const a=s.player.frostline,{u,h}=sample(e);
      if(u<-.4||u>Math.max(1,a.path.length+1)+.55||h< -18||h>170)return;
      canvas.setPointerCapture(e.pointerId);
      this.drag={id:e.pointerId,path:a.path,u,h};sweep(e);
    });
    listen(canvas,'pointermove',sweep);
    listen(canvas,'pointerup',e=>{
      if(this.drag?.id!==e.pointerId)return;
      sweep(e);
      const {path}=this.drag;this.drag=null;
      if(live()&&path)this.plot(path);
    });
    const cancel=e=>{if(this.drag?.id===e.pointerId)this.drag=null;};
    listen(canvas,'pointercancel',cancel);
    listen(canvas,'lostpointercapture',cancel);
    listen(window,'resize',()=>{this.drag=null;});
    listen(window,'blur',()=>{this.drag=null;});
  }

  hide(){
    this.ink?.setVisible(false);
    if(!this.s.player?.frostline||this.s.state!=='playing')this.drag=null;
  }

  draw(b){
    const s=this.s,p=s.player,a=p.frostline,planning=a.ride==null;
    this.ink??=s.add.graphics().setDepth(12.08);
    const g=this.ink.setVisible(true).clear();
    const path=this.drag?.path??a.path,n=courses[a.track].length;
    const line=(x,y,u,v,w,color,alpha=1)=>g.lineStyle(w,color,alpha).lineBetween(x,y,u,v);
    const diamond=(x,y,r,color)=>g.fillStyle(color,1).fillTriangle(x-r,y,x,y-r*1.3,x,y+r*1.3)
      .fillTriangle(x+r,y,x,y-r*1.3,x,y+r*1.3);
    const at=(u,h)=>this.point(a,u,h);
    if(planning){
      // An unbroken white bar measures how long the ice will hold.
      const l=at(.42,26),r=at(n+.1,26);
      line(l.x,l.y,r.x,r.y,6,ink);
      line(l.x,l.y,r.x-(r.x-l.x)*a.ms/limit,r.y-(r.y-l.y)*a.ms/limit,2,mint);
      for(let j=1;j<=n;j++){
        const top=at(j,126),low=at(j,62);
        line(top.x,top.y,low.x,low.y,5,ink,.8);
        line(top.x,top.y,low.x,low.y,1,ice);
      }
    }
    // Bevel the riding edge and break the underside into hanging facets.
    const start=Math.max(0,reach(a)-1.15),end=path.length+(planning?0:1);
    const point=u=>at(u,elevation(path,u));
    for(let u=start;u<end;){
      const v=Math.min(end,u+.1),q=point(u),r=point(v),behind=v<reach(a);
      const alpha=behind?clamp(1-(reach(a)-v)*.9):1;
      const k=Math.floor(u*10+.05);
      g.fillStyle(k%2?0x3574b9:ice,.76*alpha)
        .fillTriangle(q.x,q.y,r.x,r.y,q.x+2,q.y+9+k%4*3);
      for(const [w,c] of [[9,ink],[6,ice],[2,white]])line(q.x,q.y,r.x,r.y,w,c,alpha);
      u=v;
    }
    for(let i=a.next;i<n&&!a.stop;i++){
      for(const lane of ['H','L']){
        const {x,y}=at(i+1,height(lane)),kind=socket(a,i,lane);
        const selected=path[i]===lane;
        if(!planning&&!selected)continue;
        if(kind==='.'){
          g.fillStyle(ink,.9).fillCircle(x,y,9).lineStyle(2,selected?mint:ice,.82).strokeCircle(x,y,8);
          line(x-4,y,x+4,y,2,white);
          continue;
        }
        const locked=kind==='x'&&a.cut!==i;
        const ready=locked&&!planning&&i===a.next&&incoming(a)&&a.cut==null;
        const rim=locked?red:gold;
        if(locked){
          for(let t=0;t<6;t++){
            const dx=Math.cos(t*Math.PI/3),dy=Math.sin(t*Math.PI/3);
            g.fillStyle(ink,1).fillTriangle(x+dx*23,y+dy*23,x+dx*12-dy*7,y+dy*12+dx*7,x+dx*12+dy*7,y+dy*12-dx*7);
            g.fillStyle(rim,1).fillTriangle(x+dx*21,y+dy*21,x+dx*12-dy*5,y+dy*12+dx*5,x+dx*12+dy*5,y+dy*12-dx*5);
          }
        }
        g.fillStyle(ink,.98).fillCircle(x,y,16).lineStyle(3,rim,1).strokeCircle(x,y,13);
        diamond(x,y,7,gold);diamond(x-1,y-1,3,white);
        if(selected||ready)g.lineStyle(2,ready?white:mint,1).strokeCircle(x,y,locked?24:18);
        if(ready)for(const d of [-1,1])
          g.fillStyle(white,1).fillTriangle(x,y+d*23,x-6,y+d*31,x+6,y+d*31);
        if(planning&&i===path.length){
          line(x-33,y-5,x-26,y,5,ink);line(x-33,y+5,x-26,y,5,ink);
          line(x-33,y-5,x-26,y,2,mint);line(x-33,y+5,x-26,y,2,mint);
        }
      }
    }
    if(planning)return;
    // A short ice skate keeps the braced slide pose in contact with the
    // curved rail on steep climbs and descents.
    const x=p.x,y=p.y;
    g.fillStyle(ink,1).fillTriangle(x-79,y-10,x+10,y-3,x-4,y+5);
    g.fillStyle(ice,1).fillTriangle(x-67,y-8,x+5,y-3,x-4,y+3);
    line(x-55,y-7,x+1,y-3,2,white);
    line(x+1,y-3,x+10,y-10,3,mint);
    if(!s.reducedMotion)for(let j=0;j<4;j++){
      const t=(a.ride/380+j*.25)%1;
      const u=x-52-45*t,v=y-5-(j+1)*t*5;
      line(u,v,u+10,v+2,2,ice,1-t);
    }
    // Carry the flash from the blade to the shell it broke.
    if(a.cut!=null&&a.ride-a.slash<windowMs){
      const t=clamp((a.ride-a.slash)/220);
      const target=a.cut<0?{x:p.x+65,y:p.y-30}:at(a.cut+1,height(a.path[a.cut]));
      const x=p.x+(target.x-p.x)*t,y=p.y-30+(target.y-p.y+30)*t;
      g.lineStyle(5,mint,1-t*.8).beginPath().arc(x,y,23,-1.15,1.15).strokePath();
    }
    if(a.hit!=null&&a.ride-a.hit<300){
      const t=(a.ride-a.hit)/300;
      const atBoot=at(a.next,height(a.path[a.next-1]));
      g.lineStyle(3,gold,1-t).strokeCircle(atBoot.x,atBoot.y,s.reducedMotion?17:14+28*t);
      if(b&&!s.reducedMotion){
        const atHeart=this.f.currentHeart(b);
        line(atBoot.x,atBoot.y,atHeart.x,atHeart.y,4,gold,1-t);
        line(atBoot.x,atBoot.y,atHeart.x,atHeart.y,1.5,white,1-t);
      }
    }
  }
}
