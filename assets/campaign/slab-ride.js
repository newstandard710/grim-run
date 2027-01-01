import {FurnaceDash} from './furnace-dash.js?v=9bdb584d3389';
import {Airburst} from './airburst.js?v=e3ca4c654f07';
import {MagmaVolley} from './magma-volley.js?v=a3154541af60';
import {BasaltStack} from './basalt-stack.js?v=db0fc790c989';
import {ChainHaul} from './chain-haul.js?v=79daf0086c8c';
import {ForgeWheel,forgePattern} from './forge-wheel.js?v=e6933ff0fa47';

// A slab belongs to one split. Geometry stays in world X, so changing the
// viewport, saving or rewinding never moves the release window.
const gold=0xffce55,pale=0xfff2c8,ink=0x201a28,jade=0x85ffde;
const play=name=>window.GRIM_ACTION_AUDIO?.play('slab-'+name);
const progress=(r,x)=>(x-r.left)/(r.right-r.left);
const band=r=>r.late?[.53,.91]:[.29,.72];
const inside=(r,t)=>{const [a,z]=band(r);return t>=a&&t<=z;};

// Two rides per stretch. Leave both overhead Souls to the jumping route.
// Every second slab carries its gold seam closer to the far bank.
export function markSlabs(route,origin,unit){
  const marks=new Map(),counts=new Map();
  route.gaps.forEach(({x},i)=>{
    if(i===2||i===route.gaps.length-2)return;
    const stretch=Math.floor((x-origin)/(unit*route.vendorInterval));
    const n=counts.get(stretch)||0;
    if(n>=2)return;
    marks.set(x,n===1);
    counts.set(stretch,n+1);
  });
  return marks;
}

export class SlabRide {
  constructor(fight){this.fight=fight;this.s=fight.scene;this.forge=new ForgeWheel(fight);this.haul=new ChainHaul(fight);this.stack=new BasaltStack(fight);this.volley=new MagmaVolley(fight);this.burst=new Airburst(fight);this.dash=new FurnaceDash(fight);}

  // Read the same live gap the feet cross. A Brittle Bones bridge is solid.
  edge(x){
    const s=this.s,b=s.campaign.guardian;
    if(b)return b.causeway&&b.phase==='break'?{left:b.left,right:b.right,late:!!b.slab||b.hinge,boss:true}:null;
    const gap=s.terrain.sectionAt(x),marks=s.forestRoute.slabs;
    if(gap?.kind!=='gap'||!marks?.has(gap.start))return null;
    return {left:gap.start,right:gap.end,late:marks.get(gap.start),boss:false};
  }

  // Resolve the fraction of the entry frame spent beyond the lip. A miss
  // coasts safely across. A clean release drives the rock into the far bank.
  move(from,dt){
    const s=this.s,p=s.player;
    if(!p.grounded||s.graveRush){delete p.slab;delete p.stackEdge;delete p.volleyEdge;return;}
    let r=p.slab;
    if(!r){
      const left=p.volleyEdge??p.stackEdge;
      if(left!=null&&p.x>=left){
        const action=p.volleyEdge!=null?this.volley:this.stack;
        delete p.volleyEdge;delete p.stackEdge;
        r=this.edge(p.x);
        if(r&&r.left===left&&from<=left&&p.x<r.right){
          p.x=left;
          delete p.crossingGapEnd;
          action.begin(r);
          return;
        }
      }
      if(!p.sliding||!p.holdSlide||p.x<=from)return;
      r=this.edge(p.x);
      if(!r||from>r.left||p.x<r.left||p.x>=r.right)return;
      dt*=(p.x-r.left)/(p.x-from);
      const targets=forgePattern(s,r.left,r.boss);
      if(targets)r.targets=targets;
      from=r.left;p.slab=r;
      delete p.crossingGapEnd;
      play('board');
    }
    if(r.dash)return this.dash.move(r,dt);
    if(r.burst)return this.burst.move(r,dt);
    if(r.volley)return this.volley.move(r,dt);
    if(r.stack)return this.stack.move(r,dt);
    if(r.haul)return this.haul.move(r,dt);
    if(r.wheel)return this.forge.move(r,dt);
    const t=progress(r,from),next=t+dt/(r.release==='hit'?155:740);
    p.x=r.left+Math.min(1,next)*(r.right-r.left);
    if(!r.release&&t<band(r)[0]&&next>=band(r)[0])play('ring');
    if(next<1)return;
    delete p.slab;
    if(r.release!=='hit'){
      s.trailCounter('slab-land',r.release==='early'?'Early · wait for gold':'Late · release on gold');
      return;
    }
    const b=s.campaign.guardian;
    if(r.boss){
      b.hp--;p.slabDamage=(p.slabDamage||0)+1;
      if(!b.hp){
        b.phase='fall';b.ms=0;b.hitPart='fist';b.scrollRate=.31;
        window.GRIM_ACTION_AUDIO?.play('guardian-basalt-fall');
      }
    }else{
      p.slabGold=(p.slabGold||0)+1;s.coinCount++;s.goldCollected++;
    }
    p.slabImpact={x:r.right,at:s.elapsed,boss:r.boss};
    s.puff(p.x+9,p.y-3,gold,14);
    s.trailCounter('slab-smash',r.boss?'Fist cracked · 1 damage':'Slab Ride · +1 Gold');
  }

