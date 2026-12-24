// A fresh Slide over solid ground turns a jump into a dive. Leave the
// descent to gravity and the terrain sweep, including a late branch hit.
const clamp=t=>Math.max(0,Math.min(1,t));
const live=o=>o.type==='branch'&&!o.dealtDamage&&!o.destroyed;
const impact=.28,dropSpeed=820;
const ink=0x152438,mint=0x8fffe1,gold=0xffc54f,cream=0xfff4c9;
const play=name=>window.GRIM_ACTION_AUDIO?.play('dive-'+name);

export class DiveSlide {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  approach(){
    const s=this.s,p=s.player;
    if(!s.campaign.diveSlide||s.campaign.guardian||s.graveRush||p.grounded||p.hp<=0||
       p.jumpsUsed!==1||p.hovering||p.airJumpUsed||p.holdSlide||p.airTuck||p.dive||
       p.owl||p.bounce||p.vine||p.thread||p.sail||p.spring||p.mossArc!=null||this.trail.vaulting)return;
    const o=s.obstacles.find(o=>live(o)&&o.x>p.x&&o.x-p.x<=s.speed*.94);
    if(!o)return;
    const floor=s.terrain.groundAt(p.x);
    if(floor==null||floor-p.y<16||s.terrain.sequences.some(g=>g.endX>p.x&&g.startX<o.x))return;
    const lead=o.x-p.x,height=floor-p.y;
    // Reserve a frame for a tap and use the wider tucked body. Never
    // promise a landing that depends on an equipped slowdown.
    const box=window.GRIM_CORE.collisionBox(0,0,true);
    const margin=box.x+box.width+s.speed*(height/dropSpeed+.035);
    return {x:o.x,height,near:lead<=s.speed*.72,ready:lead>=margin};
  }

  press(){
    const a=this.approach();
    if(!a?.near)return;
    const p=this.s.player;
    p.dive={x:a.x,height:a.height};
    p.velocityY=dropSpeed;p.airTuck=true;
    p.jumpHeld=false;p.hoverPressKind='none';p.bufferJumpMs=0;
    play('drop');
  }

  land(){
    const s=this.s,p=s.player,a=p.dive;
    if(p.onSoulPlatform||!s.obstacles.some(o=>o.x===a.x&&live(o))){
      delete p.dive;return;
    }
    // Keep the launch record immutable for Rewind. The impulse starts at
    // actual contact, even when the thumb left Slide before touchdown.
    p.dive={...a,at:s.elapsed,landX:p.x,gain:48*clamp(a.height/120)};
    p.sliding=true;p.slideMs=0;
    play('skid');
  }

  speed(dt){
    const s=this.s,a=s.player.dive;
    if(dt<=0||s.graveRush||!s.player.sliding)return 1;
    const t=s.elapsed-a.at;
    // Integrate a decaying impulse so a 30 Hz skid covers the same ground.
    const left=age=>(1-clamp(age/impact))**2;
    return 1+a.gain*(left(t-dt)-left(t))/(s.speed*dt);
  }

  step(){
    const s=this.s,p=s.player,a=p.dive;
    const o=s.obstacles.find(o=>o.x===a.x&&live(o));
    if(!o||s.graveRush||s.campaign.guardian||p.hp<=0||p.airJumpUsed||p.hovering||
       (a.at!=null&&(!p.grounded||!p.sliding))){
      delete p.dive;return;
    }
    if(a.at==null||window.GRIM_CORE.collisionBox(p.x,p.y,true).x<o.x+o.width)return;
    delete p.dive;
    p.diveSlides=(p.diveSlides||0)+1;
    this.trail.observe('Dive Slide',Math.round((o.x-s.startX)/window.GRIM_CONFIG.pxPerMeter));
    s.trailCounter('dive-clear','Dive Slide');
  }

  cue(){
    const p=this.s.player;
    if(p.dive)return p.dive.at==null?{text:'Dive Slide'}:undefined;
    const a=this.approach();
    if(a?.ready)return a.near?{text:'Tap Slide to dive',control:'slide'}:{text:'Dive under the branch'};
  }

  draw(g){
    const s=this.s,p=s.player,a=p.dive;
    if(!a){
      const q=this.approach();
      if(!q?.ready)return;
      // Show the path bending flat at the foot of the branch.
      const x=q.x-32,y=s.terrain.anchorAt(q.x)-24,c=q.near?gold:mint;
      for(const [width,color] of [[8,ink],[4,c]]){
        g.lineStyle(width,color,1).beginPath().moveTo(x-21,y-39)
          .lineTo(x-5,y-7).lineTo(x+4,y).lineTo(x+38,y).strokePath();
        g.beginPath().moveTo(x+26,y-10).lineTo(x+38,y).lineTo(x+26,y+10).strokePath();
      }
      return;
    }
    if(a.at==null){
      for(let i=-1;i<=1;i++){
        const x=p.x-10+i*12,y=p.y-42;
        const h=s.reducedMotion?18:Math.min(a.height,54)-i*8;
        g.fillStyle(i?mint:cream,.86).fillTriangle(x-3,y,x+3,y,x-h*.37,y-h);
      }
      return;
    }
    const t=clamp((s.elapsed-a.at)/impact),x=a.landX,y=s.terrain.anchorAt(x);
    if(t<1){
      g.lineStyle(3,cream,1-t).strokeEllipse(x,y-3,s.reducedMotion?37:28+73*t,12);
      if(!s.reducedMotion)for(let i=0;i<9;i++){
        const u=x+(i%2?1:-1)*(9+8*i)*t,v=y-(25+i%4*9)*4*t*(1-t);
        g.fillStyle(i%2?gold:mint,1-t).fillTriangle(u,v-3,u-4,v+3,u+8,v);
      }
    }
    const length=s.reducedMotion?26:Math.min(98,p.x-x+9);
    for(let i=0;i<3;i++){
      const y=p.y-6-i*7;
      g.fillStyle(i===1?cream:mint,.88).fillTriangle(p.x-19,y-2,p.x-19,y+2,p.x-19-length*(1-.21*i),y-4);
    }
  }
}
