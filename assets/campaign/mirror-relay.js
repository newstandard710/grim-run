// The first mirror selects a row. Both violet mirrors turn together, so
// crossing to the other row keeps the slope of the outgoing beam.
const burn=320,recoil=410;
const ink=0x18132c,amber=0xffb34b,violet=0xce9cff,mint=0x68fce5,pearl=0xfff7dc,red=0xff665f;
const sound=id=>window.GRIM_ACTION_AUDIO?.play(id);
const lane=a=>(a.lower?2:0)+Number(a.down);
const spent=(a,i)=>!!(a.mask&(1<<i));
const shield=a=>a.count<3?-1:a.count-1-Math.floor(a.ms/a.period)%a.count;
const sign=(a,down)=>down!==a.invert?1:-1;

export class MirrorRelay {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  // A quick Slide belongs to this specific standing shot. A second Shoot
  // that already requested Shardflight wins, and a stray bolt never arms it.
  slide(){
    const s=this.s;
    if(!this.f.campaign.mirrorRelay||s.graveRush)return false;
    const bolt=s.bullets.find(v=>!v.dead&&v.kind==='prism'&&/^(hook|wick)-/.test(v.campaignTarget));
    if(!bolt)return this.begin();
    if(bolt.launchShard)return false;
    bolt.relay=true;
    return true;
  }

  // Two quick thumb presses may precede the actual hook contact.
  queueCut(){
    const bolt=this.s.bullets.find(v=>!v.dead&&v.kind==='prism'&&v.relay);
    if(!bolt)return false;
    bolt.firstTurn=true;
    return true;
  }

  begin(){
    const s=this.s,p=s.player,c=this.f.campaign,b=c.guardian;
    if(!c.mirrorRelay||!this.f.flight.offered())return false;
    const count=b?Math.min(b.hp,c.hard?4:3):p.nextPrism===1?1:p.nextPrism===2?2:4;
    p.relay={count,invert:!!(b&&b.cycle%2),lower:true,down:false,lit:false,
      ms:0,charge:0,mask:0,hits:0,period:c.hard?850:1050,limit:count<3?5100:c.hard?6100:7100};
    if(b){b.phase='relay';b.ms=0;}
    else{p.prismPhase='relay';p.prismMs=0;}
    sound('glass-link');
    s.refreshTrailFeedback();
    return true;
  }

  turn(cut){
    const p=this.s.player,a=p.relay;
    if(a.closed!=null||(!cut&&a.count===1))return false;
    p.relay={...a,charge:0,lit:a.lit||cut,lower:cut?!a.lower:a.lower,down:cut?a.down:!a.down};
    sound(cut?'hook-cut':'prism-open');
    this.s.refreshTrailFeedback();
    return true;
  }

  cue(){
    const a=this.s.player.relay,i=lane(a);
    if(a.closed!=null)return {text:a.hits?'':'Miss · dodge the beam'};
    if(!a.lit)return {text:'Cut to turn the gold mirror',control:'attack',priority:true,option:'Keep light on a gem'};
    const option=a.count===1?'':'Cut · row    Shoot · angle';
    if(i<a.count&&!spent(a,i))return {text:shield(a)===i?'Shield · wait or switch':'Stay on the gem',option,priority:true};
    const same=(i^1)<a.count&&!spent(a,i^1);
    return {text:same?'Shoot to tilt violet':'Cut to switch rows',option,priority:true,control:same?'crossbow':'attack'};
  }

  step(dt){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    // Rewind and the suspended run may share the previous frame.
    const a=p.relay={...p.relay},i=lane(a);
    while(dt>0&&a.closed==null){
      // Split on shutter edges so a slow frame can't burn through a shield.
      const next=(Math.floor(a.ms/a.period)+1)*a.period;
      const live=a.lit&&i<a.count&&!spent(a,i)&&shield(a)!==i;
      const t=Math.min(dt,next-a.ms,a.limit-a.ms,live?burn-a.charge:Infinity);
      dt-=t;a.ms+=t;
      if(live)a.charge+=t;
      if(a.charge>=burn){
        a.mask|=1<<i;a.hits++;a.charge=0;a.last=i;a.hitAt=a.ms;
        if(b){
          b.hp--;p.relayDamage=(p.relayDamage||0)+1;
          s.trailCounter(b.hp?'guardian-prism-crack':'guardian-prism-break','Mirror Relay · −1 HP');
        }else{
          s.coinCount++;s.goldCollected++;p.relayGold=(p.relayGold||0)+1;
          s.trailCounter('glass-split','Mirror Relay · +1 Gold');
        }
      }
      if(a.hits===a.count||a.ms>=a.limit){
        a.closed=a.ms;
        if(!a.hits)sound('flock-miss');
      }
    }
    if(a.closed==null)return;
    a.ms+=dt;
    if(a.ms-a.closed<recoil)return;
    delete p.relay;
    if(b){
      b.ms=0;b.phase=!b.hp?'fall':a.hits?'struck':'align';
      if(!a.hits)sound(b.high?'guardian-prism-lift':'guardian-prism-lower');
    }else if(a.hits){
      p.prismPhase=null;p.prismMs=0;
    }else{
      p.shardRecovery=true;
      this.f.warnRoad(p.prismHigh);
      p.prismMs=this.f.warningMs-900;
    }
  }

