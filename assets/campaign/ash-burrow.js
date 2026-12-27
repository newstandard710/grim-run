// The ember opens a seam under the road. The upper bubble and lower ore
// occupy the same crossing. A single breath reaches the ore, never both beds.
const ink=0x211626,brass=0xb76c40,gold=0xffc638,ivory=0xfff3c7,mint=0x70ffe2,fire=0xff642f;
const clamp=x=>Math.max(0,Math.min(1,x));
const sound=id=>window.GRIM_ACTION_AUDIO?.play(id);
const breath=2340, travel=290, depth=88, exit=440;
const courses=[
  {ore:[970,1410]},
  {ore:[920,1810,2580,3060],air:1810},
  {ore:[850,1300,2020,2690,3130],air:2020},
  {ore:[880,1650,2410,2830],air:1650},
  {ore:[820,1240,1890,2490,2890],air:1890}
];

function course(f,b){
  const c=f.campaign,s=f.scene,p=s.player;
  if(!c.ashBurrow||!p.grounded||p.onSoulPlatform||s.graveRush)return -1;
  if(b)return b.hearthHunt&&b.phase==='stoke'&&b.burrowResult==null&&!f.overHotGrate(b)?(c.hard?4:3):-1;
  if(p.ashPhase!=='travel'||p.ashMs>1100||
    s.bullets.some(v=>!v.dead&&v.campaignTarget))return -1;
  // Separate the cuts from the three Bank Shot and Wildfire offers.
  return (c.hard?[5,9,23]:[3,6,15]).indexOf(p.nextEmber);
}

export function dig(f,b,hits){
  const s=f.scene,p=s.player,index=course(f,b);
  // A low Cut belongs to Bank Shot. Slide pressed during the windup
  // of a standing Cut should instead carry straight into the dive.
  if(index<0||p.rootSwing===s.swingSequence||
    !hits({x:p.x+44,y:p.y-64,width:40,height:42}))return false;
  p.burrow={index,ms:0,depth:0,hits:0,airUntil:breath};
  if(b){
    b.phase='burrow';b.ms=0;
    b.facing=p.x<f.cameraX(b)+s.width*.5?1:-1;
  }else{
    p.ashPhase='burrow';p.ashMs=0;
  }
  p.sliding=true;p.slideMs=0;
  s.puff(p.x+56*(b?.facing??1),p.y-22,brass,10);
  sound('coal-pop');
  return true;
}

export function burrowCue(f,b){
  const s=f.scene,p=s.player,r=p.burrow;
  if(!r){
    if(b?.burrowResult&&(b.phase==='struck'||b.phase==='fall'))
      return {text:'Ash Burrow · −'+b.hitValue+' HP'};
    if(!p.sliding&&p.attackCooldownMs<=0&&course(f,b)>=0&&(b?b.ms<f.duration(b)-160:p.ashMs<940))
      return {text:'Cut · Ash Burrow',control:'attack'};
    return;
  }
  const {air}=courses[r.index];
  if(r.end!=null)return {text:r.hits?'Ash Burrow ×'+r.hits:'Back to the surface'};
  if(air&&r.ms>=air-610&&r.ms<air)
    return {text:p.holdSlide?'Release for air · hold for one':'Catch the bubble'};
  if(air&&r.ms>=air&&!r.refilled)return {text:'Out of air · surfacing'};
  if(!p.holdSlide)return {text:'Hold Slide to dive',control:'slide'};
  return {text:r.hits?'Stay deep · '+r.hits+(b?r.hits===1?' hit':' hits':' Gold'):'Stay deep',control:'slide'};
}

