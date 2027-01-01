import {marked} from './frost-bolt.js?v=15a99760760d';

const ink=0x190f21,gold=0xffce54,white=0xfff2cb,mint=0x73ffdb,fire=0xff613a,wing=0x544263;
const play=(name,pan=0)=>window.GRIM_ACTION_AUDIO?.play(name,pan);
const clamp=t=>Math.min(1,Math.max(0,t));
const sweep=490,impact=310,recover=160;
const names=['left','up','right'];
// Lift the side dives clear of the player's thumb on compact screens.
const angle=side=>-Math.PI/2+side*1.16;
const approach=a=>(a.index?650:1050)+(a.index===1&&a.count>=3?530:0);
const side=a=>a.pattern[a.index];
const feint=a=>a.index===1&&a.count>=3&&a.ms<530;
const ready=a=>a.ms>=approach(a)&&a.at==null;
const aim=s=>s.ui.holdSources.jump.size?0:s.ui.arenaDirection||null;

export class RavenGuard {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  standing(){
    const s=this.s,p=s.player;
    return p.grounded&&!p.sliding&&!p.holdSlide&&!p.onSoulPlatform&&!p.attackMs&&!s.graveRush;
  }

  // Reserve only a marked standing shot. Changing stance during its flight
  // cannot turn Skyfire or Frost Bolt into a call, even after a reload.
  lock(bolt){
    const b=this.f.campaign.guardian;
    if(this.standing()&&marked(this.f,b)&&!b?.ravenTried&&/^(wraith-|keeper-coal-)/.test(bolt.campaignTarget))
      bolt.callRavens=true;
  }

  quench(bolt){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    if(!this.standing()||(b?b.phase!=='surface':p.ashPhase))return;
    p.ravenUntil=s.elapsed+.75;
    if(bolt.callQueued)this.call();
    s.refreshTrailFeedback();
  }

  offered(){
    const s=this.s,b=this.f.campaign.guardian,p=s.player;
    return p.ravenUntil>s.elapsed&&this.standing()&&(b?b.phase==='surface':!p.ashPhase);
  }

  cut(){
    const s=this.s,p=s.player,a=p.ravens;
    if(!a){
      const bolt=s.bullets.find(v=>!v.dead&&v.kind==='ember'&&v.callRavens);
      if(bolt&&this.standing()){bolt.callQueued=true;return true;}
      if(!this.offered())return false;
      this.call();
      return true;
    }
    // One swing per bird. A premature swing leaves the next dive playable.
    if(a.at!=null||a.ms<180)return true;
    const dir=aim(s);
    p.ravens={...a,at:a.ms,dir,early:!ready(a),hit:ready(a)&&dir===side(a)};
    play(p.ravens.hit?'wraith-cut':'cut',.6*dir);
    s.refreshTrailFeedback();
    return true;
  }

  call(){
    const s=this.s,p=s.player,c=this.f.campaign,b=c.guardian;
    const pattern=b?(b.cycle%2?[-1,0,1,-1]:[1,0,-1,1]):
      p.nextEmber===1?[1]:p.nextEmber===s.forestRoute.embers.length?[-1,0,1]:[0,-1];
    const count=b?Math.min(b.hp,c.hard?4:3):pattern.length;
    delete p.ravenUntil;
    p.ravens={pattern,count,index:0,ms:0,hits:0};
    if(b){
      delete b.pinReady;
      b.ravenTried=true;b.hot=-1;b.phase='ravens';b.ms=0;
      b.landing=this.f.fraction(b,this.f.hearth(b,b.source));
    }else{p.ashPhase='ravens';p.ashMs=0;}
    play('flock-rise',pattern[0]*.65);
    s.refreshTrailFeedback();
  }

