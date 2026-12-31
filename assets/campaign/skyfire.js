import {marked,frostId} from './frost-bolt.js?v=15a99760760d';

const peak=156,rise=380,flight=145,reach=21;
const ink=0x231727,brass=0xc87945,mint=0x6bffdc,ivory=0xfff6d3,gold=0xffc342,red=0xff5846;
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);
const clamp=t=>Math.max(0,Math.min(1,t));

function offered(f,b){
  const s=f.scene,p=s.player;
  return f.campaign.skyfire&&marked(f,b)&&!s.graveRush&&!p.airTuck&&!p.holdSlide&&
    !p.onSoulPlatform&&(!b||(!b.skyTried&&!f.overHotGrate(b)));
}

// Lock at the muzzle. A landing en route doesn't turn Skyfire into a quench,
// nor can jumping after launch upgrade a normal or sliding shot.
export function emberId(f,b,id,lock){
  const air=lock?f.campaign.skyfire&&lock==='sky-'+id:!f.scene.player.grounded&&offered(f,b);
  return air?'sky-'+id:frostId(f,b,id,lock);
}

export function ignite(f,b,aim){
  const s=f.scene,p=s.player;
  const count=b?(f.campaign.hard?4:3):p.nextEmber===1?1:p.nextEmber===s.forestRoute.embers.length?3:2;
  const reverse=!!(b&&b.cycle%2);
  // Face into the room even if the coal was caught at the near edge.
  const dir=b&&p.x>s.cameraX+s.width*.5?-1:1;
  const h=Math.max(0,s.terrain.anchorAt(p.x)-p.y);
  p.sky={ms:0,h,from:h,count,dir,reverse,
    masks:count===1?[76]:count===2?[28,124]:[28,76,124],hits:0};
  Object.assign(p,{grounded:false,onSoulPlatform:false,coyoteMs:0,hovering:false,
    jumpHeld:false,sliding:false,airTuck:false,holdSlide:false,velocityY:-480,
    jumpAgeMs:window.GRIM_CONFIG.jumpCutWindowMs+1,visualLandingMs:0});
  if(b){
    b.phase='sky';b.ms=0;b.skyTried=true;b.facing=dir;
  }else{p.ashPhase='sky';p.ashMs=0;}
  s.puff(aim.x,aim.y,mint,12);
  play('draft-lift');
}

// The masks open on the way down. A falling sight crosses each at most
// once per bounce. The fourth mask drifts after the first three break.
export function sight(a){
  const key=a.reverse?76:28,armour=a.reverse?28:124;
  const locked=a.count>=3&&a.masks.includes(key)&&a.masks.includes(armour);
  const ready=a.ms>=rise&&!a.shot&&!a.done;
  const masks=a.masks.map(id=>{
    const h=a.shot?.id===id?a.shot.h:id===0?76+21*Math.sin((a.ms-rise)/720):id;
    const lined=ready&&Math.abs(a.h-h)<=reach;
    return {id,h,lined,guard:locked&&id===armour,key:locked&&id===key};
  });
  return {masks,target:masks.find(m=>m.lined),locked};
}

export function shootSky(f){
  const s=f.scene,p=s.player,a=p.sky;
  if(a.done||a.shot||a.ms<rise)return false;
  const {target}=sight(a);
  const shot={at:a.ms,id:target?.id??-1,blocked:!!target?.guard,h:target?.h??a.h};
  p.sky={...a,shot};
  p.visualFireMs=180;p.visualShotMotion=s.combatArt?.shotReady===true;
  s.motionArt?.rising?.acceptBow();
  play('bow-shot');
  s.refreshTrailFeedback();
  return true;
}

function impact(f,a){
  const s=f.scene,p=s.player,shot=a.shot;
  delete a.shot;
  if(shot.blocked||shot.id===-1){
    a.done=shot.blocked?'Shield hit':'Miss';
    play('ember-quench');
    return;
  }
  a.masks=a.masks.filter(id=>id!==shot.id);
  a.hits++;
  if(a.hits===3&&a.count===4)a.masks=[0];
  a.from=a.h;a.ms=0;a.burst=shot;
  if(!f.campaign.guardian){
    p.skyGold=(p.skyGold||0)+1;
    s.coinCount++;s.goldCollected++;
  }
  play('coal-smash');
  if(!a.masks.length)a.done='Skyfire';
  else play('coal-rise');
}

