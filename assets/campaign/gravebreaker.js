import {pursuitPose} from './stone-pursuit-art.js?v=cb8d5b8d4b3f';

const chargeMs=240,ink=0x211c32,mint=0x81ffdf,gold=0xffbf45,light=0xfff4c4;
const point=(x,y)=>({x,y});
const clamp=n=>Math.max(0,Math.min(1,n));

// Draw back before the obstacle, release as the seam lights, then let the
// painted blade decide contact. Neither a tap nor a held button deals damage.
// Replace the small state objects so earlier Rewind frames never change.
export class Gravebreaker {
  constructor(owner){this.owner=owner;this.s=owner.scene;}

  mark(route,origin,unit){
    for(const m of [58,482,1138,1910,3110]){
      const item=route.encounters.get(origin+m*unit);
      if(item?.type==='rock')item.seam=true;
    }
  }

  target(){
    const s=this.s,p=s.player,b=s.campaign.guardian;
    if(b){
      if(!b.ridgeVersion||b.attack!=='ridge'||b.phase!=='wind'||b.cast)return;
      const left=this.owner.duration(b)-b.ms;
      return {id:'fist',ready:left<=470&&left>=135,fire:left<=245,late:left<135,
        start:left>=390,progress:1-clamp((left-470)/560)};
    }
    // Use actual distance on the road, including during Death's Delay.
    const rock=s.obstacles.find(o=>o.type==='rock'&&!o.destroyed&&!o.dealtDamage&&o.x>=p.x&&
      o.x-p.x<=s.speed*1.35&&s.forestRoute.encounters.get(o.x)?.seam);
    if(!rock)return;
    const lead=rock.x-p.x;
    return {id:rock.x,rock,ready:lead<=183&&lead>=82,fire:lead<=111,late:lead<82,
      start:lead>=168,progress:1-clamp((lead-183)/210)};
  }

  standing(){
    const s=this.s,p=s.player;
    return p.grounded&&!s.lowProfile&&!p.stone&&!s.graveRush&&p.onSoulPlatform===false;
  }

  begin(){
    const s=this.s,p=s.player,t=this.target();
    if(!this.standing()||!t?.start)return false;
    p.breaker={id:t.id,start:s.elapsed};
    p.visualLandingMs=0;
    this.pose(0);
    s.motionArt?.rising?.acceptCut();
    s.refreshTrailFeedback();
    return true;
  }

  pose(age){
    // Stretch only the opening 38 ms of the Cut. Both weapon rigs stay
    // before the active frames until the player releases the charged blade.
    const p=this.s.player,c=window.GRIM_CONFIG,wind=38*clamp(age/chargeMs);
    p.attackMs=p.previousAttackMs=c.attackDurationMs-wind;
    p.attackCooldownMs=c.attackCooldownMs-wind;
  }

  reset(){
    const p=this.s.player;
    if(p.breaker&&!p.breaker.swing){
      p.attackMs=p.previousAttackMs=p.attackCooldownMs=0;
      delete p.risingCut;
    }
    delete p.breaker;
  }

  release(){
    const s=this.s,p=s.player,a=p.breaker;
    if(!a||a.swing||a.queued)return;
    const t=this.target();
    if(!this.standing()||a.id!==t?.id){this.reset();return;}
    if(!t.ready||!a.lit){
      this.reset();
      s.swing();
    }else{
      p.breaker={...a,queued:true};
      this.step();
    }
    s.refreshTrailFeedback();
  }

  step(){
    const s=this.s,p=s.player,a=p.breaker,t=this.target();
    if(!this.standing()||t?.id!==a.id||t.late&&!a.swing||a.swing&&!p.attackMs){
      this.reset();return;
    }
    if(a.swing)return;
    const age=(s.elapsed-a.start)*1000;
    this.pose(age);
    if(!a.lit&&age>=chargeMs&&t.ready){
      p.breaker={...a,lit:true};
      window.GRIM_ACTION_AUDIO?.play('breaker-ready');
    }
    // Buffer the early part of the gold window until the seam enters reach.
    if(a.queued&&t.fire){
      s.swing();
      this.pose(chargeMs);
      p.breaker={...a,swing:s.swingSequence};
    }
  }

  geometry(t){
    if(t.rock)return {x:t.rock.x+24,y:t.rock.y+3};
    const s=this.s,b=s.campaign.guardian;
    const {fist,handW}=pursuitPose(s,b,b.ms/this.owner.duration(b));
    return {x:fist.x-handW*.2,y:fist.y-8};
  }

