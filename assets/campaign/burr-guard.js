import {scatter,drawShards} from './shard-chase.js?v=77e6b295404c';

// Let the hanging knot go by and take the armor off its rolling seed.
// Only the three marked seeds carry a shell. A runner can wear one at a time.
const marks=[294,1302,2400];
const contacts=['rock','branch','bramble','thorn snare','rolling seed','guardian charge','guardian dive','guardian thorn burr'];
const ink=0x112538,jade=0x46e8cb,light=0xdffff1,gold=0xffcf59;

export class BurrGuard {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  marked(a){
    const s=this.s;
    return s.campaign.burrGuard&&!s.player.guardShell&&!s.graveRush&&
      a?.paired&&!a.burr&&(!a.action||a.action==='evade')&&marks.includes(a.meters);
  }

  ready(a){
    const s=this.s,p=s.player;
    if(a.action!=='evade'||!p.grounded||p.attackCooldownMs>0)return false;
    // The seed decelerates while the blade winds up. Predict the separation
    // at the sweep, using the same drag and slowdown as collision.
    const travel=s.speed*this.trail.worldMs(135)/1000;
    const dx=this.trail.roller(a,travel).x-p.x-travel;
    return dx<=122&&dx>=65;
  }

  cue(a){
    if(!this.marked(a))return;
    const s=this.s,p=s.player;
    if(!a.action){
      const dx=a.x-p.x;
      if(dx<s.speed*1.22&&p.grounded&&!p.attackMs&&!(p.focusMs>0)){
        if(p.sliding)return {text:'Stay low · Cut the seed next'};
        // The player approaches at full speed until Slide starts Death's Delay.
        if(dx<=s.speed*.46)return {text:'Slide under for a shield',control:'slide'};
      }
    }else if(p.grounded){
      if(this.ready(a))return {text:'Cut now for a shield',control:'attack'};
      if(!p.attackCooldownMs&&this.trail.roller(a).lead>s.speed*this.trail.worldMs(480)/1000)
        return {text:'Cut the seed on gold'};
    }
  }

  crossing(a){
    // At maximum delay the slide can expire just before the knot reaches
    // the hood. Finish this crossing only while the player keeps holding.
    if(!this.marked(a)||a.action||!(this.s.player.slowMs>0))return false;
    const dx=a.x-this.s.player.x;
    return dx>=-44&&dx<=64;
  }

  cut(a,hits){
    const s=this.s,p=s.player;
    if(!this.marked(a)||a.action!=='evade'||!p.grounded)return;
    const q=this.trail.roller(a);
    // Both the raised crest and the seed below it take a real blade hit.
    if(q.x<=p.x||!hits({x:q.x-21,y:q.y-54,width:42,height:72}))return;
    a.burr='guard';
    p.guardShell={at:s.elapsed,x:q.x,height:s.terrain.anchorAt(q.x)-q.y};
    p.guardsCaught=(p.guardsCaught||0)+1;
    this.trail.bite.hit(q);
    this.trail.observe('Burr Guard caught',a.meters);
    s.trailCounter('burr-catch','Burr Guard · Blocks one hit');
  }

  block(kind){
    const s=this.s,p=s.player;
    if(!p.guardShell||!s.campaign.burrGuard||!contacts.includes(kind))return false;
    // Each hazard has already registered this contact. Do not let the normal
    // damage grace period absorb a second hit from the paired seed.
    p.invulMs=0;
    scatter(this.trail,kind);
    delete p.guardShell;
    p.guardBreak=s.elapsed;
    p.guardsBroken=(p.guardsBroken||0)+1;
    this.trail.observe('Burr Guard blocked '+kind,s.campaign.guardian?'Guardian':Math.floor(s.distance));
    s.trailCounter('burr-block','Burr Guard · Hit blocked');
    return true;
  }

  hide(){this.ink?.clear();}

  mark(a,g,q){
    if(!this.marked(a))return;
    const lit=this.ready(a);
    g.lineStyle(3,ink,1).lineBetween(q.x,q.y-15,q.x,q.y-30);
    crest(g,q.x,q.y-37,lit?17:14,lit?gold:jade);
    if(lit){
      g.lineStyle(3,gold,1).strokeCircle(q.x,q.y,21);
      g.lineStyle(3,light,1).lineBetween(q.x-12,q.y+11,q.x+12,q.y-11);
    }
  }

  draw(){
    const s=this.s,p=s.player,a=p.guardShell,t=(s.elapsed-p.guardBreak)/.36;
    if(!a&&!p.shards&&!(t>=0&&t<1))return;
    const g=this.ink??=s.add.graphics().setDepth(16.42);
    if(p.shards)drawShards(s,g);
    if(!a&&!(t>=0&&t<1))return;
    // Keep the vine and heartwood diamonds clear in the arena.
    const shoulder=a&&s.campaign.guardian,dir=s.playerFacing;
    const running=shoulder?.phase==='bound'&&shoulder.runUp>0;
    const x=p.x+dir*(running?29:shoulder?-37:39),y=p.y-(s.lowProfile?27:54)-(shoulder?30:0);
    if(a){
      const u=s.reducedMotion?1:Math.min(1,(s.elapsed-a.at)/.28);
      const cx=x+(a.x-x)*(1-u)**2;
      const cy=u===1?y:y+(s.terrain.anchorAt(a.x)-a.height-26-y)*(1-u)-44*u*(1-u);
      const angle=dir>0?0:Math.PI;
      g.lineStyle(4,ink,.7).beginPath().arc(cx,cy,23,angle-1,angle+1).strokePath();
      g.lineStyle(2,jade,.96).beginPath().arc(cx,cy,23,angle-1,angle+1).strokePath();
      crest(g,cx,cy,running?16:s.lowProfile||shoulder?11:14,jade);
      if(a.restored)for(const [w,color] of [[5,ink],[2.5,gold]])
        g.lineStyle(w,color,1).beginPath().moveTo(cx-11,cy-2).lineTo(cx-4,cy+2)
          .lineTo(cx+1,cy-3).lineTo(cx+11,cy+1).strokePath();
    }else{
      for(let i=0;i<9;i++){
        const theta=i*2.4,r=s.reducedMotion?29:14+(32+i%3*13)*t;
        const dx=Math.cos(theta),dy=Math.sin(theta),cx=x+dx*r,cy=y+dy*r;
        g.fillStyle(i%2?light:jade,1-t).fillTriangle(cx+dx*12,cy+dy*12,
          cx-4*dy,cy+4*dx,cx+4*dy,cy-4*dx);
      }
      if(!s.reducedFlashes)g.lineStyle(3,gold,1-t).strokeCircle(x,y,18+27*t);
    }
  }
}

// A veined leaf folded into a pointed shield. Repeat it on the rolling
// seed and beside the Reaper so the player can see what changed hands.
function crest(g,x,y,r,color){
  for(const [w,c] of [[r+2,ink],[r,color],[r*.79,0x155164]]){
    g.fillStyle(c,1).beginPath().moveTo(x,y-w).lineTo(x+w,y-w*.64)
      .lineTo(x+w*.78,y+w*.52).lineTo(x,y+w*1.16).lineTo(x-w*.78,y+w*.52)
      .lineTo(x-w,y-w*.64).closePath().fillPath();
  }
  g.fillStyle(color,1).fillTriangle(x,y-r*.74,x+r*.68,y-r*.42,x,y+r*.83);
  g.lineStyle(2,light,1).lineBetween(x,y+r*.77,x,y-r*.66).lineBetween(x,y+r*.22,x-r*.47,y-r*.27);
}
