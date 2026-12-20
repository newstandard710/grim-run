// A round of wood comes out of a clean tree cut. Measure its roll and
// bounce in road metres, so a slowed approach and a reload keep the aim.
const ink=0x24182a,bark=0x8d462d,wood=0xffce86,gold=0xffbd37,mint=0x80ffdf,cream=0xfff6d2;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const mix=(a,b,t)=>a+(b-a)*clamp(t);
const flight=6,windowM=9,bounce=12;
const play=name=>window.GRIM_ACTION_AUDIO?.play('timber-'+name);
const unit=()=>window.GRIM_CONFIG.pxPerMeter;

function round(g,x,y,angle){
  // Give the rolling bark a dark rim and an off-centre cut face.
  g.fillStyle(ink,1).fillEllipse(x,y,42,36);
  g.fillStyle(0x58272a,1).fillCircle(x+3,y,16);
  for(let i=0;i<9;i++){
    const a=angle+i*2*Math.PI/9,dx=Math.cos(a),dy=Math.sin(a);
    g.lineStyle(6,i%2?bark:0xb6693e,1)
      .lineBetween(x-4+13*dx,y+13*dy,x+4+13*dx,y+13*dy);
  }
  g.fillStyle(ink,1).fillEllipse(x-4,y,29,31);
  g.fillStyle(wood,1).fillEllipse(x-4,y,25,27);
  const u=Math.cos(angle),v=Math.sin(angle);
  g.lineStyle(1.7,bark,1).strokeEllipse(x-4+u,y+v,16,18).strokeCircle(x-4+2*u,y+2*v,3.4)
    .lineBetween(x-4-6*u,y-6*v,x-4-13*u,y-13*v);
  g.lineStyle(2,cream,.9).beginPath().arc(x-4,y,11,3.6,4.8).strokePath();
}

function beetle(g,x,y,high,beat,lit,alpha){
  const c=high?gold:mint;
  for(const d of [-1,1]){
    if(high){
      const top=y-12-6*beat;
      g.fillStyle(ink,alpha).fillTriangle(x,y-5,x+d*22,top-6,x+d*16,y+1)
        .fillStyle(cream,alpha).fillTriangle(x+d*3,y-6,x+d*19,top-3,x+d*15,y-2);
    }else for(let i=0;i<2;i++){
      g.lineStyle(3,ink,alpha).lineBetween(x+d*(5+i*4),y+5,x+d*(9+i*7+2*beat),y+15);
    }
  }
  g.fillStyle(ink,alpha).fillEllipse(x,y,34,27).fillCircle(x-13,y+1,8)
    .fillTriangle(x-15,y+3,x-25,y-10,x-18,y-8);
  g.fillStyle(high?0xb96327:0x238376,alpha).fillEllipse(x+3,y,24,19);
  g.fillStyle(c,alpha).fillEllipse(x+3,y-3,22,14);
  g.lineStyle(2,cream,alpha).lineBetween(x+3,y-8,x+8,y-6);
  g.fillStyle(ink,alpha).fillTriangle(x-2,y-10,x+3,y-10,x+6,y+7);
  g.fillStyle(cream,alpha).fillCircle(x-15,y-1,2).fillCircle(x+8,y-5,2.7);
  if(lit)for(const [w,color] of [[5,ink],[2,gold]])
    g.lineStyle(w,color,alpha).strokeCircle(x,y,24);
}

export class TimberKick {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  release(ob,y){
    const s=this.s,p=s.player;
    if(!s.campaign.timberKick||s.campaign.guardian||s.graveRush||p.timber||
       ob.type!=='bramble'||ob.dealtDamage||p.heartCrow)return;
    const m=(ob.x-s.startX)/unit(),pair=m===635;
    if(!pair&&ob.x!==s.cutLessons[0])return;
    // The second round rolls ahead until the moth jump has landed.
    p.timber={m,pair,ready:m+(pair?50:5),from:s.distance,height:s.terrain.anchorAt(ob.x)-y};
    play('roll');
    this.trail.observe('Log released',m);
  }

  aim(a){
    const s=this.s,p=s.player,t=s.distance-a.ready;
    if(a.kick!=null||!p.grounded||p.holdSlide||p.slideConsumed||p.onSoulPlatform||
       s.graveRush||s.campaign.guardian||!s.campaign.timberKick)return 0;
    if(t>=0&&t<windowM)return 1;
    return a.pair&&t>=bounce&&t<bounce+windowM?2:0;
  }

  cue(){
    const s=this.s,a=s.player.timber,t=s.distance-a.ready;
    if(a.kick!=null||t< -11||t>=(a.pair?bounce:0)+windowM)return;
    const aim=this.aim(a);
    if(aim)return {text:aim===2?'Slide · Kick high for 2 Gold':
      a.pair?'Slide low or wait for 2 Gold':'Tap Slide to kick the log',control:'slide'};
    if(s.player.holdSlide)return {text:'Release Slide to kick'};
    if(t>=windowM)return {text:'Watch the bounce'};
    return {text:'Log rolling · Slide on gold'};
  }

  press(){
    const s=this.s,p=s.player,a=p.timber,aim=this.aim(a);
    if(!aim)return;
    // The slide commits one launch. Rewind snapshots share the old record.
    p.timber={...a,kick:s.distance,aim,lift:this.lift(a)};
    p.kickSlide=true;
    s.puff(p.x+36,p.y-19,wood,6);
    play('kick');
    this.trail.observe(aim===2?'High kick':'Low kick',a.m);
  }

