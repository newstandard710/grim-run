// Only send the two halves down stretches with room for the jump and slide.
// Reverse the order after the second shield seed at 1,302 m.
const clearings=[368,394,581,916,1095,1375,1576,1760,2010,2354];
const ink=0x102337,mint=0x62f4d8,gold=0xffcc59,cream=0xfff8d5;
const clamp=t=>Math.min(1,Math.max(0,t));
const ease=t=>1-(1-clamp(t))**3;
const meters=(s,x)=>Math.round((x-s.startX)/window.GRIM_CONFIG.pxPerMeter);

export function scatter(trail,kind){
  const s=trail.s,p=s.player;
  if(!s.campaign.shardChase||s.campaign.guardian||p.guardShell.restored||
    !['rock','branch','bramble'].includes(kind))return;
  // The blocker has already marked this obstacle. Use its position instead
  // of the runner's, since a late hit can be well past the front edge.
  const o=s.obstacles.find(o=>o.type===kind&&o.dealtDamage&&
    o.x<=p.x+30&&o.x+o.width>=p.x-30);
  if(!o)return;
  const m=meters(s,o.x);
  if(!clearings.includes(m))return;
  p.shards={at:s.elapsed,m,low:m>=1375};
  trail.observe('Shield split',m);
}

// The halves fly ahead and drift back through the runner's path. Both use
// the jump clock, so triggering Death's Delay never strands the low half.
// Store only the launch and the catch. Rewind frames share immutable records.
function point(s,a,second){
  const p=s.player,t=s.elapsed-a.at,low=second?!a.low:a.low;
  const arrival=second ? (a.low ? 1.26 : 1.50) : (a.low ? .66 : .82);
  const left=arrival-t,launch=ease(t/.34);
  // On a cover screen the low half would fly behind Slow Time.
  // Narrow the outbound arc only, leaving the final 56 px identical.
  const reach=low&&s.width<500?Math.max(74,s.width*.27):second?166:131;
  const dx=Math.min(reach,310*left);
  const x=p.x+38+(dx-38)*launch;
  const height=low?19:144;
  const y=s.terrain.anchorAt(x)-54-(height-54)*launch-
    (s.reducedMotion?0:Math.sin(Math.PI*clamp(t/(arrival-.18)))*(low?18:29));
  return {x,y,low,left};
}

export function chase(trail){
  const s=trail.s,p=s.player,a=p.shards;
  if(s.graveRush||s.campaign.guardian||p.hp<=0||p.guardShell){
    delete p.shards;return;
  }
  const q=point(s,a,a.first===true);
  if(q.x<p.x-47){
    trail.observe(a.first?'Missed second shard':'Missed first shard',a.m);
    delete p.shards;
    return;
  }
  if(q.left>.18||!(q.low?p.grounded&&p.sliding:!p.grounded&&p.jumpsUsed>0))return;
  const core=window.GRIM_CORE,box=core.collisionBox(p.x,p.y,s.lowProfile);
  if(!core.overlaps(box,{x:q.x-17,y:q.y-18,width:34,height:36}))return;
  if(!a.first){
    p.shards={...a,first:true};
    trail.observe(q.low?'Caught lower half':'Caught upper half',a.m);
    window.GRIM_ACTION_AUDIO?.play('shard-catch');
    return;
  }
  delete p.shards;
  p.guardShell={at:s.elapsed,x:q.x,height:s.terrain.anchorAt(q.x)-q.y,restored:true};
  p.shardChases=(p.shardChases||0)+1;
  trail.observe('Shard Chase',a.m);
  s.trailCounter('shard-join','Shard Chase · Shield rebuilt');
}

export function shardCue(s){
  const p=s.player,a=p.shards,q=point(s,a,a.first===true);
  if(q.low){
    if(p.sliding)return {text:'Stay low for the shard'};
    if(q.left>.62)return {text:a.first?'Next · Slide for the shard':'Shield split · Slide first'};
    return {text:'Hold Slide for the shard',control:'slide'};
  }
  if(!p.grounded)return {text:'Catch the high shard'};
  if(q.left<.14)return;
  if(q.left>.58)return {text:a.first?'Next · Jump for the shard':'Shield split · Jump next'};
  return {text:'Hold Jump for the shard',control:'jump'};
}

// The two torn edges face each other, with a gold seam on the repaired
// shield. The arrows and silhouette carry the instruction without colour.
function half(g,x,y,low,lit,scale){
  const d=low?1:-1,r=scale,c=lit?gold:mint;
  for(const [w,color] of [[6*r,ink],[2*r,c]]){
    g.fillStyle(ink,1).lineStyle(w,color,1).beginPath().moveTo(x-16*r,y-8*r*d)
      .lineTo(x-6*r,y-4*r*d).lineTo(x+2*r,y-9*r*d).lineTo(x+16*r,y-5*r*d)
      .lineTo(x+12*r,y+5*r*d).lineTo(x,y+14*r*d).lineTo(x-12*r,y+5*r*d)
      .closePath().fillPath().strokePath();
  }
  g.fillStyle(c,1).fillTriangle(x-11*r,y-2*r*d,x+11*r,y-2*r*d,x,y+10*r*d);
  g.lineStyle(2*r,cream,1).lineBetween(x,y-4*r*d,x,y+7*r*d);
}

export function drawShards(s,g){
  const p=s.player,a=p.shards;
  for(const second of [true,false]){
    if(!second&&a.first){
      half(g,p.x-26,p.y-(s.lowProfile?34:74),a.low,true,.68);
      continue;
    }
    const q=point(s,a,second),{x,y,low}=q,d=low?1:-1;
    const active=second===!!a.first,lit=active&&q.left<=(low?.62:.58);
    if(!s.reducedMotion&&active){
      for(const i of [-1,1])g.lineStyle(2,lit?gold:mint,.7)
        .lineBetween(x+19,y+i*6,x+33+4*i,y+i*6);
    }
    half(g,x,y,low,lit,active?1:.76);
    if(active)for(const [w,color] of [[6,ink],[3,lit?gold:mint]]){
      const top=y-30;
      g.lineStyle(w,color,1).beginPath().moveTo(x-9,top-4*d)
        .lineTo(x,top+4*d).lineTo(x+9,top-4*d).strokePath();
    }
  }
}
