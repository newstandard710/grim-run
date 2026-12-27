// The seal unwinds into two rails. Jump changes the pull, even mid-flight.
// Heights run from 0 (floor) to 1 (ceiling), independent of the viewport.
const roads={0:'U',3:'UD',6:'UDDU'};
const ink=0x171427,mint=0x85ffde,gold=0xffcf57,ivory=0xfff5d8,red=0xff7563;
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);
const clamp=t=>Math.min(1,Math.max(0,t));
const first=1580,turn=340,settle=620,pace=.135;
const step=(a,i)=>first+i*a.interval;
const high=a=>a.path[a.count]==='U';
const landed=a=>a.height===(high(a)?1:0);
const inverted=a=>a.height>=.5;

export class CeilingRun {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  offer(g){
    const s=this.s,p=s.player;
    if(!g||g.triedCeiling||s.graveRush||p.onSoulPlatform||p.hp<=0||
      s.bullets.some(b=>!b.dead&&b.campaignTarget))return;
    if(g.gatehouse){
      if(g.arena||g.phase!=='approach'||g.unlocked||p.x<g.standX-.5)return;
      return g.court===1?'UDU':'UUDU';
    }
    if(g.phase==='seal')return roads[g.index];
  }

  cut(g,hits){
    const s=this.s,p=s.player,path=this.offer(g);
    if(!path||!p.grounded||p.sliding||p.holdSlide)return;
    const x=p.x+69,y=s.terrain.anchorAt(p.x)-89;
    if(!hits({x:x-16,y:y-23,width:32,height:46}))return;
    if(!g.gatehouse)g=p.gate={...g};
    g.phase='ceiling';g.ms=0;g.triedCeiling=true;
    p.ceiling={path,age:0,count:0,height:0,speed:0,up:false,interval:s.campaign.hard?850:1050};
    p.visualTouchdown=null;p.visualLandingMs=0;p.slideReleaseBufferMs=0;
    s.puff(x,y,mint,8);
    play('bell-snap');
    return true;
  }

  jump(){
    const p=this.s.player,a=p.ceiling;
    if(a.done!=null)return;
    p.ceiling={...a,up:!a.up};
    play(a.up?'guardian-gate-chain':'guardian-gate-hoist');
  }

  rise(){
    const s=this.s;
    return Math.min(211,Math.max(156,s.cameraFloorY(s.width,s.height)-66));
  }

  // While running upside down, reflect the painted runner and the whole
  // registered weapon about the boots, preserving the two hand sockets.
  pose(){
    const s=this.s,p=s.player;
    if(!inverted(p.ceiling))return;
    const body=s.motionArt?.body[0];
    const parts=body?.visible?[body,s.motionArt.weapon]:
      Object.values(s.visuals?.reaperPoseSprites||{base:s.visuals?.reaper});
    for(const view of parts){
      if(!view?.visible)continue;
      view.y=2*p.y-view.y;
      view.scaleY=-view.scaleY;
      view.rotation=-view.rotation;
    }
  }

  advance(g,dt){
    const s=this.s,p=s.player,a=p.ceiling={...p.ceiling};
    // Travel on the same clock as the teeth. Preserve momentum across a
    // reversal and integrate only after the opening swing has cleared.
    const elapsed=Math.min(dt,Math.max(0,g.ms-235));
    a.age=g.ms;
    const accel=(a.up?2:-2)/(turn*turn);
    const prev=a.height;
    a.height=clamp(prev+elapsed*(a.speed+accel*elapsed/2));
    a.speed+=accel*elapsed;
    if(!s.reducedMotion&&(prev>=.5)!==inverted(a))
      s.puff(p.x,s.terrain.anchorAt(p.x)-this.rise()/2,mint,7);
    if(a.height===0||a.height===1){
      a.speed=0;
      if(prev!==a.height){
        s.puff(p.x,s.terrain.anchorAt(p.x)-this.rise()*a.height,mint,5);
        play('fracture-store');
      }
    }
    // Cross the seam at the centre of the cloak. The boot anchor changes
    // sides there, so the body itself never jumps by a full sprite height.
    const floor=s.terrain.anchorAt(p.x);
    p.y=floor-a.height*(this.rise()-94)-(inverted(a)?94:0);
    if(a.done!=null){
      if(a.age-a.done>=settle&&a.height===0)this.finish(g,a);
      return;
    }
    if(a.age<step(a,a.count))return;
    const caught=landed(a);
    s.puff(p.x,floor-(high(a)?this.rise()-18:18),caught?gold:red,10);
    play(caught?'guardian-gate-shatter':'fracture-miss');
    if(caught)a.count++;
    if(!caught||a.count===a.path.length){
      a.done=a.age;a.up=false;
    }
  }

  finish(g,a){
    const s=this.s,p=s.player,n=a.count;
    delete p.ceiling;
    g.ms=0;
    const y=s.terrain.anchorAt(g.anchor)-(g.gatehouse?108:83);
    if(g.gatehouse){
      if(n<a.path.length){g.phase='approach';g.lockWaitMs=0;return;}
      g.unlocked=true;
      p.ceilingHits=(p.ceilingHits||0)+1;
      this.f.hitKeeper(g,g.anchor,y);
      return;
    }
    if(!n){g.phase='seal';play('seal-open');return;}
    g.phase='passage';g.standX=g.anchor+27;
    p.ceilingGold=(p.ceilingGold||0)+n;
    s.coinCount+=n;s.goldCollected+=n;
    s.puff(g.anchor,y,gold,12);
    s.trailCounter('seal-break','Ceiling Run · +'+n+' Gold');
  }

