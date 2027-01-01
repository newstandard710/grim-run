// Distance is measured in milliseconds at full speed. The hammer train
// scrolls past the slab while its world position stays inside this one gap.
const board=360,ram=420,ramp=240,minimum=1/3;
const iron=0x211927,steel=0x695766,copper=0xc6673e,hot=0xff5938;
const gold=0xffcd4a,light=0xfff2c8,mint=0x75ffe4;
const play=key=>window.GRIM_ACTION_AUDIO?.play(key);
const clamp=t=>Math.max(0,Math.min(1,t));
const presses={
  open:{span:1000,up:0,down:1660},
  wait:{span:1000,up:1370,down:2670},
  pair:{span:600,up:0,down:980}
};
const first=['open','wait','pair','wait'];
const reverse=['wait','open','pair','open'];
const press=d=>presses[d.order[d.index]];
const clear=(gate,ms)=>ms>=gate.up&&ms<gate.down;
const fast=v=>v>=.72;

// Integrate the linear acceleration and any remaining cruise separately.
// Evaluate contact at the nose, even if a frame straddles a hammer drop.
function advance(d,dt,boost){
  const target=boost?1:minimum;
  const dv=Math.sign(target-d.v)*Math.min(Math.abs(target-d.v),(1-minimum)*dt/ramp);
  const accelerating=Math.abs(dv)*ramp/(1-minimum);
  return {v:d.v+dv,x:d.x+(d.v+dv)*dt-dv*accelerating/2};
}

export class FurnaceDash{
  constructor(fight){this.s=fight.scene;}

  offer(){
    const s=this.s,p=s.player,b=s.campaign.guardian;
    if(!s.campaign.furnaceDash||!p.grounded||!p.sliding||!p.holdSlide||p.slab||p.stackEdge!=null||
      p.volleyEdge!=null||p.attackMs>0||s.graveRush||!s.gunUnlocked||s.gunCooldownMs>0)return;
    if(b){
      if(b.causeway&&(!b.double||b.slab)&&b.brace!=='cut'&&['mark','break'].includes(b.phase)&&
        p.x<b.left&&b.left-p.x<=160)
        return {left:b.left,right:b.right,boss:true,order:(b.pass%2?first:reverse).slice(0,s.campaign.hard?4:3)};
      return;
    }
    const gap=s.terrain.nextOpenGap(p.x,p.x+s.speed*1.1);
    if(!gap||gap.start<=p.x)return;
    const marks=[...s.forestRoute.slabs.keys()];
    const order=gap.start===marks[0]?['open']:gap.start===marks[1]?['open','wait']:
      gap.start===marks.at(-1)?reverse.slice(0,3):null;
    if(order)return {left:gap.start,right:gap.end,boss:false,order};
  }

  shoot(){
    const entry=this.offer();
    if(!entry)return false;
    const {left,right,boss,order}=entry,s=this.s,p=s.player;
    p.slab={left,right,boss,dash:{order,start:p.x,boarding:board,index:0,hits:0,ms:0,x:0,v:minimum}};
    delete p.crossingGapEnd;
    p.visualFireMs=window.GRIM_COMBAT_ART?.FIRE_MS||180;
    p.visualShotMotion=s.combatArt?.shotReady===true;
    s.motionArt?.rising?.acceptBow();
    s.puff(left,p.y-14,mint,8);
    play('bow-shot');
    return true;
  }

