// One restraint per sweep. The glowing link is in the safe lane, where the
// jumping or sliding Scythe can reach it. The last cut releases the weight.
export const dropMs=380,haulMs=620,unhookMs=320;
const gold=0xffd479,mint=0x93ffdf,ivory=0xfff3d0,ink=0x21192a;
const stance=(p,high)=>high?p.grounded&&p.sliding:!p.grounded&&!p.airTuck;

function target(fight,g){
  if(!g)return null;
  const boss=g.arena;
  if(boss){
    if(g.phase!=='brace'||!g.rung)return null;
  }else if((g.phase!=='warning'&&(g.phase!=='sweep'||g.missed))||(g.links||0)!==g.sweepIndex)return null;
  // From the entry stance (32%), the nearest bell (11%) is 46–107 px
  // away. Keep its upper link inside the actual rising blade's arc as the
  // court widens. The link stays fixed to the post when the player moves.
  let x=g.standX+(g.high?49:82);
  if(boss){
    const offset=g.high?0:Math.max(-18,Math.min(22,85-.21*fight.bounds(g).span));
    x=fight.world(g,g.bell)+(g.bell<.5?-offset:offset);
  }
  return {x,y:fight.scene.terrain.anchorAt(x)-(g.high?32:boss?209:193)};
}

export function cutLink(fight,g,hits){
  const s=fight.scene,p=s.player,link=target(fight,g);
  if(!link||s.graveRush||!stance(p,g.high))return;
  // The game tests the edge in right-facing coordinates even in a leftward duel.
  const x=g.arena&&g.facing<0?2*p.x-link.x:link.x;
  if(!hits({x:x-13,y:link.y-22,width:26,height:44}))return;
  s.puff(link.x,link.y,mint,9);
  window.GRIM_ACTION_AUDIO?.play('bell-snap');
  if(g.arena){
    g.from=g.keeper;
    fight.phase(g,'haul');
  }else{
    // Earlier Rewind samples retain the old gate, including its intact link.
    const links=g.sweepIndex+1;
    p.gate={...g,links,phase:links===g.sweeps?'drop':'unhook',ms:0};
  }
}

export function breakSeal(s,g){
  const p=s.player;
  g.phase='passage';g.standX=g.anchor+27;
  p.bellGold=(p.bellGold||0)+1;
  s.coinCount++;s.goldCollected++;
  s.puff(g.anchor,s.terrain.anchorAt(g.anchor)-83,gold,16);
  s.trailCounter('bell-crash','Bell Drop · +1 Gold');
}

function cable(g,x,y,toX,toY){
  g.lineStyle(4,ink).lineBetween(x,y,toX,toY);
  g.lineStyle(2,gold).lineBetween(x,y,toX,toY);
  const n=Math.ceil(Math.hypot(toX-x,toY-y)/10);
  for(let i=1;i<n;i++)g.fillStyle(ink).fillCircle(x+(toX-x)*i/n,y+(toY-y)*i/n,1.6);
}

function bell(g,x,y){
  g.fillStyle(ink).fillCircle(x,y+12,6);
  g.fillStyle(ivory).fillCircle(x,y+12,3);
  g.fillStyle(ink).fillRoundedRect(x-15,y-15,30,28,11);
  g.fillStyle(0x955022).fillRoundedRect(x-12,y-12,24,22,9);
  g.fillStyle(0xe49237).fillRoundedRect(x-11,y-11,18,21,8);
  g.fillStyle(gold).fillRoundedRect(x-9,y-10,7,18,4);
  g.lineStyle(2,ivory).lineBetween(x-7,y-5,x-7,y+3);
  g.lineStyle(2,gold).lineBetween(x-12,y-5,x+12,y-5);
  g.fillStyle(ink).fillCircle(x+2,y+1,3);
  g.fillStyle(mint).fillCircle(x+2,y+1,1.6);
  g.fillStyle(ink).fillRoundedRect(x-20,y+5,40,10,4);
  g.fillStyle(gold).fillRoundedRect(x-18,y+7,36,5,2);
  g.lineStyle(2,ivory).lineBetween(x-15,y+7,x+14,y+7);
}