// Integrate exactly to each contact, even on a long frame. The player
// snapshot shares the previous value with Rewind, so replace it every tick.
export function tunnel(f,b,dt){
  const s=f.scene,p=s.player,r={...p.burrow},route=courses[r.index];
  p.burrow=r;
  const next=r.ms+dt;
  const move=to=>{
    r.depth=clamp(r.depth+(p.holdSlide&&r.end==null?1:-1)*(to-r.ms)/travel);
    r.ms=to;
  };
  for(const at of route.ore){
    if(r.ms>=at||next<at||at>r.airUntil||r.end!=null)continue;
    move(at);
    if(at===route.air&&r.depth<=.24){
      r.refilled=true;r.airUntil=at+breath;
      s.puff(p.x,s.terrain.anchorAt(p.x)-16,mint,9);sound('ice-freeze');
    }else if(r.depth>=.76){
      r.hits++;r.hitAt=at;
      s.puff(p.x,s.terrain.anchorAt(p.x)+depth-16,gold,10);
      sound('coal-smash');
      if(!b){
        s.coinCount++;s.goldCollected++;p.burrowGold=(p.burrowGold||0)+1;
      }
    }
  }
  const end=Math.min(route.ore.at(-1),r.airUntil);
  if(next>=end&&r.end==null){move(end);r.end=end;}
  move(next);
  p.y=s.terrain.anchorAt(p.x)+depth*r.depth;
  if(r.ms<end+exit)return;
  delete p.burrow;
  p.sliding=p.holdSlide;p.slideMs=0;
  if(!b){
    p.ashPhase=null;
    s.trailCounter(r.hits?'fire-clear':'ember-quench',r.hits?'Ash Burrow · +'+r.hits+' Gold':'Ember out');
    return;
  }
  b.ms=0;b.burrowResult=Math.min(b.hp,r.hits);
  if(!r.hits){
    // Restore the full windup and the original hot grate. No repeat digs.
    b.phase='stoke';sound('guardian-cinder-bell');return;
  }
  b.hitValue=b.burrowResult;
  b.hp-=b.hitValue;p.burrowDamage=(p.burrowDamage||0)+b.hitValue;
  const x=f.hearth(b,b.source);
  b.landing=f.fraction(b,x);
  b.phase=b.hp?'struck':'fall';
  s.puff(x,s.terrain.anchorAt(x)-54,gold,18);
  sound(b.hp?'guardian-cinder-break':'guardian-cinder-fall');
}

function gem(g,x,y,c){
  g.fillStyle(c,.09).fillCircle(x,y,23).fillStyle(c,.14).fillCircle(x,y,18);
  g.fillStyle(ink).fillCircle(x,y,15);
  g.lineStyle(2,c).strokeCircle(x,y,13);
  g.fillStyle(c).fillTriangle(x,y-10,x+8,y,x,y+10).fillTriangle(x,y-10,x-8,y,x,y+10);
  g.fillStyle(ivory).fillTriangle(x,y-9,x-6,y,x,y+3);
  g.fillStyle(brass).fillTriangle(x,y+9,x+6,y,x,y+3);
}