// The rising kick and terminal fall run on the player's clock. The world
// can slow independently. Never mutate a mask list kept by Rewind.
export function flySky(f,dt){
  const s=f.scene,p=s.player,prev=p.sky,a=p.sky={...prev,ms:prev.ms+dt};
  const floor=s.terrain.anchorAt(p.x);
  if(a.shot){
    if(a.ms-a.shot.at>=flight)impact(f,a);
  }else if(a.done){
    p.velocityY+=window.GRIM_CONFIG.gravity*dt/1000;
    a.h-=p.velocityY*dt/1000;
  }else if(a.ms<rise){
    const t=1-a.ms/rise;
    a.h=peak-(peak-a.from)*t*t;
    p.velocityY=-2*(peak-a.from)*t*1000/rise;
  }else{
    const t=(a.ms-rise)/1000;
    p.velocityY=Math.min(120,t*600);
    a.h=peak-(t<.2?300*t*t:120*(t-.1));
  }
  p.y=floor-a.h;
}

export function landSky(f,b){
  const s=f.scene,p=s.player,a=p.sky;
  if(!p.grounded)return;
  delete p.sky;
  if(!b){
    p.ashPhase=null;
    s.trailCounter(a.hits?'fire-clear':'ember-quench',a.hits?'Skyfire · +'+a.hits+' Gold':'Skyfire · missed');
    return;
  }
  b.ms=0;
  if(!a.hits){
    b.phase='stoke';play('guardian-cinder-bell');
    return;
  }
  b.skyHit=true;
  b.hitValue=Math.min(b.hp,a.hits);b.hp-=b.hitValue;
  p.skyDamage=(p.skyDamage||0)+b.hitValue;
  const x=f.hearth(b,b.source);
  b.hot=-1;b.landing=f.fraction(b,x);b.phase=b.hp?'struck':'fall';
  s.puff(x,s.terrain.anchorAt(x)-60,gold,16);
  play(b.hp?'guardian-cinder-break':'guardian-cinder-fall');
}

export function skyCue(f,b){
  const s=f.scene,p=s.player,a=p.sky;
  if(!f.campaign.skyfire)return;
  if(!a){
    if(b?.skyHit&&(b.phase==='fall'||b.phase==='struck'))
      return {text:'Skyfire · −'+b.hitValue+' HP'};
    if(!b&&!p.nextEmber&&s.distance>=22&&!s.graveRush)
      return {text:'At the ember · Jump then Shoot'};
    if(!b&&p.nextEmber===1&&p.ashMs<310&&p.grounded&&!p.sliding&&!s.gunCooldownMs&&offered(f,b))
      return {text:'Jump then Shoot',control:'jump',priority:true};
    if(!s.gunCooldownMs&&offered(f,b)&&!p.grounded)
      return {text:'Shoot · Skyfire',control:'crossbow',priority:true};
    return;
  }
  if(a.done)return {text:a.done+' · '+a.hits+'/'+a.count};
  if(a.shot)return {text:'Skyfire · '+a.hits+'/'+a.count};
  const {target,locked}=sight(a);
  if(target&&!target.guard)return {text:target.key?'Shoot the key':'Shoot now',control:'crossbow'};
  if(locked)return {text:a.reverse?'Middle frees bottom':'Low frees top'};
  return {text:a.hits===3?'Track the last mask':'Shoot on gold'};
}

function mask(g,x,y,m){
  const c=m.guard?red:m.lined?gold:m.key?mint:ivory;
  if(m.lined)g.fillStyle(c,.23).fillCircle(x,y,24);
  for(const d of [-1,1]){
    g.fillStyle(ink).fillTriangle(x+d*7,y-9,x+d*24,y-14,x+d*10,y+6);
    g.lineStyle(3,c).lineBetween(x+d*7,y-6,x+d*19,y-10);
  }
  g.fillStyle(ink).fillCircle(x,y,15).fillRoundedRect(x-9,y,18,17,4);
  g.fillStyle(c).fillCircle(x,y,11).fillRect(x-6,y+6,12,8);
  for(const d of [-1,1]){
    g.fillStyle(ink).fillCircle(x+d*5,y,3.5).fillRect(x+d*3-1,y+10,2,5);
  }
  if(m.guard){
    g.lineStyle(6,ink).lineBetween(x-11,y-11,x+11,y+11).lineBetween(x-11,y+11,x+11,y-11);
    g.lineStyle(3,red).lineBetween(x-11,y-11,x+11,y+11).lineBetween(x-11,y+11,x+11,y-11);
  }
  if(m.key){
    g.lineStyle(6,ink).strokeCircle(x,y-1,5).lineBetween(x,y+4,x,y+15);
    g.lineStyle(3,c).strokeCircle(x,y-1,5).lineBetween(x,y+4,x,y+15).lineBetween(x,y+12,x+5,y+12);
  }
  if(m.lined)g.lineStyle(2,c).strokeCircle(x,y,20);
}

