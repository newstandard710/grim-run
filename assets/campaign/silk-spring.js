// The next jump starts with the energy left in the web. Pump to gain one
// height, or let it lose one. A dive can still catch a pod below the arc.
// Keep both ends clear of the terrain sweep’s 1.5 px landing tolerance.
const clearance=4, heights=[54,96,138], bed=30, dip=560, hop=490, settle=350;
const road=['1','12','121'];
const ink=0x20162f, sky=0x8ef2ef, gold=0xffbc52, ivory=0xfff6cf, rose=0xff867d;
const sound=id=>window.GRIM_ACTION_AUDIO?.play(id);
const target=a=>Number(a.line[a.index]);
const rise=level=>Math.sqrt((heights[level]-bed)/.00038);
const offset=(a,ms)=>.145*(rise(a.level)-ms);
const launch=a=>a.pumped?Math.min(2,a.level+1):Math.max(0,a.level-1);
const flex=a=>a.phase==='dip'||a.phase==='hop'&&a.ms>=hop-150;

function height(a){
  const t=a.ms;
  switch(a.phase){
    case 'hop': return clearance+(bed-clearance)*t/hop+208*(t/hop)*(1-t/hop);
    case 'dip': return bed-25*Math.sin(Math.PI*t/dip);
    case 'drop': return bed-(bed-clearance)*(t/settle)**2;
    case 'fly':
      if(a.dive!=null)return a.from-(a.from-bed)*(t-a.dive)/a.fall;
      return heights[a.level]-.00038*(t-rise(a.level))**2;
  }
}

// Solve the downward crossing in continuous time. The cocoon moves during
// the plunge, so judging it at button-down would reward late swings.
function plunge(a){
  if(a.phase!=='fly'||a.dive!=null||a.judged||a.level<=target(a))return;
  const from=height(a),gap=from-heights[target(a)];
  if(gap<0)return;
  const contact=a.ms+gap/.62;
  return {dive:a.ms,from,fall:(from-bed)/.62,contact,ready:Math.abs(offset(a,contact))<=25};
}

export class SilkSpring {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  offered(){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    if(!this.f.campaign.silkSpring||!p.grounded||p.onSoulPlatform||p.silkSpring||
       s.graveRush||s.gunCooldownMs>0||p.attackMs>0||p.hp<=0)return false;
    if(b)return b.silkArena&&b.phase==='pinned'&&b.severed&&!b.drawn&&!b.cuts&&b.mountAt==null;
    if(!road[p.nextSpider-1]||!p.slidUnderSpider||p.spiderHit||p.silkWrap||p.sling||
       p.slice||p.flock||p.wings||p.silkPair||p.recall)return false;
    const past=p.x-s.forestRoute.spiders[p.nextSpider-1];
    // Stop before the jump for the rock after the third spider.
    return past>=36&&past<=216&&!s.bullets.some(v=>!v.dead&&v.campaignTarget==='silk-'+p.nextSpider);
  }

  begin(){
    if(!this.offered())return false;
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    let line=road[p.nextSpider-1];
    if(b){
      line=(b.molted?'101':'121')+(this.f.campaign.hard?'2':'');
      b.phase='silkSpring';b.ms=0;b.podMs=0;b.from=b.landing;
      b.facing=this.f.playerFraction(b)<.5?1:-1;
      b.perch=b.facing===1?.91:.09;
      line=line.slice(0,b.hp);
    }else{
      p.spiderX=null;p.slidUnderSpider=false;
    }
    p.silkSpring={phase:'hop',ms:0,line,index:0,level:0,hits:0};
    p.grounded=false;p.y-=clearance;p.jumpsUsed=1;p.coyoteMs=0;p.velocityY=-480;
    p.airTuck=false;p.sliding=false;p.holdSlide=false;p.slideReleaseBufferMs=0;
    p.jumpHeld=false;p.hoverPressKind='none';p.jumpAgeMs=0;p.visualLaunchVelocity=480;
    sound('silk-reel');
    s.refreshTrailFeedback();
    return true;
  }