  draw(g,target){
    const s=this.s,p=s.player,a=p.relay,i=lane(a);
    const scale=Math.min(1.23,s.width/330,s.height/344);
    const x=s.cameraX+s.width*.5,y=Math.max(s.renderCameraY+113+66*scale,
      s.terrain.anchorAt(p.x)-66*scale-(s.height>500?226:26));
    const dest=k=>({x:112,y:sign(a,k>=2)*42+(a.count===1||k>=2&&a.count<3?0:sign(a,!!(k%2))*22)});
    const on=a.closed==null,dy=sign(a,a.lower)*42;
    const age=a.last==null?Infinity:a.ms-a.hitAt;
    if(on){
      const ax=x-132*scale,ay=y;
      g.lineStyle(3,ink,.85).lineBetween(p.x+22,s.feetY-52,ax,ay);
      g.lineStyle(1.5,mint,.85).lineBetween(p.x+22,s.feetY-52,ax,ay);
      g.save().translateCanvas(x,y).scaleCanvas(scale,scale);
      const rim=[[-142,-54],[-114,-84],[116,-84],[142,-57],[142,57],[116,84],[-114,84],[-142,54]]
        .map(([x,y])=>({x,y}));
      g.fillStyle(ink,.79).fillPoints(rim,true);
      g.lineStyle(1.5,violet,.74).strokePoints(rim,true);
      const left=1-a.ms/a.limit;
      g.lineStyle(4,left<.24?red:mint).lineBetween(-112,-84,-112+224*left,-84);
      // Dim paths show the other exits even before a mirror turns.
      for(let k=0;k<a.count;k++){
        const h=sign(a,k>=2)*42,end=dest(k);
        g.lineStyle(1.5,violet,.49).lineBetween(-83,0,-83,h).lineBetween(-83,h,0,h).lineBetween(0,h,end.x,end.y);
      }
      const end=dest(i);
      const path=[{x:-133,y:0},{x:-83,y:0}];
      if(a.lit)path.push({x:-83,y:dy},{x:0,y:dy},end);
      g.lineStyle(9,mint,s.reducedFlashes?.09:.23).strokePoints(path,false);
      g.lineStyle(4,mint).strokePoints(path,false);
      g.lineStyle(1.6,pearl).strokePoints(path,false);
      for(const lower of [false,true]){
        const h=sign(a,lower)*42;
        mirror(g,-83,h,Math.sign(h)*Math.PI/4,mint,8);
        if(a.count>1&&(!lower||a.count>2))mirror(g,0,h,Math.atan2(sign(a,a.down)*22,112)/2,violet,19);
      }
      mirror(g,-83,0,Math.sign(dy)*Math.PI/4,amber,19);
      for(let k=0;k<a.count;k++){
        const d=dest(k);
        if(spent(a,k)){
          g.lineStyle(2,mint,.7).strokeCircle(d.x,d.y,8);
          g.lineStyle(2,pearl).beginPath().moveTo(d.x-4,d.y).lineTo(d.x-1,d.y+3).lineTo(d.x+5,d.y-4).strokePath();
          continue;
        }
        const blocked=shield(a)===k;
        g.save().translateCanvas(d.x,d.y);
        g.fillStyle(ink).fillCircle(0,0,17);
        g.lineStyle(2,blocked?red:amber,.8).strokeCircle(0,0,16);
        g.fillStyle(amber).fillTriangle(0,-13,10,0,0,13).fillTriangle(0,-13,-10,0,0,13);
        g.fillStyle(0xb35934).fillTriangle(-10,0,0,2,0,13);
        g.fillStyle(pearl).fillTriangle(-10,0,0,-13,4,-2);
        if(blocked){
          g.lineStyle(5,ink).lineBetween(-8,-8,8,8).lineBetween(-8,8,8,-8);
          g.lineStyle(3,red).lineBetween(-8,-8,8,8).lineBetween(-8,8,8,-8);
        }
        if(blocked||k===i&&a.charge){
          const t=blocked?1-(a.ms%a.period)/a.period:a.charge/burn;
          g.lineStyle(3,blocked?red:mint).beginPath().arc(0,0,19,-Math.PI/2,Math.PI*(2*t-.5)).strokePath();
        }
        g.restore();
      }
      g.restore();
    }
    if(age<recoil){
      const d=dest(a.last),u=x+d.x*scale,v=y+d.y*scale,t=age/recoil;
      g.lineStyle(3,amber,1-t).strokeCircle(u,v,s.reducedMotion?17:10+t*40);
      g.lineStyle(s.reducedFlashes?2:5,pearl,1-t).lineBetween(u,v,target.x,target.y);
      g.lineStyle(3,mint,1-t).strokeCircle(target.x,target.y,s.reducedMotion?22:13+34*t);
    }
  }
}

function mirror(g,x,y,angle,color,r){
  g.save().translateCanvas(x,y).rotateCanvas(angle);
  g.fillStyle(ink).fillCircle(0,0,r+2);
  g.lineStyle(1.5,color,.82).strokeCircle(0,0,r);
  g.lineStyle(6,color).lineBetween(-r,0,r,0);
  g.lineStyle(2,pearl).lineBetween(-r,-1,r,-1);
  g.restore();
}
