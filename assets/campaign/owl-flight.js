import {BurrSkip} from './burr-skip.js?v=83a6f305fe1f';
// One free stretch before each shop. The last landing leaves the normal
// run-up for the ravine. On a race the air route trades away the blue bell.
const flights=[
  {perch:417, rings:[426]},
  {perch:1041,rings:[1051,1066]},
  {perch:1895,rings:[1905,1920,1935]}
];
const ink=0x171831,plum=0x654483,lilac=0xd4aeff,ivory=0xfff7da,gold=0xffc446;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const unit=()=>window.GRIM_CONFIG.pxPerMeter;
const world=(s,m)=>s.startX+m*unit();
const play=id=>window.GRIM_ACTION_AUDIO?.play(id);
const high=i=>i%2===0;
const level=i=>high(i)?120:24;
const landing=a=>a.rings.at(-1)+8;

// A wingbeat gives the owl an upward impulse. Measure the parabola in
// metres so the crossing height survives a slowdown, boost or long frame.
export function altitude(a,m){
  const d=m-(a.flap??m);
  const rise=a.flap==null?0:Math.max(0,Math.min(108,a.lift+24*d-1.5*d*d));
  return (24*ease((m-a.from)/4)+rise)*ease((landing(a)-m)/8);
}

function onTarget(a,i){
  return Math.abs(altitude(a,a.rings[i])-level(i))<=32;
}

function owl(g,x,y,span,beat){
  // Jointed wings with a fan of light-edged primaries behind the mask.
  for(const d of [-1,1]){
    const elbow=x+d*span*.52,ey=y-9-11*beat;
    const tip=x+d*span,ty=y-5-28*beat;
    g.fillStyle(ink,1).fillTriangle(x,y+10,elbow,ey-5,tip,ty-3);
    for(let i=0;i<5;i++){
      const u=i/5,fx=tip-d*span*.49*u,fy=ty+u*(ey-ty+20);
      g.fillStyle(ink,1).fillTriangle(x,y-6,fx,fy-4,fx-d*10,fy+14)
        .fillStyle(i%2?plum:lilac,1).fillTriangle(x,y,fx-d*4,fy,fx-d*11,fy+10);
    }
    g.lineStyle(5,ink,1).beginPath().moveTo(x,y).lineTo(elbow,ey).lineTo(tip,ty).strokePath();
    g.lineStyle(2,ivory,1).beginPath().moveTo(x,y).lineTo(elbow,ey).lineTo(tip,ty).strokePath();
  }
  g.fillStyle(ink,1).fillEllipse(x,y,39,31);
  for(const d of [-1,1]){
    g.fillStyle(ink,1).fillTriangle(x,y-7,x+d*21,y-20,x+d*16,y+8);
    g.fillStyle(ivory,1).fillTriangle(x,y-7,x+d*17,y-13,x+d*10,y+10)
      .fillTriangle(x,y-7,x+d*11,y+9,x,y+14);
    g.fillStyle(ink,1).fillCircle(x+d*8,y,5);
    g.fillStyle(gold,1).fillCircle(x+d*8,y,2.6);
  }
  g.fillStyle(gold,1).fillTriangle(x-3,y+4,x+3,y+4,x,y+10);
}

function hoop(g,x,y,up,lit){
  const color=lit?gold:lilac,dir=up?-1:1;
  for(const [w,c] of [[7,ink],[3,color]]){
    g.lineStyle(w,c,1).strokeEllipse(x,y,41,70);
    g.beginPath().moveTo(x-8,y+dir*39).lineTo(x,y+dir*46).lineTo(x+8,y+dir*39).strokePath();
  }
  // A diagonal feather stays distinct from ordinary round Gold.
  g.fillStyle(ink,.9).fillCircle(x,y,15);
  g.fillStyle(gold,1).fillTriangle(x-6,y+7,x-5,y-6,x+9,y-12)
    .fillTriangle(x-6,y+7,x+10,y-11,x+6,y+3);
  g.lineStyle(2,ivory,1).lineBetween(x-9,y+11,x+6,y-7);
}

export class OwlFlight {
  constructor(trail){this.trail=trail;this.s=trail.s;this.skip=new BurrSkip(trail);}

  nearby(){
    const s=this.s,p=s.player;
    if(!s.campaign.owlFlight||s.campaign.guardian||s.graveRush||p.hp<=0||p.owl||p.heartCrow)return;
    return flights.find(a=>a.perch>s.distance&&a.perch-s.distance<32);
  }

  ready(a){
    const s=this.s,p=s.player,dx=world(s,a.perch)-p.x;
    return p.grounded&&!s.lowProfile&&!p.holdSlide&&!p.onSoulPlatform&&!p.attackCooldownMs&&
      dx>=49+s.speed*this.trail.worldMs(140)/1000&&dx<=117+s.speed*this.trail.worldMs(155)/1000;
  }

  cut(hits){
    const s=this.s,p=s.player,a=this.nearby();
    if(!a||!p.grounded||s.lowProfile||p.holdSlide||p.onSoulPlatform||p.cast)return;
    const x=world(s,a.perch),y=s.terrain.anchorAt(x)-75;
    if(!hits({x:x-22,y:y-24,width:44,height:48}))return;
    p.owl={...a,from:s.distance,next:0,hits:0,
      ...(s.campaign.burrSkip&&s.ui.cutting?{loadAt:s.elapsed+.15}:{})};
    p.grounded=false;p.y-=1;p.velocityY=0;p.coyoteMs=0;p.jumpsUsed=1;
    p.jumpHeld=false;p.hoverPressKind='none';p.bufferJumpMs=0;p.jumpAgeMs=0;
    this.trail.bite.hit({x,y});
    this.trail.observe('Owl freed',a.perch);
    play('flock-rise');
  }

