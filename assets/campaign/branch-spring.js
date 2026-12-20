// A Jump pressed during a slide can load the branch. Keep the ordinary
// ground collision until the trailing boot clears, then spend the stored bend.
const mint=0x88ffe3,gold=0xffca55,cream=0xfff6da,ink=0x122534;
const clamp=t=>Math.min(1,Math.max(0,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const live=o=>o.type==='branch'&&!o.destroyed&&!o.dealtDamage;
const duration=.30;

export class BranchSpring {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  target(){
    const s=this.s,p=s.player;
    if(!s.campaign.branchSpring||s.campaign.guardian||s.graveRush||p.hp<=0||
       !p.sliding||!p.grounded||p.onSoulPlatform!==false||p.spring)return;
    const box=window.GRIM_CORE.collisionBox(p.x,p.y,true);
    // Accept the last 90 ms of approach as well as the whole crossing.
    const front=box.x+box.width+s.speed*this.trail.worldMs(90)/1000;
    return s.obstacles.find(o=>live(o)&&o.x<=front&&o.x+o.width>box.x);
  }

  press(){
    const s=this.s,p=s.player;
    if(p.spring&&p.spring.at==null)return true;
    const o=this.target();
    if(!o)return false;
    p.spring={x:o.x,width:o.width,from:p.x};
    p.bufferJumpMs=0;
    window.GRIM_ACTION_AUDIO?.play('spring-bend');
    return true;
  }

  step(){
    const s=this.s,p=s.player,a=p.spring;
    if(s.graveRush||s.campaign.guardian||p.hp<=0){delete p.spring;return;}
    if(a.at!=null){
      if(p.grounded||p.airJumpUsed||p.hovering)delete p.spring;
      return;
    }
    const o=s.obstacles.find(o=>o.x===a.x&&live(o));
    if(!o||!p.grounded||!p.sliding){delete p.spring;return;}
    const box=window.GRIM_CORE.collisionBox(0,0,true);
    const exit=o.x+o.width-box.x;
    if(p.x<exit)return;
    // Replace the record shared with Rewind. A longer slide under the wood
    // winds up a longer burst. Repeated taps cannot reset or extend it.
    const load=clamp((exit-a.from)/(o.width+box.width));
    p.spring={x:a.x,at:s.elapsed,exit,gain:2+4*load};
    s.jump();
    // A single tucked arc leaves both hands free for the next mask.
    p.airTuck=true;p.velocityY=-289;p.visualLaunchVelocity=289;
    p.jumpHeld=false;p.hoverPressKind='none';
    p.springs=(p.springs||0)+1;
    this.trail.observe('Branch Spring',Math.round((o.x-s.startX)/window.GRIM_CONFIG.pxPerMeter));
    window.GRIM_ACTION_AUDIO?.play('spring-release');
  }

  speed(dt){
    const s=this.s,a=s.player.spring,t=s.elapsed-a.at;
    if(dt<=0||t-dt>=duration)return 1;
    const fraction=ease(t/duration)-ease((t-dt)/duration);
    return 1+a.gain*window.GRIM_CONFIG.pxPerMeter*fraction/(dt*s.speed);
  }

  cue(){
    const p=this.s.player;
    if(p.spring)return {text:p.spring.at==null?'Spring loaded':'Branch Spring'};
    const o=this.target();
    if(!o)return;
    // Leave the low cut prompt until its input window closes.
    if(!p.shave?.tapped&&this.trail.wave.branch()&&p.attackCooldownMs<=0)return;
    return {text:'Tap Jump to spring',control:'jump'};
  }

  draw(g){
    const s=this.s,p=s.player,a=p.spring;
    if(a?.at!=null){
      const t=clamp((s.elapsed-a.at)/duration);
      if(t===1)return;
      const length=s.reducedMotion?34:Math.min(126,p.x-a.exit+25);
      for(let i=0;i<3;i++){
        const x=p.x-12-i*8,y=p.y-7-i*9;
        g.fillStyle(i===1?cream:gold,1-t).fillTriangle(x,y-3,x,y+2,x-length,y+5+i*4);
      }
      return;
    }
    const o=a||this.target();
    if(!o)return;
    const x=o.x+o.width+23;
    const y=s.terrain.anchorAt(x)-8;
    const bend=a?clamp((p.x-a.from)/120):0;
    // A bent sapling under the lip points out of the slide. The tip stays
    // above the road and clear of the runner's silhouette.
    const cx=x+22-18*bend,cy=y-29+12*bend,c=a?gold:mint;
    for(const [w,color] of [[7,ink],[3,c]]){
      g.lineStyle(w,color,1).beginPath().moveTo(x-22,y).lineTo(x-2,y-4)
        .lineTo(cx,cy).strokePath();
      g.beginPath().moveTo(cx-12,cy+1).lineTo(cx,cy).lineTo(cx+2,cy+12).strokePath();
    }
    if(a)for(let i=0;i<3;i++){
      g.fillStyle(bend>(i+1)*.22?cream:gold,1).fillCircle(x-23-i*10,y-1,3);
    }
  }
}
