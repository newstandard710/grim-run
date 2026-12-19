// One guard per discharge. The holder is the player on the road or the
// Sentinel during a duel. Scalar fields travel with pause, saves and Rewind.
const windowMs=360;
export const returnMs=1050;
const ink=0x221831,gold=0xffbe4c,ivory=0xfff5c4,mint=0x86ffed;

export function wickDamage(b){
  return b.twin&&!b.stolenLight&&!b.glassCount?2:1;
}

function standing(s){
  return s.player.grounded&&!s.lowProfile&&!s.graveRush;
}

export function ready(s,h,left){
  return left>0&&left<=windowMs&&!h.lightGuard&&standing(s)&&s.player.attackCooldownMs<=0;
}

export function catchLight(s,h,y){
  const caught=h.lightGuard&&standing(s);
  delete h.lightGuard;
  if(!caught){
    delete h.stolenLight;
    return false;
  }
  h.stolenLight=h.stolenLight?2:1;
  s.puff(s.player.x+32,y,gold,7);
  window.GRIM_ACTION_AUDIO?.play(h.stolenLight===2?'light-pair':'light-catch');
  return true;
}

function shard(g,x,y,w,h){
  g.fillStyle(ink).fillTriangle(x-w-2,y,x,y-h-3,x+w+2,y).fillTriangle(x-w-2,y,x,y+h+3,x+w+2,y);
  g.fillStyle(gold).fillTriangle(x-w,y,x,y-h,x+w,y).fillTriangle(x-w,y,x,y+h,x+w,y);
  g.fillStyle(ivory).fillTriangle(x-w,y,x,y-h,x+1,y+2);
  g.fillStyle(0xae512c).fillTriangle(x+w,y,x,y+h,x-1,y-2);
}

// The two points meet when Cut becomes live. The shield sits at the real
// end of the incoming beam. Its stored facets follow the launched bolt.
export function drawGuard(g,s,h,y,left,pulse){
  const x=s.player.x+32;
  if(left>0&&standing(s)){
    if(h.lightGuard){
      g.lineStyle(7,ink,.95).lineBetween(x,y-23,x,y+23);
      g.lineStyle(3,gold).lineBetween(x,y-22,x,y+22);
      shard(g,x,y,8,17);
      return 'MIRROR SET';
    }
    if(ready(s,h,left)){
      g.lineStyle(4,ink).strokeCircle(x,y,14);
      g.lineStyle(2,gold).strokeCircle(x,y,14);
      shard(g,x,y,8,11);
      return 'CUT';
    }
    if(left<=840&&left>windowMs&&s.player.attackCooldownMs<=0){
      const gap=5+14*(left-windowMs)/(840-windowMs);
      for(const sign of [-1,1])shard(g,x,y+sign*gap,4,6);
    }
  }
  if(pulse&&h.stolenLight){
    g.lineStyle(3,ivory).beginPath().arc(x+12,y,22,Math.PI*.64,Math.PI*1.36).strokePath();
    shard(g,x,y,9,19);
  }
  return '';
}

export function drawCharge(g,s,h,id,remaining,paired){
  const n=h.stolenLight;
  if(!n)return;
  const bolt=id&&s.bullets.find(v=>!v.dead&&v.campaignTarget===id);
  const x=bolt?bolt.x:s.player.x+36,y=bolt?bolt.y:s.feetY-55;
  if(bolt){
    g.lineStyle(5,gold,.75).lineBetween(x-24,y,x,y);
    g.lineStyle(2,ivory).lineBetween(x-24,y,x,y);
  }else if(remaining!=null){
    const angle=-Math.PI/2;
    g.lineStyle(4,ink,.95).strokeCircle(x,y,17);
    g.lineStyle(2.5,paired?mint:gold).beginPath().arc(x,y,17,angle,angle+2*Math.PI*remaining).strokePath();
  }
  for(let i=0;i<n;i++)shard(g,x+(2*i+1-n)*6,y,5,10);
  return !!bolt;
}