  cue(){
    const s=this.s,p=s.player,a=p.ravens;
    if(!a){
      if(!p.nextEmber&&s.distance>=22&&!s.graveRush)return {text:'Stand · Shoot then Cut',priority:true};
      if(this.offered()||s.bullets.some(v=>v.callRavens&&!v.dead&&v.kind==='ember'&&!v.callQueued))
        return {text:'Cut · Call ravens',control:'attack',priority:true};
      return;
    }
    if(a.at!=null)return {text:a.hit?'Raven Guard ×'+(a.hits+Number(!a.paid)):a.early?'Too soon':'Miss',priority:true};
    if(feint(a))return {text:'Wait · Watch the turn',priority:true};
    const aligned=aim(s)===side(a),dir=names[side(a)+1];
    if(ready(a))return {text:aligned?'Cut now':'Aim '+dir+' + Cut',control:'attack',priority:true};
    return {text:aligned?'Cut on gold':'Point '+dir,priority:true};
  }

  step(dt){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    // Keep both sides of the cut and the impact immutable in Rewind.
    const a=p.ravens={...p.ravens,ms:p.ravens.ms+dt},start=approach(a);
    if(a.at==null){
      if(a.ms-dt<start&&a.ms>=start)play('bat-dive',side(a)*.7);
      if(a.ms<start+sweep)return;
      a.at=start+sweep;a.hit=false;
    }
    const age=a.ms-a.at;
    if(age<impact)return;
    if(!a.paid){
      a.paid=true;
      if(a.hit){
        a.hits++;
        if(b){
          b.hp--;p.ravenDamage=(p.ravenDamage||0)+1;
          const x=this.f.world(b,b.landing);
          s.puff(x,s.terrain.anchorAt(x)-64,gold,12);
        }else{
          p.ravenGold=(p.ravenGold||0)+1;s.coinCount++;s.goldCollected++;
          s.puff(p.x,p.y-53,gold,8);
        }
        play('coal-smash');
      }else play('flock-miss');
    }
    if(age<impact+recover)return;
    if(a.index+1<a.count){
      p.ravens={pattern:a.pattern,count:a.count,index:a.index+1,hits:a.hits,ms:age-impact-recover};
      play('flock-rise',.65*(feint(p.ravens)?a.pattern[2]:side(p.ravens)));
      return;
    }
    delete p.ravens;
    if(b){
      b.ms=0;b.hitValue=a.hits;
      b.phase=!b.hp?'fall':a.hits?'struck':'stoke';
      s.trailCounter(!b.hp?'guardian-cinder-fall':a.hits?'guardian-cinder-break':'guardian-cinder-bell',
        a.hits?'Raven Guard · −'+a.hits+' HP':'Miss · watch the throw');
    }else{
      p.ashPhase=null;
      s.trailCounter(a.hits?'flock-clear':'flock-miss',a.hits?'Raven Guard · +'+a.hits+' Gold':'Ravens escaped');
    }
  }
}

// The beak points along the flight path. Fold the outer feathers on a dive.
function raven(g,x,y,rotation,flap,lit){
  const rim=lit?0xff7a26:fire;
  g.save().translateCanvas(x,y).rotateCanvas(rotation);
  for(const d of [-1,1]){
    const tip=d*(21+flap*6);
    g.fillStyle(ink).fillTriangle(7,0,-18,tip,-10,d*2);
    g.fillStyle(wing).fillTriangle(1,d*2,-15,tip*.86,-9,d*4);
    g.lineStyle(2,ink).lineBetween(6,d*3,-18,tip);
    g.lineStyle(2,rim).lineBetween(-2,d*5,-13,tip*.83);
    for(let i=0;i<3;i++)g.fillStyle(ink).fillTriangle(-6,tip*(.8-i*.18),-22+i,tip*(.7-i*.21),-6,tip*(.4-i*.14));
    g.fillStyle(ink).fillTriangle(0,0,-20,d*7,-17,0);
  }
  g.fillStyle(ink).fillEllipse(-1,0,25,14).fillCircle(8,-2,9);
  g.fillStyle(ink).fillTriangle(11,-6,25,1,11,5);
  g.fillStyle(rim).fillTriangle(13,-3,22,1,13,3);
  g.lineStyle(2,white).lineBetween(6,-5,11,-3);
  g.restore();
}

