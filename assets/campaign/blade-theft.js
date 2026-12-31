// A gate has one removable saw. The player can carry it across shops,
// but must spend it before taking another. Only a fresh warning can be robbed.
const ink=0x181025,steel=0xb7b3d5,mint=0x8affdc,gold=0xffcf52,white=0xfff8de;
const play=cue=>window.GRIM_ACTION_AUDIO?.play(cue);
const clamp=t=>Math.max(0,Math.min(1,t));
const mix=(a,b,t)=>a+(b-a)*t;
const wind=1280,catchMs=360,throwMs=320;
const marks={0:1020,3:800,6:650};

export class BladeTheft {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  // The spinning hub swings up from the sweep line into standing Cut range.
  // Stop suggesting input before the edge would arrive too late.
  hub(g){
    const s=this.s,p=s.player;
    if(!g||p.stolenSaw||p.sawFlight||s.graveRush||p.hp<=0||!p.grounded||p.sliding||p.holdSlide||
       p.onSoulPlatform||s.bullets.some(b=>!b.dead&&b.campaignTarget))return;
    const boss=g.gatehouse;
    if(boss?g.phase!=='windGate':g.phase!=='warning'||g.sweepIndex!==0||!marks[g.index])return;
    const left=(boss?this.f.duration(g):wind)-g.ms;
    const span=boss?(g.court===1?780:630):marks[g.index];
    const reach=clamp(1-(left-span)/260);
    const floor=s.terrain.anchorAt(p.x);
    return {x:mix(g.anchor,p.x+69,reach),y:floor-mix(g.high?82:14,89,reach),
      ready:left<=span,lit:left<=span&&left>210};
  }

  cut(g,hits){
    const h=this.hub(g);
    if(!h?.ready||!hits({x:h.x-16,y:h.y-23,width:32,height:46}))return false;
    const s=this.s,p=s.player;
    if(!g.gatehouse)g=p.gate={...g};
    g.phase='disarm';g.ms=0;
    p.stolenSaw=true;
    s.puff(h.x,h.y,gold,10);
    play('bell-snap');
    return true;
  }

  // Rock and branch are the two solid obstacles the ordinary bow cannot
  // remove. Leave the bow alone on empty road, at seals and in the arena.
  target(){
    const s=this.s,p=s.player,b=s.campaign.guardian,g=b||p.gate;
    if(!p.stolenSaw||s.graveRush||p.hp<=0)return;
    if(b){
      if(!b.gatehouse||b.arena)return;
      if(b.phase==='disarm'||b.phase==='windGate'||b.phase==='approach'&&!b.unlocked&&p.x>=b.standX-.5){
        const l=this.f.lantern(b);
        return {kind:'keeper',x:l.x,y:l.y};
      }
      return;
    }
    if(g){
      if(g.phase==='warning')return {kind:'gate',x:g.anchor,y:s.terrain.anchorAt(g.anchor)-83};
      return;
    }
    const limit=Math.min(s.cameraX+s.width-16,p.x+430);
    for(const ob of s.obstacles){
      if(ob.destroyed||ob.dealtDamage||ob.x+ob.width<=p.x)continue;
      if(ob.x+ob.width*.5>limit||ob.x-p.x<44||(ob.type!=='branch'&&ob.type!=='rock'))return;
      if(s.terrain.nextOpenGap(p.x,ob.x))return;
      // A branch's collision box extends 2,000 px above the road.
      const y=ob.type==='branch'?ob.y+ob.height-24:ob.y+ob.height*.5;
      return {kind:ob.type,at:ob.x,x:ob.x+ob.width*.5,y};
    }
  }

  shoot(){
    const aim=this.target();
    if(!aim)return false;
    const s=this.s,p=s.player,b=s.campaign.guardian;
    if(b){b.phase='saw';b.ms=0;}
    else if(p.gate)p.gate={...p.gate,phase:'saw',ms:0};
    delete p.stolenSaw;
    // Land ahead of the collision check, even if fired on the last approach frame.
    const lead=aim.at==null?0:aim.at-p.x;
    p.sawFlight={...aim,ms:0,from:p.x-51,top:s.feetY-(p.sliding?38:95),
      duration:aim.at==null?throwMs:Math.min(310,(lead-28)*2)};
    play('turn-fling');
    return true;
  }