  release(){
    const p=this.s.player,r=p.slab;
    if(!r||r.release||r.haul||r.stack||r.volley||r.burst||r.dash)return;
    if(r.wheel)return this.forge.release(r);
    const t=progress(r,p.x);
    // Replace the value so an earlier Rewind frame keeps its held input.
    p.slab={...r,release:inside(r,t)?'hit':t<band(r)[0]?'early':'late'};
  }

  floor(){
    const s=this.s,p=s.player,r=p.slab;
    const y=r.boss?this.fight.floor():s.terrain.anchorAt(r.left);
    if(r.dash)return y;
    if(r.burst)return this.burst.floor(r,y);
    if(r.stack)return y-this.stack.lift(r.stack);
    return y+Math.sin(Math.PI*progress(r,p.x))*9;
  }

  cue(){
    const p=this.s.player,r=p.slab;
    if(!r)return '';
    if(r.dash)return this.dash.cue(r.dash);
    if(r.burst)return this.burst.cue(r.burst);
    if(r.volley)return this.volley.cue(r.volley);
    if(r.stack)return this.stack.cue(r.stack);
    if(r.haul)return this.haul.cue(r.haul);
    if(r.wheel)return this.forge.cue(r.wheel);
    const t=progress(r,p.x);
    if(r.release)return r.release==='hit'?'RAM!':'COASTING';
    if(inside(r,t))return 'RELEASE SLIDE';
    if(t>band(r)[1])return 'COASTING';
    return r.late?'HOLD · LATE SEAM':'HOLD FOR GOLD';
  }

  approach(){
    const s=this.s,p=s.player;
    if(!p.grounded||p.holdSlide||p.slab||!p.trailWarning||s.campaign.guardian)return '';
    const gap=s.terrain.nextOpenGap(p.x,p.x+s.speed*1.1);
    if(!gap||!s.forestRoute.slabs.has(gap.start))return '';
    if(this.stack.count(gap.start))return 'Hold Slide · Cut to stack';
    if(forgePattern(s,gap.start,false))return s.campaign.chainHaul&&s.gunCooldownMs<=0?
      'Hold Slide · Shoot on slab':'Hold Slide · Cut on slab';
    return gap.start-p.x>s.speed*.36?'Slide at the stripes':'Or hold Slide to ride';
  }

