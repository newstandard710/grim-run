// A fault runs from the struck wrist (0) through the elbow to the shoulder (1).
// Its coordinates stay on the moving bones, including on a portrait resize.
const wind=600,cast=240,out=2000,rest=540;
const clamp=t=>Math.max(0,Math.min(1,t));
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);
const point=(x,y)=>({x,y});
const mix=(a,b,t)=>point(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t);
const joint=(p,u)=>u<=.58?mix(p.wrist,p.elbow,u/.58):mix(p.elbow,p.active.shoulder,(u-.58)/.42);
const first=[{u:.39,r:.1,n:1}];
const fork=[{u:.49,r:.075,n:1},{u:.20,r:.085,n:2}];
const marks=q=>q.second?fork:first;
const seam=(q,u)=>marks(q).find(m=>Math.abs(m.u-u)<=m.r);
const incoming=(q,t)=>clamp((wind+q.travel-t)/q.travel);
const outgoing=(q,t)=>q.pin??clamp((t-q.launch)/out);

// Solve the crossing in continuous time. A pinned pulse waits where it
// stopped. The sight, the travelling sparks and the hit share this solution.
function meeting(q,launch){
  const u=q.pin??clamp((wind+q.travel-launch)/(q.travel+out));
  return {u,at:wind+(1-u)*q.travel};
}

export class QuakeClash {
  constructor(owner){this.owner=owner;this.s=owner.scene;}

  open(b){
    const s=this.s,p=s.player;
    return this.owner.campaign.quakeClash&&b?.ridgeVersion===2&&b.attack==='ridge'&&
      b.phase==='open'&&!b.follow&&!b.hit&&!b.cast&&b.hp>0&&!p.stone&&!p.geode&&
      !s.graveRush&&p.grounded&&!p.sliding&&!p.holdSlide&&!p.onSoulPlatform;
  }

  slide(b){
    const q=b?.clash;
    if(!q){
      if(!this.open(b)||b.cuts!==1||b.lastSwing!==this.s.swingSequence)return false;
      b.phase='clash';b.ms=0;b.scrollRate=0;
      b.clash={travel:this.owner.campaign.hard?2600:3000};
      this.s.player.bufferJumpMs=0;
      sound('stone-lift');
    }else if(q.end==null&&q.connected&&q.pin==null&&b.ms>=q.launch){
      b.clash={...q,pin:outgoing(q,b.ms)};
      sound('sling-hook');
    }
    this.s.refreshTrailFeedback();
    return true;
  }

  // One fresh Cut per wave. The opening swing can still be in progress
  // when Slide is pressed. Its blade never launches a counter.
  swing(b){
    const q=b.clash;
    if(q.end!=null||q.launch!=null||b.ms<wind-cast||b.ms+cast>=wind+q.travel||
       this.s.player.attackCooldownMs>0)return;
    this.s.swing();
    b.clash={...q,swing:this.s.swingSequence,launch:b.ms+cast};
  }

  contact(b,hits,wrist){
    const q=b.clash,s=this.s;
    if(q.swing!==s.swingSequence||q.connected||q.end!=null||b.ms>q.launch||
       !s.player.grounded||!hits({x:wrist.x-18,y:wrist.y-17,width:38,height:35}))return;
    b.clash={...q,connected:true};
    s.puff(wrist.x,wrist.y,mint,6);
    sound('sling-cast');
  }

