// A clean dodge leaves one blade at the dodge height. The other socket
// belongs to the player. Keep only scalars in the Campaign/Rewind snapshots.
export const convergeMs=265;
const ink=0x19132b,ice=0x97fff3,white=0xfff7d6,gold=0xffbe53,violet=0xb9a0ff;

export function clearGlass(h){
  delete h.glassCount;
  delete h.glassStart;
  delete h.glassHigh;
}

export function reflect(s,h,clean){
  if(!clean||s.graveRush){clearGlass(h);return;}
  h.glassCount=h.glassCount?2:1;
  // Jumping over even the high ray also leaves the upper blade occupied.
  h.glassHigh=s.player.grounded;
}

function socket(s,high){
  const p=s.player,floor=s.terrain.anchorAt(p.x);
  return {x:p.x+(s.campaign?.guardian&&s.width<500?36:67),y:floor-(high?133:32)};
}

function inLane(s,high){
  return high?!s.player.grounded&&s.terrain.anchorAt(s.player.x)-s.feetY>=18:
    s.player.grounded&&s.player.sliding;
}

// Require a new swing, its active frames, the opposite stance and actual
// blade contact. A bolt that already hit the mirror closes the opening.
export function linkBlades(s,h,hits){
  const high=h.glassHigh;
  if(!h.glassCount||s.graveRush||!(s.swingSequence>h.glassStart)||!inLane(s,high))return false;
  const {x,y}=socket(s,high),half=high?54:28;
  if(!hits({x:x-25,y:y-half,width:50,height:2*half}))return false;
  s.puff(x,y,ice,6);
  window.GRIM_ACTION_AUDIO?.play('glass-link');
  return true;
}

function blade(g,x,y,angle,c){
  g.save().translateCanvas(x,y).rotateCanvas(angle);
  g.lineStyle(6,ink,.95).lineBetween(-25,4,15,-4);
  g.lineStyle(2.5,c).lineBetween(-25,4,15,-4);
  g.fillStyle(ink).fillPoints([{x:8,y:-7},{x:20,y:-10},{x:22,y:1},{x:18,y:12},
    {x:10,y:19},{x:-5,y:23},{x:8,y:12},{x:12,y:4}],true);
  g.fillStyle(c).fillTriangle(10,-6,19,-8,16,12).fillTriangle(16,12,0,20,13,5);
  g.fillStyle(white).fillTriangle(19,-8,20,2,16,12).fillTriangle(16,12,9,18,0,20);
  g.fillStyle(gold).fillCircle(11,-4,3);
  g.restore();
}

// Both blades converge on the live lantern or shell, even across a resize.
export function drawTwin(g,s,h,target,remaining,flight){
  const count=h.glassCount,high=h.glassHigh;
  const to=socket(s,high),from=socket(s,!high),color=count===2?gold:ice;
  const locked=flight!=null,ready=inLane(s,high)&&s.player.attackCooldownMs<=0;
  const t=locked?Math.min(1,flight/convergeMs):0;
  for(const side of [0,1]){
    const a=side?from:to,dir=a.y>target.y?1:-1,c=side?color:violet;
    const point=u=>({x:a.x+(target.x-a.x)*u,
      y:a.y+(target.y-a.y)*u+dir*26*Math.sin(Math.PI*u)});
    const end=locked?t:1;
    for(const [w,tint] of [[locked?6:3,ink],[locked?3:1.5,c]]){
      g.lineStyle(w,tint,locked?1:.79).beginPath();
      const start=locked?Math.max(0,t-.45):0;
      for(let i=0;i<=20;i++){
        const p=point(start+(end-start)*i/20);
        if(!i||(!locked&&i%2===0))g.moveTo(p.x,p.y);else g.lineTo(p.x,p.y);
      }
      g.strokePath();
    }
    if(side||locked){
      const at=point(t);
      blade(g,at.x,at.y,dir*(-.44+(s.reducedMotion?0:t*2.5)),c);
    }
  }
  if(locked)return 'GLASS TWIN';
  const {x,y}=to,r=ready?16:13;
  g.fillStyle(ink,.88).fillCircle(x,y,r+3);
  g.lineStyle(2,ready?gold:violet).strokeCircle(x,y,r);
  g.lineStyle(2,white).beginPath().arc(x,y,r+3,-Math.PI/2,Math.PI*(2*remaining-.5)).strokePath();
  const dir=high?-1:1;
  if(ready)blade(g,x,y,-.65,gold);
  else for(const d of [-4,3])g.lineStyle(2.4,white).beginPath().moveTo(x-6,y+d+dir*-2)
    .lineTo(x,y+d+dir*3).lineTo(x+6,y+d+dir*-2).strokePath();
  if(!high&&!s.player.grounded)return 'LAND THEN SLIDE';
  return ready?'CUT':high?'JUMP + CUT':'SLIDE + CUT';
}