  jump(){
    const p=this.s.player,a=p.silkSpring;
    if(!flex(a)||a.pumped)return;
    p.silkSpring={...a,pumped:true};
    sound('stitch-peg');
    this.s.refreshTrailFeedback();
  }

  cut(){
    const p=this.s.player,a=p.silkSpring,d=plunge(a);
    if(!d)return;
    p.silkSpring={...a,...d};
    p.airTuck=true;
    sound('bounce-dive');
    this.s.refreshTrailFeedback();
  }

  impact(a,time){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    a.judged=true;
    const dx=offset(a,time);
    if(Math.abs(dx)>25||a.level<target(a))return sound('flock-miss');
    a.hits++;a.hit=true;
    a.burst={dx,at:s.elapsed,y:heights[target(a)]};
    if(b){
      b.hp--;b.flash=270;
      p.springDamage=(p.springDamage||0)+1;
      sound('stitch-impact');
    }else{
      s.coinCount++;s.goldCollected++;
      p.springGold=(p.springGold||0)+1;
      sound('silk-crash');
    }
  }

  // Keep the same clock as the queen and Death's Delay. Carry fractional
  // frames across changes of direction without editing a Rewind snapshot.
  ride(dt){
    const s=this.s,p=s.player,a={...p.silkSpring},floor=s.terrain.anchorAt(p.x);
    if(a.burst&&s.elapsed-a.burst.at>.34)delete a.burst;
    a.ms+=dt;
    if(a.phase==='hop'&&a.ms>=hop){
      a.phase='dip';a.ms-=hop;
      sound('stitch-hook');
    }
    if(a.phase==='dip'&&a.ms>=dip){
      a.level=launch(a);a.pumped=false;
      a.phase='fly';a.ms-=dip;
      p.jumpAgeMs=0;p.visualLaunchVelocity=rise(a.level)*.76;
      sound('bounce-'+(a.level+1));
    }
    if(a.phase==='fly'){
      const top=rise(a.level),end=a.dive==null?2*top:a.dive+a.fall;
      const contact=a.contact??top+Math.sqrt(Math.max(0,heights[a.level]-heights[target(a)])/.00038);
      if(!a.judged&&a.ms>=contact)this.impact(a,contact);
      if(a.ms>=end){
        p.airTuck=false;
        a.ms-=end;a.index++;
        if(a.dive!=null)a.level=0;
        delete a.dive;delete a.from;delete a.fall;delete a.contact;delete a.ready;delete a.judged;delete a.hit;
        a.phase=a.index===a.line.length?'drop':'dip';
        if(a.phase==='dip')sound('stitch-hook');
      }
    }
    if(a.phase==='drop'&&a.ms>=settle){
      delete p.silkSpring;
      // Use the regular touchdown path to reset wings and landing animation.
      p.y=floor+1;p.velocityY=175;
      const b=this.f.campaign.guardian;
      if(b){
        b.landing=b.perch;b.ms=0;
        if(b.hp)this.f.beginClimb(b);
        else{b.phase='fall';sound('guardian-brood-fall');}
      }else s.trailCounter(a.hits?'flock-clear':'flock-miss','Silk Spring · '+a.hits+' Gold');
      return;
    }
    const y=floor-height(a);
    if(dt>0)p.velocityY=(y-p.y)*1000/dt;
    p.y=y;p.silkSpring=a;
  }

  cue(){
    const a=this.s.player.silkSpring;
    if(a.phase==='drop')return [a.hits+' of '+a.line.length+' burst',''];
    if(a.phase==='fly'){
      if(a.judged)return [a.hit?'Cocoon burst':'Missed the cocoon',''];
      if(plunge(a)?.ready)return ['Cut to dive','attack'];
      if(a.dive!=null)return ['Diving',''];
      if(a.level>target(a))return ['Get ready to dive',''];
      return [a.level===target(a)?'On target':'Too low',''];
    }
    if(a.pumped)return [launch(a)>target(a)?'Too high · watch for Cut':'Web charged',''];
    if(target(a)<=launch(a))return ['Let it bounce low',''];
    return flex(a)?['Jump now · boost','jump']:['Jump as the web dips',''];
  }

