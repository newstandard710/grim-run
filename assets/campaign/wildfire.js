// One bolt lights the first pot. The fire only travels along unbroken fuses.
// Position, eligibility and the preview all use the same simulation clock.
const ink=0x24151e, brass=0xc47a40, gold=0xffc340, flame=0xff6429, white=0xfff3c6, mint=0x8beed9;
const clamp=t=>Math.max(0,Math.min(1,t));
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);
export const interval=145;
const span=(f,b)=>b?(f.campaign.hard?1560:1850):1630;

export function pots(f){
  const s=f.scene,p=s.player;
  if(!f.campaign.wildfire||!p.ashVent||p.ashPhase!=='travel')return 0;
  if(p.nextEmber===1)return 2;
  if(p.nextEmber===(f.campaign.hard?3:2))return 3;
  return p.nextEmber===s.forestRoute.embers.length?4:0;
}

export function wick(f){
  const a=f.ember();
  return {x:a.x,y:a.y-40};
}

export function light(f,b,n){
  const s=f.scene,p=s.player,v=b||p;
  const start=b?f.hearth(b,b.destination):f.ember().x;
  v.wildCount=n;v.wildHits=0;
  if(b){
    b.hot=-1;b.phase='wildfire';b.ms=0;
  }else{
    p.ashPhase='wildfire';p.ashMs=0;
  }
  sound('coal-pop');
  s.puff(start,s.feetY-43,flame,9);
}

export function clearWild(v){
  delete v.wildCount;delete v.wildHits;delete v.wildLock;delete v.wildBurn;
}

// Fixed spacing in world units means a resize cannot connect a broken fuse.
// Each pot swings down later than its neighbor. On alternate throws the far
// end closes first, so a pair of touching pots can still be out of reach.
export function formation(f,b){
  const s=f.scene,p=s.player,v=b||p,n=v.wildCount;
  const t=(v.wildLock??(b?b.ms:p.ashMs))/span(f,b);
  const dir=b&&(b.destination===0||b.destination===1&&b.source===2)?-1:1;
  const end=b?f.hearth(b,b.destination):p.x+57+38*(n-1);
  const floor=s.terrain.anchorAt(b?b.standX:p.x);
  const rise=1-(1-clamp(t*6))**2;
  const y=floor-46-rise*(b?83:73);
  const points=[];
  let linked=1;
  for(let i=0;i<n;i++){
    const j=b?.cycle%2?n-i:i;
    const center=.39+(j-1)*.12;
    const offset=i?(i%2?-1:1)*44*clamp((Math.abs(t-center)-.125)*5):0;
    const at={x:end+dir*38*(i+1-n),y:y+offset};
    if(i&&linked===i&&Math.hypot(at.x-points[i-1].x,at.y-points[i-1].y)<=46)linked++;
    points.push(at);
  }
  return {points,linked,t};
}

export function wildTarget(f,b,lock){
  const p=f.scene.player,v=b||p,id=b?'wild-boss-'+b.cycle:'wild-road-'+p.nextEmber;
  if(v.wildBurn!=null||(v.wildLock!=null?lock!==id:lock!=null))return null;
  return {...formation(f,b).points[0],kind:'ember',id};
}

export function wildCue(f){
  const s=f.scene,p=s.player,b=f.campaign.guardian,v=b||p;
  if(v.wildCount){
    if(v.wildHits)return {text:'Wildfire · '+(b?'−'+v.wildHits+' HP':'+'+v.wildHits+' Gold')};
    if(v.wildLock!=null)return {text:'Fuse lit'};
    const {linked}=formation(f,b);
    if(s.gunCooldownMs>0)return {text:'Reloading'};
    return {text:'Shoot · '+linked+' of '+v.wildCount+' linked',control:linked===v.wildCount?'crossbow':''};
  }
  if(!b&&pots(f)&&p.grounded&&!p.sliding&&!s.graveRush&&p.ashMs>=480&&p.ashMs<=910&&p.attackCooldownMs<=0)
    return {text:'Cut the fuse',control:'attack'};
  if(b?.phase==='latch'&&p.grounded&&!s.graveRush&&p.attackCooldownMs<=0){
    const dx=Math.abs(f.hearth(b,b.destination)-p.x);
    if(dx>=36&&dx<=105)return {text:p.sliding?'Cut · Wildfire':'Slide + Cut · Wildfire',control:p.sliding?'attack':'slide'};
  }
}

