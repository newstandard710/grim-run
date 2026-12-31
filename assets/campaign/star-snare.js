import {hookId} from './soul-hook.js?v=dfb8c9a20a1f';

const ink=0x160f2b,mint=0x78ffe7,cream=0xfff4d5,gold=0xffc347,lilac=0xd7b4ff,red=0xff695e;
const rad=Math.PI/180,flight=340,recoil=310;
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);
const clamp=t=>Math.min(1,Math.max(0,t));
const point=(deg,r=1)=>({x:r*Math.sin(deg*rad),y:-r*Math.cos(deg*rad)});

// Pin one corner at a time. Unpinned corners rest at their sector centres.
// Work in the ring's own coordinates so resizing never changes a catch.
export function net(a){
  const k=a.pins.length;
  const t=Math.max(0,(a.ms-a.since-180)/a.period)%2;
  const angle=(1-Math.abs(1-t))*100-50;
  const corners=[0,1,2].map(i=>point(a.turn+120*i+(a.pins[i]??(k===i&&i<a.count?angle:0))));
  function inside(q){
    return corners.every((v,i)=>{
      const w=corners[(i+1)%3];
      return (w.x-v.x)*(q.y-v.y)-(w.y-v.y)*(q.x-v.x)>=-1e-8;
    });
  }
  const gems=[];
  for(let i=0;i<a.count;i++){
    const q=i===3?point(0,0):point(a.turn+120*i+a.sign*(i===0?18:-18),.67);
    gems.push({...q,lit:inside(q)});
  }
  const trap=a.count>=3?point(a.turn-a.sign*60,.65):null;
  const blocked=!!trap&&inside(trap);
  const hits=blocked?0:gems.filter(q=>q.lit).length;
  return {angle,corners,gems,trap,blocked,hits};
}

export class StarSnare {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  // Use the same long galleries and bolt travel allowance as Soul Hook.
  // Jumping or landing while a bolt is in flight cannot change its kind.
  target(locked){
    const p=this.s.player;
    const air=this.f.campaign.starSnare&&(locked?locked.startsWith('star-'):!p.grounded&&!p.airTuck&&!p.holdSlide);
    const id=hookId(this.f,air&&locked?locked.slice(5):locked);
    return air&&id?'star-'+id:id;
  }

  catchBolt(aim){
    if(!aim?.id?.startsWith('star-')||aim.id!==this.target(aim.id))return false;
    const s=this.s,p=s.player,c=this.f.campaign,b=c.guardian;
    const count=b?Math.min(b.hp,c.hard?4:3):Math.min(p.nextPrism,3);
    const sign=b?((b.cycle+s.seed)%2?-1:1):count===2?-1:1;
    p.snare={count,sign,turn:b?120*(b.cycle%3):0,pins:[],ms:0,since:0,
      period:c.hard?1350:1600,limit:2600+Math.min(3,count)*2100};
    (b||p).hookSpent=true;
    if(b){b.phase='snare';b.ms=0;}
    else{p.prismPhase='snare';p.prismMs=0;}
    s.puff(aim.x,aim.y,lilac,8);
    play('glass-link');
    return true;
  }

  pin(){
    const p=this.s.player,a=p.snare;
    if(a.closed!=null||a.ms-a.since<180)return;
    const pins=[...a.pins,net(a).angle];
    const next=p.snare={...a,pins,since:a.ms};
    if(pins.length===Math.min(3,a.count)){
      next.closed=a.ms;
      next.hits=net(next).hits;
      play(next.hits?'glass-split':'flock-miss');
    }else play('light-catch');
    this.s.refreshTrailFeedback();
  }

  undo(){
    const p=this.s.player,a=p.snare;
    if(a.closed!=null||!a.pins.length)return false;
    p.snare={...a,pins:a.pins.slice(0,-1),since:a.ms};
    play('prism-open');
    this.s.refreshTrailFeedback();
    return true;
  }

  cue(){
    const s=this.s,p=s.player,a=p.snare;
    if(!this.f.campaign.starSnare)return;
    if(!a){
      if(!this.f.campaign.guardian&&!p.nextPrism&&s.distance>=22&&!s.graveRush)
        return {text:'At the brackets · Jump then Shoot',sweep:true};
      if(s.bullets.some(v=>!v.dead&&v.kind==='prism'&&v.campaignTarget?.startsWith('star-')))
        return {text:'Star Snare',sweep:true};
      if(s.gunCooldownMs<=0&&this.target()?.startsWith('star-'))
        return {text:'Shoot for Star Snare',option:'Or Cut to guard',priority:true,control:'crossbow',sweep:true};
      return;
    }
    if(a.closed!=null)return {text:a.paid?'':a.hits?'Star Snare ×'+a.hits:'Miss · dodge the beam'};
    const n=net(a),i=a.pins.length,last=i+1===Math.min(3,a.count);
    const ready=!n.blocked&&(last?n.hits>0:n.gems[i].lit)&&a.ms-a.since>=180;
    const text=n.blocked?'Keep the red X outside':ready?last?'Cut to catch ×'+n.hits:'Cut to pin':'Enclose the diamond';
    return {text,option:i?'Shoot to undo':ready?'':'Cut when gold',priority:true,control:ready?'attack':''};
  }

