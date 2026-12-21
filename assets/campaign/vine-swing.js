// The first arch is over grass. The last links of the next two carry the
// runner over the 823 m gap and the 2318 m rock. Missing a link leaves a
// landing and a fresh takeoff before the hazard.
// Even the latest seeded bramble leaves its Soul within reach before
// the 257 m loop's takeoff. Two shorter exits give room for the next knot.
const arches=[[257],[789,815],[2251,2279,2307]];
const amber=0xffc36b,leaf=0x8ff0a6,ivory=0xfff5d0,ink=0x152d26;
const duration=.54, reach=136;
const clamp=t=>Math.max(0,Math.min(1,t));
const mix=(a,b,t)=>a+(b-a)*t;
const worldX=(s,m)=>s.startX+m*window.GRIM_CONFIG.pxPerMeter;
const age=(s,v)=>clamp((s.elapsed-v.at)/duration);
const end=v=>v.index===arches[v.row].length-1;

// Each latch replaces the entire record. Rewind and pauses can therefore
// retain the exact starting height and phase without a mutable rope history.
export class VineSwing {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  target(){
    const s=this.s,p=s.player,v=p.vine;
    if(!s.campaign.vineSwing||s.graveRush||p.thread||s.campaign.guardian)return;
    const row=v?v.row:arches.findIndex(([m])=>m>=s.distance&&m-s.distance<44);
    if(row<0)return;
    const index=v?v.index+1:0,m=arches[row][index];
    if(m==null||s.distance>m)return;
    const x=worldX(s,m),dx=x-p.x;
    return {row,index,m,x,dx,y:s.terrain.anchorAt(x)-178};
  }

  coveringGap(){
    const v=this.s.player.vine;
    return v.row===1&&(end(v)||this.target()?.dx>=104);
  }

  ready(q){
    const s=this.s,p=s.player;
    return !p.grounded&&!s.lowProfile&&p.jumpsUsed>0&&p.attackCooldownMs<=0&&
      p.jumpAgeMs>=200&&q.dx<=174&&q.dx>=104&&s.terrain.anchorAt(p.x)-p.y>=72;
  }

  cut(hits){
    const s=this.s,p=s.player,q=this.target();
    if(!q||p.grounded||s.lowProfile||!p.jumpsUsed||q.dx<32||q.dx>195||
       s.terrain.anchorAt(p.x)-p.y<56||p.vine?.swing===s.swingSequence||
       !hits({x:q.x-28,y:q.y-31,width:56,height:62}))return;
    const v=p.vine={row:q.row,index:q.index,at:s.elapsed,x:q.x,from:p.x,
      height:s.terrain.anchorAt(p.x)-p.y,swing:s.swingSequence};
    p.hovering=false;p.hoverPressKind='none';p.bufferJumpMs=0;
    p.vineCatches=(p.vineCatches||0)+1;
    p.vineBest=Math.max(p.vineBest||0,v.index+1);
    this.trail.observe('Vine Swing · '+(v.index+1),q.m);
    s.puff(q.x,q.y,leaf,9);
    window.GRIM_ACTION_AUDIO?.play('vine-'+(v.index+1));
    if(end(v)&&s.campaign.vineLash)this.trail.lash.offer(v,q.m);
    // Only the last link drops Gold. Each pickup still needs physical
    // contact and shares the ordinary Gold, save and Rewind paths.
    if(end(v))for(let i=0;i<=v.index;i++){
      const x=q.x+24+(i-v.index/2)*54;
      s.coins.push({x,baseY:s.terrain.anchorAt(x),offset:-131,kind:'vine',taken:false});
    }
  }

  // Follow the taut vine on the player's clock, then release on
  // the upswing. At the trough travel is fastest. Clamp the endpoint so
  // one long frame cannot add extra reach or carry a second swing past it.
  move(){
    if(this.s.player.vine.pull!=null)return this.trail.lash.move(this.s.player.vine);
    const s=this.s,p=s.player,v=p.vine,t=age(s,v);
    const u=t-.19*Math.sin(2*Math.PI*t)/(2*Math.PI);
    p.x=mix(v.from,v.x+reach,u);
  }

  ride(){
    if(this.s.player.vine.pull!=null)return this.trail.lash.ride(this.s.player.vine);
    const s=this.s,p=s.player,v=p.vine,t=age(s,v);
    const finish=end(v)&&v.row!==arches.length-1;
    const exit=finish?100:120;
    const height=mix(v.height,exit,t)-36*4*t*(1-t);
    p.y=s.terrain.anchorAt(p.x)-height;
    p.velocityY=(v.height-exit+144*(1-2*t))/duration;
    if(t>=1){
      p.velocityY=finish?-80:-215;
      // Death's Delay can otherwise drop a missed lash into the rock
      // or short of the far lip. Keep the final push on the vine clock
      // through the obstacle. An early wing exit never gets this push.
      const coast=s.campaign.vineLash&&end(v)&&v.row?v.x+(v.row===1?220:276):0;
      p.vine={...v,released:true,...(coast?{coast}:{})};
    }
  }

