// The bolt doubles as a foothold. Judge the shot against the runner's
// boots on the displayed frame, before the next physics step or a resize.
const roads={1:'*',3:'*D',6:'*DU'};
const launch=580,catchMs=360,perch=2600,dive=330,fall=480,spacing=54;
const clamp=t=>Math.max(0,Math.min(1,t));
const mix=(a,b,t)=>a+(b-a)*t;
const sound=key=>window.GRIM_ACTION_AUDIO?.play(key);
const ink=0x191422,iron=0x51495e,brass=0xb88b62,white=0xfff6d8;
const mint=0x7affe0,gold=0xffc355,red=0xff726c;
const direction=a=>a.path[a.count];
const ready=a=>a.count===a.path.length;
const rise=t=>360*t*(1-t);
function aim(a,ms){
  const t=clamp(ms/a.period),h=rise(t),dir=direction(a);
  const barred=dir==='U'?t>=.5:dir==='D'&&t<.5;
  const below=h<spacing-22,above=h>spacing+22;
  const past=dir==='U'?(t>=.5||above):t>.5&&below;
  return {h,barred,past,lit:!barred&&!below&&!above};
}

export class BoltLadder {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  offer(g){
    const s=this.s,p=s.player;
    if(!g||!this.f.campaign.boltLadder||s.graveRush||!s.gunUnlocked||s.gunCooldownMs>0||
      !p.grounded||p.hp<=0||p.attackMs||p.onSoulPlatform||p.sawFlight||
      s.bullets.some(b=>!b.dead&&b.campaignTarget))return;
    if(!g.gatehouse)return g.phase==='arrival'?roads[g.index]:undefined;
    if(!g.arena||g.phase!=='doors'||this.f.fraction(g,p.x)>.38)return;
    return g.court===2?'*D':this.f.campaign.hard?'DUUD':'UDU';
  }

  // Both a player's gate and a guardian's nested fields are shared by
  // shallow Rewind snapshots. Never write through an earlier frame.
  transition(g,stage,values={}){
    if(!g.arena)g=this.s.player.gate={...g};
    g.phase='ladder';g.ms=0;
    g.ladder={...g.ladder,...values,stage};
  }

  fire(){
    const s=this.s,p=s.player;
    p.visualFireMs=window.GRIM_COMBAT_ART?.FIRE_MS||180;
    p.visualShotMotion=s.combatArt?.shotReady===true;
    s.motionArt?.rising?.acceptBow();
    sound('bow-shot');
  }

  shoot(g){
    const s=this.s,p=s.player,a=g?.ladder;
    if(a){
      if(a.stage!=='leap')return false;
      const {h,lit}=aim(a,g.ms);
      this.fire();
      if(!lit)this.drop(g,a.count*spacing+h);
      else this.transition(g,'catch',{from:h});
      return true;
    }
    const path=this.offer(g);
    if(!path||!p.sliding||!p.holdSlide)return false;
    if(g.arena)g.facing=1;
    this.transition(g,'launch',{path,count:0,period:this.f.campaign.hard?1720:2050,
      origin:g.arena?this.f.fraction(g,p.x):p.x});
    p.holdSlide=false;p.slideConsumed=false;p.slideReleaseBufferMs=0;
    this.fire();
    return true;
  }

  leap(g){
    const a=g.ladder;
    if(a.stage!=='launch'&&(a.stage!=='perch'||ready(a)))return;
    const p=this.s.player;
    p.sliding=false;p.grounded=false;p.jumpHeld=false;p.jumpAgeMs=0;
    p.visualLandingMs=0;p.velocityY=-360000/a.period;
    this.transition(g,'leap');
    sound('jump');
  }

  cut(g){
    const a=g.ladder;
    if(a.stage!=='perch'||g.arena&&!ready(a))return;
    this.s.player.grounded=false;
    this.transition(g,'dive');
    sound('turn-fling');
  }

  drop(g,height){
    this.transition(g,'fall',{height});
    this.s.player.grounded=false;
    sound('fracture-miss');
  }

  // Frame both the blade and the dive target on short landscape screens.
  cameraY(p,floorY){
    return Math.min(this.s.terrain.anchorAt(p.x)-floorY,p.y-180);
  }

  startX(g){return g.arena?this.f.world(g,g.ladder.origin):g.ladder.origin;}
  target(g){
    const x=g.arena?this.f.world(g,g.keeper)-21:g.anchor;
    return {x,y:this.s.terrain.anchorAt(x)-(g.arena?132:83)};
  }

