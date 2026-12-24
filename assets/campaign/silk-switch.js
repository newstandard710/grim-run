// Uppercase travels along the upper strand. G belongs to the Reaper, F to
// the spider. The two can trade places even when the next target stays put.
// The low fly on the third line passes at +45 m. Keep the Reaper high
// until the trailing edge of the +34 m (Hard +36 m) rock is behind them.
const road=['G','GF','GfgF'];
const volleys=['GFfg','FgGf','GgfF','fFGg'];
const ink=0x25172f,mint=0x86ffe1,cream=0xfff2c9,gold=0xffbf4e,plum=0x69496d;
const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>clamp(t)**2*(3-2*clamp(t));
const sound=id=>window.GRIM_ACTION_AUDIO?.play(id);
const unit=()=>window.GRIM_CONFIG.pxPerMeter;
const upper=c=>c===c.toUpperCase();
const fly=c=>c.toLowerCase()==='f';
const swapMs=190,release=380;
const height=a=>a.high?smooth((a.age-a.flip)/swapMs):1-smooth((a.age-a.flip)/swapMs);
const due=(a,i)=>a.first+a.interval*i;
const lane=high=>high?108:0;

export class SilkSwitch {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  marked(){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    if(!this.f.campaign.silkSwitch||s.graveRush||p.silkPair||!p.grounded||p.onSoulPlatform)return false;
    // Don't steal a spider or ceiling anchor from a bolt already in flight.
    if(s.bullets.some(shot=>!shot.dead&&shot.kind==='brood'&&shot.campaignTarget))return false;
    if(b)return b.phase==='coil'&&b.stitch==null&&!b.switched&&
      Math.abs(this.f.world(b,b.mark)-p.x)<=38;
    return p.spiderX!=null&&!p.spiderHit&&p.nextSpider<=road.length&&p.spiderX>p.x;
  }

  cut(hits){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    if(!p.sliding||!this.marked())return false;
    const x=b?p.x+65:p.spiderX;
    if(!hits({x:x-24,y:p.y-58,width:48,height:50}))return false;
    // Replace, never mutate, the pair in player snapshots. Distance owns
    // trail timing so the fly stays beyond the rock under Slow Time.
    const a={high:false,flip:-swapMs,age:0,next:0,caught:0};
    if(b){
      a.pattern=volleys[((s.seed>>>0)+(b.pairs||0))%volleys.length];
      a.first=1160;a.interval=this.f.campaign.hard?760:925;
      b.pairs=(b.pairs||0)+1;b.switched=true;b.switchHits=0;b.phase='silkSwitch';b.ms=0;
      b.switchEnd=due(a,3)+release;b.podMs=0;b.from=b.perch;
      b.facing=this.f.playerFraction(b)<.5?1:-1;
    }else{
      a.pattern=road[p.nextSpider-1];a.start=x;
      // One metre = 40 units on this distance clock.
      a.first=(p.nextSpider===3?19:17)*40;a.interval=(p.nextSpider===3?26:21)*40;
      a.age=(p.x-x)*40/unit();a.flip=a.age-swapMs;
      p.spiderX=null;
    }
    p.silkPair=a;
    p.grounded=false;p.jumpsUsed=1;p.coyoteMs=0;p.hovering=false;
    p.velocityY=0;p.y-=2;p.sliding=false;p.airTuck=false;p.jumpHeld=false;
    s.puff(b?p.x+b.facing*65:x,p.y-32,mint,9);
    if(b)sound('silk-reel');
    else s.trailCounter('silk-reel','Silk Switch');
    return true;
  }

  swap(){
    const s=this.s,p=s.player,a=p.silkPair;
    if(a.next===a.pattern.length||a.age-a.flip<swapMs)return;
    p.silkPair={...a,high:!a.high,flip:a.age};
    p.jumpAgeMs=0;p.visualLaunchVelocity=610;
    sound('stitch-peg');
    s.refreshTrailFeedback();
  }

