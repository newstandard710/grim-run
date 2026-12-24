// Resolve each crossing in rail coordinates. The dotted sight, the captured
// targets and the flying coal use the same reflections even across a resize.
const ink=0x211520, brass=0xba7346, mint=0x7bffe0, gold=0xffc343, cream=0xfff1bf, fire=0xff622f;
const rise=[.60,1.60,2.65],flight=620;
const cue=name=>window.GRIM_ACTION_AUDIO?.play(name);
const limit=(f,b)=>b?(f.campaign.hard?2050:2480):2100;
const clock=(f,b)=>b?b.ms:f.scene.player.ashMs;
const height=(angle,x)=>1-Math.abs(1-((.19+rise[angle]*x)%2));

function layout(f,b){
  const s=f.scene,p=s.player;
  const width=Math.min(252,b?s.width*.70:s.width*.68-61);
  const left=b?f.world(b,.5)-width/2:p.x+31;
  const floor=s.terrain.anchorAt(b?b.standX:p.x);
  // On tall screens the entire shot fits above the Keeper. Keep the
  // upper rail below the HP pips in landscape.
  const span=Math.max(58,Math.min(100,s.height*.54-98));
  const lift=b?Math.max(102,Math.min(184,floor-s.renderCameraY-span-63)):75;
  const bottom=floor-lift;
  return (x,y)=>({x:left+width*x,y:bottom-span*y});
}

export function targets(r,ms){
  const cols=r.count===2?[.17,.76]:r.count===3?[.22,.52,.90]:[.17,.40,.64,.91];
  return cols.map((x,i)=>{
    const moving=i===3;
    const wave=moving?Math.cos(Math.PI*ms/820):0;
    const y=height(r.pattern,x)+.29*wave*Math.abs(wave);
    return {x,y,moving,hit:Math.abs(y-height(r.angle,x))<=.145};
  });
}

// A sliding cut is a different choice from shooting the snowflake. Leave a
// committed frost or quench shot alone, even during the blade's windup.
export function canBank(f,b,count){
  const s=f.scene,p=s.player;
  if(!f.campaign.bankShot||!p.grounded||s.graveRush||s.gunCooldownMs>0)return false;
  if(b)return b.phase==='stoke'&&!b.bankTried&&!f.overHotGrate(b);
  return count&&p.ashMs>=350&&p.ashMs<=1060&&
    !s.bullets.some(v=>!v.dead&&v.campaignTarget);
}

export function catchBank(f,b,count,hits){
  const s=f.scene,p=s.player;
  if(!p.sliding||p.rootSwing!==s.swingSequence||!canBank(f,b,count))return false;
  const a=b?{x:p.x+61,y:s.feetY-28}:f.ember();
  if(!hits({x:a.x-15,y:a.y-16,width:30,height:32}))return false;
  if(b){
    b.phase='bank';b.ms=0;b.bankTried=true;
  }else{
    p.ashPhase='bank';p.ashMs=0;
  }
  const pattern=b?1+b.cycle%2:count===2?1:2;
  p.bank={count,pattern,angle:0,hits:0};
  s.puff(b?p.x+61*b.facing:a.x,a.y,fire,8);
  cue('coal-pop');
  return true;
}

// Replace the value on every change. Rewind snapshots share the old one.
export function tilt(p){
  const r=p.bank;
  if(r.fired!=null)return;
  p.bank={...r,angle:(r.angle+1)%(r.count===2?2:3)};
  cue('coal-rise');
}

export function fireBank(f){
  const p=f.scene.player;
  if(p.bank.fired!=null)return false;
  p.bank={...p.bank,fired:clock(f,f.campaign.guardian)};
  cue('bow-shot');
  return true;
}

export function bankCue(f,b,count){
  const p=f.scene.player,r=p.bank;
  if(!r){
    if(!b&&count&&!p.sliding&&p.grounded&&p.ashMs<440&&!f.scene.graveRush&&f.scene.gunCooldownMs<=0)
      return {text:'Slide for Bank Shot',control:'slide'};
    if(!canBank(f,b,count)||p.attackCooldownMs>0)return;
    if(b&&b.ms>f.duration(b)-155)return;
    if(!b&&(!p.sliding||p.ashMs>900))return;
    return p.sliding?{text:'Cut · Bank Shot',control:'attack'}:{text:'Slide + Cut · Bank Shot',control:'slide'};
  }
  if(r.fired!=null)return {text:r.hits?'Bank Shot · '+(b?'−'+r.hits+' HP':'+'+r.hits+' Gold'):'Bank Shot'};
  const n=targets(r,clock(f,b)).filter(a=>a.hit).length;
  if(n===r.count)return {text:'Shoot · '+n+' of '+r.count,control:'crossbow'};
  if(r.angle===r.pattern)return {text:'Wait for the last skull'};
  return {text:'Cut to aim · '+n+' of '+r.count,control:'attack'};
}

