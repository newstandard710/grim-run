// The real key starts in the middle. Each digit names the upper of two
// adjacent masks that trade places. Painting and contact replay the same swaps.
const slots=[{dx:81,h:183},{dx:69,h:91},{dx:51,h:31}];
const reveal=760,impact=520;
const ink=0x171426,violet=0xbaa5ff,white=0xfff6da,gold=0xffca50,mint=0x8dffea;
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);
const beat=f=>f.campaign.hard?530:670;
const limit=f=>f.campaign.hard?1750:2250;
const lane=p=>p.grounded?(p.sliding?2:1):p.airTuck?-1:0;
const swap=(at,pair)=>at===pair?at+1:at===pair+1?at-1:at;

function offer(f,g){
  if(!f.campaign.keyShuffle||!g)return 0;
  if(!g.arena)return g.phase==='arrival'?({0:1,2:2,5:3}[g.index]||0):0;
  if(g.phase!=='doors')return 0;
  // Keep the whole fan in reach even after rotating into a narrow court.
  const u=f.fraction(g,f.scene.player.x);
  return (g.facing===1?u<=.68:u>=.32)?g.court+1:0;
}

function position(g,id,count){
  for(let i=0;i<count;i++)id=swap(id,Number(g.keyPairs[i]));
  return id;
}

// Use a private stream. Choosing the shortcut cannot change the next vendor.
function deal(f,g,n){
  const salt=g.arena?10+g.court:g.index+1;
  const rng=window.GRIM_CORE.makeRng(f.scene.seed^Math.imul(salt,0x9e3779b9));
  rng.next();
  let pairs='';
  for(let i=0;i<n;i++)pairs+=rng.integer(0,1);
  return pairs;
}

// The keyhole is 45 px forward and 116 px above the guard's boots.
function lock(f,g){
  const x=g.arena?f.world(g,g.keeper)+g.dir*45:g.anchor;
  return {x,y:f.scene.terrain.anchorAt(x)-(g.arena?116:83)};
}

function resolve(g,pick){
  g.pick=pick;
  const found=pick===position(g,1,g.keyPairs.length);
  g.phase=found?'unlockKey':'lostKey';g.ms=0;
  play(found?'guardian-gate-unlock':'fracture-miss');
}

export function cutKey(f,g,hits){
  const n=offer(f,g);
  if(!n&&g.phase!=='chooseKey')return false;
  const s=f.scene,p=s.player,i=lane(p);
  if(s.graveRush||i<0||n&&i!==1||s.swingSequence===g.keySwing)return true;
  const {dx,h}=slots[i],y=s.terrain.anchorAt(p.x)-h;
  // The registered blade tests in right-facing space, including a left Cut.
  if(!hits({x:p.x+dx-16,y:y-23,width:32,height:46}))return true;
  if(!g.arena)g=p.gate={...g};
  g.keySwing=s.swingSequence;
  if(n){
    g.phase='shuffle';g.ms=0;g.keyPairs=deal(f,g,n);
    play('bell-snap');
  }else resolve(g,i);
  s.puff(p.x+(g.facing||1)*dx,y,gold,8);
  return true;
}

export function advanceKeys(f,g){
  const s=f.scene,p=s.player;
  if(g.phase==='shuffle'){
    if(g.ms>=reveal+beat(f)*g.keyPairs.length){
      g.phase='chooseKey';g.ms=0;g.keySwing=s.swingSequence;
      play('fracture-store');
    }
  }else if(g.phase==='chooseKey'){
    // Let a Cut pressed on the final lit frame finish its real windup.
    const swinging=p.attackMs>0&&s.swingSequence!==g.keySwing;
    if(g.ms>=limit(f)&&!swinging)resolve(g,-1);
  }else if(g.ms>=impact){
    const won=g.phase==='unlockKey',reward=g.keyPairs.length;
    delete g.keyPairs;delete g.pick;delete g.keySwing;
    if(!won){
      if(g.arena)f.startMeasure(g);
      else{g.phase='recover';g.ms=0;}
    }else if(g.arena){
      p.keyHits=(p.keyHits||0)+1;
      const {x,y}=lock(f,g);
      f.hitKeeper(g,x,y);
    }else{
      g.phase='passage';g.ms=0;g.standX=g.anchor+27;
      p.keyGold=(p.keyGold||0)+reward;
      s.coinCount+=reward;s.goldCollected+=reward;
      s.puff(g.anchor,s.terrain.anchorAt(g.anchor)-83,gold,16);
      s.trailCounter('seal-break','Key Shuffle · +'+reward+' Gold');
    }
  }
}

