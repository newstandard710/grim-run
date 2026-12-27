// One turn of the chain can carry two coals. The second passes under
// the same jump. A low crossbar instead leaves room for a short hop.
const single=0,low=1,pair=2,follow=3;
const turns=[
  [[1150,single]],
  [[1150,pair],[1560,follow]],
  [[1150,low],[2240,pair],[2650,follow]],
  [[1300,low],[2390,pair],[2800,follow]],
  [[1300,pair],[1710,follow],[2680,low],[3880,low]]
];
const lead=335,barMs=550,returnMs=380;
const sound=id=>window.GRIM_ACTION_AUDIO?.play(id);
const ink=0x211526,brass=0xc67a45,fire=0xff5727,gold=0xffcb43,mint=0x72ffe5,ivory=0xfff5d5;

function offer(f,b){
  const c=f.campaign,s=f.scene,p=s.player;
  if(!c.cinderSkip||s.graveRush||p.onSoulPlatform||p.sliding)return -1;
  // The standing and sliding counters still own the ground in the arena.
  if(b)return b.hearthHunt&&b.phase==='stoke'&&!p.grounded&&b.skipResult==null&&
    !f.overHotGrate(b)?(c.hard?4:3):-1;
  if(!p.grounded||p.ashPhase!=='travel'||p.ashMs>1000||
    s.bullets.some(v=>!v.dead&&v.campaignTarget))return -1;
  return (c.hard?[4,13,24]:[4,8,14]).indexOf(p.nextEmber);
}

export function unhook(f,b,hits){
  const s=f.scene,p=s.player,index=offer(f,b);
  if(index<0||p.rootSwing===s.swingSequence||
    !hits({x:p.x+41,y:p.y-76,width:44,height:50}))return false;
  p.skipChain={index,ms:0,next:0,hits:0};
  if(b){b.phase='skip';b.ms=0;}
  else{p.ashPhase='skip';p.ashMs=0;}
  s.puff(p.x+63*(b?.facing??1),p.y-51,mint,9);
  sound('coal-pop');
  return true;
}

export function skipCue(f,b){
  const p=f.scene.player,r=p.skipChain;
  if(!r){
    if(b?.skipResult&&(b.phase==='struck'||b.phase==='fall'))
      return {text:'Cinder Skip · −'+b.hitValue+' HP'};
    if(offer(f,b)>=0&&p.attackCooldownMs<=0&&(b?b.ms<f.duration(b)-150:p.ashMs<850))
      return {text:'Cut · Cinder Skip',control:'attack'};
    return;
  }
  const turn=turns[r.index][r.next];
  if(r.clipped!=null&&r.ms-r.clipped<440)return {text:'Too high · tap Jump'};
  if(!turn)return {text:r.hits?'Cinder Skip ×'+r.hits:'Chain dropped'};
  if(turn[1]===follow)return {text:'Second coal',control:'jump'};
  const go=turn[0]-r.ms<=lead;
  const text=turn[1]===low?(go?'Tap Jump · low bar':'Low bar · short hop'):
    turn[1]===pair?(go?'Hold Jump · double':'Two coals · one jump'):
    go?'Jump now':'Jump on gold';
  return {text,control:go?'jump':''};
}

export function swingChain(f,b,dt){
  const s=f.scene,p=s.player,old=p.skipChain,course=turns[old.index];
  // Rewind snapshots share nested values. Never change a recorded turn.
  const r=p.skipChain={...old,ms:old.ms+dt};
  const turn=course[r.next];
  if(turn){
    const [at,kind]=turn;
    if(kind!==follow&&old.ms<at-lead&&r.ms>=at-lead)sound('guardian-cinder-bell');
    const floor=s.terrain.anchorAt(p.x),height=floor-p.y;
    if(kind===low&&r.ms>=at-barMs&&height>76&&!(r.clipped>=at-barMs)){
      r.clipped=r.ms;
      s.puff(p.x,floor-155,fire,7);
    }
    if(r.ms<at)return;
    r.next++;
    r.hit=!p.grounded&&height>=8&&(kind!==low||!(r.clipped>=at-barMs));
    if(r.hit){
      r.hits++;
      if(!b){s.coinCount++;s.goldCollected++;p.skipGold=(p.skipGold||0)+1;}
      s.puff(p.x,floor-8,gold,10);sound(kind===follow?'coal-smash':'coal-rise');
    }else{
      s.puff(p.x,floor-(height>76?155:8),brass,6);sound('ember-quench');
    }
    return;
  }
  if(r.ms<course.at(-1)[0]+returnMs)return;
  delete p.skipChain;
  if(!b){
    p.ashPhase=null;
    s.trailCounter(r.hits?'fire-clear':'ember-quench',r.hits?'Cinder Skip · +'+r.hits+' Gold':'Chain dropped');
    return;
  }
  b.ms=0;b.skipResult=Math.min(b.hp,r.hits);
  if(!r.hits){
    // Give the whole warning back, without offering another loop this throw.
    b.phase='stoke';sound('guardian-cinder-bell');return;
  }
  b.hitValue=b.skipResult;b.hp-=b.hitValue;
  p.skipDamage=(p.skipDamage||0)+b.hitValue;
  const x=f.hearth(b,b.source);
  b.landing=f.fraction(b,x);b.phase=b.hp?'struck':'fall';
  s.puff(x,s.terrain.anchorAt(x)-59,gold,18);
  sound(b.hp?'guardian-cinder-break':'guardian-cinder-fall');
}