  prompt(){
    const s=this.s,p=s.player,g=s.campaign.guardian||p.gate;
    if(!p.ceiling){
      if(!this.offer(g)||!p.grounded||p.sliding||p.attackCooldownMs>0||(!g.gatehouse&&g.ms>1530))return;
      return {text:'Or Cut for Ceiling Run',control:'attack'};
    }
    const a=p.ceiling;
    if(a.done!=null)return;
    if(a.up!==high(a))return {text:a.up?'Jump to the floor':'Jump to the ceiling',control:'jump'};
    return {text:landed(a)?(a.up?'Stay on the ceiling':'Stay on the floor'):'Gravity reversed'};
  }

  draw(g,fx){
    const s=this.s,p=s.player,a=p.ceiling,x=p.x,floor=s.terrain.anchorAt(x);
    if(!a){
      if(!this.offer(g)||(!g.gatehouse&&g.ms>1530))return;
      const y=floor-89;
      fx.lineStyle(2,mint,.7).lineBetween(x+69,y,g.anchor,floor-(g.gatehouse?108:83));
      fx.fillStyle(ink,.9).fillCircle(x+69,y,15);
      fx.lineStyle(2,mint).strokeCircle(x+69,y,15);
      chevron(fx,x+69,y,-1,mint);
      return;
    }
    const roof=floor-this.rise(),left=x-63,right=Math.min(s.cameraX+s.width-12,x+310);
    const done=a.done!=null;
    const fade=done?1-clamp((a.age-a.done)/settle):1;
    fx.fillStyle(ink,.48*fade).fillRoundedRect(left,roof,right-left,floor-roof,10);
    for(const [y,d] of [[roof,-1],[floor,1]]){
      fx.lineStyle(12,ink,fade).lineBetween(left,y+5*d,right,y+5*d);
      fx.lineStyle(3,mint,fade).lineBetween(left,y,right,y);
      const shift=s.reducedMotion?0:(a.age*pace)%34;
      for(let u=left+34-shift;u<right;u+=34)
        fx.lineStyle(2,ivory,.65*fade).lineBetween(u-3,y+d*4,u+2,y+d*9);
    }
    // A pair of curved streaks marks the seam as the boots change sides.
    if(!s.reducedMotion&&a.height>0&&a.height<1){
      const t=a.height,alpha=.85*Math.sin(t*Math.PI);
      for(const start of [0,Math.PI]){
        const angle=t*Math.PI+start;
        fx.lineStyle(3,mint,alpha).beginPath().arc(x,(roof+floor)/2,59,angle-1.5,angle).strokePath();
      }
    }
    for(let i=a.count;!done&&i<a.path.length;i++){
      const u=x+(step(a,i)-a.age)*pace;
      if(u>right-13)break;
      const up=a.path[i]==='U',y=up?roof+19:floor-19;
      const opposite=up?floor:roof,d=up?-1:1;
      for(const dx of [-10,0,10]){
        const v=u+dx;
        fx.fillStyle(ink).fillTriangle(v-7,opposite,v+7,opposite,v,opposite+32*d);
        fx.fillStyle(red).fillTriangle(v-4,opposite,v+4,opposite,v,opposite+26*d);
      }
      fx.fillStyle(ink).fillCircle(u,y,14);
      const color=i===a.count&&landed(a)?gold:mint;
      fx.lineStyle(2,color).strokeCircle(u,y,13);
      fx.fillStyle(gold).fillTriangle(u-6,y,u+6,y,u,y-9).fillTriangle(u-6,y,u+6,y,u,y+9);
      fx.lineStyle(2,ivory).lineBetween(u,y-6,u-3,y);
    }
    // The caught diamond flies back into the lock on the same beat.
    const k=a.count-1;
    if(k>=0){
      const t=clamp((a.age-step(a,k))/410);
      const end=floor-(g.gatehouse?108:83),y=a.path[k]==='U'?roof+19:floor-19;
      if(t<1){
        const u=x+(g.anchor-x)*t,v=y+(end-y)*t;
        fx.lineStyle(3,gold,1-t).lineBetween(x,y,u,v);
        fx.fillStyle(ivory).fillCircle(u,v,6);
        fx.lineStyle(3,gold,t).strokeCircle(g.anchor,end,28-13*t);
      }
    }
    if(done){
      if(a.count<a.path.length&&(g.gatehouse||!a.count))return g.gatehouse?'MISSED · SHOOT THE LOCK':'MISSED · SHOOT THE SEAL';
      return g.gatehouse?'CEILING RUN · SEAL BROKEN':'CEILING RUN · +'+a.count+' GOLD';
    }
    if(a.up!==high(a))chevron(fx,x+38,(floor+roof)/2,high(a)?-1:1,mint);
    return 'CEILING RUN   '+a.count+' / '+a.path.length;
  }
}

function chevron(fx,x,y,d,c){
  for(const [width,color] of [[7,ink],[3,c]]){
    fx.lineStyle(width,color).lineBetween(x-7,y-3*d,x,y+4*d).lineBetween(x,y+4*d,x+7,y-3*d);
  }
}