export function drawSky(g,f,b){
  const s=f.scene,p=s.player,a=p.sky;
  if(!a){
    if(p.grounded||!offered(f,b)||s.gunCooldownMs)return false;
    const {x,y}=b?f.coal(b):f.ember();
    for(const d of [-1,1])g.lineStyle(3,mint).lineBetween(x+d*17,y-7,x+d*9,y-15).lineBetween(x+d*9,y-15,x,y-7);
    return true;
  }
  const {masks,target,locked}=sight(a),d=a.dir;
  const x=p.x,y=p.y-55,base=s.terrain.anchorAt(x)-55;
  // Keep the masks inside the touch columns if the player jumps near
  // mid-arena or turns the screen between shots. Preserve the shot side.
  const inset=s.width>s.height?Math.min(164,s.width*.26):32;
  const room=(d>0?s.width-(x-s.cameraX):x-s.cameraX)-inset;
  const u=x+d*Math.min(188,s.width*.34,Math.max(82,room));
  if(locked){
    const end=base-(a.reverse?76:124),start=base-28;
    for(let v=end;v<start;v+=8){
      g.lineStyle(4,ink).strokeEllipse(u,v,7,10);
      g.lineStyle(2,brass).strokeEllipse(u,v,7,10);
    }
  }
  if(!a.done)for(const m of masks)mask(g,u,base-m.h,m);
  if(a.ms<rise&&!a.done){
    const h=(1-a.ms/rise)*42;
    g.fillStyle(red).fillTriangle(x-14,p.y-4,x+14,p.y-4,x-d*9,p.y+h);
    g.fillStyle(gold).fillTriangle(x-8,p.y-3,x+8,p.y-3,x,p.y+h*.77);
    g.fillStyle(ivory).fillTriangle(x-5,p.y-3,x+5,p.y-3,x,p.y+h*.44);
  }else if(!a.done&&!a.shot){
    const c=target?target.guard?red:gold:mint;
    for(let k=38;k<Math.abs(u-x)-20;k+=10){
      g.fillStyle(ink).fillCircle(x+d*k,y,3.5).fillStyle(c).fillCircle(x+d*k,y,2);
    }
    g.lineStyle(3,c).lineBetween(u-d*23,y-7,u-d*18,y).lineBetween(u-d*18,y,u-d*23,y+7);
  }
  if(a.shot){
    const t=clamp((a.ms-a.shot.at)/flight);
    const dx=(u-x-32*d)*(a.shot.id<0?1.5:1),v=x+d*32+dx*t;
    const z=y+(base-a.shot.h-y)*t;
    g.lineStyle(7,red).lineBetween(v-d*32,z,v,z).lineStyle(3,ivory).lineBetween(v-d*28,z,v,z);
  }
  if(a.burst&&a.ms<290){
    const t=a.ms/290,v=base-a.burst.h;
    g.lineStyle(3,gold,1-t).strokeCircle(u,v,18+(s.reducedMotion?0:24*t));
    if(!s.reducedMotion)for(let i=0;i<8;i++){
      const r=15+37*t,angle=Math.PI*i/4;
      g.fillStyle(i%2?gold:ivory,1-t).fillCircle(u+r*Math.cos(angle),v+r*Math.sin(angle)+12*t*t,4);
    }
  }
  for(let i=0;i<a.count;i++){
    const v=u+(i-(a.count-1)/2)*15,z=base+7;
    g.fillStyle(ink).fillCircle(v,z,6).fillStyle(i<a.hits?gold:brass).fillCircle(v,z,i<a.hits?4:2);
  }
  return true;
}
