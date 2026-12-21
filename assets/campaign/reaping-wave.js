// One low sweep under a bough. Hold Cut to lift the travelling blade, let
// go to bring it back down. The first bud is always on the ground.
const branches=[143,916,1576];
const pitch=140,reach=108;
const mint=0x71ffe3,light=0xfff6cf,gold=0xffbd58,ink=0x102331;
const clamp=t=>Math.max(0,Math.min(1,t));
const mix=(a,b,t)=>a+(b-a)*clamp(t);
const play=name=>window.GRIM_ACTION_AUDIO?.play('reap-'+name);

// One unit of travel between buds. Integrate the lift over the actual
// interval before a crossing, so a long frame cannot change a hit to a miss.
// Replace the record each step. Paused and Rewind frames share no mutations.
export function steer(a,position,held){
  const to=Math.min(position,a.hits);
  const travel=Math.max(0,to-Math.max(0,a.position));
  const lift=clamp(a.lift+(held?1:-1)*travel*2.7);
  const next={...a,position,lift};
  if(position<a.hits)return next;
  const high=a.hits===1;
  if(high?lift>=.72:lift<=.28)next.hits++;
  if(next.hits===a.hits||next.hits===a.count)next.done=true;
  return next;
}

function bud(g,q,high,ready){
  const {x,y}=q,col=ready?gold:mint;
  g.fillStyle(ink,.86).fillCircle(x,y,16);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3,u=Math.cos(a),v=Math.sin(a);
    g.fillStyle(i%2?col:light,1).fillTriangle(x+u*13,y+v*13,x-v*6,y+u*6,x+v*6,y-u*6);
  }
  g.fillStyle(ink,1).fillCircle(x,y,5);
  g.fillStyle(col,1).fillCircle(x,y,3);
  const d=high?-1:1;
  for(const [w,c] of [[5,ink],[2.4,col]]){
    g.lineStyle(w,c,1).strokeCircle(x,y,17).beginPath()
      .moveTo(x-7,y+d*20).lineTo(x,y+d*25).lineTo(x+7,y+d*20).strokePath();
  }
}

// A tapered crescent with a dark edge, readable against sky or ground.
function blade(s,g,q,dir,lift){
  const {x,y}=q;
  if(!s.reducedMotion)for(let i=1;i<=4;i++){
    const dy=(i%2?1:-1)*(i*3+5);
    g.lineStyle(3,mint,.7-i*.1).lineBetween(x-dir*9,y+dy,x-dir*(29+i*9),y+dy+lift*8);
  }
  for(const [w,c] of [[11,ink],[7,mint],[3,light]]){
    g.lineStyle(w,c,1).beginPath().moveTo(x-dir*22,y-29);
    for(let i=1;i<=12;i++){
      const t=i/12;
      g.lineTo(x-dir*22*(1-2*t)**2,y+58*t-29);
    }
    g.strokePath();
  }
  g.fillStyle(light,1).fillTriangle(x-dir*24,y-34,x-dir*16,y-27,x-dir*19,y-26);
  g.fillStyle(light,1).fillTriangle(x-dir*24,y+34,x-dir*16,y+27,x-dir*19,y+26);
}

export class ReapingWave {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  branch(){
    const s=this.s,p=s.player;
    if(!s.campaign.reapingWave||s.campaign.guardian||s.graveRush||p.thread||p.vine)return;
    for(const [i,m] of branches.entries()){
      const x=s.startX+m*window.GRIM_CONFIG.pxPerMeter,lead=x-p.x;
      if(lead< -30||lead>370)continue;
      const branch=s.obstacles.find(o=>o.x===x&&o.type==='branch'&&!o.destroyed&&!o.dealtDamage);
      if(branch)return {m,x,lead,count:i+1,exit:x+branch.width+28};
    }
  }

  // The incoming thorn must still be in front of the sliding Reaper.
  // Lock the two endpoints in arena units, including at point-blank range.
  incoming(f,b){
    const s=this.s,p=s.player;
    if(!s.campaign.reapingWave||s.graveRush||!p.grounded||b.overhaul!==2||
       !(b.phase==='hoof'||b.phase==='burr'&&!b.hit))return;
    const q=f.rollingThorn(b);
    if((p.x-q.x)*b.dir>=-q.radius)return q;
  }

  begin(f,b){
    const s=this.s,p=s.player;
    if(!p.grounded||!p.sliding||s.graveRush||p.reap)return;
    const start={hits:0,lift:0,swing:s.swingSequence};
    if(b){
      const q=this.incoming(f,b);
      if(!q)return;
      const unit=x=>(x-f.world(b,0))/f.span();
      p.reap={...start,count:3,position:-.44,boss:true,from:unit(p.x),thorn:unit(q.x)};
      b.phase='reap';b.ms=0;b.facing=-b.dir;b.lastSwing=s.swingSequence;
      delete b.loft;
    }else{
      const row=this.branch();
      if(!row||row.lead>154)return;
      p.reap={...start,...row,position:(-row.lead-62)/pitch};
    }
    play('cast');
  }

