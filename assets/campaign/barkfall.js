// Shoulder, saddle and haunch on the painted hart, in atlas pixels relative
// to its hoof pivot. Follow the four in-betweens as well as the key poses.
const keys=[
  [-16,126,18,112,61,106],[-17,128,20,110,62,99],[-8,133,27,116,69,100],
  [-14,101,21,98,57,103],[-26,107,19,97,68,75],[-20,114,18,101,60,88],
  [-16,99,19,116,55,122],[-6,100,30,69,70,54],[-16,49,33,62,80,64]
];
const backs=[...keys];
for(const [a,b] of [[0,1],[1,2],[2,0],[0,3],[3,4],[4,5],[5,6],[6,7],[7,0],[7,8],[5,7]])
  for(let i=1;i<=4;i++)backs.push(keys[a].map((v,k)=>v+(keys[b][k]-v)*i/5));

const clamp=t=>Math.min(1,Math.max(0,t));
const ink=0x321e19,amber=0xffac32,honey=0xffe590,ivory=0xfff6cb;
const radians=Math.PI/180;
const flight=520,grow=220;

// Work from the tail toward the neck. The last plate sits over the shoulder,
// clear of the heart target. Flip before rotating, just like the body sprite.
export function socket(p,index,max){
  const line=backs[p.frame],t=(index+.5)/max;
  const start=t<.5?0:2,f=2*t-start/2;
  const x=-p.dir*(line[start]+(line[start+2]-line[start])*f)*p.scale;
  const y=-(line[start+1]+(line[start+3]-line[start+1])*f)*p.scale*p.stretch;
  const a=p.angle*radians,c=Math.cos(a),s=Math.sin(a);
  return {x:p.x+x*c-y*s,y:p.y+x*s+y*c,angle:a-p.dir*(.13+t*.71)};
}

// One immutable launch per lost point. Save the origin in arena units so a
// turn, a change of pose or a rotation cannot drag a loose plate with the stag.
// A settled flower needs only its index. Never modify a shared Rewind array.
export function shed(f,b,pose){
  const lost=b.maxHp-b.hp,old=b.bark.length;
  const next=b.bark.slice(),scale=pose.scale;
  for(let n=old;n<lost;n++){
    const q=socket(pose,b.maxHp-1-n,b.maxHp);
    next.push({at:b.barkMs,u:(q.x-f.world(b,0))/f.span(),
      h:(pose.floor-q.y)/scale,angle:q.angle,spin:pose.dir*(n%2?1:-1)});
  }
  b.bark=next;
  window.GRIM_ACTION_AUDIO?.play('bark-'+Math.min(3,lost-old));
}

export function stepBark(b,ms){
  if(!b.bark.length||!b.bark.at(-1))return;
  const before=b.barkMs;
  b.barkMs+=ms;
  const last=b.bark.at(-1).at+flight;
  if(!b.hp&&before<last&&b.barkMs>=last)window.GRIM_ACTION_AUDIO?.play('bark-bloom');
  if(b.barkMs>=last+grow)b.bark=b.bark.map(()=>null);
}

// A ridge of layered bark with a bright seam of sap down each fluted face.
function plate(g,x,y,angle,size,alpha){
  const dx=Math.sin(angle)*size,dy=-Math.cos(angle)*size;
  const point=(u,v)=>[x+u*dx-v*dy,y+u*dy+v*dx];
  const tip=point(16,0),left=point(3,-6),right=point(6,6),heel=point(-13,1);
  g.fillStyle(ink,alpha).fillTriangle(...left,...tip,...right).fillTriangle(...left,...heel,...right);
  const base=point(-9,1),peak=point(12,0);
  g.fillStyle(0xa04d21,alpha).fillTriangle(...peak,...point(3,-4.5),...base);
  g.fillStyle(amber,alpha).fillTriangle(...peak,...point(5,4.5),...base);
  g.lineStyle(1.6*size,honey,alpha).lineBetween(...point(-4,0),...peak);
  g.lineStyle(size,honey,alpha).lineBetween(...point(1,0),...point(5,3));
  g.fillStyle(ivory,alpha).fillCircle(...point(5,0),1.4*size);
}