  flap(){
    const s=this.s,p=s.player,a=p.owl;
    if(a.skip)return this.skip.flap();
    if(a.next===a.rings.length)return;
    // Rewind frames share this record. Never mutate the old flight.
    p.owl={...a,flap:s.distance,lift:Math.max(0,altitude(a,s.distance)-24)};
    p.velocityY=-24*s.speed/unit();
    p.jumpAgeMs=0;p.visualLaunchVelocity=-p.velocityY;
    play('raven-hover');
  }

  speed(){
    const s=this.s,a=s.player.owl;
    if(a.skip)return this.skip.speed(a);
    return a.boost==null?1:1+.75*ease((a.boost+9-s.distance)/9);
  }

  ride(){
    const s=this.s,p=s.player,m=s.distance;
    if(p.owl.loadAt!=null)this.skip.load();
    if(p.owl.skip)this.skip.step();
    const a=p.owl,ground=s.terrain.anchorAt(p.x);
    const height=x=>a.skip?this.skip.height(a,x):altitude(a,x);
    const lift=height(m);
    // Stay above the terrain sweep’s 1.5 px contact tolerance until dismount.
    p.y=ground-Math.max(2,lift);
    p.velocityY=(height(m-.01)-lift)*100*s.speed/unit();
    if(m>=(a.skip?this.skip.landing(a):landing(a))){
      // Cross the surface so the ordinary landing handles Slide, wing
      // reserves, footfalls and slopes on the same simulation frame.
      delete p.owl;p.velocityY=160;p.y=ground+1;
      return;
    }
    if(a.skip)return;
    const i=a.next,gate=a.rings[i];
    if(gate==null||m<gate)return;
    const hit=onTarget(a,i);
    p.owl={...a,next:i+1,hits:a.hits+Number(hit),boost:hit?gate:null};
    this.trail.observe(hit?'Owl feather':'Missed feather',gate);
    if(!hit){play('wing-fold');return;}
    p.owlGold=(p.owlGold||0)+1;
    s.coins.push({x:p.x,baseY:p.y,offset:s.lowProfile?-16:-43,kind:'owl',taken:false});
    s.trailCounter('flock-clear','Owl Flight · Speed boost');
  }

  cue(){
    const s=this.s,p=s.player,a=p.owl;
    if(!a){
      const row=this.nearby();
      if(!row||!p.grounded||s.lowProfile||p.holdSlide||p.onSoulPlatform)return;
      // Keep the preceding Hard branch and rolling seed warnings visible.
      if((row.perch===417&&s.campaign.hard&&s.distance<398)||
         (p.thorn?.paired&&!p.thorn.burr&&p.thorn.action==='evade'))return;
      const offer=s.campaign.burrSkip?{option:'Hold Cut for Burr Skip',priority:true}:{};
      if(this.ready(row))return {text:'Cut to ride the owl',control:'attack',...offer};
      if(row.perch-s.distance>14)return {text:'Owl tether · Cut on gold',...offer};
      return;
    }
    if(a.skip)return this.skip.cue(a);
    if(a.loadAt!=null)return {text:'Hold for Burr Skip'};
    const i=a.next;
    if(i===a.rings.length)return {text:'Owl Flight · '+a.hits+'/'+i};
    if(!high(i))return {text:'Glide low · wait'};
    if(onTarget(a,i))return {text:'Wings up · glide'};
    const left=a.rings[i]-s.distance;
    if(left>12)return {text:'Get ready to flap'};
    if(left>=3.5)return {text:'Tap Jump to flap',control:'jump'};
  }

  draw(g){
    const s=this.s,p=s.player,a=p.owl||this.nearby();
    if(!a)return;
    const beat=s.reducedMotion?0:Math.cos(s.elapsed*13);
    if(!p.owl){
      const x=world(s,a.perch),y=s.terrain.anchorAt(x),lit=this.ready(a);
      const c=lit?gold:lilac;
      for(const [w,color] of [[7,ink],[3,c]])
        g.lineStyle(w,color,1).lineBetween(x,y,x,y-115).strokeCircle(x,y-75,lit?19:24);
      g.fillStyle(ink,1).fillCircle(x,y-75,15);
      g.lineStyle(4,c,1).lineBetween(x-8,y-66,x+8,y-84);
      owl(g,x,y-121,43,beat);
      return;
    }
    if(a.skip)this.skip.draw(g,a);
    else for(let i=a.next;i<a.rings.length;i++){
      const x=world(s,a.rings[i]);
      if(x-p.x>s.width)break;
      const lit=onTarget(a,i);
      hoop(g,x,s.terrain.anchorAt(x)-level(i)-36,high(i),lit);
    }
    const glide=ease((s.distance-a.from)/5);
    const x=p.x+(world(s,a.perch)-p.x)*(1-glide),y=p.y-2-118*(1-glide);
    if(a.boost!=null&&s.distance-a.boost<9){
      const t=(s.distance-a.boost)/9;
      for(let i=-1;i<=1;i++)
        g.lineStyle(3,gold,1-t).lineBetween(x-20,y+9*i,x-(s.reducedMotion?50:60+50*t),y+13*i);
    }
    const flap=a.skip?.gust??a.flap;
    const stroke=flap!=null&&s.distance-flap<6?Math.cos((s.distance-flap)*Math.PI/3):beat*.45;
    owl(g,x,y,57,s.reducedMotion?0:stroke);
  }
}
