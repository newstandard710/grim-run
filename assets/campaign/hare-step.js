// The last few metres of each clearing are a runout. Even a held leap at
// the last print leaves time to set up for the next obstacle or shop.
const meadows=[[0,30],[1222,1258],[1676,1720],[2133,2170]];
const mint=0x75ffdb,cream=0xfff6cc,gold=0xffc65a,ink=0x102633;
const grace=.12,drive=.34;
const clamp=t=>Math.min(1,Math.max(0,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const unit=()=>window.GRIM_CONFIG.pxPerMeter;
const meadow=s=>meadows.find(([start,end])=>s.distance>=start&&s.distance<=end);
const eligible=s=>{
  const p=s.player;
  return !s.campaign.guardian&&!s.graveRush&&!p.holdSlide&&!p.onSoulPlatform&&
    !p.vine&&!p.sail&&!p.thread&&!p.hovering&&!p.airJumpUsed;
};

// A running hare folds its back legs under its body and flattens its ears
// as it reaches forward. Keep a dark contour against bright foliage.
function hare(g,x,y,reach,color){
  for(const edge of [2,0]){
    const fur=edge?ink:color;
    g.fillStyle(fur,1).fillCircle(x-16,y-3,4+edge)
      .fillEllipse(x-3,y,25+reach*6+edge*2,16-reach*4+edge*2)
      .fillCircle(x+10,y-6,7+edge);
    for(const i of [0,1]){
      g.lineStyle(4+edge*2,fur,1).lineBetween(x+8+i*4,y-10,
        x+3+i*6-reach*12,y-23+reach*8);
    }
    g.lineStyle(4+edge*2,fur,1)
      .lineBetween(x-8,y+2,x-4-18*reach,y+9-reach*4)
      .lineBetween(x+5,y+2,x+9+10*reach,y+8-reach*7);
  }
  g.fillStyle(ink,.32).fillEllipse(x-7,y+2,12,9);
  g.fillStyle(0xfffdeb,1).fillCircle(x-17,y-4,3.5)
    .fillEllipse(x+6,y-1,8,5).fillCircle(x+12,y-7,2.6);
  g.fillStyle(ink,1).fillCircle(x+13,y-7,1.7).fillCircle(x+17,y-5,1.4);
  g.lineStyle(1.5,ink,.65).lineBetween(x+8,y-12,x+4-reach*10,y-21+reach*7);
}

export class HareStep {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  // A tap that ended just above the ground would normally clear the Jump
  // buffer. Keep its original deadline, never extend it on release.
  release(){
    const s=this.s,p=s.player;
    if(eligible(s)&&p.jumpsUsed===1&&meadow(s))p.hareTap=s.elapsed+p.bufferJumpMs/1000;
  }

  land(){
    const s=this.s,p=s.player;
    if(eligible(s)&&p.jumpsUsed===1&&meadow(s))
      p.hareLand={at:s.elapsed,count:p.hare?.count||0};
    delete p.hare;
  }

  tick(){
    const s=this.s,p=s.player;
    if(p.hareLand&&(s.elapsed-p.hareLand.at>grace+1e-7||!eligible(s)))delete p.hareLand;
    if(p.hare&&(s.graveRush||p.airJumpUsed||p.hovering||p.grounded))delete p.hare;
    if(p.hareTap==null)return;
    if(s.elapsed>p.hareTap+1e-7||p.bufferJumpMs>0||!eligible(s))delete p.hareTap;
    else if(p.grounded){
      delete p.hareTap;
      // Use the same takeoff, short arc and landing as a physical tap.
      if(p.hareLand){s.jump();s.jumpEnd();}
    }
  }

  jump(){
    const s=this.s,p=s.player,land=p.hareLand;
    delete p.hareLand;delete p.hareTap;
    if(!land||s.elapsed-land.at>grace+1e-7||!eligible(s))return;
    const count=land.count+1;
    p.hare={at:s.elapsed,x:p.x,count};
    p.hareBest=Math.max(p.hareBest||0,count);
    this.trail.observe('Hare Step ×'+count,Math.floor(s.distance));
    window.GRIM_ACTION_AUDIO?.play('hare-'+Math.min(count,3));
  }

  // Integrate the burst across this frame, including its final fraction.
  // Let the usual world clock, collisions and race recorder see the motion.
  speed(dt){
    const s=this.s,a=s.player.hare;
    const age=s.elapsed-a.at;
    if(dt<=0||age-dt>=drive)return 1;
    const gain=1+Math.min(a.count,3)*3;
    return 1+unit()*gain*(ease(age/drive)-ease((age-dt)/drive))/(s.speed*dt);
  }

  // Light the button only near the ground. A wing press still belongs
  // to the air jump or hover until the boots touch down.
  ready(row){
    const s=this.s,p=s.player;
    if(!row||p.grounded||p.velocityY<=0||p.jumpHeld||s.powerManager.secondJumpVelocity()<0||
      p.hoverBudgetMs>0)return false;
    const t=.10;
    const dx=s.speed*t;
    return s.distance+dx/unit()<=row[1]&&
      p.y+p.velocityY*t+window.GRIM_CONFIG.gravity*t*t/2>=s.terrain.anchorAt(p.x+dx);
  }

  cue(){
    const s=this.s,p=s.player;
    if(!eligible(s))return;
    const row=meadow(s);
    if(p.hareTap!=null)return {text:'Hare Step ready'};
    if(p.hareLand)return {text:'Jump now · Hare Step',control:'jump'};
    if(p.hare&&s.elapsed-p.hare.at<drive&&!this.ready(row))return {text:'Hare Step ×'+p.hare.count};
    if(!row)return;
    if(!p.grounded){
      if(this.ready(row))return {text:'Tap Jump now',control:'jump'};
      if(row[1]-s.distance>=4)return {text:'Tap Jump on landing'};
    }else if(row[1]-s.distance>=14&&!p.sliding)
      return {text:'Tap Jump, then tap on landing',control:'jump'};
  }

  draw(g){
    const s=this.s,p=s.player,a=p.hare;
    if(!eligible(s))return;
    const row=meadow(s);
    if(!row&&!a&&!p.hareLand)return;
    const count=a?.count||p.hareLand?.count||0;
    const color=count>1?gold:mint;
    if(row){
      // Twin paw prints mark the stretch of ground that accepts a step.
      const [start,end]=row;
      for(let m=start+4;m<=end;m+=4){
        const x=s.startX+m*unit();
        if(x<p.x-58||x>p.x+350)continue;
        const y=s.terrain.anchorAt(x);
        for(const d of [-1,1]){
          g.fillStyle(ink,.8).fillEllipse(x+d*4,y-4+d*2,7,10);
          g.fillStyle(color,.94).fillEllipse(x+d*4,y-4+d*2,4,7);
        }
      }
      const reach=s.reducedMotion?0:clamp((s.terrain.anchorAt(p.x)-p.y)/32);
      const x=p.x+76+reach*14;
      hare(g,x,s.terrain.anchorAt(x)-13-26*reach,reach,count?color:cream);
      if(!p.grounded||p.hareLand){
        const h=s.terrain.anchorAt(p.x)-p.y;
        const ring=p.hareTap!=null?gold:p.hareLand||this.ready(row)?cream:mint;
        const r=21+(s.reducedMotion?0:clamp(h/70)*17);
        for(const [w,c] of [[6,ink],[3,ring]])
          g.lineStyle(w,c,.95).strokeEllipse(p.x,s.terrain.anchorAt(p.x)-2,2*r,11);
      }
    }
    if(!a)return;
    const t=clamp((s.elapsed-a.at)/.46);
    if(t>=1)return;
    for(let i=0;i<Math.min(count,3);i++){
      const dx=p.x-20-11*i,dy=p.y-16-i*9;
      g.fillStyle(i===1?cream:color,1-t*t).fillTriangle(dx,dy-3,dx,dy+3,
        s.reducedMotion?dx-20:Math.max(a.x-26,dx-128+i*19),dy+5);
    }
  }
}