  cue(){
    const s=this.s,p=s.player,q=this.target(),v=p.vine;
    if(v&&end(v))return {text:v.index?'Vine Swing ×'+(v.index+1):'Vine Swing'};
    if(!q||s.graveRush||p.thread)return;
    if(this.ready(q))return {text:q.index?'Cut the next loop':'Cut the loop',control:'attack'};
    if(v)return {text:'Vine Swing · '+(v.index+1)+' of '+arches[v.row].length};
    if(q.dx<102||s.lowProfile)return;
    if(!p.grounded)return {text:p.jumpAgeMs<200?'Keep holding Jump':'Aim for the loop'};
    // Jump releases banked Slow Time, but a slide's Death's Delay can
    // still shorten the approach. Keep the loop reachable on the way up.
    const delay=p.slowMs>0?s.speed*(1-s.powerManager.slowEffect().multiplier)*Math.min(.32,p.slowMs/1000):0;
    if(q.dx<202-delay)return;
    if(q.dx<=265-delay)return {text:'Hold Jump for the vine',control:'jump'};
    return {text:q.row?'Chain '+arches[q.row].length+' loops · Jump then Cut':'Vine Swing · Jump then Cut'};
  }
}

// The loop folds around the hand on contact. Gold pips show the number
// of links left even with effects muted or motion reduced.
function tendril(g,x,y,tipX,tipY,bend){
  // Carry the stem through the treetops on tall screens.
  for(const [width,color] of [[7,ink],[3,0x549368]]){
    g.lineStyle(width,color,.94).beginPath().moveTo(x,y+1).lineTo(x-9,y-44)
      .lineTo(x+6,y-96).lineTo(x-12,y-155).lineTo(x-12,y-1250).strokePath();
  }
  for(const [width,color] of [[7,ink],[4,0x549368],[1.4,leaf]]){
    g.lineStyle(width,color,.97).beginPath().moveTo(x,y);
    for(let i=1;i<=12;i++){
      const u=i/12;
      g.lineTo(mix(x,tipX,u)+bend*Math.sin(Math.PI*u),mix(y,tipY,u));
    }
    g.strokePath();
  }
  for(let i=0;i<4;i++){
    const u=.15+.185*i,d=i%2?1:-1;
    const a=mix(x,tipX,u)+bend*Math.sin(Math.PI*u),b=mix(y,tipY,u);
    for(const [size,color] of [[1.16,ink],[1,i%2?0x92d773:0x5cb88b]]){
      const w=d*size;
      g.fillStyle(color).beginPath().moveTo(a,b).lineTo(a+4*w,b-9*size)
        .lineTo(a+18*w,b-10*size).lineTo(a+13*w,b-2*size).lineTo(a+6*w,b+2*size).closePath().fillPath();
    }
    g.lineStyle(1.1,ivory,.7).lineBetween(a,b,a+d*12,b-6);
  }
}

function loop(g,x,y,ready,n){
  const r=ready?22:26;
  g.fillStyle(ink,.64).fillCircle(x,y,r);
  for(const [w,c] of [[9,ink],[5,ready?ivory:leaf],[2,ready?amber:0x42764e]])
    g.lineStyle(w,c,1).strokeCircle(x,y,r);
  for(let i=0;i<n;i++){
    const a=(i-(n-1)/2)*.55;
    const cx=x+r*Math.sin(a),cy=y+r*Math.cos(a);
    g.fillStyle(ink).fillCircle(cx,cy,6);
    g.fillStyle(amber).fillCircle(cx,cy,4);
  }
  for(const [w,c] of [[6,ink],[3,ready?ivory:leaf]]){
    g.lineStyle(w,c,1).beginPath().moveTo(x-11,y+12).lineTo(x+10,y-10)
      .lineTo(x+4,y-11).lineTo(x+11,y-10).lineTo(x+11,y-3).strokePath();
    if(ready)for(const d of [-1,1])g.lineBetween(x+28*d,y,x+36*d,y);
  }
}

export function drawVines(vines,g){
  const s=vines.s,p=s.player,v=p.vine,q=vines.target();
  if(q&&q.dx>0&&q.x<s.cameraX+s.width+34){
    const sway=s.reducedMotion?0:9*Math.sin(s.elapsed*3);
    tendril(g,q.x,q.y-124,q.x,q.y-25,sway);
    loop(g,q.x,q.y,vines.ready(q),arches[q.row].length-q.index);
  }
  if(!v||v.released||v.pull!=null)return;
  const t=age(s,v),fold=clamp(t*5);
  const top=s.terrain.anchorAt(v.x)-302;
  const x=mix(v.x,p.x+15,fold),y=mix(top+124,p.y-58,fold);
  tendril(g,v.x,top,x,y,0);
  g.lineStyle(4,ink).strokeCircle(x,y,9);
  g.lineStyle(2,amber).strokeCircle(x,y,8);
  if(!s.reducedMotion){
    for(let i=0;i<3;i++){
      const dx=23+i*11,dy=12+i*13;
      g.lineStyle(2,leaf,.82).beginPath().moveTo(p.x-12,p.y-dy)
        .lineTo(p.x-dx,p.y-dy+4).lineTo(p.x-2*dx,p.y-dy+8*(2*t-1)).strokePath();
    }
  }
}
