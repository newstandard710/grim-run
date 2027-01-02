// A shade is safe once it crosses the hanging chain. One bolt can knock
// the hound all the way back to the cage, so a later shot buys more time.
const gates={2:1,4:2,5:3};
const crossings=[null,[1400],[1340,2620],[1120,2010,3530],[1000,1760,2550,3840]];
const jaws=[0,2660,2120,2400,2600];
const release=300,impact=125,finish=640;
const ink=0x171323,slate=0x493950,brass=0xbf8554,mint=0x73ffde,teal=0x157984;
const gold=0xffc246,white=0xfff1ca,red=0xff5448;
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);
const clamp=v=>Math.max(0,Math.min(1,v));
const mix=(a,b,t)=>a+(b-a)*t;
const crossed=(a,t)=>crossings[a.n].filter(at=>at<=t).length;
const sprint=a=>release+.9*(jaws[a.n]-release);
const deadline=a=>a.shot==null?jaws[a.n]:a.shot+sprint(a);
const travel=at=>Math.min(1220,at-release);
const allAt=a=>crossings[a.n][a.n-1];
// Mark the part of the track that leaves a readable final Cut, including on Hard.
const mark=a=>allAt(a)+590-sprint(a);
const aim=(a,t)=>a.n>1&&a.shot==null&&t>=mark(a);
function distance(a,t){
  const approach=at=>clamp((jaws[a.n]-at)/(jaws[a.n]-release));
  if(a.shot==null||t<=a.shot)return approach(t);
  const elapsed=t-a.shot;
  if(elapsed<release)return mix(approach(a.shot),1,1-(1-clamp((elapsed-75)/(release-75)))**2);
  return clamp((deadline(a)-t)/(sprint(a)-release));
}

export class SoulRescue {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  offer(g){
    const s=this.s,p=s.player;
    if(!g||!this.f.campaign.soulRescue||!s.gunUnlocked||s.gunCooldownMs>0||s.graveRush||
       !p.grounded||p.sliding||p.holdSlide||p.attackMs||p.onSoulPlatform||p.hp<=0||p.sawFlight||
       s.bullets.some(b=>!b.dead&&b.campaignTarget))return;
    // Only gates without an hourglass. A crouching shot still plants a ladder.
    if(!g.gatehouse)return g.phase==='arrival'?gates[g.index]:undefined;
    if(!g.arena||g.phase!=='doors'||this.f.fraction(g,p.x)>.38||g.facing!==1)return;
    return g.court===2?2:this.f.campaign.hard?4:3;
  }

  // A rewind frame owns its gate and the nested chase. Never write into an
  // older frame, even when input arrives between two simulation steps.
  write(g,a){
    if(!g.arena)g=this.s.player.gate={...g};
    g.rescue=a;
    return g;
  }

  fire(){
    const s=this.s,p=s.player;
    p.visualFireMs=window.GRIM_COMBAT_ART?.FIRE_MS||180;
    p.visualShotMotion=s.combatArt?.shotReady===true;
    s.motionArt?.rising?.acceptBow();
    sound('bow-shot');
  }

  start(g){
    const n=this.offer(g);
    if(!n)return false;
    g=this.write(g,{n,pace:this.f.campaign.hard?.88:1});
    g.phase='rescue';g.ms=0;
    this.fire();
    return true;
  }

  repel(g){
    const a=g.rescue,t=g.ms/a.pace;
    if(a.n===1||a.end!=null||a.shot!=null||t<1000)return false;
    this.write(g,{...a,shot:t});
    this.fire();
    return true;
  }

  cut(g){
    const a=g.rescue,t=g.ms/a.pace;
    if(a.end!=null||t<release)return;
    // Commit the visible count immediately. A late shade cannot slip into
    // the reward during the swing, nor can the jaws steal a last-frame Cut.
    this.write(g,{...a,end:g.ms,saved:crossed(a,t)});
    this.s.swing();
  }

