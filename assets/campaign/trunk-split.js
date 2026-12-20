// A standing swing can reach the bark one frame too late. Only catch an
// actual body collision after the ordinary blade sweep has had first refusal.
const ink=0x231524,gold=0xffbf3b,white=0xfff5cf,mint=0x72ffdb;
const meters=(s,x)=>Math.round((x-s.startX)/window.GRIM_CONFIG.pxPerMeter);

export class TrunkSplit {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  catchTree(ob){
    const s=this.s,p=s.player;
    if(!s.campaign.trunkSplit||s.campaign.guardian||s.graveRush||s.godMode||
       ob.type!=='bramble'||ob.destroyed||ob.dealtDamage||ob.x<p.x||p.split||
       !p.grounded||p.onSoulPlatform!==false||s.lowProfile||p.holdSlide||p.slideConsumed||
       p.hp<=0||p.invulMs>0||!(p.attackMs>0)||window.GRIM_CONFIG.attackDurationMs-p.attackMs>120)return false;
    const total=ob.x===s.cutLessons[0]?650:480;
    p.split={x:ob.x,total,left:total};
    s.removeCutSign(ob);
    this.trail.observe('Blade caught',meters(s,ob.x));
    window.GRIM_ACTION_AUDIO?.play('trunk-catch');
    return true;
  }

  tree(x){
    return this.s.obstacles.find(o=>o.x===x&&o.type==='bramble'&&!o.destroyed&&!o.dealtDamage);
  }

  // Only the grip timer moves. Keep the runner, stag, blade, cooldowns and
  // pickups on the same frame. Replace the shared value instead of mutating earlier Rewind frames.
  step(ms){
    const s=this.s,p=s.player,a=p.split,ob=this.tree(a.x);
    if(!ob||s.graveRush||s.campaign.guardian){delete p.split;return ms;}
    if(a.left-ms>1e-7){
      p.split={...a,left:a.left-ms};
      return 0;
    }
    delete p.split;
    this.trail.observe('Grip lost',meters(s,a.x));
    s.hitObstacle(ob);
    s.refreshTrailFeedback();
    return Math.max(0,ms-a.left);
  }

  pull(){
    const s=this.s,p=s.player,a=p.split,ob=this.tree(a.x);
    delete p.split;
    if(!ob)return;
    // Slide has taken over the pose. Finish this swing at the low contact
    // frame, without starting another attack or granting another hit.
    p.attackMs=p.previousAttackMs=window.GRIM_CONFIG.attackDurationMs*.5;
    p.splitHit={x:a.x,at:s.elapsed};
    p.trunkSplits=(p.trunkSplits||0)+1;
    s.cutObstacle(ob,ob);
    this.trail.observe('Trunk Split',meters(s,a.x));
    s.trailCounter('trunk-rip','Trunk Split');
  }

  hide(){this.ink?.clear();}

  draw(){
    const s=this.s,p=s.player,a=p.split||p.splitHit;
    const g=this.ink??=s.add.graphics().setDepth(16.55);
    const x=a.x+22,y=s.terrain.anchorAt(a.x),top=y-119;
    if(p.split){
      const r=a.left/a.total,c=r>.32?gold:0xff7456;
      // Cut a jagged seam up the bark. The remaining rim and the two
      // downward chevrons share a silhouette with the Slide control.
      for(const [w,col] of [[7,ink],[3,c]]){
        g.lineStyle(w,col,1).beginPath().moveTo(x-15,y-18).lineTo(x+1,y-47)
          .lineTo(x-7,y-55).lineTo(x+5,y-85).lineTo(x,top+17).strokePath();
      }
      g.fillStyle(ink,.94).fillCircle(x,top,23);
      g.lineStyle(4,ink,1).strokeCircle(x,top,24);
      g.lineStyle(3,c,1).beginPath().arc(x,top,23,-Math.PI/2,Math.PI*(2*r-.5)).strokePath();
      const dy=s.reducedMotion?0:3*Math.sin(4*Math.PI*(1-r));
      for(const d of [-5,4]){
        const h=top+dy+d;
        g.lineStyle(4,d<0?white:c,1).beginPath().moveTo(x-10,h-4).lineTo(x,h+3).lineTo(x+10,h-4).strokePath();
      }
      return;
    }
    const t=Math.min(1,(s.elapsed-a.at)/.32),alpha=1-t*t;
    // The two torn edges peel apart from the top. Drive chips along the
    // same downward line even if the original tree sprite is already gone.
    for(const d of [-1,1]){
      const off=d*(s.reducedMotion?12:5+42*t);
      for(const [w,c] of [[6,ink],[3,mint],[1.4,white]]){
        g.lineStyle(w,c,alpha).beginPath().moveTo(x+off,top-11).lineTo(x-6+off*.78,y-66)
          .lineTo(x+2+off*.65,y-57).lineTo(x+off*.38,y-6).strokePath();
      }
      if(!s.reducedMotion)for(let i=0;i<5;i++){
        const u=x+off+d*(7+i*6)*t,v=top+i*21+42*t*t;
        g.fillStyle(i%2?white:gold,alpha).fillTriangle(u,v,u+d*7,v-12,u+d*4,v+5);
      }
    }
  }
}