  advance(g){
    const s=this.s,p=s.player,a=g.ladder,ms=g.ms;
    const base=a.count*spacing,x=this.startX(g);
    let height=base;
    switch(a.stage){
      case 'launch':
        if(ms>=launch)this.leap(g);
        return;
      case 'leap':{
        const t=clamp(ms/a.period);
        height+=rise(t);
        p.velocityY=(2*t-1)*360000/a.period;
        if(t===1)this.drop(g,base);
        break;
      }
      case 'catch':{
        const t=clamp(ms/catchMs);
        height+=mix(a.from,spacing,t)+26*4*t*(1-t);
        p.velocityY=(a.from-spacing+104*(2*t-1))*1000/catchMs;
        if(t===1){
          this.transition(g,'perch',{count:a.count+1});
          p.grounded=true;p.velocityY=0;
          s.puff(x,s.terrain.anchorAt(x)-height,gold,6);
          sound('turn-lock');
        }
        break;
      }
      case 'perch':
        if(ms>=perch)this.drop(g,base);
        break;
      case 'dive':{
        const t=clamp(ms/dive),end=this.target(g);
        p.x=mix(x,Math.max(x,end.x-65),t*t);
        height=base*(1-t*t)+16*4*t*(1-t);
        p.velocityY=2*t*base*1000/dive;
        if(!a.slash&&ms>=dive-155){
          g.ladder={...a,slash:true};
          s.swing();
        }
        if(t===1)return this.finish(g,true);
        break;
      }
      case 'fall':{
        const t=clamp(ms/fall);
        height=a.height*(1-t*t);
        p.velocityY=2*t*a.height*1000/fall;
        if(t===1)return this.finish(g,false);
        break;
      }
    }
    p.y=s.terrain.anchorAt(p.x)-height;
  }

  finish(g,won){
    const s=this.s,p=s.player,n=g.ladder.count;
    p.y=s.terrain.anchorAt(p.x);p.velocityY=0;p.grounded=true;p.jumpAgeMs=0;
    delete g.ladder;
    g.ms=0;
    if(!won){
      if(g.arena)this.f.startMeasure(g);
      else g.phase='recover';
      return;
    }
    const {x,y}=this.target(g);
    if(g.arena){
      p.ladderHits=(p.ladderHits||0)+1;
      this.f.hitKeeper(g,x,y);
    }else{
      g.phase='passage';g.standX=g.anchor+27;
      s.coinCount+=n;s.goldCollected+=n;p.ladderGold=(p.ladderGold||0)+n;
      s.puff(x,y,gold,16);
      s.trailCounter('seal-break','Bolt Ladder · +'+n+' Gold');
    }
  }

  prompt(g){
    const s=this.s,a=g?.ladder;
    if(!a){
      if(g?.gatehouse&&(g.court===1&&g.phase==='struck'||g.court===3&&g.phase==='passing'))
        return {text:'At the doors · Down + Shoot'};
      if(!this.offer(g))return;
      if(s.player.sliding&&s.player.holdSlide)return {text:'Shoot · Bolt Ladder',control:'crossbow'};
      if(!g.arena&&!s.player.sliding&&g.ms<820)return {text:'Slide + Shoot · Bolt Ladder',control:'slide'};
      return;
    }
    const dir=direction(a),arrow=dir==='U'?'Shoot on the rise':dir==='D'?'Shoot on the way down':'Shoot when boots turn gold';
    switch(a.stage){
      case 'leap':{
        const {lit,past}=aim(a,g.ms);
        if(lit)return {text:'Shoot now · plant bolt',control:'crossbow'};
        return {text:past?'Rung missed':arrow};
      }
      case 'launch':return {text:arrow};
      case 'catch':return {text:'Bolt set · '+(a.count+1)+' / '+a.path.length};
      case 'perch':
        if(ready(a))return {text:g.arena?'Cut · break the shield':'Cut · take '+a.count+' Gold',control:'attack'};
        return g.arena?{text:'Up · climb to '+a.path.length,control:'jump'}:
          {text:'Cut for '+a.count+' Gold or Jump',control:'jump'};
      case 'dive':return {text:'Bolt Ladder · dive'};
      case 'fall':return {text:g.arena?'Shield holds':'Rungs lost'};
    }
  }

  hide(){this.fx?.setVisible(false);}

