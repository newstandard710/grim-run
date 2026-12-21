// A pale seed rides the updraft. The same scythe contact launches it
// through a branch on the trail or back into the hart in the glade.
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const mix=(a,b,t)=>a+(b-a)*t;
const teal=0x73ffe4,cream=0xfff7bf,ink=0x10242c;

export function galeBox(p,q,dir=1){
  return {x:p.x+(q.x-p.x)*dir-25,y:q.y-25,width:50,height:50};
}

export function airborne(s){
  const p=s.player;
  return !p.grounded&&!s.graveRush&&!s.lowProfile&&p.jumpsUsed>0&&p.jumpAgeMs<600;
}

// Use the existing leaves and thorn atlas. The silhouette and the two
// closing arcs remain visible even while the atlas is still loading.
export function drawSeed(s,g,sprite,q,ready,dir=1){
  const {x,y}=q,rest=s.reducedMotion,angle=rest?0:s.elapsed*115;
  g.fillStyle(ink,.38).fillCircle(x,y,23);
  for(const side of [-1,1]){
    const px=x+side*17,py=y-side*9;
    sprite('plume'+side,'leaves',px,py,32,side===1?38:218)?.setTint(0xbaffdc);
  }
  sprite('core','burr',x,y,37,angle)?.setTint(0xb2ffed);
  const r=ready?24:29;
  for(const side of [-1,1]){
    const start=side===1?-.96:Math.PI-.96;
    for(const [width,color] of [[6,ink],[2.6,ready?cream:teal]])
      g.lineStyle(width,color,1).beginPath().arc(x,y,r,start,start+1.92).strokePath();
  }
  if(ready){
    g.lineStyle(3,cream,1).lineBetween(x-dir*16,y+17,x+dir*16,y-17);
    g.fillStyle(cream,1).fillTriangle(x+dir*18,y-20,x+dir*7,y-16,x+dir*14,y-9);
  }
  g.fillStyle(ready?cream:teal,1).fillCircle(x,y,5);
}

export function drawGust(s,g,sprite,q,dir,t){
  const {x,y}=q,rest=s.reducedMotion;
  for(let i=0;i<3;i++){
    const scroll=rest?0:s.elapsed*10+i*2.09;
    const len=rest?43:54+14*Math.sin(scroll);
    const dy=(i-1)*11;
    for(const [width,col] of [[5,ink],[2,teal]])
      g.lineStyle(width,col,.76).beginPath().moveTo(x-dir*len,y+dy+6*Math.sin(scroll))
        .lineTo(x-dir*21,y+dy).lineTo(x,y).strokePath();
    sprite('wake'+i,'leaves',x-dir*len,y+dy,17,scroll*57)?.setTint(0xcaffca);
  }
  sprite('flight','burr',x,y,43,rest?0:t*660*dir)?.setTint(0x94ffef);
  g.lineStyle(2,teal,1).strokeCircle(x,y,20);
  for(const d of [0,9])g.lineStyle(3,d?teal:cream,.95).beginPath()
    .moveTo(x+dir*(9-d),y-11).lineTo(x+dir*(21-d),y).lineTo(x+dir*(9-d),y+11).strokePath();
}

export function drawBurst(s,g,sprite,q,t){
  if(t>=1)return;
  const {x,y}=q;
  for(let i=0;i<9;i++){
    const a=i*2.4,d=s.reducedMotion?32:(24+(i%3*20+42)*ease(t));
    const dx=Math.cos(a)*d,dy=Math.sin(a)*d;
    g.lineStyle(3,i%2?cream:teal,1-t).lineBetween(x+.55*dx,y+.55*dy,x+dx,y+dy);
    sprite('scatter'+i,'leaves',x+dx,y+dy+22*t*t,29-14*t,a*57)?.setAlpha(1-t);
  }
  if(!s.reducedFlashes)g.lineStyle(2,cream,1-t).strokeCircle(x,y,22+35*t);
}

export class Gale {
  constructor(trail){
    this.trail=trail;
    this.s=trail.s;
    this.sprite=(id,frame,x,y,size,angle)=>trail.sprite('gale'+id,frame,x,y,size,angle,14.9);
  }

  advance(){
    const s=this.s,p=s.player;
    if(!s.forestRoute.gales)return;
    const next=s.forestRoute.gales.find(k=>k.x-p.x<=420&&p.x<k.gate+112);
    if(!next){delete p.gale;return;}
    if(p.gale?.x!==next.x)p.gale={...next};
    const a=p.gale;
    if(s.graveRush||a.gate<=s.brittleClearUntilX){a.done=true;return;}
    if(a.done)return;
    if(a.sent!=null){
      if(p.x>=a.impact){
        a.done=true;
        const branch=s.obstacles.find(o=>o.type==='branch'&&o.x===a.gate&&!o.destroyed);
        if(!branch)return;
        s.destroyObstacle(branch,null,'area');
        a.burst=s.elapsed;
        p.gales=(p.gales||0)+1;
        this.trail.observe('Gale cut · branch broken',a.meters);
        const {x,y}=this.impact(a);
        s.puff(x,y,teal,15);
        window.GRIM_ACTION_AUDIO?.play('gale-break');
      }
      return;
    }
    if(!a.called&&a.x-p.x<s.speed*.96){
      a.called=true;
      window.GRIM_ACTION_AUDIO?.play('gale-lift');
    }
    if(!a.missed&&p.x>=a.x+184){
      a.missed=true;
      this.trail.observe('Branch left standing',a.meters);
    }
  }

