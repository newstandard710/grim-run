import {hookId} from './soul-hook.js?v=dfb8c9a20a1f';

// Horizontal lengths in pixels. The first rise lifts the runner onto
// the beam. Each pair after that is a descent and a climb to a glass pane.
const courses=[
  [244,206],
  [218,170,156,232],
  [188,162,244,174,152,193],
  [224,152,150,188,206,168],
  [160,210,234,162,168,185]
];
const lift=138, exit=134, top=88, bottom=16, threshold=.58;
const ink=0x21172e, mint=0x65ffdf, ivory=0xfff9d7, gold=0xffbf45, purple=0xbf98ff;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>(1-Math.cos(Math.PI*clamp(t)))/2;
const boost=r=>1+.48*r.power;
const length=r=>courses[r.course][r.leg]??(r.leg<0?lift:exit);
const downhill=i=>i>=0&&i%2===0;
function height(i,t,count){
  if(i<0)return top*ease(t);
  if(i>=count)return top*(1-ease(t));
  return bottom+(top-bottom)*(downhill(i)?1-ease(t):ease(t));
}

export class LightRail {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  offered(){
    const s=this.s,p=s.player;
    // Only the three long galleries and the first ray of a volley have
    // enough room. Respect shots already on their way to the same socket.
    return this.f.campaign.lightRail&&p.grounded&&!p.onSoulPlatform&&
      hookId(this.f)&&!s.bullets.some(v=>!v.dead&&v.kind==='prism'&&v.campaignTarget);
  }

  begin(){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    if(!p.sliding||!p.holdSlide||!this.offered())return false;
    const course=b?3+b.cycle%2:Math.min(2,p.nextPrism-1);
    p.rail={course,leg:-1,at:0,power:0,hits:0};
    (b||p).hookSpent=true;
    if(b){b.phase='rail';b.ms=0;}
    else{p.prismPhase='rail';p.prismMs=0;}
    s.puff(p.x+42,p.y-16,mint,8);
    window.GRIM_ACTION_AUDIO?.play('glass-link');
    return true;
  }

  floor(){
    const p=this.s.player,r=p.rail;
    return this.s.terrain.anchorAt(p.x)-height(r.leg,r.at/length(r),courses[r.course].length);
  }

  // Apply the change in elevation actually covered while tucked. Coasting
  // preserves momentum. Holding through both slopes cancels the entire gain.
  // Split frames at every reversal so no distance is charged to the wrong leg.
  move(distance){
    const s=this.s,p=s.player,b=this.f.campaign.guardian,r={...p.rail};
    const count=courses[r.course].length,scroll=b?b.scrollRate:1;
    p.rail=r;
    p.sliding=p.holdSlide;
    while(distance>0){
      const len=length(r),speed=boost(r),dx=Math.min(len-r.at,distance*speed);
      p.x+=dx*scroll;
      distance=Math.max(0,distance-dx/speed);
      if(p.holdSlide&&r.leg>=0&&r.leg<count){
        const change=ease((r.at+dx)/len)-ease(r.at/len);
        r.power=clamp(r.power+(downhill(r.leg)?change:-change));
      }
      r.at+=dx;
      if(r.at<len-1e-8)break;
      r.at=0;
      if(r.leg>=count){
        p.x+=distance*scroll;
        this.finish(r,b);
        break;
      }
      delete r.broke;
      r.leg++;
      if(r.leg>0&&downhill(r.leg)){
        this.crest(r,b);
        if(b?.hp===0)r.leg=count;
      }
    }
  }

  crest(r,b){
    const s=this.s,p=s.player,y=s.terrain.anchorAt(p.x)-top-31;
    r.broke=r.power>=threshold;
    // Breaking a pane spends most of the momentum. A clean landing carries
    // a little extra speed into the next dip. A miss leaves that dip playable.
    r.power=r.broke?(r.power-threshold)*.45:0;
    s.puff(p.x,y,r.broke?gold:purple,r.broke?15:5);
    if(!r.broke){
      s.trailCounter('prism-open','Glass held · build more speed');
      return;
    }
    r.hits++;
    if(b){
      b.hp--;p.railDamage=(p.railDamage||0)+1;
      s.trailCounter(b.hp?'guardian-prism-crack':'guardian-prism-break','Light Rail · −1 HP');
    }else{
      s.coinCount++;s.goldCollected++;p.railGold=(p.railGold||0)+1;
      s.trailCounter('prism-break','Light Rail · +1 Gold');
    }
  }

  finish(r,b){
    const p=this.s.player;
    delete p.rail;
    p.slideMs=0;
    if(b){
      b.ms=0;
      b.phase=!b.hp?'fall':r.hits?'struck':'align';
      if(!r.hits)window.GRIM_ACTION_AUDIO?.play(b.high?'guardian-prism-lift':'guardian-prism-lower');
    }else{
      p.prismMs=0;
      if(r.hits)p.prismPhase=null;
      else this.f.warnRoad(p.prismHigh);
    }
  }

