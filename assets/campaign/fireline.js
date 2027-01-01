import {marked} from './frost-bolt.js?v=15a99760760d';

// The Reaper holds one end at shoulder height. The stolen coal lifts the
// other. A pair shares one fuse, so both hearts must be on the same line.
const ink=0x211527,fire=0xff6237,gold=0xffcc52,ivory=0xfff6cf,mint=0x82ffe3;
const climb=108, low=54, radius=16, burn=90, shatter=420;
const clamp=t=>Math.max(0,Math.min(1,t));
const mix=(a,b,t)=>a+(b-a)*t;
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);
const intro=a=>a.wave?260:850;
const limit=a=>intro(a)+(a.hard?2100:2550);
const pattern=a=>a.waves[a.wave];

function heights(a){
  const shape=pattern(a);
  if(shape==='near')return [1,0];
  if(shape==='both')return [1,1];
  if(shape==='pivot'){
    const turn=clamp((a.ms-intro(a)-810)/390);
    return [1,a.reverse?1-turn:turn];
  }
  return [0,1];
}

// Use the same local coordinates for collision and paint even on slopes,
// across a resize, and when fighting from the far side of the furnace.
export function lineTargets(s,a){
  const [near,far]=heights(a);
  const hand=clamp((s.terrain.anchorAt(s.player.x)-s.feetY)/climb);
  const hearts=(pattern(a)==='one'?[.78]:[.23,.77]).map(u=>{
    const height=mix(near,far,u);
    return {u,height,lit:Math.abs(mix(hand,a.lift,u)-height)*climb<=radius};
  });
  return {hand,hearts};
}

export class Fireline {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  ready(){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    if(!this.f.campaign.fireline||s.graveRush||p.sliding||p.holdSlide||p.airTuck||p.onSoulPlatform||
      s.bullets.some(v=>!v.dead&&v.kind==='ember'&&v.campaignTarget))return false;
    return b?b.hearthHunt&&b.phase==='latch'&&!b.lineTried&&!this.f.overHotGrate(b):marked(this.f,null);
  }

  cast(){
    const s=this.s,p=s.player,c=this.f.campaign,b=c.guardian;
    if(p.grounded||!this.ready())return;
    const reverse=!!(b&&b.cycle%2);
    const waves=b?[reverse?'near':'far',c.hard?'pivot':'both']:
      p.nextEmber===1?['one']:p.nextEmber===s.forestRoute.embers.length?['far','both']:['near'];
    const dir=b&&p.x>s.cameraX+s.width*.5?-1:1;
    const x=b?this.f.hearth(b,b.destination):this.f.ember().x;
    p.fireline={waves,wave:0,reverse,hard:!!(b&&c.hard),dir,ms:0,lift:0,contact:0,hits:0};
    if(b){
      // Surface across the furnace so the Keeper never hides the player's hand.
      b.landing=this.f.fraction(b,this.f.hearth(b,dir>0?2:0));
      b.lineTried=true;b.phase='fireline';b.ms=0;b.hot=-1;b.facing=dir;
    }else{p.ashPhase='fireline';p.ashMs=0;}
    s.puff(x,s.terrain.anchorAt(x)-(b?44:12),mint,10);
    play('coal-pop');
  }

  cue(){
    const s=this.s,p=s.player,a=p.fireline,b=this.f.campaign.guardian;
    const hint=(text,control)=>({text,control,priority:true});
    if(!a){
      if(!b&&!p.nextEmber&&s.distance>=22&&!s.graveRush)return hint('At the ember · Jump then Cut');
      if(!this.ready()||p.attackCooldownMs>0)return;
      if(!p.grounded)return hint(b||s.gunCooldownMs>0?'Cut · Fireline':'Cut · Fireline or Shoot','attack');
      if(b||p.ashMs<310)return hint(b?'Jump then Cut':'Jump · Cut or Shoot','jump');
      return;
    }
    if(a.at!=null)return hint(a.won?'Fireline ×'+a.hits:'Line missed');
    const [near,far]=heights(a);
    if(a.contact>0)return hint('Keep the line');
    if(!near)return hint(a.lift===1?'Keep Cut held':'Hold Cut · Lift coal','attack');
    if(far<.5){
      if(s.ui.cutting||a.lift>.24)return hint('Release Cut');
      if(!a.wave&&a.ms<520)return hint('Land · Jump again');
      return hint('Hold Jump · Lift blade','jump');
    }
    if(a.lift<.8)return hint('Hold Cut · Lift coal','attack');
    return hint('Keep Cut + Jump','jump');
  }