  draw(g){
    const s=this.s,p=s.player,a=g?.ladder;
    if(!a)return this.hide();
    this.fx??=s.add.graphics().setDepth(15.5);
    const fx=this.fx.setVisible(true).clear(),x=this.startX(g),floor=s.terrain.anchorAt(x);
    const rack=x+66,end=this.target(g),ms=g.ms;
    const falling=a.stage==='fall',diving=a.stage==='dive',leaping=a.stage==='leap';
    const n=a.path.length,level=i=>floor-spacing*i;
    const {lit,barred}=aim(a,ms),hot=leaping&&lit,closed=leaping&&barred;
    const c=falling||closed?red:hot||diving?gold:mint;
    const top=level(n)-24;
    // Each socket is riveted to the gate or to the Keeper's shield. The
    // tooth, the arrow underfoot and the sight share one vertical scale.
    fx.lineStyle(6,ink).lineBetween(rack,top+14,end.x,end.y);
    fx.lineStyle(2,brass).lineBetween(rack,top+14,end.x,end.y);
    fx.fillStyle(ink).fillRoundedRect(rack-10,top,20,floor-top,5);
    fx.fillStyle(iron).fillRect(rack-6,top+4,12,floor-top-4);
    for(const d of [-1,1]){
      fx.lineStyle(2,brass).lineBetween(rack+7*d,top+6,rack+7*d,floor);
      fx.fillStyle(brass).fillCircle(rack+6*d,top+6,2);
    }
    const plunger=a.stage==='launch'?clamp(ms/launch):1;
    bolt(fx,x,rack,floor-3,plunger,mint);
    for(let i=1;i<=n;i++){
      const y=level(i),pinned=i<=a.count,next=i===a.count+1;
      const color=falling?red:pinned?gold:next?c:brass;
      if(next&&leaping){
        fx.fillStyle(ink,.96).fillRoundedRect(rack-27,y-22,54,44,8);
        fx.fillStyle(color,hot?.44:.16).fillRoundedRect(rack-25,y-20,50,40,6);
        for(const d of [-1,1]){
          fx.lineStyle(3,color).lineBetween(rack-22,y+21*d,rack+22,y+21*d);
          fx.fillStyle(color).fillTriangle(rack+22*d,y-7,rack+22*d,y+7,rack+14*d,y);
        }
      }
      fx.fillStyle(ink).fillCircle(rack,y,14);
      fx.lineStyle(2,color).strokeCircle(rack,y,12);
      if(next&&closed){
        for(const d of [-1,1])fx.lineStyle(3,red).lineBetween(rack-6,y+6*d,rack+6,y-6*d);
      }else if(pinned||next&&a.stage==='catch'){
        const t=pinned?1:clamp(ms/135);
        const dy=falling?48*(ms/fall)**2:diving?50*(ms/dive)**2:0;
        bolt(fx,x,rack,y+dy,t,color);
        if(!falling&&!diving)fx.fillStyle(white).fillCircle(rack,y,3);
      }else{
        const d=a.path[i-1]==='D'?1:-1;
        if(a.path[i-1]==='*'||hot)fx.fillStyle(hot?white:color).fillCircle(rack,y,5);
        else fx.lineStyle(3,color).beginPath().moveTo(rack-6,y-3*d).lineTo(rack,y+4*d).lineTo(rack+6,y-3*d).strokePath();
      }
    }
    if(leaping){
      const y=p.y;
      fx.lineStyle(6,ink).lineBetween(x-15,y,x+20,y);
      fx.lineStyle(3,c).lineBetween(x-15,y,x+20,y);
      for(let i=25;i<51;i+=8)fx.fillStyle(c).fillCircle(x+i,y,hot?2.8:1.8);
      if(hot)fx.lineStyle(2,gold).strokeEllipse(x,y-4,44,14);
    }
    if(a.stage==='perch'){
      const y=p.y+10;
      fx.lineStyle(6,ink).lineBetween(x-21,y,x+27,y);
      fx.lineStyle(3,ms>perch*.75?red:mint).lineBetween(x-21,y,x-21+48*(1-ms/perch),y);
    }
    if(diving||a.stage==='perch'&&(!g.arena||ready(a))){
      const t=diving?clamp(ms/dive):0;
      const sx=x+19,sy=level(a.count)-42;
      for(let i=0;i<13;i++){
        const q=i/13;
        fx.fillStyle(gold,.86).fillCircle(mix(sx,end.x,q),mix(sy,end.y,q*q),1.8);
      }
      if(diving){
        fx.lineStyle(6,gold,.66).lineBetween(sx,sy,mix(sx,end.x,t),mix(sy,end.y,t*t));
        fx.lineStyle(2,white).lineBetween(sx,sy,mix(sx,end.x,t),mix(sy,end.y,t*t));
      }
      fx.lineStyle(5,ink).strokeCircle(end.x,end.y,17);
      fx.lineStyle(3,gold).strokeCircle(end.x,end.y,17);
      for(const d of [-1,1])fx.lineStyle(3,white).lineBetween(end.x-7,end.y+7*d,end.x+7,end.y-7*d);
    }
  }
}

function bolt(fx,x,rack,y,t,color){
  const tip=mix(x+7,rack,t);
  fx.lineStyle(9,ink).lineBetween(tip-85,y+3,tip,y+3);
  fx.lineStyle(5,color).lineBetween(tip-85,y+3,tip,y+3);
  fx.lineStyle(1.5,white).lineBetween(tip-81,y+1,tip,y+1);
  fx.fillStyle(color).fillTriangle(tip+9,y+3,tip-6,y-4,tip-6,y+10);
  for(let i=0;i<3;i++)fx.lineStyle(2,brass).lineBetween(tip-85+i*4,y-1,tip-81+i*4,y+7);
}
