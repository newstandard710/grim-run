// The stag stays at the post where the Chase Cut landed. Measure the run
// away from that side so a right-to-left charge plays exactly like its mirror.
const far=.76, near=1-far, stride=.68, radius=15;
const amber=0xffc353, mint=0x96ffde, white=0xfff2c9, red=0xff7355, ink=0x231b27;
const clamp=t=>Math.max(0,Math.min(1,t));
const mix=(a,b,t)=>a+(b-a)*clamp(t);
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);
const at=(f,b,u)=>f.world(b,b.anchor-b.dir*u);
const position=(f,b)=>(at(f,b,0)-f.scene.player.x)*b.dir/f.span();
const goal=a=>a.hits===1?near:far;
const direction=(b,a)=>a.hits===1?b.dir:-b.dir;
const limit=(f,a)=>(a.hits?2300:3000)-(f.campaign.hard?350:0);
const recovery=520;

// The ordinary hit, including any moth echo, is already committed. The player
// can release Cut as soon as the heart leaves the chest.
export function stealHeart(f,b){
  if(!f.campaign.heartRun||!f.scene.ui.cutting)return;
  b.phase='heartRun';b.ms=0;
  b.carry={hits:0,thorn:-.14,since:0};
  f.trail.observe('Heart Run started','Guardian');
  play('heart-pulse');
}

export function moveHeart(f,b,dt){
  const s=f.scene,dir=s.ui.arenaDirection;
  if(!dir||b.carry.end)return;
  b.facing=dir;
  // Match the time across the clearing on portrait and landscape. Feet,
  // jumps and slides stay on player time even while the thorn is slowed.
  const u=position(f,b)-dir*b.dir*stride*dt;
  s.player.x=at(f,b,Math.max(.05,Math.min(.80,u)));
}

export function heartThorn(f,b){
  const a=b.carry,lift=a.hits===2?clamp((b.ms-a.since)/165):0;
  const x=at(f,b,a.thorn+(a.liftOffset||0)*(1-lift));
  return {x,y:f.scene.terrain.anchorAt(x)-radius-1-69*lift,radius};
}

function end(f,b,a,reason){
  a.end=reason;a.since=b.ms;
  f.trail.observe('Heart Run · '+reason+' · '+a.hits,'Guardian');
  if(reason!=='Delivered')play('rider-slip');
}

export function stepHeart(f,b,dt){
  const s=f.scene,p=s.player;
  // Guardian snapshots are shallow. Never mutate a previous Rewind sample.
  const a=b.carry={...b.carry},u=position(f,b),age=b.ms-a.since;
  if(a.end){
    if(age>=recovery){delete b.carry;b.phase='rise';b.ms=0;}
    return;
  }
  if(!a.hits){
    // The stretched root tows the thorn. It can catch a stationary runner
    // after the launch grace. The far post catches the root at full stretch.
    a.thorn=Math.min(.38,Math.max(a.thorn,u-.38,-.14+Math.max(0,age-850)*.00043));
  }else{
    // The post holds the thorn until the runner turns back or hesitates.
    // On Hard the second post lifts the same thorn over a sliding Reaper.
    const d=a.hits===1?1:-1;
    if(s.ui.arenaDirection===direction(b,a))a.released=true;
    const travel=a.released?dt:Math.max(0,Math.min(dt,age-(f.campaign.hard?760:1050)));
    a.thorn+=d*travel*.00034;
  }
  if(f.touches(heartThorn(f,b),s.lowProfile))return end(f,b,a,'Caught');
  if(age>=limit(f,a))return end(f,b,a,'Time up');
  if(a.hits===1?u>near:u<far)return;
  a.hits++;a.since=b.ms;delete a.released;
  b.hp--;b.flash=190;
  p.heartRunDamage=(p.heartRunDamage||0)+1;
  const x=at(f,b,a.hits===2?near:far);
  if(!s.reducedMotion)s.puff(x,s.terrain.anchorAt(x)-45,amber,12);
  play('thorn-split');
  if(!b.hp){
    f.trail.observe('Heart Run · Finish · '+a.hits,'Guardian');
    delete b.carry;b.phase='fall';b.ms=0;
    window.GRIM_ACTION_AUDIO?.play('guardian-hart-release',2*b.anchor-1);
  }else if(a.hits===(f.campaign.hard?3:2))end(f,b,a,'Delivered');
  else if(a.hits===2){
    a.liftOffset=a.thorn-.62;
    a.thorn=.62;
  }
}