  // Road snapshots are shallow. Replace the flight and resolve the obstacle
  // by its authored position, never a pointer to an earlier world's object.
  advance(dt){
    const s=this.s,p=s.player,b=s.campaign.guardian,g=b||p.gate;
    if(g?.phase==='disarm'){
      if(!b&&g.ms>=catchMs){
        g.phase='passage';g.standX=g.anchor+27;g.ms=0;
        s.trailCounter('seal-break','Blade stolen · Shoot to throw');
      }else if(b&&g.ms>=this.limit()){
        delete p.stolenSaw;
        this.f.phase(b,'passing');
        play('fracture-miss');
      }
      return;
    }
    const a=p.sawFlight;
    if(!a)return;
    if(a.ms+dt<a.duration){p.sawFlight={...a,ms:a.ms+dt};return;}
    delete p.sawFlight;
    if(a.kind==='keeper'){
      b.unlocked=true;
      p.theftHits=(p.theftHits||0)+1;
      this.f.hitKeeper(b,a.x,a.y);
      return;
    }
    const gate=a.kind==='gate';
    if(gate){
      g.phase='passage';g.standX=g.anchor+27;g.ms=0;
    }else{
      const ob=s.obstacles.find(o=>o.x===a.at&&o.type===a.kind);
      if(!ob||ob.dealtDamage||!s.destroyObstacle(ob,null,'area'))return;
      s.removeCutSign(ob);
    }
    const gain=gate?2:1;
    p.theftGold=(p.theftGold||0)+gain;
    s.coinCount+=gain;s.goldCollected+=gain;
    s.puff(a.x,a.y,gold,16);
    s.trailCounter(gate?'bell-crash':'seal-break','Blade Theft · +'+gain+' Gold');
  }

  limit(){return this.s.campaign.hard?1450:1900;}

  prompt(){
    const s=this.s,p=s.player,g=s.campaign.guardian||p.gate;
    if(g?.phase==='disarm'&&!g.gatehouse)return {text:'Blade stolen'};
    const aim=this.target();
    if(aim){
      const text=aim.kind==='keeper'?'Shoot to break the seal':aim.kind==='gate'?'Shoot the gate · +2 Gold':
        'Shoot '+(aim.kind==='rock'?'rock':'branch')+' · +1 Gold';
      return {text,control:'crossbow'};
    }
    const h=this.hub(g);
    if(!h||p.attackCooldownMs>0||h.ready&&!h.lit)return;
    return h.lit?{text:'Cut now to steal',control:'attack'}:{text:'Stand · Cut on gold'};
  }

  hide(){this.fx?.setVisible(false);}

  draw(){
    const s=this.s,p=s.player,g=s.campaign.guardian||p.gate;
    const h=this.hub(g),a=p.sawFlight;
    if(!h&&!p.stolenSaw&&!a)return this.hide();
    this.fx??=s.add.graphics().setDepth(16.3);
    const fx=this.fx.setVisible(true).clear();
    const angle=s.reducedMotion?0:s.elapsed*5;
    if(h){
      const x=g.anchor,y=s.terrain.anchorAt(x)-(g.high?82:14);
      fx.lineStyle(5,ink).lineBetween(x,y,h.x,h.y);
      fx.lineStyle(2,steel).lineBetween(x,y,h.x,h.y);
      saw(fx,h.x,h.y,angle,h.lit?gold:mint,17);
      if(h.lit)fx.lineStyle(2,white).strokeCircle(h.x,h.y,22);
      return;
    }
    if(a){
      const t=clamp(a.ms/a.duration);
      for(let i=s.reducedMotion?0:4;i>=0;i--){
        const u=clamp(t-i*.035),x=mix(a.from,a.x,u),y=mix(a.top,a.y,u)-35*Math.sin(Math.PI*u);
        if(i)fx.fillStyle(gold,.12).fillCircle(x,y,15-i);
        else saw(fx,x,y,angle*2,gold,17);
      }
      return;
    }
    const catching=g?.phase==='disarm',t=catching?clamp(g.ms/catchMs):1;
    const x=p.x+mix(69,-51,t),y=s.feetY-mix(89,p.sliding?38:95,t)-45*Math.sin(t*Math.PI);
    saw(fx,x,y,angle,mint,13);
    if(catching&&g.gatehouse){
      fx.lineStyle(3,gold).beginPath().arc(x,y,18,-Math.PI/2,Math.PI*(1.5-2*g.ms/this.limit())).strokePath();
    }
    const aim=this.target();
    if(!aim)return;
    for(const d of [-1,1]){
      const u=aim.x+19*d,v=aim.y;
      fx.lineStyle(5,ink).lineBetween(u,v-12,u,v+12);
      fx.lineStyle(3,gold).lineBetween(u,v-12,u,v+12).lineBetween(u,v-12,u-6*d,v-12).lineBetween(u,v+12,u-6*d,v+12);
    }
  }
}

function saw(fx,x,y,a,color,r){
  fx.fillStyle(ink,.96).fillCircle(x,y,r+2);
  for(let i=0;i<8;i++){
    const q=a+i*Math.PI/4;
    fx.fillStyle(i%2?white:color).fillTriangle(x+Math.cos(q)*r,y+Math.sin(q)*r,
      x+Math.cos(q+.9)*r*.62,y+Math.sin(q+.9)*r*.62,x,y);
  }
  fx.fillStyle(ink).fillCircle(x,y,r*.52);
  fx.lineStyle(2,color).strokeCircle(x,y,r*.38);
  fx.fillStyle(white).fillCircle(x,y,2);
}