  // A low drift over the rock, a rising seed over the first ravine,
  // then a seed blowing back across the jump. Travel drives both drawing
  // and collision, so slowing the road cannot move the target independently.
  seed(a){
    const s=this.s,d=s.player.x-a.x,t=ease((d+103)/235);
    // Let the updraft carry the seed with the runner for part of a swing.
    // The late seeds first blow toward the player before riding that draft.
    const dx=Math.max(-95,Math.min(144,d));
    const reach=a.gap?143:125;
    const x=a.x+reach+dx*.61+(a.cross?38*(1-t):0);
    const h=175+(a.gap&&!a.cross?32*(t-.56):0);
    return {x,y:s.terrain.anchorAt(a.x)-h};
  }

  ready(a){
    const s=this.s,p=s.player;
    if(!airborne(s)||p.attackCooldownMs>0||p.jumpAgeMs<112||p.jumpAgeMs>385)return false;
    const dx=this.seed(a).x-p.x;
    return dx>78&&dx<195;
  }

  cut(hits){
    const s=this.s,p=s.player,a=p.gale;
    if(!a||a.done||a.missed||a.sent!=null||!airborne(s))return;
    const q=this.seed(a);
    if(q.x<p.x||!hits(galeBox(p,q)))return;
    a.sent=p.x;a.launchX=q.x;a.height=s.terrain.anchorAt(a.x)-q.y;
    // Keep the gust close enough to see it hit even on a cover screen.
    a.impact=Math.max(p.x+50,a.gate-155);
    s.puff(q.x,q.y,teal,9);
    if(s.campaign.manualFocus)this.trail.bank();
    window.GRIM_ACTION_AUDIO?.play('gale-send');
  }

  impact(a){return {x:a.gate+12,y:this.s.terrain.anchorAt(a.gate)-100};}

  cue(a){
    const s=this.s,p=s.player,dx=a.x-p.x;
    if(a.done)return a.burst!=null&&s.elapsed-a.burst<.78?{text:'Gale Cut · Branch broken'}:null;
    if(a.sent!=null)return {text:'Gale Cut'};
    if(a.missed||dx< -115){
      const lead=a.gate-p.x;
      if(lead>0&&lead<s.speed*.94&&p.grounded&&!s.lowProfile)
        return lead<s.speed*.37?{text:'Hold Slide',control:'slide'}:{text:'Low branch ahead'};
      return;
    }
    if(airborne(s)){
      if(this.ready(a))return {text:!p.kick&&p.jumpAgeMs<window.GRIM_CONFIG.jumpCutWindowMs?
        'Keep Jump held · Cut':'Cut the wind seed',control:'attack'};
      if(p.jumpHeld&&p.jumpAgeMs<112)return {text:'Keep holding Jump'};
      return;
    }
    if(!a.gap&&p.grounded&&dx>0&&dx<s.speed*1.18){
      if(dx<=s.speed*.40)return {text:'Hold Jump',control:'jump'};
      return {text:'Rock · Jump, then Cut'};
    }
  }

  draw(a){
    const s=this.s,g=this.trail.ink,p=s.player;
    if(a.burst!=null)return drawBurst(s,g,this.sprite,this.impact(a),(s.elapsed-a.burst)/.42);
    if(a.done||a.missed)return;
    if(a.sent!=null){
      const t=clamp((p.x-a.sent)/(a.impact-a.sent)),end=this.impact(a);
      const x=mix(a.launchX,end.x,t);
      const y=mix(s.terrain.anchorAt(a.x)-a.height,end.y,ease(t))-21*Math.sin(t*Math.PI);
      drawGust(s,g,this.sprite,{x,y},1,t);
      return;
    }
    const q=this.seed(a);
    if(q.x>s.cameraX+s.width+50||q.x<p.x-15)return;
    if(!s.reducedMotion){
      for(let i=0;i<5;i++){
        const f=(s.elapsed*1.6+i/5)%1,y=q.y+112-85*f;
        const x=q.x+Math.sin(f*7)*19;
        g.lineStyle(2,teal,.7*Math.sin(Math.PI*f)).lineBetween(x,y,x+4,y-9);
      }
    }
    drawSeed(s,g,this.sprite,q,this.ready(a));
  }
}