function strand(g,from,x,y,alpha){
  const sag=Math.min(27,Math.abs(from.x-x)*.12);
  for(const [w,c] of [[4,ink],[1.8,amber]]){
    g.lineStyle(w,c,alpha).beginPath().moveTo(from.x,from.y);
    for(let i=1;i<=12;i++){
      const t=i/12;
      g.lineTo(mix(from.x,x,t),mix(from.y,y,t)+4*t*(1-t)*sag);
    }
    g.strokePath();
  }
}
function heart(g,x,y,r){
  for(const [k,c] of [[1.24,ink],[1,amber],[.69,red]]){
    const w=r*k;
    g.fillStyle(c,1).fillCircle(x-w*.43,y-w*.31,w*.56).fillCircle(x+w*.43,y-w*.31,w*.56)
      .fillTriangle(x-w*.96,y-w*.13,x+w*.96,y-w*.13,x,y+w);
  }
  g.fillStyle(white,1).fillCircle(x-r*.45,y-r*.4,r*.16);
}

function post(g,x,y,age,hit,still){
  // An arch and a pair of inward teeth mark the actual crossing plane.
  const k=clamp(age/350),color=hit?mint:amber;
  const alpha=hit?1-k:.97;
  for(const [w,c] of [[7,ink],[3,color]]){
    const r=hit&&!still?14+20*k:14;
    g.lineStyle(w,c,alpha).beginPath().moveTo(x-r,y).lineTo(x-r,y-66)
      .lineTo(x,y-87).lineTo(x+r,y-66).lineTo(x+r,y).strokePath();
    g.strokeEllipse(x,y,2*r+8,10);
    for(const d of [-1,1])g.beginPath().moveTo(x+d*r,y-55)
      .lineTo(x+d*(r-7),y-45).lineTo(x+d*r,y-35).strokePath();
  }
  if(hit)return;
  g.fillStyle(amber,.13).fillEllipse(x,y-40,24,77);
  for(const d of [-1,1]){
    // Two small leaves grow from the crown of the gate.
    const tip=x+12*d;
    g.fillStyle(ink,1).fillTriangle(x,y-81,tip,y-94,tip-2*d,y-84);
    g.fillStyle(amber,1).fillTriangle(x,y-82,tip-d,y-92,tip-3*d,y-85);
  }
  g.fillStyle(white,1).fillTriangle(x-5,y-8,x+5,y-8,x,y);
}

export function drawHeart(f,b,art){
  const a=b.carry,s=f.scene,p=s.player,g=art.glow,age=b.ms-a.since;
  const dir=direction(b,a),side=dir>0?'right':'left',floor=s.terrain.anchorAt(p.x);
  const x=at(f,b,goal(a)),q=heartThorn(f,b);
  const from=f.heart(b),fade=a.end?1-clamp(age/recovery):1;
  const t=clamp(b.ms/315)*fade;
  // Float above the hood, moving beside it near the HUD or under a high thorn.
  const top=s.renderCameraY+(s.width>s.height&&s.height<480?104:142);
  const shoulder=s.lowProfile?1:clamp((top+137-p.y)/32);
  const handY=Math.max(top,p.y-(s.lowProfile?46:132));
  const hx=mix(from.x,p.x+b.dir*43*shoulder,t),hy=mix(from.y,handY,t);
  if(a.hits&&age<350&&(!a.end||a.end==='Delivered'))
    post(g,at(f,b,a.hits===2?near:far),floor,age,true,s.reducedMotion);
  if(!a.end){
    post(g,x,floor,age,false,s.reducedMotion);
    const rot=s.reducedMotion?0:a.thorn*570;
    art.burr(q,rot);
    for(const [w,c] of [[5,ink],[2,red]])g.lineStyle(w,c,1).strokeCircle(q.x,q.y,q.radius+2);
    const dx=x-p.x;
    if(Math.abs(dx)>39)for(const [w,c] of [[6,ink],[2.5,mint]]){
      const tip=p.x+dir*Math.min(40,Math.abs(dx)/2);
      g.lineStyle(w,c,1).beginPath().moveTo(tip-dir*8,floor-10)
        .lineTo(tip,floor-18).lineTo(tip-dir*8,floor-26).strokePath();
    }
  }
  // A torn strand of sap connects the stolen heart to its owner.
  strand(art.ink,from,hx,hy,fade);
  if(!a.end){
    const left=clamp(1-age/limit(f,a));
    g.lineStyle(5,ink,.88).strokeCircle(hx,hy,16);
    if(left)g.lineStyle(2.5,left<.25?red:mint,1).beginPath()
      .arc(hx,hy,16,-Math.PI/2,Math.PI*(2*left-.5)).strokePath();
  }
  heart(g,hx,hy,10);
  if(a.end)return {text:a.end+(a.hits?' · −'+a.hits:'')};
  const passed=(p.x-q.x)*dir>q.radius+26;
  if(a.hits===1&&!passed)return {text:p.grounded?'Jump up-'+side+' now':'Keep going '+side,control:p.grounded?'':side};
  if(a.hits===2&&!passed)return {text:p.sliding?'Stay low · '+side:'Slide down-'+side+' now',control:p.sliding?side:''};
  return {text:'Run '+side+' through the arch',control:side};
}
