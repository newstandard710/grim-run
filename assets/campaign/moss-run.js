// A short press aims the descent at the moss. The rock stays solid. Only
// a crossing from above can put the runner on the one-way ledge.
const gold=0xffcb51,mint=0x9ae593,ink=0x102d29;
const live=o=>o.type==='rock'&&!o.dealtDamage&&!o.destroyed;

export class MossRun {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  // Jump releases stored focus. Death's Delay can still run out in flight.
  time(dx){
    const s=this.s,slow=s.player.slowMs/1000;
    const t=dx/s.speed;
    if(!(slow>0))return t;
    const rate=s.powerManager.slowEffect().multiplier;
    return t+(1-rate)*Math.min(t/rate,slow);
  }

  target(){
    const s=this.s,p=s.player;
    if(s.graveRush||s.campaign.guardian||p.holdSlide||p.airTuck||p.sliding||p.vine||p.sail||
      p.onSoulPlatform||p.slideReleaseBufferMs>0||this.trail.speed()!==1)return;
    const o=s.obstacles.find(o=>live(o)&&o.x>p.x&&o.x-p.x<190);
    if(!o)return;
    const front=this.time(o.x-p.x-22);
    // Reserve a frame at the front and enough time for a short hop to fall.
    if(front>=.19&&front<=.41)return o;
  }

  takeoff(){
    const p=this.s.player,o=this.target();
    if(o)p.mossAim=o.x;
  }

  release(){
    const s=this.s,p=s.player;
    const o=s.obstacles.find(o=>o.x===p.mossAim&&live(o));
    delete p.mossAim;
    if(!o||s.state!=='playing'||p.jumpAgeMs>120||p.jumpsUsed!==1||p.airJumpUsed||
      p.hovering||s.lowProfile||p.sail||s.graveRush)return false;
    // Solve the remaining ballistic flight, not a second jump. At the closest
    // launch the leading toe needs to clear the face before the boots land.
    const front=this.time(o.x-p.x-22),top=this.time(o.x-p.x+5);
    if(front<=0)return false;
    const vy=(t,pad)=>(o.y-p.y-pad)/t-window.GRIM_CONFIG.gravity*t/2;
    p.velocityY=Math.max(p.velocityY,Math.min(0,vy(front,2),vy(top,0)));
    p.mossArc=o.x;
    return true;
  }

  platform(){
    const s=this.s,p=s.player;
    const o=s.obstacles.find(o=>o.x===p.mossArc&&live(o));
    if(!o||s.graveRush||p.sail||p.airJumpUsed||p.hovering)return;
    // The ledge test adds 14 px of foot overlap. Keep the trailing boot
    // above the stone even when the player starts sliding on the cap.
    return {id:'moss',x:o.x-12,y:o.y,width:o.width+26};
  }

  land(){
    const s=this.s,p=s.player;
    p.mossRuns=(p.mossRuns||0)+1;
    p.mossHit={x:p.x,at:s.elapsed};
    this.trail.observe('Moss Run',Math.round((p.mossArc-s.startX)/window.GRIM_CONFIG.pxPerMeter));
    window.GRIM_ACTION_AUDIO?.play('moss-run');
  }

  tick(){
    const s=this.s,p=s.player;
    if(p.mossAim!=null&&(!p.jumpHeld||p.jumpAgeMs>120||s.graveRush))delete p.mossAim;
    if(p.mossArc!=null&&p.onSoulPlatform!=='moss'&&
      (p.grounded||p.mossHit||p.airJumpUsed||p.hovering||p.sail||s.graveRush||p.x>p.mossArc+84))
      delete p.mossArc;
    if(p.mossHit&&s.elapsed-p.mossHit.at>=.5)delete p.mossHit;
  }

  cue(){
    const s=this.s,p=s.player;
    if(p.mossHit)return {text:'Moss Run'};
    if(!p.grounded)return;
    const o=this.target();
    // Never advertise a held jump before its tail clears the rock. A
    // slowed road can leave only the short route into the moss available.
    const dx=s.forestRoute.first-p.x;
    if(dx>0&&dx<s.speed*1.1){
      const jump=s.forestOpeningCue();
      if(o&&jump?.control)return {...jump,option:'Or tap for Moss Run'};
      if(!o&&jump&&!jump.control&&dx>s.speed*.5)
        return {...jump,option:'Tap on gold to run on moss'};
      if(!p.slowMs)return;
    }
    if(o)return {text:'Tap Jump for Moss Run',control:'jump'};
  }

  draw(g){
    const s=this.s,p=s.player;
    for(const o of s.obstacles){
      if(!live(o)||o.x-p.x>s.width||o.x<p.x-220)continue;
      const x=o.x,y=o.y,w=o.width;
      const ready=p.mossArc===x||p.mossAim===x||p.grounded&&this.target()===o;
      const lit=ready?gold:mint;
      // Tuck trailing roots into the different boulder silhouettes.
      for(const d of [-1,1]){
        const edge=x+w/2+34*d;
        for(const [width,c] of [[7,ink],[3,0x758d45]])
          g.lineStyle(width,c,1).beginPath().moveTo(edge,y+3).lineTo(edge-9*d,y+16)
            .lineTo(edge-24*d,y+21).lineTo(edge-31*d,y+29).strokePath();
      }
      for(let i=0;i<12;i++){
        const dx=x-9+i*6.7,h=9+(i*17%13);
        g.fillStyle(ink,1).fillTriangle(dx-7,y+1,dx+7,y+1,dx-3,y+h+3);
        g.fillStyle(i%2?0x537339:0x34502f,1).fillTriangle(dx-6,y+1,dx+6,y+1,dx-3,y+h);
        g.fillStyle(i%3?0x88af54:mint,.9).fillEllipse(dx,y+3,10,5+i%4);
        g.fillStyle(0xd9ef82,.9).fillTriangle(dx-4,y+3,dx+2,y+2,dx-2,y+6);
      }
      g.lineStyle(5,ink,1).lineBetween(x-12,y,x+w+14,y);
      g.lineStyle(2.5,lit,1).lineBetween(x-12,y,x+w+14,y);
      if(ready&&p.onSoulPlatform!=='moss')for(const dx of [12,26,40]){
        for(const [width,c] of [[7,ink],[3,gold]])
          g.lineStyle(width,c,1).beginPath().moveTo(x+dx,y-19).lineTo(x+dx+6,y-13)
            .lineTo(x+dx,y-7).strokePath();
      }
    }
    if(!p.mossHit||s.reducedMotion)return;
    const a=p.mossHit,t=(s.elapsed-a.at)/.42;
    if(t<0||t>=1)return;
    for(let i=0;i<10;i++){
      const x=a.x+(i*5%23-5)-(32+i*8)*t,y=s.terrain.anchorAt(a.x)-48-(65+i*9)*t+115*t*t;
      g.fillStyle(i%2?gold:mint,1-t).fillTriangle(x-6,y+2,x+5,y-3,x+1,y+3);
    }
  }
}
