// The moving plate and the stone above it share the same horizontal scale.
// Each Cut keeps their overlap. A flush join welds both edges back together.
const full=80, seam=14, height=16, slam=450;
const ink=0x1c1624, gold=0xffce52, white=0xfff5d4, mint=0x77ffdc, lava=0xff6636;
const clamp=x=>Math.max(0,Math.min(1,x));
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);
const width=t=>t.layers.at(-1)?.width??full;
const beats=[1060,920,820,740];
const beat=t=>beats[t.layers.length];
const compression=t=>1-clamp(((t.flight||0)-180)/(slam-180))**2;

// A complete miss launches the pieces already joined. A very thin catch
// still leaves a whole gold window to rescue the tower on the next pass.
export function joint(t){
  const w=width(t),i=t.layers.length;
  const dx=(i%2?-1:1)*(1-t.ms/beat(t))*(full+24);
  const gap=Math.abs(dx),flush=gap<=seam;
  return {dx,flush,kept:flush?full:gap<=w-18?w-gap:0};
}

export class BasaltStack {
  constructor(fight){this.s=fight.scene;}

  count(x,b){
    const s=this.s;
    if(!s.campaign.basaltStack)return 0;
    if(b)return b.causeway&&(!b.double||b.slab)?(s.campaign.hard?4:3):0;
    const plates=[...s.forestRoute.slabs.keys()];
    return x===plates[2]?2:x===plates[4]?3:x===plates[6]?4:0;
  }

  // A low swing at the lip commits to the crossing. Once aboard the giant's
  // ordinary slab, Cut and Shoot still start Forge Wheel and Chain Haul.
  approach(){
    const s=this.s,p=s.player,b=s.campaign.guardian;
    if(!p.grounded||s.graveRush||p.slab||p.stackEdge!=null)return;
    if(b){
      if((b.phase==='mark'||b.phase==='break')&&p.x<b.left&&b.left-p.x<=108&&
        b.brace!=='cut'&&this.count(b.left,b))return b.left;
    }else{
      const gap=s.terrain.nextOpenGap(p.x,p.x+s.speed*.65);
      if(gap&&this.count(gap.start))return gap.start;
    }
  }

  cut(){
    const s=this.s,p=s.player,r=p.slab;
    if(!r){
      if(!p.sliding||!p.holdSlide)return;
      const edge=this.approach();
      if(edge!=null)p.stackEdge=edge;
      return;
    }
    if(!r.stack){
      if(!r.boss&&!r.release&&p.holdSlide&&this.count(r.left))this.begin(r);
      return;
    }
    const t=r.stack;
    if(t.launch!=null)return;
    const {dx,flush,kept}=joint(t);
    if(!kept)return this.launch(r,t);
    const offset=flush?0:(t.layers.at(-1)?.offset||0)+dx/2;
    const layers=[...t.layers,{width:kept,offset}];
    const next={...t,layers,ms:0,shard:flush?0:dx,from:p.x};
    s.puff(p.x+offset,p.y+height*layers.length,flush?gold:mint,flush?10:5);
    play(flush?'slab-ring':'guardian-basalt-knock');
    if(layers.length===t.limit)return this.launch(r,next);
    p.slab={...r,stack:next};
  }

  begin(r){
    const s=this.s,p=s.player;
    p.slab={...r,stack:{start:p.x,limit:this.count(r.left,s.campaign.guardian),ms:0,layers:[]}};
    play('guardian-basalt-plant');
  }

  launch(r,t){
    const p=this.s.player;
    p.slab={...r,stack:{...t,launch:p.x,flight:0}};
    play(t.layers.length?'fault-snap':'slab-land');
  }

  move(r,dt){
    const s=this.s,p=s.player,t={...r.stack};
    // Every revision owns its clock. Rewind frames can share the immutable
    // layers even across a Cut, an interruption and the final landing.
    p.slab={...r,stack:t};
    if(t.launch==null){
      t.ms+=dt;
      const end=t.start+(r.right-t.start)*.56*(t.layers.length+1)/t.limit;
      const from=t.from??t.start;
      p.x=from+(end-from)*clamp(t.ms/beat(t));
      if(t.ms>=2*beat(t))this.launch(r,t);
      return;
    }
    t.flight+=dt;
    p.x=t.launch+(r.right-t.launch)*clamp(t.flight/slam)**2;
    if(t.flight<slam)return;
    delete p.slab;
    p.x=r.right;
    const b=s.campaign.guardian,n=r.boss?Math.min(b.hp,t.layers.length):t.layers.length;
    if(!n)return s.trailCounter('slab-land','Cut as the stones overlap');
    if(r.boss){
      b.hp-=n;p.stackDamage=(p.stackDamage||0)+n;
      if(!b.hp){
        b.phase='fall';b.ms=0;b.hitPart='fist';b.scrollRate=.31;
        play('guardian-basalt-fall');
      }
    }else{
      s.coinCount+=n;s.goldCollected+=n;p.stackGold=(p.stackGold||0)+n;
    }
    p.slabImpact={x:p.x,boss:r.boss,at:s.elapsed,stack:n};
    s.puff(p.x+8,p.y-5,gold,6+4*n);
    s.trailCounter('slab-smash','Basalt Stack · '+(r.boss?n+' damage':'+'+n+' Gold'));
  }

