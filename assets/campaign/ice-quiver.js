// A Crossbow split leaves a spindle on the surviving twin's line. Trade the
// rebound shot (and its Gold) for a shard that follows the Reaper to the Crown.
const capacity=3, readyAt=290, closeAt=565, lastContact=745;
const flight=320, stagger=185;
const navy=0x10213d, blue=0x59d9ff, white=0xf4ffff, gold=0xffc04e;
const clamp=t=>Math.max(0,Math.min(1,t));
const mix=(a,b,t)=>a+(b-a)*t;
const due=i=>flight+i*stagger;

function point(s,a){
  return {x:s.player.x+91,y:s.terrain.anchorAt(s.player.x)-(a.high?88:36)};
}

function available(s,a){
  return a?.phase==='dive'&&a.spindle&&!a.hit&&a.ms<=lastContact&&!s.graveRush;
}

function ready(s,a){
  return a.ms>=readyAt&&a.ms<=closeAt&&s.player.grounded&&!s.lowProfile;
}

export function mark(s,a){
  if(s.campaign.iceQuiver&&(s.player.iceStock||0)<capacity)a.spindle=true;
}

export function option(s,a){
  if(!available(s,a)||a.ms>closeAt||s.player.attackCooldownMs>0||s.lowProfile)return;
  return ready(s,a)?'Or Cut now for ice':'Cut on gold for ice';
}

export function aim(s,a){
  // A swing begun before gold cannot collect a shard on its trailing frames.
  if(available(s,a)&&ready(s,a))a.iceSwing=s.swingSequence;
}

export function harvest(s,hits){
  const p=s.player,a=p.twins;
  if(!available(s,a)||a.iceSwing==null||a.iceSwing!==s.swingSequence||
      !p.grounded||s.lowProfile||p.iceStock>=capacity)return;
  const {x,y}=point(s,a);
  if(!hits({x:x-17,y:y-17,width:34,height:34}))return;
  a.phase='caught';a.ms=0;
  p.iceStock=(p.iceStock||0)+1;
  p.twinFinishes=(p.twinFinishes||0)+1;
  s.puff(x,y,blue,11);
  s.trailCounter('twins-crack','Ice Quiver '+p.iceStock+'/3 · Shoot the heart');
}

// Only a confirmed, nonlethal heart impact releases the quiver. Each shard
// has its own impact time. The count already applied survives save and Rewind.
export function release(s,b){
  const p=s.player;
  if(!s.campaign.iceQuiver||!p.iceStock||!b.hp)return;
  b.phase='quiver';b.shards=Math.min(p.iceStock,b.hp);b.landed=0;
  delete p.iceStock;
}

export function duration(b){return due(b.shards-1);}

export function volley(fight,b,ms){
  const s=fight.scene,p=s.player;
  b.ms+=ms;
  while(b.landed<b.shards&&b.ms>=due(b.landed)){
    b.landed++;b.hp--;
    p.iceDamage=(p.iceDamage||0)+1;
    const at=fight.currentHeart(b);
    s.puff(at.x,at.y,blue,10);
    s.trailCounter('pierce-glass','Ice Quiver · '+b.landed+' damage');
  }
}

export function recoil(b){
  return b.landed?clamp(1-(b.ms-due(b.landed-1))/stagger):0;
}

// Faceted arrowhead with a dark silhouette over both snow and sky.
function shard(g,x,y,angle,size,tint){
  const dx=Math.cos(angle)*size,dy=Math.sin(angle)*size;
  const tx=x+dx,ty=y+dy,ax=x-dx*.73,ay=y-dy*.73;
  for(const k of [-1,1]){
    g.fillStyle(navy,1).fillTriangle(tx+dx*.34,ty+dy*.34,ax-dx*.27+dy*.54*k,ay-dy*.27-dx*.54*k,ax,ay);
    g.fillStyle(k===1?tint:white,1).fillTriangle(tx,ty,ax+dy*.36*k,ay-dx*.36*k,x-dx*.42,y-dy*.42);
  }
}

export function drawSpindle(s,g,a,w){
  if(!available(s,a)||a.ms>closeAt&&a.iceSwing==null)return;
  const {x,y}=point(s,a),t=clamp(a.ms/readyAt);
  const lit=ready(s,a)&&!s.player.attackCooldownMs||a.iceSwing!=null,color=lit?gold:blue;
  const r=lit?18:26-8*t;
  g.lineStyle(5,navy,.76).lineBetween(x,y,w.x,w.y)
    .lineStyle(2,color,1).lineBetween(x,y,w.x,w.y);
  g.fillStyle(navy,.92).fillCircle(x,y,r+2);
  g.lineStyle(2.5,color,1).beginPath().arc(x,y,r,-Math.PI/2,Math.PI*(2*t-.5)).strokePath();
  shard(g,x,y,-.72,12,color);
  if(lit)for(const side of [-1,1])
    g.fillStyle(white,1).fillTriangle(x+side*14,y,x+side*22,y-4,x+side*22,y+4);
}

export class IceQuiver {
  constructor(fight){this.fight=fight;this.s=fight.scene;}
  hide(){this.ink?.setVisible(false);}

  draw(){
    const s=this.s,p=s.player,b=s.campaign.guardian,a=p.twins;
    const firing=b?.phase==='quiver',n=firing?b.shards:p.iceStock;
    if(!s.campaign.active||!n)return this.hide();
    this.ink??=s.add.graphics().setDepth(12.2);
    const g=this.ink.setVisible(true).clear(),heart=firing&&this.fight.currentHeart(b);
    // Trail the shoulder on the road. Recompute all points after rotation.
    for(let i=firing?b.landed:0;i<n;i++){
      const x=p.x-42-i*9,y=p.y-(s.lowProfile?47:93)+i*15;
      const u=firing?clamp((b.ms-i*stagger)/flight):0;
      const bow=s.reducedMotion?0:32+i*17;
      if(u>0){
        const at=t=>({x:mix(x,heart.x,t),y:mix(y,heart.y,t)-Math.sin(Math.PI*t)*bow});
        const tip=at(u),tail=at(Math.max(0,u-.23));
        g.lineStyle(5,navy,.8).lineBetween(tail.x,tail.y,tip.x,tip.y)
          .lineStyle(2,blue,1).lineBetween(tail.x,tail.y,tip.x,tip.y);
        shard(g,tip.x,tip.y,Math.atan2(tip.y-tail.y,tip.x-tail.x),13,gold);
      }else if(a?.phase==='caught'&&i===n-1){
        const start=point(s,a),t=clamp(a.ms/390);
        shard(g,mix(start.x,x,t),mix(start.y,y,t)-Math.sin(t*Math.PI)*bow,-.22,12,blue);
      }else shard(g,x,y,-.22,10,blue);
    }
  }
}