  step(b,dt,pose){
    // Campaign snapshots copy the guardian shallowly. Replace the nested
    // shot at each event so Rewind keeps the exact pre-impact state.
    const q=b.clash,s=this.s,p=s.player;
    b.ms+=dt;
    if(q.end!=null){
      if(b.ms<q.end+rest)return;
      b.ms-=q.end+rest;
      if(!q.second&&b.hp){
        b.clash={travel:q.travel,second:true};
        sound('stone-lift');
        return;
      }
      delete b.clash;delete b.scrollRate;
      if(!b.hp){b.phase='fall';sound('guardian-stone-break');}
      else if(b.hp<=2&&!b.split){b.split=true;b.phase='fracture';sound('guardian-stone-fracture');}
      else b.phase='recover';
      return;
    }
    const {u,at}=meeting(q,q.connected?q.launch:wind+q.travel);
    if(b.ms<at)return;
    const mark=seam(q,u);
    const damage=mark?this.power(b,mark,q.pin!=null):0;
    b.clash={...q,end:at,u,damage};
    if(!damage){
      const miss=q.pin!=null?'Pinned off the seam':u>marks(q)[0].u?'Swing later':
        u<marks(q).at(-1).u?'Swing earlier':'Between seams';
      s.trailCounter('stone-skim',q.connected?miss:'Wave passed');
      return;
    }
    const target=joint(pose(),u);
    b.hp-=damage;b.flash=230;
    p.quakeDamage=(p.quakeDamage||0)+damage;
    s.puff(target.x,target.y,gold,10+damage*3);
    s.trailCounter(damage>1?'stone-seal':'guardian-stone-crack','Quake Clash · '+damage+' damage');
  }

  power(b,mark,pin){
    return Math.min(b.hp,pin&&mark.n===2&&this.owner.campaign.hard?3:mark.n);
  }

  cue(b){
    const q=b?.clash;
    if(!q){
      if(!this.open(b))return;
      if(!b.cuts&&!this.s.player.attackCooldownMs){
        const follow=b.hp>1&&(b.hp!==3||b.split);
        return ['Cut the wrist',follow?'Then tap Slide':'','attack'];
      }
      if(b.cuts===1&&b.lastSwing===this.s.swingSequence)return ['Slide · Quake Clash','Or Cut again','slide'];
      return;
    }
    if(q.end!=null)return [this.s.player.trailResult];
    if(q.pin!=null)return [seam(q,q.pin)?'Wave pinned':'Pinned off the seam','Wait for impact'];
    if(q.launch!=null){
      if(!q.connected&&b.ms>=q.launch)return ['Blade missed'];
      const m=q.connected&&b.ms>=q.launch&&seam(q,outgoing(q,b.ms));
      const target=seam(q,meeting(q,q.launch).u);
      // A hit already lined up needs no further input. Offer a pin only
      // when it can rescue the shot or break a stronger seam.
      const gain=target?this.power(b,target,false):0;
      if(m&&this.power(b,m,true)>gain)return ['Slide · pin ×'+this.power(b,m,true),'','slide'];
      if(gain)return ['On target · ×'+gain,q.second&&gain===1&&b.hp>1&&outgoing(q,b.ms)<fork[1].u?'Slide at the double mark':''];
      return ['Slide to pin on a seam'];
    }
    if(b.ms<wind-cast)return [q.second?'Two seams':'Meet on the seam',q.second?'Cut early or wait':'Watch the diamond'];
    const m=seam(q,meeting(q,b.ms+cast).u);
    if(m)return ['Cut now · ×'+this.power(b,m,false),
      q.second&&m.n===1&&b.hp>1?(this.power(b,fork[1],true)===3?'Then Slide for ×3':'Or wait for ×2'):'','attack'];
    return [b.ms+cast>=wind+q.travel?'Too late':'Cut on gold',q.second?'Near ×2 · Far ×1':'Meet on the seam'];
  }

