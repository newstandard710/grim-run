import {drawShotBrackets} from './road-cues.js?v=d4452cbbda33';
import {ambushPose} from './brood-ambush-art.js?v=2587248c3c62';

const ink=0x21152f, mint=0x82ffde, gold=0xffcb63, rose=0xff8388, white=0xfff6d8;
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);
const clamp=t=>Math.max(0,Math.min(1,t));
const first=1520, settle=520, travel=800;
const due=(a,i)=>first+i*a.interval;
const goal={W:1,C:0,M:.5};
const radius=u=>14+52*u;
const aligned=(a,u,key)=>(key!=='C'||a.opened)&&Math.abs(radius(u)-radius(goal[key]))<=13;

export class TwinWings {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  pattern(){
    const b=this.f.campaign.guardian,s=this.s,i=s.player.nextSpider;
    if(b)return (b.pass%2?'WMC':'WCM')+(this.f.campaign.hard?'W':'');
    return i===1?'W':i===4?'WC':i===s.forestRoute.spiders.length?'WCM':null;
  }

  // A low bolt still belongs to Silk Draw. Only the original target
  // can receive a shot, even after a change of stance or a screen turn.
  target(lock){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    if(!this.f.campaign.twinWings||s.graveRush||p.wings||p.slice||p.recall||p.flock||p.silkPair)return null;
    const id='wings-'+(b?'queen-'+b.pass:p.nextSpider);
    if(lock!=null?lock!==id:!p.grounded||p.sliding||p.holdSlide||p.attackMs>0||p.onSoulPlatform)return null;
    if(b){
      // A shot fired at the end of the stalk may arrive during the coil.
      // A missed flight also returns to coil, but its bolt has been spent.
      const late=lock&&b.phase==='coil'&&!b.second&&b.stitch==null&&b.wingPass!==b.pass;
      if(!b.silkArena||b.phase!=='stalk'&&!late)return null;
      const a=ambushPose(this.f,b,b.ms/this.f.duration(b));
      return {id,x:a.x,y:a.bottom-a.h*.4};
    }
    if(p.spiderX==null||p.spiderHit||!this.pattern())return null;
    const dx=p.spiderX-p.x;
    if(lock==null&&(dx>s.speed*1.08||dx<76))return null;
    return {...this.f.spider(),id};
  }

  incoming(){
    return this.s.bullets.some(v=>!v.dead&&v.campaignTarget?.startsWith('wings-'));
  }

  begin(aim){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    const pattern=this.pattern(),interval=b&&this.f.campaign.hard?1120:1320;
    const a=p.wings={pattern,interval,age:0,spread:0,index:0,hits:0};
    if(b){
      b.phase='wings';b.ms=0;b.podMs=0;b.from=b.perch;b.wingPass=b.pass;
      b.perch=this.f.playerFraction(b)<.5 ? .81 : .19;
      b.wingEnd=due(a,pattern.length-1)+settle;
    }else{
      p.spiderX=null;p.slidUnderSpider=false;
    }
    s.puff(aim.x,aim.y,mint,9);
    sound('flock-rise');
    s.refreshTrailFeedback();
  }

  // Keep distances independent of display size. At a crossing, integrate
  // only up to the gate before scoring, then finish the frame. A Rewind
  // snapshot owns its old spread, hit count and crossing time.
  step(dt){
    const s=this.s,p=s.player,b=this.f.campaign.guardian,a={...p.wings};
    const age=a.age+dt,at=due(a,a.index);
    const rate=(s.ui.cutting?1:-1)/travel;
    if(a.done==null&&age>=at){
      const u=clamp(a.spread+(at-a.age)*rate);
      a.hit=aligned(a,u,a.pattern[a.index]);
      a.last=at;a.index++;
      if(a.hit){
        a.hits++;
        if(b){
          b.hp--;b.flash=280;
          p.wingDamage=(p.wingDamage||0)+1;
          sound('stitch-impact');
        }else{
          s.coinCount++;s.goldCollected++;
          p.wingGold=(p.wingGold||0)+1;
          sound('bat-down');
        }
      }else sound('flock-miss');
      if(b?.hp===0||a.index===a.pattern.length){
        a.done=at;
        if(b)b.wingEnd=at+settle;
      }
    }
    a.spread=clamp(a.spread+(age-a.age)*rate);
    if(a.spread>=.25)a.opened=true;
    a.age=age;
    p.wings=a;
    if(!b&&a.done!=null&&age>=a.done+settle){
      delete p.wings;
      s.trailCounter(a.hits?'flock-clear':'flock-miss','Twin Wings · '+a.hits+' Gold');
    }
  }