  // The trail arc follows ground travel. The glade arc runs on the Guardian's
  // clock. Both use the same height for steering, drawing and contact.
  point(a,u,lift,f,b){
    const s=this.s;
    if(!b){
      const x=a.x+62+reach+u*pitch;
      return {x,y:s.terrain.anchorAt(x)-mix(34,136,lift)};
    }
    const horn=f.world(b,b.anchor)+b.dir*12*f.scale();
    const chest=f.world(b,b.anchor)+b.dir*29*f.scale();
    const thorn=f.world(b,a.thorn);
    const x=u<0?mix(f.world(b,a.from),thorn,1+u/.44):
      u<1?mix(thorn,horn,u):mix(horn,chest,u-1);
    return {x,y:s.terrain.anchorAt(x)-mix(mix(23,89*f.scale(),u),183*f.scale(),lift)};
  }

  step(f,b){
    const s=this.s,p=s.player,a=p.reap;
    if(!a)return;
    if(s.graveRush||!!a.boss!==!!b||a.done&&!b&&s.elapsed-a.end>.52){
      delete p.reap;return;
    }
    if(a.done)return;
    const position=b?(b.ms-220)/500:(p.x-a.x-62)/pitch;
    const next=p.reap=steer(a,position,s.ui.cutting);
    if(next.done)next.end=s.elapsed;
    if(next.hits===a.hits){
      if(next.done){play('fade');this.trail.observe('Wave missed',a.m);}
      return;
    }
    const q=this.point(a,a.hits,a.hits%2,f,b);
    s.puff(q.x,q.y,gold,9);
    play(next.hits);
    this.trail.observe('Reaping Wave ×'+next.hits,a.m);
    if(!b){
      // A cut bud drops an ordinary pickup in the running lane.
      s.coins.push({x:q.x,baseY:s.terrain.anchorAt(q.x),offset:-33,kind:'reap',taken:false});
      p.buds=(p.buds||0)+1;
    }else{
      p.waveDamage=(p.waveDamage||0)+1;
      b.hp--;b.flash=190;
      if(!b.hp){
        b.phase='fall';b.ms=0;delete p.reap;
        window.GRIM_ACTION_AUDIO?.play('guardian-hart-release',2*b.anchor-1);
      }
    }
  }

  cue(f,b){
    const s=this.s,p=s.player,a=p.reap;
    if(a){
      if(a.done){
        const result=b?'−'+a.hits:a.count===1?'Bud cut':a.hits+'/'+a.count+' buds';
        return {text:'Reaping Wave · '+result};
      }
      if(a.hits===2)return {text:'Release Cut to drop'};
      if(a.count>1)return {text:'Hold Cut to lift',control:'attack'};
      return {text:'Reaping Wave'};
    }
    if(b){
      if(!this.incoming(f,b)||p.attackCooldownMs>0)return;
      if(p.sliding)return {text:'Hold Cut · Reaping Wave',control:'attack'};
      if(b.phase==='hoof')return {text:'Slide + Cut for a wave'};
      return;
    }
    const row=this.branch();
    if(!row||!p.grounded)return;
    if(p.sliding&&row.lead<=154&&p.attackCooldownMs<=0){
      const action=row.count===1?'Tap Cut':'Hold Cut';
      // A dive carries the slide, leaving either thumb free for Cut.
      return {text:p.dive?action+' for a wave':'Keep sliding · '+action,control:'attack'};
    }
    if(row.count>1&&row.lead>36&&!p.sliding)
      return row.lead<=110?{text:'Hold Slide',control:'slide'}:{text:'Slide, then hold Cut'};
  }

  draw(g,f,b){
    const s=this.s,p=s.player,a=p.reap;
    if(!a){
      const row=!b&&this.branch();
      if(!row)return;
      const q=this.point(row,0,0);
      if(q.x<s.cameraX+s.width+24)bud(g,q,false,p.sliding&&row.lead<=154);
      return;
    }
    for(let i=a.hits;!a.done&&i<a.count;i++){
      const q=this.point(a,i,i%2,f,b);
      if(q.x<s.cameraX+s.width+24)bud(g,q,i===1,i===a.hits);
    }
    if(a.hits){
      const t=a.done?clamp((s.elapsed-a.end)/.25):clamp((a.position-a.hits+1)*2);
      const {x,y}=this.point(a,a.hits-1,(a.hits-1)%2,f,b);
      if(!s.reducedFlashes&&t<1)g.lineStyle(3,gold,1-t).strokeCircle(x,y,18+21*t);
    }
    if(!a.done)blade(s,g,this.point(a,a.position,a.lift,f,b),b?-b.dir:1,a.lift);
  }
}
