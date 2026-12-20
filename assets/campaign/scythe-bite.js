// Contact is already resolved by the blade sweep. Hold that pose for a
// fraction of a second, then give the unused part of the frame to physics.
// Neither the Guardian nor the race clock advances ahead of the player.
const hold=[2,3,4,5,6].map(frames=>frames*1000/60);
const ink=0x251723,amber=0xffae41,cream=0xfff6cc,red=0xf15943;

export class ScytheBite {
  constructor(scene){this.s=scene;}

  hit({x,y},damage=0){
    const s=this.s,p=s.player,c=s.campaign,b=c.guardian;
    if(!c.scytheBite||s.graveRush||p.bite?.swing===s.swingSequence)return;
    const finish=b?.hp===0;
    // Save the actual point of impact. The target can be gone by the next
    // drawing, and a resized arena uses a different origin and span.
    const where=b?{u:(x-c.encounter.world(b,0))/c.encounter.span()}:{x};
    p.bite={...where,height:s.terrain.anchorAt(x)-y,dir:b?.facing??s.playerFacing??1,
      low:s.lowProfile,at:s.elapsed,swing:s.swingSequence,damage,finish,
      remaining:hold[finish?4:damage]};
    // The finishing pose is the first part of the fall. Keep its duration
    // on the Guardian after the mark fades, including across a reload.
    if(finish)b.finishingHoldMs=p.bite.remaining;
    window.GRIM_ACTION_AUDIO?.play(finish?'bite-finish':damage?'bite-heart':'bite-wood');
  }

  step(ms){
    const p=this.s.player,a=p.bite;
    if(!a)return ms;
    if(a.remaining>0){
      // Rewind frames share this value. Never consume a previous frame's hold.
      const left=ms-a.remaining;
      p.bite={...a,remaining:left< -1e-7?-left:0};
      return left>1e-7?left:0;
    }
    if(this.s.elapsed-a.at>=.32)delete p.bite;
    return ms;
  }

  hide(){this.ink?.clear();}

  draw(){
    const s=this.s,a=s.player.bite,b=s.campaign.guardian;
    if(!a||!!b!==(a.u!=null))return;
    const t=(s.elapsed-a.at)/(a.finish ? .32 : a.damage ? .25 : .19);
    if(t<0||t>=1)return;
    const x=b?s.campaign.encounter.world(b,a.u):a.x,y=s.terrain.anchorAt(x)-a.height;
    const g=this.ink??=s.add.graphics().setDepth(16.4);
    const d=a.dir,strength=a.finish?4:a.damage;
    const scale=1+strength*.14,alpha=1-t*t;
    const color=a.damage?red:amber,light=s.reducedFlashes?0xffd082:cream;
    // A low cut shears across the root. An upright cut tears upwards.
    const angle=a.low?-.16:-.88;
    const u=Math.cos(angle),v=Math.sin(angle);
    const travel=s.reducedMotion?0:1-(1-t)**3;
    const length=(33+18*travel)*scale;
    // One tapered notch per point taken, even on a truncated finishing hit.
    const count=Math.max(1,a.damage);
    for(let i=0;i<count;i++){
      const offset=(i-(count-1)/2)*11;
      const cx=x-d*v*offset,cy=y+u*offset;
      const size=length*(offset ? .76 : 1);
      for(const [width,c] of [[5,ink],[3.6,color],[1.8,light]]){
        const w=width*(1-t*.85);
        for(const side of [-1,1]){
          const r=side>0?size:-size*.72;
          g.fillStyle(c,alpha).fillTriangle(cx+d*u*r,cy+v*r,
            cx-d*v*w,cy+u*w,cx+d*v*w,cy-u*w);
        }
      }
    }
    if(s.reducedMotion)return;
    // Throw chips through the cut, then let them fall. Use fixed angles so
    // drawing an extra frame or reversing time never consumes gameplay RNG.
    for(let i=0;i<6+strength;i++){
      const theta=angle+Math.sin(i*2.4)*1.21;
      const dx=d*Math.cos(theta),dy=Math.sin(theta);
      const r=scale*(14+(i*19%22)+(34+i*7%31)*travel);
      const cx=x+dx*r,cy=y+dy*r+36*t*t;
      const w=(i%2?2.4:3.4)*(1-t),h=w*4.8;
      g.fillStyle(i%2?light:color,alpha).fillTriangle(cx+dx*h,cy+dy*h,
        cx-dy*w,cy+dx*w,cx+dy*w,cy-dx*w);
    }
  }
}