  advance(){
    const s=this.s,p=s.player,a=p.timber;
    if(s.graveRush||s.campaign.guardian||!s.campaign.timberKick){delete p.timber;return;}
    if(a.hit!=null){
      if(s.elapsed-a.hit>=.32)delete p.timber;
      return;
    }
    if(a.kick==null){
      if(s.distance>=a.ready+(a.pair?bounce:0)+windowM+6)delete p.timber;
      return;
    }
    // Crossing the end of the flight also covers a frame which steps
    // past it. The standard pickup path owns Gold, score and feedback.
    if(s.distance-a.kick<flight)return;
    p.timber={...a,hit:s.elapsed};
    p.timberGold=(p.timberGold||0)+a.aim;
    for(let i=0;i<a.aim;i++)s.coins.push({x:p.x,baseY:p.y,offset:-26,kind:'timber',taken:false});
    const q=this.target(a.aim===2);
    s.puff(q.x,q.y,gold,12);
    this.trail.observe('Timber Kick · '+a.aim+' Gold',a.m);
    s.trailCounter(a.aim===2?'timber-wing':'timber-crack',a.aim===2?'Timber Kick · High hit':'Timber Kick');
  }

  target(high){
    const s=this.s,x=s.player.x+Math.min(167,s.width*(1-window.GRIM_CONFIG.reaperXRatio)-35);
    return {x,y:s.terrain.anchorAt(x)-(high?108:17)};
  }

  lift(a){
    if(!a.pair)return 0;
    const t=clamp((this.s.distance-a.ready-windowM)/(bounce+2));
    return 21*4*t*(1-t);
  }

  point(a){
    const s=this.s,p=s.player;
    if(a.kick!=null){
      const q=this.target(a.aim===2),t=clamp((s.distance-a.kick)/flight);
      const x=mix(p.x+43,q.x,t);
      return {x,y:s.terrain.anchorAt(x)-mix(18+a.lift,a.aim===2?108:17,t)-
        (a.aim===2?47:6)*4*t*(1-t)};
    }
    const t=s.distance-a.ready,fall=clamp((s.distance-a.from)/Math.min(9,a.ready-a.from));
    const origin=s.startX+a.m*unit()+22;
    const lead=a.pair?43+92*ease(-t/14):43;
    const slip=clamp((t-(a.pair?bounce:0)-windowM)/6);
    const x=mix(origin,p.x+lead,ease(fall))-93*slip;
    return {x,y:s.terrain.anchorAt(x)-mix(a.height,18,fall)-31*4*fall*(1-fall)-this.lift(a)};
  }

  draw(g){
    const s=this.s,a=s.player.timber,t=s.distance-a.ready,aim=this.aim(a);
    if(a.hit!=null){
      const u=clamp((s.elapsed-a.hit)/.32),q=this.target(a.aim===2);
      if(a.pair){
        const other=this.target(a.aim===1);
        beetle(g,other.x+(s.reducedMotion?0:80*u),other.y,a.aim===1,0,false,1-u);
      }
      const x=q.x-(s.reducedMotion?0:64*u);
      for(let i=0;i<10;i++){
        const angle=i*2.4,dx=Math.cos(angle),dy=Math.sin(angle),r=s.reducedMotion?24:13+55*u;
        const cx=x+r*dx,cy=q.y+r*dy+(s.reducedMotion?0:42*u*u);
        g.fillStyle(i%2?gold:cream,1-u).fillTriangle(cx+dx*13,cy+dy*13,cx+dy*4,cy-dx*4,cx-dy*4,cy+dx*4);
      }
      return;
    }
    const q=this.point(a),active=a.aim||aim;
    g.fillStyle(ink,.32).fillEllipse(q.x,s.terrain.anchorAt(q.x),36,7);
    // While sailing over the log, keep the beetles off the landing marker.
    if(t>=-11&&!(s.campaign.sailFlare&&s.player.sail&&a.kick==null)){
      const alpha=a.kick!=null?1:clamp((t+11)/4)*clamp(((a.pair?bounce:0)+windowM+6-t)/6);
      for(let i=1;i<=(a.pair?2:1);i++){
        const b=this.target(i===2);
        beetle(g,b.x,b.y,i===2,s.reducedMotion?0:Math.sin(t*1.55),active===i,alpha);
      }
      if(aim){
        const b=this.target(aim===2);
        for(let i=1;i<5;i++){
          const u=i/5;
          g.fillStyle(gold,.96).fillCircle(mix(q.x,b.x,u),mix(q.y,b.y,u)-(aim===2?47:6)*4*u*(1-u),2.5);
        }
        const end=-Math.PI/2+Math.PI*2*(1-(t-(aim===2?bounce:0))/windowM);
        for(const [w,c] of [[6,ink],[3,gold]])
          g.lineStyle(w,c,1).beginPath().arc(q.x,q.y,23,-Math.PI/2,end).strokePath();
      }
    }
    if(a.kick!=null&&!s.reducedMotion){
      for(let i=-1;i<=1;i++)g.lineStyle(3,i?wood:cream,.87).lineBetween(q.x-9,q.y+i*8,
        q.x-37+7*Math.abs(i),q.y+i*8+(a.aim===2?13:0));
    }
    round(g,q.x,q.y,s.reducedMotion?0:(q.x-s.startX)/18);
  }
}