  hit(hits){
    const s=this.s,p=s.player,a=p.breaker;
    if(!a?.swing||a.swing!==s.swingSequence||!this.standing())return false;
    const t=this.target();
    if(t?.id!==a.id)return false;
    const {x,y}=this.geometry(t);
    if(!hits({x:x-28,y:y-30,width:56,height:60}))return false;
    delete p.breaker;
    p.breakerBurst={x,dy:y-s.terrain.anchorAt(x),start:s.elapsed};
    s.puff(x,y,gold,14);
    if(t.rock){
      s.destroyObstacle(t.rock);
      s.coinCount++;s.goldCollected++;
      p.rocksSplit=(p.rocksSplit||0)+1;
      s.trailCounter('breaker-split','Gravebreaker · +1 Gold');
    }else{
      const b=s.campaign.guardian,damage=Math.min(2,b.hp);
      b.hp-=damage;b.lastSwing=a.swing;b.flash=230;
      b.phase='stagger';b.ms=0;b.follow='';b.hit=true;
      p.breakerDamage=(p.breakerDamage||0)+damage;
      s.trailCounter('breaker-split','Fist broken · '+damage+' damage');
    }
    return true;
  }

  cue(){
    const s=this.s,p=s.player,a=p.breaker;
    if(!this.standing()||a?.queued)return;
    const t=this.target();
    if(!t)return;
    if(a){
      const held=s.ui.cutting;
      return {text:a.lit?(held?'Release Cut now':'Tap Cut now'):'Hold Cut until gold',control:'attack'};
    }
    if(t.start&&!p.attackCooldownMs)return {text:t.rock?'Hold Cut · or jump':'Fist · hold Cut or jump',control:'attack'};
    if(t.rock&&t.rock.x-p.x<=s.speed*.39)return {text:'Hold Jump now',control:'jump'};
  }

  hide(){this.g?.setVisible(false);}

  draw(){
    const s=this.s,p=s.player,t=this.target(),a=p.breaker,burst=p.breakerBurst;
    const age=burst?(s.elapsed-burst.start)/.46:1;
    if(!t&&age>=1)return this.hide();
    const g=this.g??=s.add.graphics().setDepth(16.2);
    g.setVisible(true).clear();
    if(t&&!t.late){
      const {x,y}=this.geometry(t),color=a?.lit?gold:mint;
      const seam=[[-8,-28],[6,-12],[-6,-6],[9,7],[-2,12],[6,27]].map(([u,v])=>point(x+u,y+v));
      g.lineStyle(9,ink,.91).strokePoints(seam,false);
      g.lineStyle(5,color).strokePoints(seam,false);
      g.lineStyle(2,light).strokePoints(seam,false);
      // The brackets close and a bright wedge appears, even with sound off.
      const gap=a?.lit?0:5+18*(1-t.progress);
      for(const side of [-1,1]){
        const cx=x+side*(18+gap);
        const edge=[point(cx,y-17),point(cx+side*15,y),point(cx,y+17)];
        g.lineStyle(8,ink,.94).strokePoints(edge,false);
        g.lineStyle(4,color).strokePoints(edge,false);
      }
      if(a?.lit)g.fillStyle(light).fillTriangle(x-7,y-6,x+7,y-6,x,y+7);
      if(a&&!a.swing){
        const fill=clamp((s.elapsed-a.start)*1000/chargeMs);
        const bx=p.x-25,by=p.y-119;
        g.fillStyle(ink,.95).fillRoundedRect(bx-3,by-3,56,10,4);
        g.fillStyle(color).fillRect(bx,by,50*fill,4);
      }
    }
    if(age<1){
      const x=burst.x,y=s.terrain.anchorAt(x)+burst.dy,fade=1-age;
      g.lineStyle(5*fade,light,fade).strokeCircle(x,y,s.reducedMotion?30:22+age*66);
      if(!s.reducedMotion)for(let i=0;i<10;i++){
        const dx=(i%2?1:-1)*(46+i*10)*age,dy=155*age*age-(126+33*(i%4))*age;
        const r=4+i%5;
        g.fillStyle(i%3?0x655670:gold,fade).fillTriangle(x+dx-r,y+dy+r,x+dx,y+dy-r,x+dx+r,y+dy);
        g.lineStyle(2,light,fade).lineBetween(x+dx-r,y+dy+r,x+dx,y+dy-r);
      }
    }
  }
}