export function drawSeam(g,f,b,front=g){
  const s=f.scene,p=s.player,r=p.burrow,dir=b?.facing??1,floor=s.terrain.anchorAt(p.x);
  if(!r){
    if(b&&b.phase!=='stoke'||!burrowCue(f,b))return false;
    const x=p.x+dir*64,y=floor-46;
    gem(g,x,y,gold);
    for(const sign of [-1,1])
      g.lineStyle(5,ink).lineBetween(x+sign*10,y+18,x,y+26)
        .lineStyle(2.5,mint).lineBetween(x+sign*10,y+18,x,y+26);
    return true;
  }
  const route=courses[r.index],ms=r.ms;
  const speed=Math.min(.194,s.width*.42/940),at=t=>p.x+dir*(t-ms)*speed;
  const alpha=clamp(Math.min(ms/210,r.end==null?1:(r.end+exit-ms)/175));
  // A cutaway through the rock. Drift the strata with the ore, keeping
  // the two paths and the air gauge in the same frame on narrow screens.
  const left=s.cameraX,w=s.width;
  const bottom=floor+depth+20,y=floor+depth-17;
  g.fillStyle(0x160f17,alpha*.90).fillRect(left,floor+2,w,depth+18);
  for(let i=0;i<4;i++){
    const size=8+i*8;
    g.fillStyle(0xcf501f,.045*alpha).fillRect(left,y-size,w,2*size);
  }
  const offset=dir*ms*speed,first=Math.floor((left-p.x+offset)/37);
  for(let i=first;i<=first+1+w/37;i++){
    const x=p.x+i*37-offset,k=Math.sin(i*91),h=5+k*3;
    for(const sign of [-1,1]){
      const edge=sign===1?floor+2:bottom;
      const tip=edge+sign*(h+(sign===1?4:7));
      g.fillStyle(0x522c2b,alpha).fillTriangle(x-3,edge,x+42,edge,x+23,tip)
        .fillStyle(0x251c22,alpha).fillTriangle(x-4,edge,x+14,edge,x+23,tip);
      g.lineStyle(1,0xd17a3d,alpha*.6).lineBetween(x+23,tip,x+37,edge+sign*3);
      g.fillStyle(brass,.45*alpha).fillCircle(x+14,tip+sign*5,1.4);
    }
    g.fillStyle(0x0b0912,alpha*.7).fillTriangle(x+2,floor+7,x+16,floor+11,x+8,floor+31+12*k);
    g.fillStyle(0xff9636,alpha*.66).fillCircle(x+7,y-13-15*k,1.1);
    g.lineStyle(1,fire,alpha*.45).lineBetween(x,y+2*k,x+17,y-2*k).lineBetween(x+17,y-2*k,x+37,y);
  }
  // The wake joins the hood to the trailing sparks. Keep the air pocket
  // in front of the Keeper, including when it passes directly under a boot.
  if(!s.reducedMotion&&!s.steadyCues)for(let i=0;i<9;i++){
    const t=(i/9+ms/400)%1,x=p.x-dir*(24+t*130),cy=p.y-14-16*Math.sin(i*11)-t*t*18;
    g.lineStyle(2,fire,1-t).lineBetween(x,cy,x-dir*9,cy+1);
    g.fillStyle(gold,1-t).fillCircle(x,cy,1.8);
  }
  for(const t of route.ore){
    const x=at(t);
    if(t<=ms||x<left-18||x>left+w+18||r.end!=null)continue;
    gem(g,x,y,b?fire:gold);
    if(t===route.air){
      const cy=floor-17;
      front.lineStyle(2,mint,.75).lineBetween(x,cy+17,x,y-17);
      front.fillStyle(ink).fillCircle(x,cy,16);
      front.lineStyle(3,mint).strokeCircle(x,cy,13).strokeCircle(x+10,cy-16,4);
      front.fillStyle(ivory).fillCircle(x-5,cy-5,3);
    }
  }
  if(r.hitAt!=null&&ms-r.hitAt<290){
    const u=(ms-r.hitAt)/290;
    g.lineStyle(3,gold,1-u).strokeCircle(p.x,y,s.reducedMotion?19:14+22*u);
  }
  const air=clamp((r.airUntil-ms)/breath),bar=floor-76;
  front.fillStyle(ink).fillRoundedRect(p.x-39,bar-5,78,11,5);
  front.fillStyle(air>.23?mint:fire).fillRect(p.x-35,bar-2,70*air,5);
  for(let i=0;i<r.hits;i++)front.fillStyle(gold).fillCircle(p.x+10*i-5*(r.hits-1),bar-12,3);
  if(b&&r.end!=null&&r.hits){
    const t=clamp((ms-r.end)/exit),x=f.hearth(b,b.source);
    for(let i=0;i<r.hits;i++){
      const u=clamp(t*1.4-i*.11),cx=p.x+(x-p.x)*u,cy=p.y-20-57*u-52*Math.sin(u*Math.PI);
      front.fillStyle(fire).fillCircle(cx,cy,8).fillStyle(ivory).fillCircle(cx,cy,4);
    }
  }
  return true;
}