  cue(){
    const s=this.s,p=s.player,r=p.rail;
    if(!r){
      if(this.offered()&&p.attackCooldownMs<=0)
        return {text:s.gunCooldownMs>0?'Slide + Cut to ride':p.holdSlide?'Cut to ride · Shoot to sweep':'Slide + Cut to ride · Shoot to hook',
          control:p.holdSlide?'attack':s.gunCooldownMs>0?'slide':'crossbow',sweep:true};
      return;
    }
    const count=courses[r.course].length;
    if(r.leg===count)return {text:r.hits?'Light Rail ×'+r.hits:'Dodge the next beam'};
    // Lead the turn by roughly a thumb's reaction time. The shallow ends
    // of each cosine allow early and late releases without a binary cutoff.
    const next=length(r)-r.at<34*boost(r);
    const tuck=r.leg<0||(next?r.leg+1<count&&downhill(r.leg+1):downhill(r.leg));
    return tuck?{text:'Hold Slide downhill',control:'slide'}:
      {text:p.holdSlide?'Release Slide':'Coast uphill'};
  }

  draw(g,target){
    const s=this.s,p=s.player,r=p.rail,legs=courses[r.course],count=legs.length;
    const floor=s.terrain.anchorAt(p.x),x=p.x,y=this.floor();
    // The visual and simulated slopes use the same distances, including in
    // the slower-scrolling duel. Crop to the screen, never scale the course.
    let start=x-r.at;
    for(let i=r.leg-1;i>=-1;i--)start-=legs[i]??lift;
    const right=s.cameraX+s.width+8,left=s.cameraX-8;
    for(let i=-1;i<=count&&start<right;i++){
      const len=legs[i]??(i<0?lift:exit),end=start+len;
      if(end>=left){
        const tint=i>=count||i<0?purple:downhill(i)?mint:gold;
        for(const [w,c] of [[11,ink],[6,tint],[2,ivory]]){
          g.lineStyle(w,c,.95).beginPath().moveTo(start,floor-height(i,0,count));
          for(let j=1;j<=18;j++)g.lineTo(start+len*j/18,floor-height(i,j/18,count));
          g.strokePath();
        }
        if(i>=0&&i<count){
          for(const t of [.3,.5,.7]){
            const cx=start+t*len,cy=floor-height(i,t,count)+16,dir=downhill(i)?1:-1;
            if(Math.abs(cx-x)<43)continue;
            g.lineStyle(3,tint).beginPath().moveTo(cx-6,cy-dir*5).lineTo(cx,cy+dir*2).lineTo(cx+6,cy-dir*5).strokePath();
          }
          if(downhill(i))g.lineStyle(3,ivory).strokeCircle(end,floor-bottom,8);
          else if(end>x+.01){
            const lit=i===r.leg&&r.power>=threshold;
            pane(g,end,floor-top-31,lit?gold:purple,lit);
          }
        }
      }
      start=end;
    }
    // The gauge follows the boots. Its raised notch is the speed needed
    // to break the next pane, even with reduced flashes or muted sound.
    const charged=r.power>=threshold,bar=y+18;
    g.fillStyle(ink).fillRoundedRect(x-35,bar-5,70,10,4);
    if(r.power)g.fillStyle(charged?gold:mint).fillRect(x-32,bar-2,64*r.power,4);
    const mark=x-32+64*threshold;
    g.lineStyle(2,ivory).lineBetween(mark,bar-7,mark,bar+7);
    if(!s.reducedMotion&&r.power>.15){
      for(let j=0;j<3;j++){
        const tail=x-28-((s.elapsed*145+17*j)%54),h=y-5-j*7;
        g.lineStyle(2,charged?gold:mint,.85).lineBetween(tail,h,tail-34*r.power,h);
      }
    }
    if(r.broke!=null&&r.at<112){
      const t=r.at/112,px=x-r.at,py=floor-top-31;
      if(r.broke){
        for(let j=0;j<8;j++){
          const a=j*Math.PI/4,rad=s.reducedMotion?28:16+44*t;
          const dx=px+rad*Math.cos(a),dy=py+rad*Math.sin(a)+14*t*t;
          g.fillStyle(j%2?gold:ivory,1-t).fillTriangle(dx-5,dy,dx+4,dy-6,dx+2,dy+6);
        }
        g.lineStyle(3,gold,1-t).strokeCircle(target.x,target.y,23+18*t);
        if(this.f.campaign.guardian)g.lineStyle(s.reducedFlashes?2:5,gold,1-t).lineBetween(px,py,target.x,target.y);
      }else g.lineStyle(3,purple,1-t).strokeCircle(px,py,23);
    }
  }
}

function pane(g,x,y,color,lit){
  for(const [w,h,c] of [[19,34,ink],[15,30,color]]){
    g.fillStyle(c).fillTriangle(x-w,y,x,y-h,x+w,y).fillTriangle(x-w,y,x,y+h,x+w,y);
  }
  g.fillStyle(ink,.55).fillTriangle(x-15,y,x+15,y,x,y+30);
  g.lineStyle(2,ivory).beginPath().moveTo(x-11,y).lineTo(x,y-23).lineTo(x+9,y-5).strokePath();
  if(lit)g.lineStyle(3,ink).beginPath().moveTo(x-15,y).lineTo(x-2,y+6).lineTo(x+1,y-5).lineTo(x+13,y+1).strokePath();
}