  finish(b){
    const a=this.s.player.wings;
    delete this.s.player.wings;
    delete b.wingEnd;
    if(b.hp&&a.hits<a.pattern.length)return this.f.startCoil(b);
    b.landing=b.perch;
    if(b.hp)this.f.beginClimb(b);
    else{b.phase='fall';sound('guardian-brood-fall');}
  }

  cue(){
    const a=this.s.player.wings;
    if(a.done!=null){
      if(this.f.campaign.guardian)return !this.f.campaign.guardian.hp||a.hits===a.pattern.length?'Dive stopped':'Dodge the dive';
      return 'Twin Wings · '+a.hits+' of '+a.pattern.length;
    }
    const key=a.pattern[a.index],left=due(a,a.index)-a.age;
    if(key==='W')return 'Hold Cut · spread wide';
    if(key==='C')return a.opened?'Release Cut · fold in':'Tap Cut · open then fold';
    // Allow recovery from a missed pair. Cue from the actual separation
    // instead of assuming the player reached the preceding target.
    if(left>560)return a.spread>.5?'Stay wide · half next':'Stay close · half next';
    if(left<=200&&aligned(a,a.spread,key))return 'Half spread';
    return a.spread>.5?'Release · half spread':'Hold Cut · half spread';
  }

  hide(){this.ink?.setVisible(false);}

  draw(){
    const s=this.s,p=s.player,a=p.wings,b=this.f.campaign.guardian;
    const target=!a&&!s.gunCooldownMs&&this.target();
    if(!a&&!target)return;
    this.ink??=s.add.graphics().setDepth(13);
    const g=this.ink.clear().setVisible(true);
    if(target){
      const x=Math.min(s.cameraX+s.width-31,target.x);
      drawShotBrackets(g,x,target.y,25);
      if(!b&&p.spiderX-p.x>165)this.f.label.setText('SHOOT').setVisible(true);
      return;
    }
    const x=s.cameraX+Math.min(s.width*.45,s.width*.32+92);
    const floor=s.terrain.anchorAt(p.x);
    const scale=Math.max(.6,Math.min(1,(s.height-118)/166,s.width/350));
    const y=Math.max(s.renderCameraY+68+82*scale,floor-(s.height>s.width?228:154));
    const dx=ms=>ms*Math.min(.128,s.width*.00031);
    const r=radius(a.spread)*scale;
    const next=a.pattern[a.index],match=next&&aligned(a,a.spread,next);
    const color=match?gold:mint;
    if(a.done==null){
      for(let i=a.index;i<a.pattern.length;i++){
        const cx=x+dx(due(a,i)-a.age);
        if(cx>s.cameraX+s.width*(s.width>s.height ? .78 : .95))break;
        const h=radius(goal[a.pattern[i]])*scale;
        const alpha=i===a.index?1:.55;
        g.lineStyle(1.6,gold,.46*alpha).lineBetween(cx,y-h,cx,y+h);
        for(const side of [-1,1]){
          const cy=y+side*h;
          g.fillStyle(ink,.87*alpha).fillCircle(cx,cy,14*scale);
          g.lineStyle(2.6,gold,alpha).strokeCircle(cx,cy,13*scale);
          g.fillStyle(white,alpha).fillTriangle(cx-5,cy,cx,cy-6,cx+5,cy).fillTriangle(cx-5,cy,cx,cy+6,cx+5,cy);
          if(i===a.index)g.lineStyle(1.5,match?gold:mint,.64).lineBetween(x,y+side*r,cx,cy);
        }
      }
    }
    for(const side of [-1,1]){
      const cy=y+side*r;
      g.lineStyle(3,ink,.7).lineBetween(x-38,cy,x,cy);
      g.lineStyle(1.7,color,.95).lineBetween(x-38,cy,x,cy);
      this.f.flock.bat(g,(side+1)/2,x,cy,.76*scale,true,color);
      g.fillStyle(color,1).fillCircle(x,cy,3);
      if(a.last!=null&&a.age-a.last<390){
        const t=(a.age-a.last)/390,h=radius(goal[a.pattern[a.index-1]])*scale;
        const endX=b?this.f.world(b,b.perch):p.x,endY=floor-52;
        const sx=x+(endX-x)*t,sy=(y+side*h)*(1-t)+endY*t;
        g.lineStyle(3,a.hit?gold:rose,1-t).strokeCircle(x,y+side*h,14+(s.reducedMotion?0:t*26));
        if(a.hit&&!s.reducedMotion)g.fillStyle(gold,1).fillCircle(sx,sy,5);
      }
    }
  }
}