  step(dt){
    const s=this.s,p=s.player,b=this.f.campaign.guardian,old=p.fireline;
    // A Rewind frame owns both sides of contact and payment. Never edit a
    // previously recorded pair, including on the tick that breaks the link.
    const a=p.fireline={...old,ms:old.ms+dt};
    a.lift=clamp(a.lift+(s.ui.cutting?dt/460:-dt/340));
    if(a.at==null){
      const active=Math.max(0,Math.min(a.ms,limit(a))-Math.max(old.ms,intro(a)));
      const {hearts}=lineTargets(s,a);
      a.contact=hearts.every(v=>v.lit)?a.contact+active:0;
      a.won=a.contact>=burn;
      if(!a.won&&a.ms<limit(a))return;
      a.at=a.ms;
      if(!a.won){play('flock-miss');return;}
      const n=b?Math.min(b.hp,hearts.length):hearts.length;
      a.hits+=n;
      if(b){
        b.hp-=n;p.lineDamage=(p.lineDamage||0)+n;
        const x=this.f.world(b,b.landing);
        s.puff(x,s.terrain.anchorAt(x)-58,gold,12);
      }else{
        s.coinCount+=n;s.goldCollected+=n;p.lineGold=(p.lineGold||0)+n;
        s.puff(p.x,p.y-48,gold,8);
      }
      play('coal-smash');
      return;
    }
    if(a.ms-a.at<shatter)return;
    if(a.wave+1<a.waves.length&&(!b||b.hp)){
      p.fireline={...a,wave:a.wave+1,ms:a.ms-a.at-shatter,contact:0,at:null,won:false};
      play('guardian-cinder-bell');
      return;
    }
    delete p.fireline;
    if(b){
      b.ms=0;b.hitValue=a.hits;
      b.phase=!b.hp?'fall':a.hits?'struck':'stoke';
      s.trailCounter(!b.hp?'guardian-cinder-fall':a.hits?'guardian-cinder-break':'guardian-cinder-bell',
        a.hits?'Fireline · −'+a.hits+' HP':'Miss · watch the throw');
    }else{
      p.ashPhase=null;
      s.trailCounter(a.hits?'fire-clear':'ember-quench',a.hits?'Fireline · +'+a.hits+' Gold':'Line missed');
    }
  }
}

// Horned masks have a hollow heart until touched. A double rim and a solid
// centre distinguish contact even with effects reduced or the sound off.
function mask(g,x,y,lit,fade){
  const rim=lit?gold:mint;
  g.save().translateCanvas(x,y);
  g.fillStyle(ink,fade).fillCircle(0,0,19);
  for(const d of [-1,1]){
    g.fillStyle(ink,fade).fillTriangle(3*d,-13,17*d,-23,16*d,-4);
    g.fillStyle(rim,fade).fillTriangle(7*d,-11,15*d,-18,13*d,-6);
    g.fillStyle(ink,fade).fillTriangle(2*d,9,15*d,9,6*d,23);
    g.fillStyle(ivory,fade).fillTriangle(2*d,-6,13*d,-10,8*d,-3);
  }
  g.lineStyle(2,rim,fade).strokeCircle(0,0,radius);
  g.fillStyle(rim,fade).fillTriangle(-6,2,6,2,0,10);
  if(lit)g.lineStyle(2,ivory,fade).strokeCircle(0,0,radius+4);
  else g.fillStyle(ink,fade).fillTriangle(-3,3,3,3,0,7);
  g.restore();
}