  // A striped launch plate, a floating basalt wedge and a gauge above
  // the hood. The tick and the release test share the same position.
  draw(g,b){
    const s=this.s,p=s.player,r=p.slab;
    const floor=b?this.fight.floor():s.terrain.anchorAt(p.x);
    if(!r){
      const gap=b?null:s.terrain.nextOpenGap(p.x,p.x+s.width);
      const edge=b?(b.phase==='mark'||b.phase==='break'?b.left:null):
        gap&&s.forestRoute.slabs?.has(gap.start)?gap.start:null;
      if(edge!=null&&p.x<=edge){
        const y=b?floor:gap.y0;
        if(s.campaign.magmaVolley&&(p.volleyEdge===edge||this.volley.offer()===edge))
          this.volley.marker(g,edge+10,y-(b?76:40));
        const n=this.stack.count(edge,b);
        if(n&&b?.brace!=='cut')this.stack.marker(g,edge+15,y-9,n);
        g.lineStyle(9,ink).lineBetween(edge-54,y,edge,y);
        g.lineStyle(2,jade).lineBetween(edge-54,y-4,edge,y-4);
        for(let i=0;i<4;i++){
          const x=edge-48+i*12;
          g.lineStyle(3,jade).lineBetween(x,y-3,x+5,y).lineBetween(x+5,y,x,y+3);
        }
      }
    }else if(r.stack){
      this.stack.draw(g,r.stack);
    }else{
      const t=progress(r,p.x),x=p.x,y=p.y;
      const [a,z]=band(r),lit=r.dash?r.dash.hits>0:r.release?r.release==='hit':inside(r,t);
      const rim=lit?gold:jade;
      g.fillStyle(ink).fillTriangle(x-35,y-2,x+38,y-2,x+8,y+27);
      g.fillStyle(0x68606a).fillTriangle(x-30,y,x+34,y,x-7,y+14);
      g.fillStyle(0x433345).fillTriangle(x-7,y+14,x+34,y,x+8,y+23);
      g.lineStyle(3,rim).lineBetween(x-31,y,x+33,y).lineBetween(x+33,y,x+39,y-6);
      g.lineStyle(2,0xff8745).lineBetween(x+3,y+2,x-1,y+9).lineBetween(x-1,y+9,x+7,y+15);
      if(!r.dash&&!s.reducedMotion)for(let i=0;i<6;i++){
        const u=(t*3+i/6)%1;
        g.lineStyle(2,i%2?gold:0xff753c,1-u).lineBetween(x-13-u*42,y+7-u*12+i*2,x-21-u*42,y+6-u*12+i*2);
      }
      if(r.dash)this.dash.draw(g,r.dash);
      else if(r.burst)this.burst.draw(g,r.burst);
      else if(r.volley)this.volley.draw(g,r.volley);
      else if(r.haul)this.haul.draw(g,r.haul);
      else if(r.wheel)this.forge.draw(g,r.wheel);
      else if(!r.release){
        const left=x-49,top=floor-94,pos=left+98*t;
        g.fillStyle(ink,.97).fillRoundedRect(left-5,top-5,108,18,5);
        g.fillStyle(0x796272).fillRect(left,top+2,98,4);
        g.fillStyle(gold).fillRect(left+98*a,top,98*(z-a),8);
        g.lineStyle(6,ink).lineBetween(pos,top-4,pos,top+12);
        g.lineStyle(3,pale).lineBetween(pos,top-4,pos,top+12);
        g.fillStyle(lit?gold:pale).fillTriangle(pos-6,top-11,pos+6,top-11,pos,top-4);
      }
    }
    const hit=p.slabImpact;
    if(!hit||hit.boss!==!!b)return;
    const t=(s.elapsed-hit.at)/.38;
    if(t<0||t>=1)return;
    const x=hit.x+8,y=(b?floor:s.terrain.anchorAt(hit.x))-4;
    for(let i=0;i<(hit.dash||hit.burst||hit.volley||hit.stack||hit.haul||hit.forge||0);i++){
      const radius=16+i*12+(s.reducedMotion?0:30*t);
      g.lineStyle(3,i%2?gold:pale,1-t).beginPath().arc(x,y,radius,Math.PI,2*Math.PI).strokePath();
    }
    for(let i=0;i<7;i++){
      const angle=.2+i*.44,u=Math.cos(angle),v=Math.sin(angle);
      const d=s.reducedMotion?18:10+t*(32+9*(i%3));
      g.lineStyle(3,i%2?gold:pale,1-t).lineBetween(x+u*d,y-v*d,x+u*(d+11),y-v*(d+11));
    }
  }
}