  // The two passengers cross at the midpoint. Sample the instant the
  // target crosses their column, even on a long frame.
  ride(dt){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    const a={...p.silkPair};
    const age=b?b.ms+dt:(p.x-a.start)*40/unit();
    const floor=s.terrain.anchorAt(p.x);
    const at=due(a,a.next);
    if(a.next<a.pattern.length&&age>=at){
      const c=a.pattern[a.next++];
      const above=at-a.flip>=swapMs/2?a.high:!a.high;
      const hit=above===(upper(c)!==fly(c));
      a.last=at;a.hit=hit;
      if(hit){
        a.caught++;
        if(b){
          b.hp--;b.switchHits++;b.flash=250;
          p.switchDamage=(p.switchDamage||0)+1;
          if(!b.hp){a.pattern=a.pattern.slice(0,a.next);b.switchEnd=at+release;}
          sound('stitch-impact');
        }else{
          s.coinCount++;s.goldCollected++;p.switchGold=(p.switchGold||0)+1;
          s.trailCounter('silk-crash',(fly(c)?'Fly caught':'Gold caught')+' · +1 Gold');
        }
      }else if(b)sound('flock-miss');
      else s.trailCounter('flock-miss',fly(c)?'Fly escaped':'Gold missed');
      s.puff(p.x,floor-48-lane(upper(c)),hit?(fly(c)?mint:gold):plum,hit?9:4);
    }
    a.age=age;
    if(age>=due(a,a.pattern.length-1)+release){
      // Cross the floor once so ordinary landing, wings and held Slide
      // resume through the same path as a regular jump.
      delete p.silkPair;p.y=floor+1;p.velocityY=95;
      return;
    }
    const k=height(a),drop=a.next===a.pattern.length?smooth((age-a.last)/release):0;
    const y=floor-3-k*108*(1-drop);
    p.velocityY=(y-p.y)*1000/Math.max(1,dt);p.y=y;
    p.silkPair=a;
  }

  finish(b){
    if(!b.hp){b.landing=b.perch;b.phase='fall';sound('guardian-brood-fall');return;}
    b.perch=b.facing===1?.82:.18;
    // A miss restores a complete warning. This same dive cannot be
    // postponed by hooking it repeatedly.
    if(b.switchHits<4){this.f.startCoil(b);return;}
    b.landing=b.perch;
    this.f.beginClimb(b);
  }

  cue(){
    const a=this.s.player.silkPair,c=a.pattern[a.next];
    if(!c)return {text:a.caught+' of '+a.pattern.length+' caught'};
    const change=a.high!==(upper(c)!==fly(c));
    const who=fly(c)?'Spider':'Reaper';
    const rock=a.start!=null&&a.pattern.length===4&&a.next===1;
    if(rock)return {text:change?'Jump over the rock':'Stay high over the rock',control:change?'jump':''};
    return {text:who+(upper(c)?' high':' low')+(change?' · Jump to swap':' · Stay'),control:change?'jump':''};
  }

  hide(){this.ink?.setVisible(false);}