// Save the shot time, then pay one pot per blast only after the bolt arrives.
// The scalar hit count belongs to the attempt, including on a mid-chain reload.
export function burn(f,b){
  const s=f.scene,p=s.player,v=b||p,ms=b?b.ms:p.ashMs;
  if(v.wildBurn==null){
    // An already fired bolt has its full 1550 ms lifetime even on a late shot.
    if(v.wildLock==null?ms<span(f,b):ms-v.wildLock<1600)return;
    if(!b)s.trailCounter('ember-quench','Fuse out');
  }else{
    const age=ms-v.wildBurn,{linked,points}=formation(f,b);
    while(v.wildHits<linked&&age>=interval*v.wildHits){
      const a=points[v.wildHits++];
      s.puff(a.x,a.y,gold,10);
      sound(v.wildHits===linked?'coal-smash':'draft-split');
      if(b){
        b.hp--;b.hitValue=v.wildHits;
        p.wildDamage=(p.wildDamage||0)+1;
        if(!b.hp){sound('guardian-cinder-fall');break;}
      }else{
        p.wildGold=(p.wildGold||0)+1;s.coinCount++;s.goldCollected++;
      }
    }
    if(b?.hp!==0&&age<(linked-1)*interval+270)return;
    if(!b)s.trailCounter('fire-clear','Wildfire · +'+linked+' Gold');
  }
  const hit=v.wildHits;
  clearWild(v);
  if(!b){p.ashPhase=null;return;}
  if(!hit)f.nextThrow(b);
  b.phase=!hit?'withdraw':b.hp?'struck':'fall';b.ms=0;
}

export function drawWick(g,f,ready){
  const {x,y}=wick(f),color=ready?gold:mint;
  g.lineStyle(5,ink).lineBetween(x,y+9,x,y+33);
  g.lineStyle(2,brass).lineBetween(x,y+9,x,y+33);
  g.fillStyle(ink).fillCircle(x,y,14);
  for(const a of [-.55*Math.PI,.45*Math.PI]){
    g.lineStyle(2.5,color).beginPath().arc(x,y,13,a,a+.74*Math.PI).strokePath();
  }
  // A braided wick, split diagonally where the Scythe can catch it.
  g.lineStyle(4,brass).lineBetween(x,y-10,x,y-3).lineBetween(x,y+3,x,y+11);
  g.lineStyle(2,white).lineBetween(x-9,y+6,x+9,y-6);
  g.fillStyle(color).fillTriangle(x-4,y-11,x+4,y-11,x+1,y-20);
  g.fillStyle(white).fillCircle(x,y-12,2);
}

export function drawWild(g,f,b){
  const s=f.scene,v=b||s.player,{points,linked,t}=formation(f,b);
  const age=v.wildBurn==null?-1:(b?b.ms:v.ashMs)-v.wildBurn;
  for(let i=1;i<points.length;i++){
    if(i<v.wildHits)continue;
    const a=points[i-1],z=points[i],on=i<linked;
    for(const [width,color] of [[6,ink],[3,on?gold:brass]]){
      g.lineStyle(width,color);
      for(const [u,w] of [[a,z],[z,a]]){
        const k=on ? .52 : .31;
        g.lineBetween(u.x,u.y,u.x+(w.x-u.x)*k,u.y+(w.y-u.y)*k);
      }
    }
    if(age>=0&&i===v.wildHits&&on){
      const u=clamp(age/interval-i+1);
      g.fillStyle(white).fillCircle(a.x+(z.x-a.x)*u,a.y+(z.y-a.y)*u,5);
    }
  }
  points.forEach(({x,y},i)=>{
    const on=i<linked,c=on?gold:brass;
    if(i<v.wildHits){
      const u=clamp((age-i*interval)/265),r=s.reducedMotion?17:9+u*23;
      g.lineStyle(4,flame,1-u).strokeCircle(x,y,r);
      g.lineStyle(2,gold,1-u).strokeCircle(x,y,r*.72);
      if(!s.reducedFlashes)g.fillStyle(white,(1-u)*.75).fillCircle(x,y,r*.55);
      return;
    }
    g.fillStyle(ink).fillCircle(x,y,14).fillRoundedRect(x-9,y-16,18,8,2);
    g.lineStyle(2,c).strokeCircle(x,y,12).lineBetween(x-7,y-13,x+7,y-13).lineBetween(x-6,y+12,x+6,y+12);
    g.lineStyle(1,brass).lineBetween(x-6,y-10,x+6,y-10);
    const flick=s.reducedMotion||s.steadyCues?0:2*Math.sin(t*28+i);
    g.fillStyle(on?flame:brass).fillTriangle(x-6,y+4,x+2+flick,y-8,x+6,y+4).fillCircle(x,y+3,6);
    g.fillTriangle(x-6,y+3,x-6,y-4,x,y+3);
    if(on)g.fillStyle(white).fillTriangle(x-4,y+5,x+1,y-3,x+3,y+5).fillCircle(x,y+5,3);
    if(!i){
      g.lineStyle(4,ink).strokeCircle(x,y,18);
      g.lineStyle(2.5,linked===points.length?gold:mint).beginPath()
        .arc(x,y,18,-Math.PI/2,Math.PI*(1.5-2*clamp(t))).strokePath();
    }
  });
}