  draw(g,b,p){
    const q=b.clash;
    if(!q)return;
    const t=b.ms,at=u=>joint(p,u);
    if(q.end!=null){
      const k=clamp((t-q.end)/rest),a=at(q.u);
      const color=q.damage?gold:red,r=14+(this.s.reducedMotion?8:34*k);
      if(q.damage){
        // The crack runs along the same two bones as the impact.
        const split=[a],extent=this.s.reducedMotion?1:clamp(k*4);
        for(let i=1;i<=10;i++){
          const v=at(q.u+(1-q.u)*extent*i/10);
          split.push(point(v.x+(i%2?5:-4),v.y+(i%3?1:-6)));
        }
        g.lineStyle(8,ink,1-k).strokePoints(split,false)
          .lineStyle(4,gold,1-k).strokePoints(split,false).lineStyle(1.5,ivory,1-k).strokePoints(split,false);
      }
      g.lineStyle(5*(1-k),color,1-k).strokeCircle(a.x,a.y,r);
      if(q.damage&&!this.s.reducedMotion)for(let i=0;i<10;i++){
        const angle=i*.628,x=a.x+Math.cos(angle)*r,y=a.y+Math.sin(angle)*r;
        g.fillStyle(i%2?gold:ivory,1-k).fillTriangle(x-4,y-3,x+4,y+4,x+7*Math.cos(angle),y+9*Math.sin(angle));
      }
      return;
    }
    const path=[p.wrist,p.elbow,p.active.shoulder];
    g.lineStyle(10,ink,.93).strokePoints(path,false);
    g.lineStyle(4,slate).strokePoints(path,false);
    const redAt=incoming(q,t),greenAt=q.connected?outgoing(q,t):0;
    for(const [u,v,color] of [[redAt,1,red],[0,greenAt,mint]]){
      const pts=[at(u),...(u<.58&&v>.58?[p.elbow]:[]),at(v)];
      g.lineStyle(3,color,.9).strokePoints(pts,false);
    }
    const meet=meeting(q,q.launch??t+cast).u;
    const lit=seam(q,meet);
    for(const m of marks(q)){
      const c=m===lit?gold:ivory,a=at(m.u);
      const band=[at(m.u-m.r),at(m.u+m.r)];
      g.lineStyle(8,ink).strokePoints(band,false).lineStyle(4,c).strokePoints(band,false);
      for(const end of band)g.fillStyle(ink).fillCircle(end.x,end.y,5).fillStyle(c).fillCircle(end.x,end.y,3);
      g.fillStyle(ink).fillCircle(a.x,a.y,14).lineStyle(2.5,c).strokeCircle(a.x,a.y,12);
      for(let i=0;i<m.n;i++){
        const dx=a.x+4*(2*i-m.n+1);
        g.fillStyle(c).fillTriangle(dx-3,a.y+6,dx-1,a.y-6,dx+3,a.y-5)
          .fillTriangle(dx-3,a.y+6,dx+1,a.y+5,dx+3,a.y-5);
      }
    }
    // A hollow diamond is the predicted impact. Solid, opposed arrowheads
    // are the actual waves. The pin visibly locks onto the arm.
    const a=at(meet),r=lit?20:10;
    const corners=[point(a.x-r,a.y),point(a.x,a.y-r),point(a.x+r,a.y),point(a.x,a.y+r)];
    if(q.connected||q.launch==null||t<q.launch)
      g.lineStyle(6,ink).strokePoints(corners,true).lineStyle(3,lit?gold:mint).strokePoints(corners,true);
    const wave=(u,dir,color)=>{
      const v=at(u),to=at(u+.02*dir),theta=Math.atan2(to.y-v.y,to.x-v.x);
      g.save().translateCanvas(v.x,v.y).rotateCanvas(theta);
      g.fillStyle(ink).fillTriangle(13,0,-10,11,-10,-11);
      g.fillStyle(color).fillTriangle(9,0,-7,7,-7,-7);
      g.fillStyle(ivory).fillCircle(0,0,2).restore();
    };
    wave(redAt,-1,red);
    if(q.connected&&t>=q.launch){
      if(q.pin==null){
        const m=seam(q,greenAt);
        if(m&&(!lit||this.power(b,m,true)>this.power(b,lit,false))){
          const v=at(m.u);
          g.lineStyle(6,ink).strokeCircle(v.x,v.y,17).lineStyle(3,mint).strokeCircle(v.x,v.y,17);
        }
        wave(greenAt,1,mint);
      }
      else g.fillStyle(ink).fillCircle(a.x,a.y,10).lineStyle(3,mint).strokeCircle(a.x,a.y,8)
        .lineBetween(a.x,a.y-7,a.x,a.y+7).lineBetween(a.x-6,a.y,a.x+6,a.y);
    }
  }
}

const ink=0x1c152c,slate=0x8d839c,mint=0x7dffe4,ivory=0xffefd1,gold=0xffb52e,red=0xff6375;