  move(r,dt){
    const s=this.s,p=s.player,d={...r.dash};
    // Rewind keeps earlier slabs by reference. The order never changes.
    p.slab={...r,dash:d};
    if(d.boarding>0){
      const step=Math.min(dt,d.boarding);
      d.boarding-=step;dt-=step;
      p.x=r.left-(r.left-d.start)*d.boarding/board;
      if(d.boarding>0)return;
      play('slab-board');
    }
    const boost=s.ui.cutting;
    while(dt>0&&d.index<d.order.length){
      const gate=press(d),next=advance(d,dt,boost);
      if(next.x<gate.span){
        if(d.ms<gate.up&&d.ms+dt>=gate.up)play('fault-snap');
        d.ms+=dt;d.v=next.v;d.x=next.x;
        break;
      }
      let lo=0,hi=dt;
      for(let i=0;i<14;i++){
        const mid=(lo+hi)/2;
        if(advance(d,mid,boost).x<gate.span)lo=mid;else hi=mid;
      }
      d.v=advance(d,hi,boost).v;
      const raised=clear(gate,d.ms+hi);
      d.hit=raised&&fast(d.v);
      d.slow=raised&&!d.hit;
      if(d.hit)d.hits++;
      else d.v=minimum;
      play(d.hit?'slab-ring':'guardian-basalt-knock');
      s.puff(p.x+36,p.y-18,d.hit?gold:hot,d.hit?10:5);
      d.index++;d.ms=0;d.x=0;
      dt-=hi;
    }
    const distance=r.right-r.left;
    if(d.index<d.order.length){
      p.x=r.left+distance*.68*(d.index+d.x/press(d).span)/d.order.length;
      return;
    }
    d.ms+=dt;
    const t=clamp(d.ms/ram);
    p.x=r.left+distance*(.68+.32*t*t);
    if(t<1)return;
    p.x=r.right;
    delete p.slab;
    const b=s.campaign.guardian,n=r.boss?Math.min(d.hits,b.hp):d.hits;
    if(!n)return s.trailCounter('slab-land',d.slow?'Too slow · hold Cut':'Wait for the hammer to lift');
    if(r.boss){
      b.hp-=n;p.dashDamage=(p.dashDamage||0)+n;
      if(!b.hp){
        b.phase='fall';b.ms=0;b.hitPart='fist';b.scrollRate=.31;
        play('guardian-basalt-fall');
      }
    }else{
      s.coinCount+=n;s.goldCollected+=n;p.dashGold=(p.dashGold||0)+n;
    }
    p.slabImpact={x:p.x,at:s.elapsed,boss:r.boss,dash:n};
    s.puff(p.x+12,p.y-7,gold,10+n*3);
    s.trailCounter('slab-smash','Furnace Dash · '+(r.boss?n+' damage':'+'+n+' Gold'));
  }

  cue(d){
    if(d.index===d.order.length)return d.hits?'RAM ×'+d.hits:'COASTING';
    const gate=press(d);
    if(d.ms<gate.up)return 'RELEASE CUT · BRAKE';
    if(d.ms>=gate.down)return 'HAMMER DOWN';
    return gate.span<1000?'KEEP HOLDING CUT':'HOLD CUT · BOOST';
  }

  prompt(){
    const s=this.s,p=s.player,d=p.slab?.dash;
    if(d){
      const go=d.index<d.order.length&&clear(press(d),d.ms);
      s.ui.showTrailFeedback(p.slab.boss?'':this.cue(d),
        d.hits+' / '+d.order.length+' · Furnace Dash',go?'attack':'');
    }else if(!s.campaign.guardian&&this.offer())
      s.ui.showTrailFeedback(p.trailWarning,'Shoot before edge · Dash','crossbow');
    else return false;
    return true;
  }