export function drawRavens(g,f,b){
  const s=f.scene,p=s.player,a=p.ravens;
  if(!a)return;
  const x=p.x,y=p.y-57,start=approach(a),age=a.at==null?0:a.ms-a.at;
  const t=clamp(age/impact),turn=feint(a)?1-clamp((a.ms-240)/290):0;
  const theta=angle(turn?turn*a.pattern[2]:side(a));
  const dx=Math.cos(theta),dy=Math.sin(theta);
  const dive=clamp((a.ms-age-start)/sweep),lit=ready(a);
  const reach=Math.max(80,Math.min(128,x-s.cameraX-25,s.cameraX+s.width-x-25,y-s.renderCameraY-63));
  const radius=reach-(reach-80)*clamp((a.ms-age)/start)**2-30*dive;
  const sx=x+dx*radius,sy=y+dy*radius;
  const dir=a.at!=null?a.dir:aim(s);
  const col=lit?gold:mint;
  g.fillStyle(ink,.35).fillCircle(x,y,60);
  for(let i=-1;i<=1;i++){
    const u=angle(i),cx=x+Math.cos(u)*52,cy=y+Math.sin(u)*52;
    const active=dir===i;
    const c=active?col:white;
    g.save().translateCanvas(cx,cy).rotateCanvas(u);
    g.lineStyle(6,ink).lineBetween(-4,-6,3,0).lineBetween(3,0,-4,6);
    g.lineStyle(3,c).lineBetween(-4,-6,3,0).lineBetween(3,0,-4,6);
    g.restore();
  }
  if(dir!=null){
    const u=angle(dir),r=55+12*Math.sin(Math.PI*t);
    for(const [w,c] of [[10,ink],[6,a.at==null?col:a.hit?gold:fire],[2,white]])
      g.lineStyle(w,c).beginPath().arc(x,y,r,u-.68,u+.68).strokePath();
  }
  if(a.at==null){
    const r=lit?22:22+9*(1-clamp(a.ms/start));
    g.fillStyle(lit?gold:feint(a)?fire:0xffe9b3,.93).fillCircle(sx,sy,22);
    g.lineStyle(6,ink).strokeCircle(sx,sy,r).lineStyle(lit?4:2,lit?gold:feint(a)?fire:white).strokeCircle(sx,sy,r);
    raven(g,sx,sy,theta+Math.PI,s.reducedMotion?0:Math.sin(a.ms*.022),lit);
  }else if(t<1){
    const tx=a.hit?(b?f.world(b,b.landing):x):x-dx*85,ty=a.hit?(b?s.terrain.anchorAt(tx)-64:y):y-dy*72;
    const arc=a.hit?Math.sin(t*Math.PI)*37:0;
    const rx=sx+(tx-sx)*t,ry=sy+(ty-sy)*t-arc;
    if(a.hit){
      g.lineStyle(3,gold,1-t).strokeCircle(sx,sy,18+22*t);
      if(!s.reducedMotion)for(let i=0;i<8;i++){
        const v=i*Math.PI/4;
        g.fillStyle(i%2?gold:white,1-t).fillCircle(sx+Math.cos(v)*t*48,sy+Math.sin(v)*t*48,3);
      }
    }
    raven(g,rx,ry,Math.atan2(ty-sy,tx-sx),0,a.hit);
  }
  for(let i=0;i<a.count;i++){
    const u=x+(i-(a.count-1)/2)*15,v=y+39;
    g.fillStyle(ink).fillCircle(u,v,6).fillStyle(i<a.hits?gold:i<a.index?fire:white).fillCircle(u,v,i<a.hits?4:2);
  }
}