function key(fx,x,y){
  fx.fillStyle(ink).fillCircle(x,y,18);
  fx.lineStyle(2,gold).strokeCircle(x,y,16);
  fx.lineStyle(3,gold).strokeCircle(x-6,y+5,5);
  fx.lineStyle(3,white).lineBetween(x-2,y+1,x+8,y-9);
  fx.lineStyle(3,gold).lineBetween(x+7,y-8,x+11,y-4).lineBetween(x+3,y-4,x+6,y-1);
}

function mask(fx,x,y,edge){
  fx.fillStyle(ink).fillCircle(x,y,18);
  fx.lineStyle(2,edge).strokeCircle(x,y,16);
  for(const d of [-1,1]){
    fx.fillStyle(0x65529d).fillTriangle(x,y-4,x+12*d,y-10,x+6*d,y+8);
    fx.lineStyle(2,white).lineBetween(x+4*d,y+1,x+8*d,y-2);
  }
  fx.fillStyle(edge).fillTriangle(x-3,y+2,x+3,y+2,x,y+11);
}

export function drawKeys(f,g,fx){
  const s=f.scene,p=s.player,d=g.facing||1,floor=s.terrain.anchorAt(p.x);
  // Leave 165 ms for the blade to reach a key shown on the final cue.
  if(offer(f,g)&&g.ms<885){
    const x=p.x+d*slots[1].dx,y=floor-slots[1].h;
    key(fx,x,y);
    fx.lineStyle(2,white).lineBetween(x-15,y-8,x-9,y-14).lineBetween(x+9,y+14,x+15,y+8);
    return !g.arena&&g.index===0?'CUT KEY OR SHOOT CLOCK':'CUT THE GOLD KEY';
  }
  if(!g.keyPairs)return;
  const moving=g.phase==='shuffle',choose=g.phase==='chooseKey',won=g.phase==='unlockKey';
  const age=Math.max(0,(g.ms-reveal)/beat(f)),count=moving?Math.floor(age):g.keyPairs.length;
  const t=Math.min(1,(age-count)*1.24),u=t*t*(3-2*t),end=Math.min(1,g.ms/impact);
  for(let id=0;id<3;id++){
    const i=position(g,id,count),a=slots[i];
    const j=moving?swap(i,Number(g.keyPairs[count])):i,b=slots[j];
    let x=p.x+d*a.dx,y=floor-a.h;
    if(i!==j&&!s.reducedMotion){
      x+=d*((b.dx-a.dx)*u+(j-i)*26*Math.sin(Math.PI*u));
      y+=(a.h-b.h)*u;
    }
    if(won){
      if(id!==1)continue;
      const {x:tx,y:ty}=lock(f,g);
      if(!s.reducedMotion){
        fx.lineStyle(3,gold,1-end).lineBetween(x,y,tx,ty);
        x+=(tx-x)*end;y+=(ty-y)*end-48*Math.sin(Math.PI*end);
      }else if(end>.5){x=tx;y=ty;}
      fx.lineStyle(3,white,end).strokeCircle(tx,ty,34-16*end);
    }
    if(id===1&&(s.reducedMotion||(moving&&g.ms<reveal)||(!moving&&!choose)))key(fx,x,y);
    else mask(fx,x,y,choose?mint:violet);
    if(choose){
      const dy=i-1;
      fx.lineStyle(3,white).lineBetween(x+20,y-4*dy,x+26,y+3*dy).lineBetween(x+26,y+3*dy,x+32,y-4*dy);
      if(lane(p)===i)fx.lineStyle(2,white).strokeCircle(x,y,20);
      fx.lineStyle(3,gold).lineBetween(x-15,y+23,x-15+30*Math.max(0,1-g.ms/limit(f)),y+23);
    }
    if(g.phase==='lostKey'&&g.pick===i){
      fx.lineStyle(4,0xff8877).lineBetween(x-9,y-9,x+9,y+9).lineBetween(x+9,y-9,x-9,y+9);
    }
  }
  if(moving)return g.ms<reveal?'FOLLOW THE KEY':'WATCH THE MASKS';
  if(choose)return 'CUT WHERE THE KEY HID';
  return won?'KEY SHUFFLE':g.pick===-1?'TOO LATE':'EMPTY MASK';
}