  hide(){this.ink?.setVisible(false);}

  draw(){
    const s=this.s,p=s.player,a=p.silkSpring,b=this.f.campaign.guardian;
    if(!a&&!this.offered())return;
    const g=(this.ink??=s.add.graphics().setDepth(13.6)).setVisible(true).clear();
    const x=p.x,ground=s.terrain.anchorAt(x),y=ground-bed,d=b?b.facing:1;
    const sag=a?.phase==='dip'?bed-height(a):a?.phase==='drop'?bed-height(a):0;
    const bright=a&&flex(a)&&!a.pumped&&target(a)>launch(a);
    const thread=bright?gold:a?.pumped?ivory:sky;
    // A double strand with cross ties deforms at the boots.
    const radius=Math.min(87,s.width*.2);
    const point=(t,lower)=>[x+radius*t,y+sag*(1-Math.abs(t))+(lower?9*(1-t*t):0)];
    for(let i=-3;i<=3;i++)g.lineStyle(2,ink).lineBetween(...point(i/4,false),...point(i/4,true));
    for(const lower of [true,false]){
      for(const [w,c] of [[5,ink],[2,lower?sky:thread]]){
        g.lineStyle(w,c).beginPath().moveTo(...point(-1,lower));
        for(let i=-7;i<=8;i++)g.lineTo(...point(i/8,lower));
        g.strokePath();
      }
    }
    for(const side of [-1,1]){
      const u=x+side*radius;
      g.fillStyle(ink).fillCircle(u,y,7).fillStyle(thread).fillCircle(u,y,4);
      if(!a||bright)for(const k of [0,8]){
        const v=y-11-k;
        for(const [w,c] of [[5,ink],[2.5,thread]])
          g.lineStyle(w,c).beginPath().moveTo(u-7,v).lineTo(u,v-5).lineTo(u+7,v).strokePath();
      }
    }
    if(!a)return;
    if(a.phase!=='drop'&&!a.hit){
      const travel=a.phase==='fly'?offset(a,a.ms):a.phase==='dip'?79+42*(1-a.ms/dip):121;
      const u=x+d*travel,v=ground-heights[target(a)]+12;
      const ready=plunge(a)?.ready;
      g.lineStyle(1.5,ivory,.68).lineBetween(u,s.renderCameraY,u,v-12);
      g.fillStyle(ink).fillEllipse(u,v,32,38).fillStyle(0xa75225).fillEllipse(u,v,25,31);
      for(let i=-1;i<=1;i++)g.lineStyle(3,gold).lineBetween(u-10,v+i*7+4,u+10,v+i*7-4);
      g.fillStyle(ivory).fillEllipse(u-4,v-5,6,11);
      if(ready||a.level>target(a)&&a.phase==='fly'){
        for(const side of [-1,1])for(const [w,c] of [[6,ink],[3,ready?gold:rose]]){
          const px=u+side*24;
          g.lineStyle(w,c).beginPath().moveTo(px-6,v-6).lineTo(px,v+2).lineTo(px+6,v-6).strokePath();
        }
      }
    }
    if(a.burst){
      const t=(s.elapsed-a.burst.at)/.34,u=x+d*a.burst.dx,v=ground-a.burst.y+12;
      const r=s.reducedMotion?21:13+32*t;
      g.lineStyle(3,gold,1-t).strokeCircle(u,v,r);
      for(let i=0;i<9;i++){
        const angle=i*2*Math.PI/9,dx=Math.cos(angle),dy=Math.sin(angle);
        const cx=u+r*dx,cy=v+r*dy;
        g.fillStyle(i%2?gold:ivory,1-t).fillTriangle(cx+11*dx,cy+11*dy,cx-3*dy,cy+3*dx,cx+3*dy,cy-3*dx);
      }
    }
  }
}