function impact(g,x,y,t,steady){
  if(t>=1)return;
  g.lineStyle(4,gold,1-t).strokeEllipse(x,y,steady?52:32+96*t,17);
  if(steady)return;
  for(let i=0;i<9;i++){
    const a=i*Math.PI/4.5,r=22+44*t;
    g.lineStyle(3,i%2?mint:ivory,1-t).lineBetween(x+r*Math.cos(a),y+r*Math.sin(a),
      x+(r+9)*Math.cos(a),y+(r+9)*Math.sin(a));
  }
}

// The same marked link, bell and impact ring appear on the road and in the duel.
export function drawDrop(fight,g,fx){
  const s=fight.scene,p=s.player,boss=g.arena;
  const link=target(fight,g),fall=g.phase===(boss?'haul':'drop');
  const unhook=g.phase==='unhook';
  const x=boss?fight.world(g,g.bell):g.anchor;
  const floor=s.terrain.anchorAt(x),end=floor-(boss?91:83);
  if(!link&&!fall&&!unhook){
    if((boss&&g.bellHit)||(!boss&&g.phase==='passage'&&g.links===g.sweeps))
      impact(fx,x,end,g.ms/405,s.reducedMotion);
    return;
  }
  const reach=link&&boss?(link.x-p.x)*g.facing:82;
  const limit=g.high?138:115;
  const t=fall?Math.min(1,g.ms/(boss?haulMs:dropMs)):0;
  // The ratchet lets the bell down one notch after each successful cut.
  const freed=boss?0:g.sweepIndex+(unhook?Math.min(1,g.ms/unhookMs)**2:0);
  const start=floor-(boss?165:146)+freed*7;
  const y=start+(end-start)*t*t;
  if(link){
    const pulley=boss?x+(g.bell<.5?-6:6):link.x+(g.high?0:24);
    cable(fx,x,start-10,pulley,start-21);
    cable(fx,pulley,start-21,link.x,link.y);
    fx.fillStyle(ink).fillCircle(pulley,start-21,6);
    fx.lineStyle(2,gold).strokeCircle(pulley,start-21,4);
    const ready=stance(p,g.high)&&reach>=15&&reach<=limit;
    fx.fillStyle(ink,.96).fillRoundedRect(link.x-11,link.y-20,22,40,10);
    fx.lineStyle(3,ready?ivory:mint).strokeRoundedRect(link.x-8,link.y-17,16,34,8);
    fx.lineStyle(3,mint).lineBetween(link.x-13,link.y+6,link.x+13,link.y-6);
    if(ready)fx.lineStyle(2,ivory).strokeCircle(link.x,link.y,23);
  }else if(unhook){
    cable(fx,x,start-10,x,start-32);
  }else if(boss)cable(fx,x,y+10,fight.world(g,g.keeper),floor-100);
  bell(fx,x,y);
  if(unhook||link&&!boss&&g.sweeps>1)for(let i=0;i<g.sweeps;i++){
    const dx=x+(i-(g.sweeps-1)/2)*12;
    fx.fillStyle(ink).fillCircle(dx,start+24,6);
    fx.lineStyle(2,gold).strokeCircle(dx,start+24,4);
    if(i>=g.links)fx.fillStyle(mint).fillCircle(dx,start+24,3);
  }
  if(unhook)return 'LINK CUT';
  if(fall)return 'BELL DROP';
  if(boss){
    if(Math.abs(reach)>limit)return 'MOVE TO THE LINK';
    if(reach<15)return link.x<p.x?'FACE LEFT':'FACE RIGHT';
    return g.high?'SLIDE + CUT THE LINK':'JUMP + CUT THE LINK';
  }
  if(stance(p,g.high))return 'CUT THE LINK';
}