  lift(t){
    const n=t.layers.length;
    const rise=clamp((t.launch==null?t.ms:t.ms+t.flight)/150);
    return (this.clearance(t)+height*(n?n-1+rise:0))*compression(t);
  }

  // Float above the lava so the lower plate clears the bottom of a short
  // landscape screen, even with the lower camera in the Colossus fight.
  clearance(t){
    return 27*(t.layers.length?1:clamp((t.ms+(t.flight||0))/260));
  }

  cue(t){
    if(t.launch!=null)return t.layers.length?'RAM ×'+t.layers.length:'COASTING';
    const j=joint(t);
    if(j.flush)return width(t)<full?'CUT · RESTORE WIDTH':'CUT · GOLD';
    if(j.kept)return 'CUT · TRIM';
    return 'CUT ON OVERLAP';
  }

  prompt(r){
    const s=this.s,p=s.player,t=r?.stack;
    if(t){
      const ready=t.launch==null&&joint(t).kept&&p.attackCooldownMs<=0;
      s.ui.showTrailFeedback(r.boss?'':this.cue(t),t.launch==null?
        t.layers.length+' / '+t.limit+' · Center for full width':'',ready?'attack':'');
    }else if(p.stackEdge!=null)s.ui.showTrailFeedback('STACK READY','Cut on overlap');
    else if(r&&!r.boss&&!r.release&&this.count(r.left))
      s.ui.showTrailFeedback(s.campaign.encounter.ride.cue(),'Or Cut to stack','attack');
    else if(p.sliding&&p.holdSlide&&this.approach()!=null)
      s.ui.showTrailFeedback(p.trailWarning,'Cut now to stack','attack');
    else return false;
    return true;
  }

  marker(g,x,y,n){
    for(let i=0;i<n;i++){
      const w=16-i*2;
      g.fillStyle(ink).fillRoundedRect(x-w-2,y-9-i*8,2*w+4,10,2);
      g.fillStyle(i===n-1?gold:mint).fillRect(x-w,y-7-i*8,2*w,5);
      g.fillStyle(white).fillRect(x-2,y-7-i*8,4,5);
    }
  }

  draw(g,t){
    const s=this.s,p=s.player,x=p.x,y=p.y;
    // New plates slide beneath the tower. Its bottom edge sets the width
    // of the next moving stone. The two white notches share the scoring axis.
    const block=(cx,cy,w,rim)=>{
      const l=cx-w/2;
      g.fillStyle(ink).fillRoundedRect(l-2,cy-1,w+4,height+2,3);
      g.fillStyle(0x413446).fillRect(l,cy+1,w,height-3);
      for(const side of [-1,1]){
        const end=cx+side*w/2,facet=cx+side*w*.29;
        g.fillStyle(side>0?0x766373:0x625165).fillTriangle(end,cy+2,facet,cy+13,cx,cy+2);
        g.fillStyle(0x2e2335).fillTriangle(end,cy+4,facet,cy+13,end,cy+13);
        g.lineStyle(2,lava).lineBetween(facet,cy+3,facet-side*3,cy+8).lineBetween(facet-side*3,cy+8,facet,cy+12);
        g.lineStyle(1,white).lineBetween(end,cy+3,facet,cy+3);
      }
      g.lineStyle(3,rim).lineBetween(l,cy+1,l+w,cy+1);
      g.fillStyle(ink).fillTriangle(cx-7,cy+3,cx+7,cy+3,cx,cy+15);
      g.fillStyle(white).fillTriangle(cx-4,cy+4,cx+4,cy+4,cx,cy+11);
    };
    const scale=compression(t);
    const bottom=y+this.lift(t)-this.clearance(t)*scale;
    block(x,y,full,mint);
    for(let i=0;i<t.layers.length;i++){
      const layer=t.layers[i];
      block(x+layer.offset,bottom-(t.layers.length-1-i)*height*scale,layer.width,layer.width===full?gold:mint);
    }
    const cx=x+(t.layers.at(-1)?.offset||0),w=width(t);
    if(t.shard&&!s.reducedMotion){
      const u=(t.ms+(t.flight||0))/480;
      if(u<1)block(cx+Math.sign(t.shard)*(w/2+Math.abs(t.shard)/2+u*36),bottom+u*u*90,Math.abs(t.shard),lava);
    }
    if(t.launch!=null)return;
    const {dx,flush,kept}=joint(t),color=flush?gold:kept?mint:lava;
    const line=bottom+height+6;
    for(const side of [-1,1]){
      const edge=cx+side*w/2;
      g.lineStyle(4,ink).lineBetween(edge,line-7,edge,line+height+4);
      g.lineStyle(2,color).lineBetween(edge,line-7,edge,line+height+4);
    }
    block(cx+dx,line,w,color);
    const mid=cx+(flush?0:dx/2),span=(flush?w:kept)/2;
    if(kept)g.lineStyle(4,color).lineBetween(mid-span,line-4,mid+span,line-4);
    if(flush)g.lineStyle(2,gold).strokeRoundedRect(cx-w/2-4,line-5,w+8,height+9,4);
  }
}