  advance(g){
    const s=this.s,p=s.player,a=g.rescue,t=g.ms/a.pace;
    if(a.end==null){
      if(t>=deadline(a)){
        g.rescue={...a,end:g.ms,saved:0,caught:true};
        sound('fracture-miss');
        return;
      }
      if(t>=release&&!a.open){g.rescue={...a,open:true};sound('bell-snap');}
      if(a.shot!=null&&!a.hit&&t>=a.shot+75){
        g.rescue={...g.rescue,hit:true};
        sound('turn-impact');
      }
      const n=crossed(a,t);
      if(n>(a.safe||0)){
        g.rescue={...g.rescue,safe:n};
        sound(n===a.n?'turn-gold':'fracture-store');
      }
      return;
    }
    const age=g.ms-a.end;
    if(age>=impact&&!a.caught&&!a.cut){
      g.rescue={...a,cut:true};
      s.puff(p.x+61,p.y-88,a.saved?gold:red,8);
      sound(a.saved?'wraith-cut':'fracture-miss');
    }
    if(age<finish)return;
    delete g.rescue;
    g.ms=0;
    if(g.arena){
      if(a.saved!==a.n)return this.f.startMeasure(g);
      p.rescueHits=(p.rescueHits||0)+1;
      const l=this.f.lantern(g);
      this.f.hitKeeper(g,l.x,l.y);
    }else if(a.saved){
      g.phase='passage';g.standX=g.anchor+27;
      s.coinCount+=a.saved;s.goldCollected+=a.saved;
      p.rescueGold=(p.rescueGold||0)+a.saved;
      s.puff(g.anchor,s.terrain.anchorAt(g.anchor)-83,gold,14);
      s.trailCounter('seal-break','Soul Rescue · +'+a.saved+' Gold');
    }else g.phase='recover';
  }

  prompt(g){
    const a=g?.rescue;
    if(!a){
      const s=this.s,p=s.player,i=p.nextGate||0;
      if(!g&&gates[i]&&!s.graveRush&&!p.trailWarning&&
        s.forestRoute?.gates?.[i]-p.x<s.speed*1.35)return {text:'At the gate · stand + Shoot'};
      return;
    }
    const t=g.ms/a.pace,n=a.safe||0,count=n+' / '+a.n;
    if(a.caught)return {text:'The hound caught up'};
    if(a.end!=null){
      if(!a.saved)return {text:'Too soon · no shades'};
      return {text:g.arena&&a.saved<a.n?'Shield holds · '+count:'Rescued · '+count};
    }
    if(n===a.n)return {text:'Cut now · '+count,control:'attack'};
    if(aim(a,t)){
      const text=n&&!g.arena?'Cut for '+n+' · Shoot for '+a.n:'Shoot the hound · '+count;
      return {text,control:'crossbow'};
    }
    if(a.shot!=null&&deadline(a)<=allAt(a))
      return {text:g.arena?'Shot too early':n?'Cut to save '+count:'Watch the chain',control:n&&!g.arena?'attack':''};
    if(a.shot!=null||a.n===1)return {text:'Let them cross · '+count};
    if(n&&!g.arena)return {text:'Cut for '+n+' or wait for gold'};
    return {text:'Shoot on gold · '+count};
  }

  hide(){this.fx?.setVisible(false);}