function flower(g,x,y,size,alpha,n){
  const side=n%2?1:-1,h=size*(15+n%3*3),cx=x+side*size*3,cy=y-h;
  g.fillStyle(0x182522,.58*alpha).fillEllipse(x,y,23*size,5*size);
  g.lineStyle(3,0x183324,alpha).lineBetween(x,y,cx,cy);
  g.lineStyle(1,0xb6c268,alpha).lineBetween(x,y,cx,cy);
  for(const d of [-1,1]){
    g.fillStyle(d===side?0x81ba67:0x479869,alpha)
      .fillTriangle(x,y-2,x+d*11*size,y-h*.72,cx,y-h*.33);
  }
  for(let i=0;i<5;i++){
    const a=i*Math.PI*.4-1.57;
    const u=cx+Math.cos(a)*4*size,v=cy+Math.sin(a)*4*size;
    g.fillStyle(ink,.8*alpha).fillCircle(u,v,3.9*size);
    g.fillStyle(i%2?honey:ivory,alpha).fillCircle(u,v,3*size);
  }
  g.fillStyle(0xad4b17,alpha).fillCircle(cx,cy,3*size);
  g.fillStyle(amber,alpha).fillCircle(cx,cy,1.9*size);
}

// Neighbouring plates fan apart. Their roots occupy different points along
// the floor, even for an echo that lands before the first chip touches down.
export function bloomX(f,b,n){
  const lane=(n*Math.floor(b.maxHp/2))%b.maxHp;
  return f.world(b,.5)+f.span()*(lane/(b.maxHp-1)-.5)*.92;
}

// A planted flower is ready on the same tick with either motion setting.
export function flowerOpen(b,n){
  const a=b.bark[n];
  return a===null||a!=null&&b.barkMs-a.at>=flight+grow;
}

export function drawBark(f,b,p,g){
  const s=f.scene,scale=Math.max(.78,p.scale)*(b.maxHp===9 ? .96 : 1.1);
  for(let i=b.hp-1;i>=0;i--){
    const q=socket(p,i,b.maxHp);
    plate(g,q.x,q.y,q.angle,scale,p.alpha);
  }
  for(const [n,a] of b.bark.entries()){
    const age=a?b.barkMs-a.at:flight+grow;
    const x=bloomX(f,b,n),y=s.terrain.anchorAt(x)+13+n*5%7;
    if(age>=flight||s.reducedMotion){
      const t=s.reducedMotion?1:clamp((age-flight)/grow);
      const open=1-(1-t)**3;
      const finale=b.hp||s.reducedMotion?0:clamp((b.ms-flight)/grow);
      flower(g,x,y,(1+.35*finale)*open,1,n);
      if(t<1&&!s.reducedFlashes)
        g.lineStyle(2,honey,1-t).strokeEllipse(x,y-2,9+33*t,3+8*t);
      continue;
    }
    const t=age/flight,from=f.world(b,a.u),top=s.terrain.anchorAt(from)-a.h*p.scale;
    // Ballistic flight ends at the soil. Keep the apex below the caption.
    const lift=Math.max(0,Math.min(75,top-s.renderCameraY-104));
    const px=from+(x-from)*t,py=top+(y-top)*t*t-4*lift*t*(1-t);
    const size=scale*(1+.4*Math.sin(Math.PI*t)-.55*t*t);
    for(let i=1;i<=3;i++){
      const u=Math.max(0,t-i*.043);
      g.fillStyle(i===1?honey:amber,(1-t)*.7)
        .fillCircle(from+(x-from)*u,top+(y-top)*u*u-4*lift*u*(1-u),4-i);
    }
    plate(g,px,py,a.angle+a.spin*6*t,size,1);
  }
}
