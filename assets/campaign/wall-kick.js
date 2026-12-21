// The boot must actually meet the front of the rock while rising. A tap
// for Moss Run, a fall onto the top and a run straight into it stay separate.
const ink=0x132626,mint=0x83ffdb,cream=0xfff6cc,gold=0xffbf47;
const clamp=t=>Math.max(0,Math.min(1,t));
const pace=a=>1-a.left/a.total;
const high=a=>pace(a)>=.36&&pace(a)<=.74;
const meters=(s,x)=>Math.round((x-s.startX)/window.GRIM_CONFIG.pxPerMeter);

export class WallKick {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  plant(o){
    const s=this.s,p=s.player;
    if(!s.campaign.wallKick||s.campaign.guardian||s.graveRush||s.godMode||s.lowProfile||
      o.type!=='rock'||o.destroyed||o.dealtDamage||p.x>=o.x||p.y<=o.y||p.hp<=0||p.invulMs>0||
      p.grounded||!p.jumpHeld||p.jumpsUsed!==1||p.velocityY>=0||p.jumpAgeMs>135||
      p.holdSlide||p.hovering||p.airJumpUsed||p.mossArc!=null||p.sail||p.vine||p.bounce||
      p.thread||p.spring||p.dive||this.trail.vaulting||p.wall||p.kick)return false;
    const total=o.x===s.forestRoute.first?700:550;
    p.wall={x:o.x,depth:p.y-o.y,total,left:total};
    p.velocityY=0;
    this.trail.observe('Boot planted',meters(s,o.x));
    window.GRIM_ACTION_AUDIO?.play('wall-plant');
    return true;
  }

  rock(x){
    return this.s.obstacles.find(o=>o.x===x&&o.type==='rock'&&!o.destroyed&&!o.dealtDamage);
  }

  // Hold both race clocks together while the knee compresses and the
  // boot slips. Keep the depth relative to the lip when the phone rotates.
  brace(ms){
    const s=this.s,p=s.player,a=p.wall,o=this.rock(a.x);
    if(!o||s.graveRush||s.campaign.guardian){delete p.wall;return ms;}
    if(a.left-ms<=1e-7){
      delete p.wall;
      this.trail.observe('Boot slipped',meters(s,a.x));
      s.hitObstacle(o);
      s.refreshTrailFeedback();
      return Math.max(0,ms-a.left);
    }
    const next=p.wall={...a,left:a.left-ms},t=pace(next);
    const pressed=Math.min(29,a.depth+10);
    p.y=o.y+a.depth+(pressed-a.depth)*clamp(t/.36)+(o.height-5-pressed)*clamp((t-.74)/.26);
    if(high(next)&&!high(a))window.GRIM_ACTION_AUDIO?.play('wall-ready');
    s.refreshTrailFeedback();
    return 0;
  }

  release(){
    const s=this.s,p=s.player,a=p.wall,o=this.rock(a.x);
    delete p.wall;
    p.jumpHeld=false;p.hoverPressKind='none';p.hoverHoldMs=0;
    if(!o)return;
    // Solve from the current foothold, not from ground level. The initial
    // push is vertical until both boots are above the lip.
    const strong=high(a),rise=p.y-o.y+(strong?84:38);
    p.kick={x:a.x,at:s.elapsed,high:strong,depth:p.y-o.y};
    p.velocityY=-Math.sqrt(2*window.GRIM_CONFIG.gravity*rise);
    p.visualLaunchVelocity=-p.velocityY;p.jumpAgeMs=0;
    p.wallKicks=(p.wallKicks||0)+1;
    this.trail.observe(strong?'High Wall Kick':'Wall Kick',meters(s,a.x));
    s.trailCounter('wall-kick',strong?'High Wall Kick':'Wall Kick');
  }

  speed(){
    const s=this.s,p=s.player,o=this.rock(p.kick.x);
    if(o&&p.y>o.y&&p.velocityY<0)return 0;
    // As with a vine release, don't shorten the kick during Death's Delay.
    return p.slowMs>0?1/s.powerManager.slowEffect().multiplier:1;
  }

  tick(){
    const s=this.s,p=s.player,a=p.kick;
    if(p.grounded||p.airJumpUsed||p.sail||p.hovering||s.graveRush||
       s.campaign.guardian||p.x>a.x+90||s.elapsed-a.at>.65)delete p.kick;
  }

  cue(){
    const s=this.s,p=s.player,a=p.wall;
    if(a)return {text:!p.jumpHeld||s.campaign.reconnect?.has('jump')?'Tap Jump to kick':high(a)?'Release for a high kick':
      pace(a)<.36?'Release Jump or hold for gold':'Release Jump now',control:'jump'};
    if(!p.grounded||s.lowProfile||p.holdSlide||s.graveRush||p.invulMs>0||s.godMode||p.onSoulPlatform)return;
    const o=s.obstacles.find(o=>o.type==='rock'&&!o.destroyed&&!o.dealtDamage&&
      o.x-p.x>22&&o.x-p.x<48);
    if(o)return {text:'Hold Jump at the rock',control:'jump'};
  }

  draw(g){
    const s=this.s,p=s.player,a=p.wall||p.kick,o=this.rock(a.x);
    if(!o)return;
    const x=o.x,y=o.y;
    if(p.wall){
      // A pointer sweeps through the gold sector. A second chevron
      // distinguishes a high launch even with sound and color cues off.
      const t=pace(a),bright=high(a),c=bright?gold:t>.74?0xff8461:mint;
      const u=x+39,v=y-42;
      for(const [w,color] of [[9,ink],[5,mint]]){
        g.lineStyle(w,color,1).lineBetween(x,p.y,u,v);
        g.beginPath().arc(u,v,24,-Math.PI/2,Math.PI*(1.5-2*t)).strokePath();
      }
      g.fillStyle(ink,.96).fillCircle(u,v,22);
      const theta=f=>Math.PI*(1.5-2*f);
      g.lineStyle(5,gold,1).beginPath().arc(u,v,24,theta(.74),theta(.36)).strokePath();
      const dx=u+Math.cos(theta(t))*24,dy=v+Math.sin(theta(t))*24;
      g.fillStyle(ink,1).fillCircle(dx,dy,6).fillStyle(cream,1).fillCircle(dx,dy,4);
      for(const offset of bright?[-5,5]:[0]){
        g.lineStyle(4,c,1).beginPath().moveTo(u-9,v+5+offset).lineTo(u,v-4+offset)
          .lineTo(u+9,v+5+offset).strokePath();
      }
      g.fillStyle(ink,1).fillCircle(x,p.y,7).fillStyle(c,1).fillCircle(x,p.y,5);
      return;
    }
    const t=clamp((s.elapsed-a.at)/.34),alpha=1-t;
    if(!alpha)return;
    const base=y+a.depth;
    g.lineStyle(3,a.high?gold:mint,alpha).strokeEllipse(x,base,12+(s.reducedMotion?0:40*t),11);
    if(s.reducedMotion)return;
    for(let i=0;i<9;i++){
      const px=x-(16+i*7)*t,py=base-(39+i*19%53)*t+89*t*t;
      g.fillStyle(i%2?mint:a.high?gold:cream,alpha).fillTriangle(px,py,px+7,py+6,px-4,py+8);
    }
  }
}
