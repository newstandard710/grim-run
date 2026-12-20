// A late tap commits the ordinary ground slide to one overhead crossing.
// Only a clean exit earns time. The player still collides with everything.
const amber=0xffc342,white=0xfff4ce,mint=0x81fbe4,ink=0x112335;
const clamp=t=>Math.min(1,Math.max(0,t));
const windowMs=180;

export class CloseShave {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  approach(){
    const s=this.s,p=s.player,b=s.campaign.guardian;
    if(!s.campaign.closeShave||s.graveRush||p.shave||p.sliding||p.holdSlide||!p.grounded||
       p.invulMs>0||p.hp<=0||p.onSoulPlatform!==false)return;
    if(b){
      const path=s.campaign.encounter.chargePath(b);
      if(!path||path.position(0)>path.near||path.position(0,350)<path.near)return;
      return {boss:true,dir:b.dir,ready:path.position(0,windowMs)>=path.near};
    }
    const body=window.GRIM_CORE.collisionBox(p.x,p.y,false);
    const front=body.x+body.width;
    const ob=s.obstacles.find(o=>o.type==='branch'&&!o.destroyed&&!o.dealtDamage&&
      o.x>=front&&o.x-front<=s.speed*.94);
    if(!ob)return;
    const goal=s.speed*this.trail.worldMs(windowMs)/1000;
    const gap=ob.x-front-goal;
    return {x:ob.x,ready:gap<=0,progress:clamp(1-gap/(s.speed*.94-goal))};
  }

  press(){
    const a=this.approach();
    if(a?.ready)this.s.player.shave={...a,at:this.s.elapsed};
  }

  release(){
    const s=this.s,p=s.player,a=p.shave;
    if(!a||a.tapped)return;
    if(s.elapsed-a.at>window.GRIM_CONFIG.slideMinMs/1000+1e-7){delete p.shave;return;}
    // Replace the record. A Rewind frame may still hold the initial press.
    p.shave={...a,tapped:true};
    window.GRIM_ACTION_AUDIO?.play('shave-skim');
  }

  step(){
    const s=this.s,p=s.player,a=p.shave,b=s.campaign.guardian;
    if(!a)return;
    const cancel=()=>{delete p.shave;};
    if(!p.grounded||!p.sliding||s.graveRush||p.invulMs>0||p.hp<=0||
       (!a.tapped&&p.slideMs>window.GRIM_CONFIG.slideMinMs+1e-7))return cancel();
    if(a.boss){
      if(!b||b.dir!==a.dir||b.armed>=0||b.caught||!['wind','bound','land'].includes(b.phase))return cancel();
      if(b.phase==='wind')return;
      if(b.hit)return cancel();
      const path=s.campaign.encounter.chargePath(b);
      if(path&&path.position(0)<path.far)return;
      // Chase Cut records the actual standing-hood overlap, even after a resize.
      if(!b.slipped)return cancel();
    }else{
      const ob=s.obstacles.find(o=>o.x===a.x&&o.type==='branch');
      if(b||!ob||ob.destroyed||ob.dealtDamage)return cancel();
      if(window.GRIM_CORE.collisionBox(p.x,p.y,true).x<ob.x+ob.width)return;
    }
    // A charge can clear a player at the landing post before the tap ends.
    if(!a.tapped)return;
    cancel();
    p.closeShaves=(p.closeShaves||0)+1;
    p.shaveExit={at:s.elapsed,dir:a.dir??-1,earned:!p.focusReady};
    this.trail.observe('Close Shave',b?'Guardian':Math.round((a.x-s.startX)/window.GRIM_CONFIG.pxPerMeter));
    this.trail.bank();
    window.GRIM_ACTION_AUDIO?.play('shave-clear');
  }

  cue(){
    const s=this.s,p=s.player;
    if(p.shave?.tapped)return {text:'Close Shave'};
    if(p.shaveExit&&s.elapsed-p.shaveExit.at<.69)
      return {text:p.shaveExit.earned?'Close Shave · Slow Time saved':'Close Shave'};
    const a=this.approach();
    if(!a)return;
    if(a.ready)return {text:'Tap Slide now',control:'slide'};
    // Leave the full early hold prompt before the tap window.
    if(!a.boss&&a.x-p.x>s.speed*.76)return {text:'Hold Slide or tap on gold'};
  }

  draw(g){
    const s=this.s,p=s.player,a=p.shave,exit=p.shaveExit;
    const age=exit?s.elapsed-exit.at:1;
    if(a?.tapped||age<.4){
      const t=a?.tapped?0:clamp(age/.4),d=(a||exit).dir??-1;
      const x=p.x+d*28,y=p.y-25;
      // A blade of light skims the hood and fans out as the feet clear.
      for(let i=-2;i<=2;i++){
        const reach=s.reducedMotion?33:48+14*Math.cos(i*6.9+s.elapsed*23)+t*38;
        const dy=i*(s.reducedMotion?6:5+10*t);
        g.fillStyle(i%2?mint:white,1-t).fillTriangle(x,y+dy-2,x,y+dy+1,x+d*reach,y+dy*1.4);
      }
      if(t>0){
        const r=s.reducedMotion?25:14+t*26;
        g.lineStyle(3,mint,1-t).strokeCircle(p.x,p.y-40,r);
        for(let i=0;i<12;i++){
          const u=i*Math.PI/6,dx=Math.cos(u),dy=Math.sin(u);
          g.lineStyle(2,white,1-t).lineBetween(p.x+r*dx,p.y-40+r*dy,p.x+(r+5)*dx,p.y-40+(r+5)*dy);
        }
      }
      return;
    }
    const q=this.approach();
    if(!q)return;
    const x=q.boss?p.x:q.x-17,y=s.terrain.anchorAt(x)-(q.boss?118:52);
    const color=q.ready?amber:mint;
    // Two downward chevrons fill their ring on the exact input frame.
    g.fillStyle(ink,.9).fillCircle(x,y,19);
    g.lineStyle(q.ready?4:2,color,1).strokeCircle(x,y,q.ready?18:15);
    if(!q.ready&&q.progress>0)
      g.lineStyle(3,white,1).beginPath().arc(x,y,18,-Math.PI/2,Math.PI*(2*q.progress-.5)).strokePath();
    for(const dy of [-7,1]){
      g.lineStyle(3.5,q.ready?white:mint,1).beginPath()
        .moveTo(x-8,y+dy).lineTo(x,y+dy+6).lineTo(x+8,y+dy).strokePath();
    }
  }
}