export function advanceBank(f,b){
  const s=f.scene,p=s.player,r=p.bank,ms=clock(f,b);
  if(r.fired==null){
    if(ms<limit(f,b))return;
  }else{
    const u=(ms-r.fired)/flight,point=layout(f,b);
    for(const [i,a] of targets(r,r.fired).entries()){
      if(a.x>u||!a.hit||(r.mask&(1<<i)))continue;
      const at=point(a.x,a.y);
      p.bank={...p.bank,hits:p.bank.hits+1,mask:p.bank.mask|(1<<i)};
      s.puff(at.x,at.y,gold,8);
      cue('coal-smash');
      if(b){
        b.hp--;b.hitValue=p.bank.hits;
        p.bankDamage=(p.bankDamage||0)+1;
        if(!b.hp){cue('guardian-cinder-fall');break;}
      }else{
        s.coinCount++;s.goldCollected++;p.bankGold=(p.bankGold||0)+1;
      }
    }
    if(u<1.22&&b?.hp!==0)return;
  }
  const hits=p.bank.hits;
  delete p.bank;
  if(!b){
    p.ashPhase=null;
    s.trailCounter(hits?'fire-clear':'ember-quench',hits?'Bank Shot · +'+hits+' Gold':'Ember out');
    return;
  }
  // An empty shot returns the full warning, once per throw. The hot grate
  // and carry destination are unchanged until the Keeper actually takes a hit.
  if(hits)b.landing=f.fraction(b,f.hearth(b,b.source));
  b.phase=!hits?'stoke':b.hp?'struck':'fall';b.ms=0;
}

function skull(g,x,y,on){
  const c=on?gold:mint;
  g.fillStyle(ink).fillCircle(x,y,13);
  g.lineStyle(2,c).strokeCircle(x,y,12);
  g.fillStyle(c).fillCircle(x,y-2,7).fillRect(x-4,y+1,8,7);
  g.fillStyle(ink).fillCircle(x-3,y-2,2).fillCircle(x+3,y-2,2)
    .fillTriangle(x,y,x-2,y+3,x+2,y+3).fillRect(x-1,y+5,2,4);
  if(on)for(const d of [-1,1])g.lineStyle(2,cream).lineBetween(x+d*11,y,x+d*16,y);
}

export function drawBank(g,f,b){
  const s=f.scene,r=s.player.bank,point=layout(f,b);
  const ms=clock(f,b),u=r.fired==null?0:(ms-r.fired)/flight;
  const left=point(0,0),right=point(1,1);
  // Two brass rails, with a fuse burning along the bottom edge.
  for(const y of [left.y,right.y]){
    g.lineStyle(8,ink).lineBetween(left.x-4,y,right.x+4,y);
    g.lineStyle(3,brass).lineBetween(left.x-4,y,right.x+4,y);
    for(const x of [left.x-4,right.x+4])g.fillStyle(cream).fillCircle(x,y,2);
  }
  if(!u)g.lineStyle(3,gold).lineBetween(left.x,left.y,right.x-(right.x-left.x)*ms/limit(f,b),left.y);
  const at=x=>point(x,height(r.angle,x));
  // Mark the actual bounce points, including the tip of the outgoing angle.
  let prev=at(0);
  for(let i=1;i<=r.angle+1;i++){
    const x=Math.min(1,(i-.19)/rise[r.angle]),a=at(x);
    const steps=Math.ceil(Math.hypot(prev.x-a.x,prev.y-a.y)/9);
    for(let j=0;j<steps;j++){
      const dx=prev.x+(a.x-prev.x)*j/steps,dy=prev.y+(a.y-prev.y)*j/steps;
      g.fillStyle(ink).fillCircle(dx,dy,3).fillStyle(cream).fillCircle(dx,dy,1.6);
    }
    if(x<1)g.fillStyle(ink).fillCircle(a.x,a.y,6).fillStyle(gold).fillCircle(a.x,a.y,4);
    prev=a;
  }
  targets(r,r.fired??ms).forEach((a,i)=>{
    const {x,y}=point(a.x,a.y);
    if(r.mask&(1<<i)){
      const t=Math.min(1,(u-a.x)*4);
      g.lineStyle(3,gold,1-t).strokeCircle(x,y,s.reducedMotion?16:12+15*t);
    }else{
      if(a.moving&&!u){
        const mid=point(a.x,height(r.pattern,a.x));
        g.lineStyle(2,mint,.6).lineBetween(x,mid.y-26,x,mid.y+26);
        g.lineStyle(2,cream).strokeCircle(x,mid.y,6);
      }
      skull(g,x,y,a.hit);
    }
  });
  if(u<=1)for(let i=s.reducedMotion?0:4;i>=0;i--){
    const {x,y}=at(Math.max(0,u-i*.022));
    if(!i)g.fillStyle(ink).fillCircle(x,y,10);
    g.fillStyle(fire,1-i*.17).fillCircle(x,y,8-i);
    if(!i)g.fillStyle(cream).fillCircle(x,y,4);
  }
}
