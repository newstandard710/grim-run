// The outward lane locks on Cut. A fresh movement input bends the return.
// Keep scalar fields on the twin / Crown so pause and Rewind own the whole arc.
export const impact=260, wheelMs=990;
const turn=740;
const ice=0x86f6ff, dark=0x11203c, light=0xf4ffff, gold=0xffc551;
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);
const clamp=t=>Math.min(1,Math.max(0,t));
const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;

export function launchWheel(s,a,high){
  a.wheelHigh=high;
  a.wheelStart=s.terrain.anchorAt(s.player.x)-s.feetY+(s.lowProfile?31:60);
  a.wheelAt=a.ms;
  a.phase='wheel';a.ms=0;
  delete a.bent;
}

export function steerWheel(a,down){
  if(a?.phase==='wheel'&&a.wheelHigh===down&&!a.bent&&a.ms<turn){
    a.bent=true;
    play('wheel-bend');
  }
}

export function wheelCue(a){
  if(a.bent)return {text:'Frostwheel · locked'};
  if(a.ms>=turn)return {text:'Wide return'};
  return a.wheelHigh?{text:'Slide to bend down',control:'slide'}:
    {text:'Jump to bend up',control:'jump'};
}

export function stepWheel(s,a,dt,first){
  if(a.ms<impact&&a.ms+dt>=impact){
    play('twins-crack');
    s.puff(first.x,first.y,ice,9);
  }
  a.ms+=dt;
  return a.ms>=wheelMs;
}

export function castHit(a){return a.ms>=impact;}


// Keep both endpoints attached to their moving targets on narrow screens.
// The blade orbits beyond the pair, then crosses the second lane on the way back.
export function drawWheel(s,g,a,first,second){
  const p=s.player,ms=a.ms,dir=a.wheelHigh?1:-1;
  const edge=p.x+s.width*(s.width>s.height?.48:.68)-22;
  const outside=Math.min(edge,Math.max(first.x,second.x)+76);
  const to=a.bent?second:{x:second.x,y:first.y-dir*24};
  const origin={x:p.x+40,y:s.terrain.anchorAt(p.x)-a.wheelStart};
  function position(t){
    if(t<impact){
      const u=ease((t-65)/(impact-65));
      return {x:mix(origin.x,first.x,u),y:mix(origin.y,first.y,u)-Math.sin(u*Math.PI)*14};
    }
    if(t<turn){
      const u=clamp((t-impact)/(turn-impact));
      return {x:mix(first.x,outside,Math.sin(u*Math.PI*.5)),y:first.y+dir*u*22};
    }
    const u=clamp((t-turn)/(wheelMs-turn)),v=u*Math.PI*.5;
    return {x:mix(outside,to.x,1-Math.cos(v)),y:mix(first.y+dir*22,to.y,Math.sin(v))};
  }
  const x=outside,y=(first.y+second.y)/2;
  if(ms<turn){
    const color=a.bent?gold:ice;
    g.fillStyle(dark,.96).fillCircle(x,y,15);
    g.lineStyle(2.5,color).beginPath().arc(x,y,14,-Math.PI*.5,Math.PI*(1.5-2*ms/turn),false).strokePath();
    g.lineStyle(3,a.bent?gold:light).beginPath().moveTo(x-6,y-dir*3)
      .lineTo(x,y+dir*4).lineTo(x+6,y-dir*3).strokePath();
  }
  if(ms<65)return;
  const color=a.bent?gold:ice;
  if(!s.reducedMotion)for(let i=1;i<=7;i++){
    const q=position(ms-13*(i-1)),r=position(ms-13*i);
    g.lineStyle(10-i,color,.76-i*.09).lineBetween(q.x,q.y,r.x,r.y);
  }
  const at=position(ms),angle=s.steadyCues?0:ms*.019*dir;
  g.fillStyle(dark,.94).fillCircle(at.x,at.y,11);
  for(let i=0;i<3;i++){
    const u=angle+i*2*Math.PI/3;
    const tip=[at.x+22*Math.cos(u),at.y+22*Math.sin(u)];
    const edge=[at.x+11*Math.cos(u+.94),at.y+11*Math.sin(u+.94)];
    g.lineStyle(5,dark).lineBetween(...tip,...edge);
    g.fillStyle(color).fillTriangle(at.x,at.y,...tip,...edge);
    g.lineStyle(2,light).lineBetween(...tip,...edge);
  }
  g.fillStyle(light).fillCircle(at.x,at.y,4);
}