  draw(g,d){
    const s=this.s,p=s.player,x=p.x+36,y=p.y;
    // Fit both pistons ahead of the nose. On landscape phones the
    // action buttons occupy the right edge at track height.
    const room=s.cameraX+s.width-x-30-(s.width>s.height?132:0);
    const track=d.order.includes('pair')?1600:1000;
    const scale=Math.min(.24,Math.max(100,room)/track);
    const end=d.index===d.order.length,fade=end?1-clamp(d.ms/ram):1;
    // Riveted runners and moving sleepers make braking visible even when
    // the camera follows the rider. Gold lights on the hull are banked hits.
    const right=x+scale*track+14;
    g.lineStyle(8,iron,fade).lineBetween(x,y+5,right,y+5);
    g.lineStyle(2,copper,fade).lineBetween(x,y+3,right,y+3);
    for(let i=0;i*115<track;i++){
      const u=x+scale*(i*115-(s.reducedMotion?0:d.x%115));
      g.lineStyle(3,light,fade*.8).lineBetween(u,y+3,u+4,y+7);
    }
    const speed=(d.v-minimum)/(1-minimum),jet=12+speed*46;
    g.fillStyle(hot,.85).fillTriangle(x-66,y-5,x-66-jet,y-1,x-66,y+5);
    g.fillStyle(light).fillTriangle(x-66,y-3,x-66-jet*.68,y,x-66,y+2);
    g.fillStyle(iron).fillRoundedRect(x-65,y+2,59,14,5);
    for(let i=0;i<d.order.length;i++){
      const u=x-35+(i-(d.order.length-1)/2)*12;
      g.fillStyle(i<d.hits?gold:steel).fillCircle(u,y+9,4);
    }
    const tip=fast(d.v)?gold:steel;
    g.lineStyle(3,copper).lineBetween(x-74,y+2,x-67,y+8).lineBetween(x-67,y+8,x-67,y-7);
    if(fast(d.v)&&!s.reducedMotion)for(let i=0;i<5;i++){
      const u=(d.x/220+i*.2)%1;
      g.lineStyle(2,i%2?gold:hot,1-u).lineBetween(x-66-u*68,y-4+i*3,x-77-u*68,y-4+i*3);
    }
    g.fillStyle(iron).fillTriangle(x-12,y,x,y-35,x+10,y);
    g.fillStyle(tip).fillTriangle(x-8,y-2,x,y-29,x+6,y-2);
    if(d.index&&d.ms<310){
      const a=1-d.ms/310,c=d.hit?gold:hot;
      const u=x-(s.reducedMotion?0:18*(1-a)),v=y-25;
      g.lineStyle(4,c,a);
      if(d.hit)g.strokeCircle(u,v,10+(s.reducedMotion?0:14*(1-a)));
      else g.lineBetween(u-9,v-9,u+9,v+9).lineBetween(u+9,v-9,u-9,v+9);
    }
    if(end)return;
    // The teeth clear the nose exactly when the chevrons change. A second
    // nearby hammer previews a short gap that can be taken at full speed.
    const gate=press(d),hx=x+(gate.span-d.x)*scale;
    if(d.order[d.index+1]==='pair')this.hammer(g,hx+600*scale,y,presses.pair,0,.72);
    this.hammer(g,hx,y,gate,d.ms,1);
  }

  hammer(g,x,y,gate,ms,a){
    const up=clear(gate,ms),color=up?mint:hot;
    const lift=gate.up?clamp((ms-gate.up+140)/280):1;
    const bottom=y-3-66*Math.min(lift,clamp((gate.down-ms+140)/280));
    // A cast iron piston with a brass head and a suspended, breakable seal.
    g.fillStyle(iron,a).fillRoundedRect(x-10,y-119,20,119+bottom-y,4);
    g.fillStyle(steel,a).fillRect(x-6,y-115,12,115+bottom-y);
    g.fillStyle(light,a).fillRect(x-4,y-114,2,114+bottom-y);
    // Bands and rivets distinguish the fixed crown from the moving die.
    g.fillStyle(iron,a).fillRoundedRect(x-15,y-113,30,10,2);
    g.fillStyle(copper,a).fillRect(x-12,y-111,24,5);
    for(const k of [-1,1])g.fillStyle(light,a).fillCircle(x+k*9,y-109,1.6);
    g.fillStyle(iron,a).fillRoundedRect(x-24,bottom-27,48,28,5);
    g.fillStyle(copper,a).fillRoundedRect(x-20,bottom-23,40,19,3);
    g.fillStyle(iron,a).fillRect(x-18,bottom-20,36,14);
    for(const k of [-1,1]){
      const u=x+k*8,v=bottom-13;
      g.lineStyle(3,color,a);
      if(up)g.lineBetween(u-5,v+4,u+1,v).lineBetween(u+1,v,u-5,v-4);
      else g.lineBetween(u-4,v-5,u+4,v+5).lineBetween(u+4,v-5,u-4,v+5);
    }
    g.lineStyle(2,light,a*.8).lineBetween(x-16,bottom-24,x+16,bottom-24);
    for(let i=-2;i<=2;i++){
      const u=x+i*8;
      g.fillStyle(copper,a).fillTriangle(u-3,bottom-3,u+3,bottom-3,u,bottom+2);
    }
    if(up){
      g.lineStyle(3,iron,a).lineBetween(x,bottom,x,y-24);
      g.fillStyle(iron,a).fillCircle(x,y-22,12);
      g.fillStyle(gold,a).fillCircle(x,y-22,9);
      g.fillStyle(iron,a).fillTriangle(x-4,y-27,x+5,y-22,x-4,y-17);
    }
    const remaining=ms<gate.up?1-ms/gate.up:clamp((gate.down-ms)/(gate.down-gate.up));
    g.lineStyle(7,iron,a).lineBetween(x-20,y-117,x+20,y-117);
    g.lineStyle(3,color,a).lineBetween(x-20,y-117,x-20+40*remaining,y-117);
  }
}