  draw(g){
    const s=this.s,p=s.player,a=g?.rescue;
    if(!a&&!this.offer(g))return this.hide();
    this.fx??=s.add.graphics().setDepth(15.6);
    const fx=this.fx.setVisible(true).clear();
    const seal=g.arena?this.f.lantern(g):{x:g.anchor,y:s.terrain.anchorAt(g.anchor)-83};
    if(!a){
      fx.fillStyle(ink).fillCircle(seal.x,seal.y,18);
      fx.lineStyle(2,mint).strokeCircle(seal.x,seal.y,17);
      shade(fx,seal.x,seal.y,mint);
      return;
    }
    const x=p.x+61,y=p.y,ms=a.end??g.ms,t=ms/a.pace;
    const age=g.ms-ms,breakT=clamp((age-impact)/(finish-impact));
    // Keep the mouth of the cage clear of both touch columns. Encounter
    // coordinates are fractions, so changing aspect ratio cannot move a hit.
    const right=s.cameraX+s.width-(s.width>s.height?Math.min(148,s.width*.20):12);
    const span=Math.max(72,Math.min(268,right-x-35));
    const to=u=>x+span*u;
    const mouth=to(distance(a,t)),hot=aim(a,t)&&a.end==null;
    const live=a.safe>0&&(!g.arena||a.safe===a.n)&&!a.caught,edge=a.caught?red:live?gold:mint;
    if(t<release){
      bolt(fx,p.x+25,y-60,seal.x,seal.y,clamp(t/210));
      fx.lineStyle(3,mint,1-t/release).strokeCircle(seal.x,seal.y,12+29*t/release);
      return;
    }
    const rail=y-31,sky=y-119;
    // A higher escape route for the shades and a lower track for the hound.
    fx.lineStyle(8,ink).lineBetween(x,rail,to(1)+26,rail);
    fx.lineStyle(2,brass).lineBetween(x,rail,to(1)+26,rail);
    if(a.n>1&&a.shot==null){
      const notch=to(distance(a,mark(a)));
      fx.lineStyle(4,gold).lineBetween(x,rail,notch,rail);
      fx.fillStyle(gold).fillTriangle(notch-5,rail+10,notch+5,rail+10,notch,rail+2);
    }
    fx.fillStyle(ink,.89).fillRoundedRect(to(1)-11,sky-19,32,rail-sky+14,12);
    fx.lineStyle(2,brass).strokeRoundedRect(to(1)-11,sky-19,32,rail-sky+14,12);
    // Show the prisoners still waiting to emerge, even in the gap before
    // the last shade. Waiting and escaping shades use the same timetable.
    let queued=0;
    for(const at of crossings[a.n]){
      if(at-t>travel(at)){
        const cy=sky+6+queued++*18;
        fx.fillStyle(teal).fillCircle(to(1)+5,cy,8);
        fx.fillStyle(mint).fillCircle(to(1)+5,cy,6);
        for(const d of [2,7])fx.fillStyle(ink).fillEllipse(to(1)+d,cy,2,4);
      }
    }
    for(let i=0;i<3;i++)fx.fillStyle(brass,.73).fillRect(to(1)-5+i*10,sky-9,2,55);
    fx.lineStyle(5,ink).lineBetween(x,sky,to(1),sky);
    fx.lineStyle(1.5,teal).lineBetween(x,sky,to(1),sky);
    for(let i=0;i<12;i++){
      const d=i<6?-1:1,cx=x+d*breakT*breakT*32,cy=y-144+i*10+d*breakT*59;
      fx.lineStyle(4,ink,1-breakT).strokeEllipse(cx,cy,i%2?5:9,12);
      fx.lineStyle(2,edge,1-breakT).strokeEllipse(cx,cy,i%2?5:9,12);
    }
    if(live&&!a.cut){
      fx.fillStyle(ink).fillCircle(x,y-88,13);
      fx.lineStyle(2,gold).strokeCircle(x,y-88,13);
      for(const d of [-1,1])fx.lineStyle(3,white).lineBetween(x-6,y-88+d*6,x+6,y-88-d*6);
    }
    for(const [i,at] of crossings[a.n].entries()){
      const u=(at-t)/travel(at);
      if(u>1)continue;
      const q=clamp((t-at)/380),cx=mix(to(clamp(u)),p.x-19-i*20,q);
      const cy=sky-18*Math.sin(q*Math.PI)+(s.reducedMotion?0:3*Math.sin(t*.009+i));
      shade(fx,cx,cy-(u<=0?1:-1)*breakT*66,u<=0?gold:mint);
    }
    const throwBack=a.saved&&(!g.arena||a.saved===a.n);
    const pos=mix(mouth,throwBack?seal.x:x,breakT);
    const height=mix(rail-13,throwBack?seal.y:rail-13,breakT)-Math.sin(breakT*Math.PI)*45;
    hound(fx,pos,height,hot,s.reducedMotion?0:Math.sin(t*.022));
    if(a.shot!=null&&t-a.shot<release){
      bolt(fx,p.x+26,y-59,mouth+10,rail-14,clamp((t-a.shot)/75));
      fx.lineStyle(3,gold,1-(t-a.shot)/release).strokeCircle(mouth+10,rail-14,22);
    }
    if(a.cut&&throwBack){
      fx.lineStyle(6,gold,.7).lineBetween(x,y-88,pos,height);
      fx.lineStyle(2,white).lineBetween(x,y-88,pos,height);
    }
  }
}

