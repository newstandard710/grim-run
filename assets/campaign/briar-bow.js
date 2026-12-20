// The armed post is a bow. Its string follows the runner, while the loop
// overhead stays attached and can still catch the antlers in the next phase.
const ink=0x24182a, mint=0x8bffdc, amber=0xffbd4c, light=0xfff2cb;
const clamp=t=>Math.max(0,Math.min(1,t));
const play=name=>window.GRIM_ACTION_AUDIO?.play('briar-'+name);
const loose=.09, flight=.25, impact=loose+flight;
const standing=s=>s.player.grounded&&!s.lowProfile&&!s.player.holdSlide&&!s.graveRush;
const open=(f,b)=>b.phase==='wind'&&f.duration(b)-b.ms>=400;

// Store fractions of the available lane so the notch stays on screen after
// rotation. Credit only an actual grounded step past it, never a resize.
function lane(f,b){
  const {left,right}=f.bounds(b),post=f.vinePoint(b,b.armed).x;
  const length=b.dir<0?post-left:right-post;
  return {post,length,at:(f.scene.player.x-post)*b.dir/length};
}

export function stringBow(f,b){
  if(!f.campaign.briarBow||!open(f,b)||b.armed<0||f.scene.graveRush)return;
  const {length,at}=lane(f,b),from=Math.max(0,at);
  if(length*(1-from)<26)return;
  b.bow={from,mark:from+Math.min((1-from)*.72,f.moveSpeed()*.18/length)};
}

export function drawString(f,b,dx){
  const a=b.bow;
  if(a.shot!=null||!open(f,b))return;
  const ready=standing(f.scene)&&lane(f,b).at>=a.mark;
  if(ready&&!a.ready&&dx*b.dir>0){
    b.bow={...a,ready:true};
    play('draw');
  }else if(!ready&&a.ready)b.bow={...a,ready:false};
}

export function fireBow(f,b){
  const s=f.scene,a=b.bow;
  if(!a.ready||a.shot!=null||!open(f,b)||!standing(s))return;
  // Commit the next swing to cutting the string. Never reuse it on a vine.
  b.lastSwing=s.swingSequence;
  b.facing=-b.dir;
  b.bow={shot:s.elapsed,start:lane(f,b).at};
  f.trail.observe('Briar Bow fired','Guardian');
}

export function spring(f,b){
  const s=f.scene,a=b.bow,age=s.elapsed-a.shot;
  if(a.hit||a.free)return false;
  if(!standing(s)){b.bow={...a,free:true};return false;}
  const {post,length}=lane(f,b);
  const start=a.start*length,travel=Math.max(0,start-68);
  const t=clamp((age-loose)/flight);
  s.player.x=post+b.dir*(start-travel*t*(2-t));
  b.facing=-b.dir;
  return true;
}

// While the stag is upright the amber heart sits higher than on a pin.
function target(f,b){
  const q=f.heart(b);
  return {x:q.x+b.dir*8*f.scale(),y:q.y-41*f.scale()};
}

export function stepBow(f,b){
  const a=b.bow,s=f.scene,p=s.player;
  if(a.shot==null){
    if(!open(f,b))delete b.bow;
    else if(a.ready&&!standing(s))b.bow={...a,ready:false};
    return;
  }
  const age=s.elapsed-a.shot;
  if(a.hit){
    if(age>=impact+.42)delete b.bow;
    return;
  }
  if(age>=loose&&!a.flying){
    b.bow={...a,flying:true};
    play('loose');
  }
  if(age<impact)return;
  // Settle exactly once, including after a save or a Rewind mid-flight.
  b.bow={...b.bow,hit:true};
  b.hp--;b.flash=190;
  p.briarHits=(p.briarHits||0)+1;
  f.trail.observe('Briar Bow hit','Guardian');
  const q=target(f,b);
  s.puff(q.x,q.y,amber,10);
  play('hit');
  if(!b.hp){b.phase='fall';b.ms=0;}
}