export function drawLine(g,f){
  const s=f.scene,p=s.player,a=p.fireline;
  if(!a)return;
  const d=a.dir,x=p.x+d*21,y=s.terrain.anchorAt(p.x)-low;
  const room=d>0?s.cameraX+s.width-x:x-s.cameraX;
  // On landscape phones the two rows of buttons flank the play area.
  const inset=s.width>s.height?Math.min(172,Math.max(70,s.height*.21)*1.38+46):25;
  const length=Math.max(105,Math.min(254,room-inset));
  const at=u=>x+d*u*length;
  const flash=a.at==null?0:clamp((a.ms-a.at)/shatter);
  const {hand,hearts}=lineTargets(s,a);
  const y1=y-hand*climb,y2=y-a.lift*climb;
  const awake=a.ms>=intro(a);
  const ready=awake&&hearts.every(v=>v.lit);
  const remaining=1-clamp((a.ms-intro(a))/(limit(a)-intro(a)));
  const time=s.steadyCues||s.reducedMotion?0:a.ms;
  // A dotted guide links the two hearts. The live cord stays solid.
  if(hearts.length>1){
    const [lo,hi]=hearts;
    for(let i=1;i<13;i++){
      const u=i/13,cx=at(mix(lo.u,hi.u,u)),cy=y-climb*mix(lo.height,hi.height,u);
      g.fillStyle(ink,.9).fillCircle(cx,cy,3).fillStyle(mint,1).fillCircle(cx,cy,1.6);
    }
  }
  for(const h of hearts){
    const cx=at(h.u),cy=y-climb*h.height;
    mask(g,cx,cy,awake&&h.lit,(1-flash)*(.5+.5*clamp(a.ms/intro(a))));
    if(a.won){
      for(let i=0;i<8;i++){
        const angle=i*Math.PI/4,dx=Math.cos(angle),dy=Math.sin(angle),r=s.reducedMotion?21:14+flash*27;
        g.lineStyle(3,gold,1-flash).lineBetween(cx+dx*r,cy+dy*r,cx+dx*(r+9),cy+dy*(r+9));
      }
    }
  }
  for(const [w,c] of [[9,ink],[6,ready?gold:fire],[2,ivory]])
    g.lineStyle(w,c,1).lineBetween(x,y1,at(1),y2);
  for(let i=0;i<8;i++){
    const u=(i/8+time/650)%1,cx=at(u),cy=mix(y1,y2,u);
    g.fillStyle(ready?ivory:gold,.95).fillTriangle(cx-3,cy-2,cx+3,cy-2,cx+d*4,cy-7-3*Math.sin(i+time*.015));
  }
  g.fillStyle(ink,1).fillCircle(x,y1,8).fillStyle(gold,1).fillCircle(x,y1,5);
  const end=at(1);
  g.fillStyle(ink,1).fillCircle(end,y2,17);
  g.fillStyle(fire,1).fillTriangle(end-10,y2,end+10,y2,end+d*4,y2-23).fillCircle(end,y2,10);
  g.fillStyle(gold,1).fillCircle(end,y2,6).fillStyle(ivory,1).fillCircle(end,y2,3);
  if(remaining)g.lineStyle(3,remaining<.22?fire:ivory,1).beginPath()
    .arc(end,y2,15,-Math.PI/2,Math.PI*(remaining*2-.5)).strokePath();
  for(let i=0;i<a.waves.length;i++){
    const cx=end+(i-(a.waves.length-1)*.5)*13;
    g.fillStyle(ink,1).fillCircle(cx,y+28,6).fillStyle(i===a.wave?ivory:0x937174,1).fillCircle(cx,y+28,3);
  }
}