function bolt(fx,x,y,tx,ty,t){
  const u=mix(x,tx,t),v=mix(y,ty,t);
  fx.lineStyle(6,ink).lineBetween(x,y,u,v);
  fx.lineStyle(3,mint).lineBetween(x,y,u,v);
  fx.fillStyle(white).fillTriangle(u+7,v,u-4,v-5,u-4,v+5);
}

function shade(fx,x,y,c){
  fx.fillStyle(ink).fillCircle(x,y-2,11);
  fx.fillStyle(c).fillCircle(x,y-2,9);
  fx.fillTriangle(x-9,y,x+8,y,x+12,y+10).fillTriangle(x-9,y,x+5,y,x-6,y+11);
  fx.fillStyle(white).fillEllipse(x-3,y-3,10,12);
  for(const d of [-6,-1])fx.fillStyle(ink).fillEllipse(x+d,y-3,2.6,5);
}

function hound(fx,x,y,hot,stride){
  const c=hot?gold:red;
  // The snout, not the center of the sprite, marks contact with the chain.
  fx.fillStyle(ink).fillTriangle(x+28,y-8,x+46,y-16,x+35,y+1);
  fx.fillStyle(c).fillTriangle(x+32,y-9,x+46,y-16,x+38,y-9);
  fx.fillStyle(ink).fillEllipse(x+24,y-3,33,21);
  fx.fillStyle(slate).fillEllipse(x+24,y-4,29,16);
  for(const d of [11,32]){
    const step=stride*(d===11?7:-7);
    fx.lineStyle(6,ink).lineBetween(x+d,y,x+d+step,y+13);
    fx.lineStyle(2,c).lineBetween(x+d+step-4,y+13,x+d+step+2,y+13);
  }
  for(let i=0;i<3;i++){
    const u=x+21+6*i;
    fx.fillStyle(ink).fillTriangle(u-5,y-9,u+5,y-17+i*2,u+1,y+2);
    fx.lineStyle(1.6,c).lineBetween(u-4,y-8,u+4,y-16+i*2);
  }
  fx.fillStyle(ink).fillTriangle(x+7,y-8,x+22,y-25,x+23,y-2);
  fx.fillStyle(c).fillTriangle(x+10,y-8,x+20,y-21,x+18,y-9);
  fx.fillStyle(ink).fillRoundedRect(x-1,y-7,22,15,4).fillCircle(x+14,y-6,10);
  fx.fillStyle(c).fillTriangle(x,y-5,x+18,y-14,x+13,y+1);
  fx.fillStyle(ink).fillTriangle(x+5,y-6,x+16,y-10,x+11,y-3);
  fx.fillStyle(white).fillEllipse(x+10,y-6,4.5,2.7);
  fx.lineStyle(2,c).lineBetween(x+1,y+6,x+14,y+7);
  for(let i=0;i<3;i++)fx.fillTriangle(x+5*i,y,x+4+5*i,y,x+1+5*i,y+5);
  if(hot){
    fx.lineStyle(5,ink).strokeCircle(x+13,y-4,22);
    fx.lineStyle(2.5,gold).strokeCircle(x+13,y-4,22);
    fx.fillStyle(gold).fillTriangle(x+6,y-35,x+20,y-35,x+13,y-27);
  }
}