  draw(){
    const s=this.s,p=s.player,a=p.silkPair,b=this.f.campaign.guardian;
    if(!a&&!this.marked())return;
    this.ink??=s.add.graphics().setDepth(8.15);
    const g=this.ink.clear().setVisible(true),floor=s.terrain.anchorAt(p.x);
    if(!a){
      const x=b?p.x+b.facing*65:p.spiderX,y=floor-32;
      if(!b)g.lineStyle(2,mint,.85).lineBetween(x,this.f.spider().y,x,y);
      const ready=p.sliding&&!p.attackCooldownMs&&(b||x-p.x<=147);
      for(const [w,color] of [[6,ink],[2.5,ready?gold:mint]]){
        g.lineStyle(w,color,1).strokeEllipse(x,y,22,36).lineBetween(x-13,y+8,x+13,y-8);
      }
      if(!b&&(ready||x-p.x>165))
        this.f.label.setText(ready?'CUT TO PAIR':'SLIDE + CUT TO PAIR').setVisible(true);
      return;
    }
    const dir=b?b.facing:1;
    const reach=b?Math.abs(this.f.world(b,b.perch)-p.x):Math.min(405,s.width*.66);
    const far=p.x+dir*reach;
    const ground=x=>b?floor:s.terrain.anchorAt(x);
    for(const high of [false,true]){
      const y=floor-lane(high)-4;
      for(const [w,color] of [[5,ink],[1.7,mint]]){
        g.lineStyle(w,color,.86).beginPath().moveTo(p.x-dir*36,y);
        for(let j=0;j<=8;j++){
          const x=p.x+dir*reach*j/8;
          g.lineTo(x,ground(x)-lane(high)-4);
        }
        g.strokePath();
      }
    }
    const k=height(a),bend=s.reducedMotion?0:Math.sin(k*Math.PI)*42;
    // The spider scuttles over the rock while the Reaper takes the high line.
    const rock=!b&&a.pattern.length===4&&s.obstacles.find(o=>o.type==='rock'&&!o.destroyed&&
      p.x>o.x-54&&p.x<o.x+o.width+54);
    const rise=rock?40*smooth(1-Math.max(0,rock.x-p.x,p.x-rock.x-rock.width)/54):0;
    const sx=p.x+dir*bend,sy=floor-47-(1-k)*108-k*rise;
    g.lineStyle(5,ink,.9).lineBetween(p.x,p.y-42,sx,sy);
    g.lineStyle(2,mint,1).lineBetween(p.x,p.y-42,sx,sy);
    spider(g,sx,sy,s.steadyCues?0:Math.sin(s.elapsed*14)*3);
    for(let i=a.next;i<a.pattern.length;i++){
      const left=due(a,i)-a.age,c=a.pattern[i];
      const dx=b?reach*left/(i?a.interval:a.first):left*unit()/40;
      if(dx>reach+2)break;
      const x=p.x+dir*dx,y=ground(x)-48-lane(upper(c));
      token(g,x,y,fly(c),s.steadyCues?0:Math.sin(s.elapsed*26));
    }
    if(b){
      for(let i=0;i<a.pattern.length;i++){
        const x=s.cameraX+s.width/2+(i-(a.pattern.length-1)/2)*15,y=s.renderCameraY+(s.height>s.width?120:44);
        g.fillStyle(ink,.96).fillCircle(x,y,6).lineStyle(1.6,cream,.9).strokeCircle(x,y,5);
        if(i<a.caught)g.fillStyle(gold,1).fillCircle(x,y,3.5);
      }
    }
    if(a.last!=null&&a.age-a.last<release){
      const c=a.pattern[a.next-1],t=(a.age-a.last)/release,y=floor-48-lane(upper(c));
      const color=a.hit?(fly(c)?mint:gold):0xff938a;
      if(a.hit){
        g.lineStyle(3,color,1-t).strokeCircle(p.x,y,22+(s.reducedMotion?0:t*24));
        if(b)g.lineStyle(4,color,1-t).lineBetween(p.x,y,far,floor-141);
      }else for(const d of [-1,1])g.lineStyle(4,color,1-t).lineBetween(p.x-16,y-d*16,p.x+16,y+d*16);
    }
  }
}

function spider(g,x,y,lift){
  for(const d of [-1,1])for(let i=0;i<4;i++){
    const dy=8*i-14;
    for(const [w,color] of [[5,ink],[1.7,mint]])
      g.lineStyle(w,color,1).beginPath().moveTo(x+d*6,y+dy*.44)
        .lineTo(x+d*(19+i),y+dy-4).lineTo(x+d*(24+i),y+dy+3+(i%2?lift:-lift)).strokePath();
  }
  g.fillStyle(ink,1).fillEllipse(x,y,34,36).fillStyle(plum,1).fillEllipse(x,y-5,28,24);
  for(const d of [-1,1])g.fillStyle(0xbc8c97,1).fillTriangle(x+d*12,y-10,x+d*3,y-7,x+d*5,y-2);
  g.fillStyle(ink,1).fillEllipse(x,y+4,24,16);
  g.lineStyle(2,mint,1).strokeEllipse(x,y,32,34);
  for(const d of [-1,1]){
    g.fillStyle(mint,1).fillCircle(x+d*5,y+2,2.7).fillCircle(x+d*10,y+1,1.3);
    g.fillStyle(cream,1).fillTriangle(x+d*8,y+8,x+d*3,y+7,x+d*5,y+14);
  }
}

function token(g,x,y,isFly,beat){
  if(!isFly){
    g.fillStyle(ink,1).fillCircle(x,y,18).lineStyle(3,gold,1).strokeCircle(x,y,15);
    g.fillStyle(gold,1).fillTriangle(x,y-11,x-8,y,x,y+11)
      .fillStyle(cream,1).fillTriangle(x,y-11,x+8,y,x,y+11);
    return;
  }
  for(const d of [-1,1]){
    const wx=x+d*11,wy=y-7+beat*3;
    g.fillStyle(ink,1).fillEllipse(wx,wy,23,20).fillStyle(mint,1).fillEllipse(wx,wy,17,14);
    g.lineStyle(1.6,0x4d9f97,1).lineBetween(x,y+2,wx+d*4,wy-3);
  }
  g.fillStyle(ink,1).fillEllipse(x,y+2,15,24).fillStyle(cream,1).fillCircle(x,y-2,4);
  for(const dy of [5,9])g.lineStyle(2,mint,1).lineBetween(x-5,y+dy,x+5,y+dy);
}