  step(dt){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    // Rewind frames can share the old ring and pins. Replace on every write.
    const a=p.snare={...p.snare,ms:p.snare.ms+dt};
    if(a.closed==null){
      if(a.ms<a.limit)return;
      a.closed=a.limit;a.hits=0;
      play('flock-miss');
    }
    const age=a.ms-a.closed;
    if(age<flight)return;
    if(!a.paid&&a.hits){
      a.paid=true;
      if(b){
        b.hp-=a.hits;
        p.snareDamage=(p.snareDamage||0)+a.hits;
        s.trailCounter(b.hp?'guardian-prism-crack':'guardian-prism-break','Star Snare · −'+a.hits+' HP');
      }else{
        s.coinCount+=a.hits;s.goldCollected+=a.hits;
        p.snareGold=(p.snareGold||0)+a.hits;
        s.trailCounter('prism-break','Star Snare · +'+a.hits+' Gold');
      }
    }
    if(age<flight+recoil)return;
    delete p.snare;
    if(b){
      b.ms=0;b.phase=!b.hp?'fall':a.hits?'struck':'align';
      if(!a.hits)play(b.high?'guardian-prism-lift':'guardian-prism-lower');
    }else{
      p.prismMs=0;
      if(a.hits)p.prismPhase=null;
      else this.f.warnRoad(p.prismHigh);
    }
  }

  draw(g,target){
    const s=this.s,p=s.player,a=p.snare,n=net(a),k=a.pins.length;
    const closed=a.closed!=null,age=closed?a.ms-a.closed:0;
    const t=clamp(age/flight),hit=clamp((age-flight)/recoil);
    const r=Math.min(85,s.width*.214,s.height*.222);
    const cx=p.x+Math.min(124,s.width*.325),floor=s.terrain.anchorAt(p.x);
    // On phones, float above the lantern and the Sentinel's health pips.
    const lift=s.height>500?(s.campaign.guardian?267:152):25;
    const cy=Math.max(s.renderCameraY+84+r,floor-r-lift);
    const live=i=>i===k&&!closed;
    const final=k+1===Math.min(3,a.count);
    const lit=closed?a.hits:final?n.hits:n.gems[k]?.lit;
    const accent=n.blocked?red:lit?gold:mint;
    if(t<1){
      g.save().translateCanvas(cx,cy);
      const scale=s.reducedMotion?1:1-.16*(1-clamp(a.ms/240));
      g.scaleCanvas(scale,scale);
      g.fillStyle(ink,.88).fillCircle(0,0,r+6);
      g.lineStyle(1.5,lilac,.58).strokeCircle(0,0,r);
      g.lineStyle(3,a.limit-a.ms<1500?red:mint).beginPath().arc(0,0,r+5,-Math.PI/2,Math.PI*(1.5-2*clamp(a.ms/a.limit))).strokePath();
      for(let i=0;i<24;i++){
        const q=point(15*i,r-5);
        g.fillStyle(lilac,.56).fillCircle(q.x,q.y,i%2?1:1.8);
      }
      const [u,v,w]=n.corners;
      g.fillStyle(accent,.19).fillTriangle(u.x*r,u.y*r,v.x*r,v.y*r,w.x*r,w.y*r);
      if(!closed){
        const mid=(a.turn+k*120-90)*rad;
        g.lineStyle(5,accent).beginPath().arc(0,0,r,mid-50*rad,mid+50*rad).strokePath();
      }
      for(const [i,q] of n.corners.entries()){
        const end=n.corners[(i+1)%3];
        g.lineStyle(2.5,accent).lineBetween(q.x*r,q.y*r,end.x*r,end.y*r);
      }
      for(const [i,q] of n.corners.entries()){
        const x=q.x*r,y=q.y*r,fixed=i<k||i>=a.count;
        g.fillStyle(ink).fillCircle(x,y,live(i)?10:7);
        g.lineStyle(live(i)?3:2,live(i)?accent:cream).strokeCircle(x,y,live(i)?9:6);
        if(fixed||live(i))g.fillStyle(live(i)?accent:cream).fillCircle(x,y,live(i)?5:3);
      }
      if(n.trap){
        const x=n.trap.x*r,y=n.trap.y*r;
        g.fillStyle(ink).fillCircle(x,y,11);
        g.lineStyle(3.5,red).lineBetween(x-5,y-5,x+5,y+5).lineBetween(x-5,y+5,x+5,y-5);
      }
      g.restore();
      for(const [i,q] of n.gems.entries()){
        const fly=q.lit&&a.hits?t*t:0;
        const x=cx+q.x*r*scale,y=cy+q.y*r*scale;
        gem(g,x+(target.x-x)*fly,y+(target.y-y)*fly,q.lit&&!n.blocked,live(i));
      }
    }else if(a.hits){
      const size=s.reducedMotion?28:16+40*hit;
      g.lineStyle(s.reducedFlashes?2:4,gold,1-hit).strokeCircle(target.x,target.y,size);
      if(!s.reducedMotion)for(let i=0;i<10;i++){
        const q=point(i*36,size),x=target.x+q.x,y=target.y+q.y;
        g.fillStyle(i%2?mint:cream,1-hit).fillTriangle(x-4,y+3,x+4,y-3,x+3,y+6);
      }
    }
  }
}

function gem(g,x,y,lit,active){
  const color=lit?gold:lilac;
  g.fillStyle(ink).fillCircle(x,y,11);
  if(active||lit)g.lineStyle(2,lit?gold:mint).strokeCircle(x,y,12);
  g.fillStyle(color).fillTriangle(x,y-9,x+7,y,x,y+9);
  g.fillStyle(lit?cream:0x8663ab).fillTriangle(x,y-9,x-7,y,x,y+9);
  g.fillStyle(cream).fillCircle(x,y,2);
}