function line(g,points,color,alpha=1){
  for(const [width,tint] of [[5,ink],[2,color]]){
    g.lineStyle(width,tint,alpha).beginPath().moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
    g.strokePath();
  }
}

function thorn(g,x,y,d,color){
  line(g,[x-d*36,y,x,y],light);
  for(const side of [-1,1]){
    g.fillStyle(ink).fillTriangle(x+d*5,y,x-d*19,y+side*10,x-d*13,y);
    g.fillStyle(color).fillTriangle(x,y,x-d*16,y+side*7,x-d*11,y)
      .fillTriangle(x-d*27,y,x-d*40,y+side*7,x-d*36,y);
  }
}

export function paintBow(f,b,g,barX,barY,w){
  const s=f.scene,p=s.player,a=b.bow,d=b.dir;
  const {post:x,length,at}=lane(f,b),floor=s.terrain.anchorAt(x),y=floor-63;
  const fired=a.shot!=null,age=fired?s.elapsed-a.shot:0;
  const q=target(f,b);
  if(a.hit){
    const t=clamp((age-impact)/.42),r=s.reducedMotion?22:12+22*t;
    f.grove.hud.fillStyle(amber,1-t).fillRect(barX+w*b.hp/b.maxHp,barY,w/b.maxHp,5);
    for(let i=0;i<8;i++){
      const u=Math.cos(i*Math.PI/4),v=Math.sin(i*Math.PI/4);
      line(g,[q.x+u*r,q.y+v*r,q.x+u*(r+9),q.y+v*(r+9)],i%2?amber:light,1-t);
    }
    return {text:'Briar Bow · −1'};
  }
  // Stop suggesting a shot in time for a 150 ms reaction. A late press
  // still gets the rest of the firing window, even on a 30 Hz display.
  if(!fired&&(!standing(s)||f.duration(b)-b.ms<580))return;
  const t=clamp((age-loose)/flight),ready=a.ready&&p.attackCooldownMs<=0;
  const color=ready||fired?amber:mint;
  const tension=fired?1-t:clamp((at-a.from)/(a.mark-a.from));
  const nock=x+d*Math.max(0,(fired?a.start:at)*length-16)*(1-clamp(t*4));
  // The two limbs flex toward the runner. The drawn string and the path
  // on the ground give the same information with sound or flashes off.
  const tip=x+d*(8+14*tension);
  for(const side of [-1,1]){
    line(g,[tip,y+side*43,nock,y],color);
    line(g,[x,y,x-d*4,y+side*19,x+d*3,y+side*32,tip,y+side*43],light);
    g.fillStyle(color).fillTriangle(tip,y+side*43,tip+d*11,y+side*46,tip+d*7,y+side*38);
  }
  if(fired){
    const u=clamp(t*1.33),start=x+d*(a.start*length-52);
    const tx=start+(q.x-start)*t,ty=y+(q.y-y)*t-20*Math.sin(Math.PI*t);
    if(!s.reducedMotion)line(g,[tx+d*48*u,ty,tx,ty],amber,.8);
    thorn(g,tx,ty,-d,amber);
    return {text:'Briar Bow'};
  }
  const mark=x+d*a.mark*length;
  line(g,[mark-d*12,floor-6,mark+d*12,floor-6,mark+d*12,floor-19],color);
  if(!a.ready){
    for(const offset of [0,14]){
      const k=mark-d*offset;
      line(g,[k-d*7,y-25,k,y-18,k-d*7,y-11],mint);
    }
    return d<0?{text:'Move left to draw the bow',control:'left'}:
      {text:'Move right to draw the bow',control:'right'};
  }
  thorn(g,nock-d*36,y,-d,color);
  const left=(f.duration(b)-b.ms-580)/(f.duration(b)-580);
  g.lineStyle(5,ink).strokeCircle(q.x,q.y,17);
  g.lineStyle(3,color).beginPath().arc(q.x,q.y,17,-Math.PI/2,Math.PI*(2*left-.5)).strokePath();
  return ready?{text:'Tap Cut · Fire thorn',control:'cut'}:{text:'Bow drawn'};
}