function coal(g,x,y,c){
  g.fillStyle(c,.17).fillCircle(x,y,17).fillStyle(ink).fillCircle(x,y,11);
  g.fillStyle(fire).fillCircle(x,y,9).fillStyle(c).fillCircle(x,y,7);
  g.fillStyle(ivory).fillTriangle(x-5,y+2,x+1,y-6,x+3,y+3);
}

function link(g,x,y,a,c){
  g.save().translateCanvas(x,y).rotateCanvas(a);
  g.lineStyle(5,ink).strokeRoundedRect(-7,-4,14,8,4);
  g.lineStyle(2,c).strokeRoundedRect(-7,-4,14,8,4);
  g.restore();
}

export function drawChain(g,f,b){
  const s=f.scene,p=s.player,r=p.skipChain,dir=b?.facing??1;
  if(!r){
    if(offer(f,b)<0||!skipCue(f,b))return false;
    const x=p.x+dir*63,y=p.y-51;
    for(let i=-2;i<=2;i++)link(g,x+i*11,y-i*i*4,-i*.6,i?brass:mint);
    g.lineStyle(2,mint).strokeCircle(x,y,13);
    return true;
  }
  const x=p.x,y=s.terrain.anchorAt(x),course=turns[r.index],turn=course[r.next];
  const last=course[r.next-1],age=last?r.ms-last[0]:Infinity;
  const reach=Math.min(95,s.width*.205);
  // The loop runs clockwise. Its lower tangent is exactly the
  // collision point. Shorten the overhead arc on landscape phones.
  const rise=Math.min(78,Math.max(48,(y-s.renderCameraY-62)*.5));
  const point=t=>({x:x+reach*Math.sin(t),y:y-8-rise*(1-Math.cos(t))});
  if(turn||age<180){
    for(let i=0;i<32;i++){
      const a=i*Math.PI/16,v=point(a);
      g.fillStyle(ink,.84).fillCircle(v.x,v.y,2.7);
      g.fillStyle(brass).fillCircle(v.x,v.y,1.5);
    }
  }
  for(const [at,kind] of course){
    const left=at-r.ms;
    if(left>940||left< -175)continue;
    const a=left*Math.PI/565,v=point(a),lit=left<=lead;
    if(kind===low&&left>=0&&left<=barMs&&!(r.clipped>=at-barMs)){
      const top=y-155;
      g.lineStyle(9,ink).lineBetween(x-41,top,x+41,top);
      g.lineStyle(4,fire).lineBetween(x-41,top,x+41,top);
      for(let i=-1;i<=1;i++)g.fillStyle(ivory).fillTriangle(x+i*27-5,top-8,x+i*27+5,top-8,x+i*27,top);
    }
    for(let i=3;i>0;i--){
      const t=a+i*.17,q=point(t);
      link(g,q.x,q.y,-t,lit?gold:brass);
    }
    coal(g,v.x,v.y,lit?gold:brass);
  }
  if(turn&&turn[1]!==follow){
    const go=turn[0]-r.ms<=lead,c=go?gold:mint;
    const u=x+reach*.61;
    for(let i=0;i<(turn[1]===pair?2:1);i++){
      const v=y-41-i*12;
      for(const [w,color] of [[7,ink],[3,c]])
        g.lineStyle(w,color).beginPath().moveTo(u-9,v).lineTo(u,v-8).lineTo(u+9,v).strokePath();
    }
    if(go)g.lineStyle(2,gold).strokeEllipse(x,y-6,40,10);
  }
  if(age<230)g.lineStyle(3,r.hit?gold:fire,1-age/230).strokeEllipse(x,y-7,33+(s.reducedMotion?0:age*.28),14);
  const t=turn?0:Math.min(1,age/returnMs);
  for(let i=0;i<course.length;i++){
    const u=x+(i-(course.length-1)/2)*17,v=y-22;
    if(!turn&&b&&i<r.hits){
      const dest=f.hearth(b,b.source);
      coal(g,u+(dest-u)*t,v+(s.terrain.anchorAt(dest)-59-v)*t-(54+13*i)*Math.sin(Math.PI*t),gold);
    }else{
      g.fillStyle(ink).fillCircle(u,v,6);
      g.fillStyle(i<r.hits?gold:brass).fillCircle(u,v,i<r.hits?4:2);
    }
  }
  return true;
}
