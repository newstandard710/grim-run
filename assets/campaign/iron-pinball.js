// Each flip takes its aim from the contact point on the sloping bat.
// The next ball rolls in from the other side, reversing the whole sight.
const ink=0x171324,steel=0xaca9c6,mint=0x76ffdb,gold=0xffc44e,white=0xfff4ce,red=0xff7b73;
const play=cue=>window.GRIM_ACTION_AUDIO?.play(cue);
const mix=(a,b,t)=>a+(b-a)*t;
const drop=650,flight=310,finish=510;
const locks=[[],[0],[-.58,.58],[-.68,0,.68],[-.75,-.25,.25,.75]];
const spent=(a,i)=>Boolean(a.mask&(1<<i));
const chained=(a,i)=>a.n>=3&&i>0&&i<a.n-1&&(!spent(a,0)||!spent(a,a.n-1));
const sight=(a,t)=>a.side*(2*t-1);
const roll=(a,ms)=>Math.min(1,ms/a.span);
const pick=(a,x)=>locks[a.n].findIndex((u,i)=>!spent(a,i)&&!chained(a,i)&&
  Math.abs(x-u)<=(a.n===1?.29:.21));

export class IronPinball {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  offer(g){
    const s=this.s,p=s.player;
    if(!g||s.graveRush||p.hp<=0||s.bullets.some(v=>!v.dead&&v.campaignTarget))return;
    if(g.arena){
      if(g.phase!=='doors')return;
      const u=this.f.fraction(g,p.x);
      if(g.facing===1?u>.68:u<.32)return;
      return g.court===2?2:this.f.campaign.hard?4:3;
    }
    if(!g.gatehouse&&g.phase==='arrival')return {0:1,2:2,5:3}[g.index];
  }

  // Leave both ground stances and the later sweep links alone. As with
  // Key Shuffle, arena blade contacts are tested in right-facing space.
  cut(g,hits){
    const s=this.s,p=s.player,n=this.offer(g);
    if(!n||p.grounded||p.airTuck)return false;
    const y=s.terrain.anchorAt(p.x)-183;
    if(!hits({x:p.x+65,y:y-23,width:32,height:46}))return false;
    if(!g.arena)g=p.gate={...g};
    g.phase='pinball';g.ms=0;
    g.pin={stage:'drop',side:g.court===3?-1:1,mask:0,hits:0,n,
      span:n===1?2200:this.f.campaign.hard?1720:2050};
    s.puff(p.x+(g.facing||1)*81,y,mint,8);
    play('bell-snap');
    return true;
  }

  // Freeze the exact preview on input, not on the following physics tick.
  flip(g){
    const a=g.pin;
    if(a.stage!=='roll')return;
    if(!g.arena)g=this.s.player.gate={...g};
    const t=roll(a,g.ms),x=sight(a,t);
    g.pin={...a,stage:'fire',t,x,id:pick(a,x)};
    g.ms=0;
    play('turn-fling');
    this.s.refreshTrailFeedback();
  }

  advance(g){
    const s=this.s,p=s.player,a=g.pin;
    // Both arena and trail Rewind frames retain the previous pin by reference.
    if(a.stage==='drop'){
      if(g.ms<drop)return;
      g.pin={...a,stage:'roll'};g.ms-=drop;
      play('turn-lock');
    }else if(a.stage==='roll'){
      if(g.ms<a.span)return;
      g.pin={...a,stage:'drain',t:1};g.ms-=a.span;
      play('fracture-miss');
    }else if(a.stage==='fire'){
      if(g.ms<flight)return;
      g.ms-=flight;
      if(a.id<0){
        g.pin={...a,stage:'drain'};
        play('fracture-miss');
        return;
      }
      const done=a.hits+1===a.n;
      g.pin={...a,stage:done?'smash':'drop',side:-a.side,hits:a.hits+1,mask:a.mask|(1<<a.id)};
      play(done?'bell-crash':'fracture-store');
    }else if(g.ms>=finish){
      delete g.pin;
      g.ms=0;
      if(g.arena){
        if(a.hits!==a.n)return this.f.startMeasure(g);
        p.pinballHits=(p.pinballHits||0)+1;
        const end=this.f.lantern(g);
        this.f.hitKeeper(g,end.x,end.y);
      }else if(a.hits){
        g.phase='passage';g.standX=g.anchor+27;
        s.coinCount+=a.hits;s.goldCollected+=a.hits;
        p.pinballGold=(p.pinballGold||0)+a.hits;
        s.puff(g.anchor,s.terrain.anchorAt(g.anchor)-83,gold,14);
        s.trailCounter('seal-break','Iron Pinball · +'+a.hits+' Gold');
      }else g.phase='recover';
    }
  }

  prompt(g){
    const s=this.s,p=s.player,a=g?.pin;
    if(!a){
      if(!this.offer(g)||p.attackCooldownMs||g.ms>840)return;
      if(!p.grounded&&!p.airTuck)return {text:'Cut the iron ball',control:'attack'};
      if(!p.sliding&&g.ms<630)return {text:'Jump + Cut · Iron Pinball',control:'jump'};
      return;
    }
    const score=a.hits+' / '+a.n;
    if(a.stage==='smash')return {text:'Iron Pinball · '+score};
    if(a.stage==='drain')return {text:g.arena?'Shield holds':'Ball lost · '+score};
    if(a.stage==='roll'&&pick(a,sight(a,roll(a,g.ms)))>=0)return {text:'Cut now · '+score,control:'attack'};
    if(a.stage==='fire')return {text:'Iron Pinball · '+score};
    return {text:chained(a,1)?'Break both ends first':'Cut when the line turns gold'};
  }

  hide(){this.fx?.setVisible(false);}

  draw(g){
    const s=this.s,p=s.player,a=g?.pin;
    if(!a&&(!this.offer(g)||g.ms>900))return this.hide();
    this.fx??=s.add.graphics().setDepth(16.4);
    const fx=this.fx.setVisible(true).clear();
    const start={x:p.x+(g.facing||1)*81,y:s.terrain.anchorAt(p.x)-183};
    if(!a){
      const {x,y}=start;
      fx.lineStyle(5,ink).lineBetween(x,y-28,x,y);
      fx.lineStyle(2,steel).lineBetween(x,y-28,x,y);
      fx.lineStyle(2,mint).strokeCircle(x,y,17);
      ball(fx,x,y,0);
      return;
    }
    const {cx,top,w,h}=board(s);
    const x=u=>cx+u*w,bottom=top+h,ms=g.ms;
    const rolling=a.stage==='roll',firing=a.stage==='fire';
    const t=rolling?roll(a,ms):a.t??0;
    const aim=rolling?sight(a,t):a.x;
    const lit=rolling?pick(a,aim):-1;
    const color=lit>=0?gold:mint;
    // Two hinged blades and a drain between them. Each hinge lights on its turn.
    fx.fillStyle(ink,.83).fillRoundedRect(cx-w-16,top-20,2*w+32,h+42,16);
    fx.lineStyle(2,steel,.8).strokeRoundedRect(cx-w-16,top-20,2*w+32,h+42,16);
    for(const d of [-1,1]){
      const rail=x(d)+d*8;
      fx.lineStyle(2,0xc49053,.86).lineBetween(rail,top+9,rail,bottom-28);
      for(const y of [top-6,bottom+9]){
        fx.fillStyle(0x804921).fillCircle(rail,y,4);
        fx.fillStyle(white).fillCircle(rail-1,y-1,1.7);
      }
      // The active rail runs out with the roll, including on a muted device.
      if(rolling&&d===-a.side)
        fx.lineStyle(4,color).lineBetween(rail,bottom-28,rail,mix(top+9,bottom-28,t));
      const hinge=x(-d*.96),tip=x(-d*.13),hot=d===a.side;
      const lift=firing&&hot?Math.sin(Math.PI*Math.min(1,ms/280)):0;
      const y=bottom+12-lift*40;
      fx.lineStyle(12,ink).lineBetween(hinge,bottom-10,tip,y);
      fx.lineStyle(8,hot?color:steel,hot?1:.46).lineBetween(hinge,bottom-10,tip,y);
      fx.lineStyle(2,white,.7).lineBetween(hinge,bottom-13,tip,y-3);
      fx.fillStyle(ink).fillCircle(hinge,bottom-10,8);
      fx.lineStyle(2,steel).strokeCircle(hinge,bottom-10,7);
      fx.fillStyle(hot?gold:steel).fillCircle(hinge,bottom-10,3);
    }
    for(const [i,u] of locks[a.n].entries()){
      const px=x(u);
      if(spent(a,i)){
        fx.lineStyle(2,mint,.5).strokeCircle(px,top,5);
        if(i===a.id&&!rolling&&ms<300&&!s.reducedMotion){
          const k=ms/300;
          fx.lineStyle(3,gold,1-k).strokeCircle(px,top,13+k*30);
          for(let j=0;j<7;j++){
            const q=j*2.4,r=13+35*k;
            fx.fillStyle(j%2?gold:white,1-k).fillRect(px+Math.cos(q)*r,top+Math.sin(q)*r+12*k*k,4,5);
          }
        }
      }else lock(fx,px,top,lit===i,chained(a,i));
    }
    const origin={x:x(-a.side*mix(.96,.13,t)),y:bottom-24+22*t};
    let u=origin.x,v=origin.y;
    if(rolling){
      for(let i=2;i<14;i++){
        const q=i/14;
        fx.fillStyle(color).fillCircle(mix(u,x(aim),q),mix(v,top,q),lit>=0?2.6:1.7);
      }
      fx.lineStyle(2,color).strokeCircle(x(aim),top,17);
      fx.fillStyle(color).fillTriangle(x(aim),top+13,x(aim)-5,top+20,x(aim)+5,top+20);
    }else if(a.stage==='drop'){
      const k=ms/drop;
      u=mix(a.hits?x(a.x):start.x,x(-a.side*.96),k);
      v=mix(a.hits?top:start.y,bottom-24,k*k);
    }else if(firing){
      const k=ms/flight;
      u=mix(u,x(aim),k);v=mix(v,top,k);
      fx.lineStyle(5,gold,.45).lineBetween(origin.x,origin.y,u,v);
    }else{
      const k=Math.min(1,ms/finish);
      if(a.stage==='smash'){
        const end=g.arena?this.f.lantern(g):{x:g.anchor,y:s.terrain.anchorAt(g.anchor)-83};
        u=mix(x(a.x),end.x,k*k);v=mix(top,end.y,k*k);
        fx.lineStyle(4,gold,.7).lineBetween(x(a.x),top,u,v);
      }else{
        u=mix(a.id===-1?x(a.x):u,cx,k);
        v=mix(a.id===-1?top:v,bottom+33,k*k);
        fx.lineStyle(3,red).lineBetween(cx-7,bottom,cx+7,bottom+14).lineBetween(cx-7,bottom+14,cx+7,bottom);
      }
    }
    ball(fx,u,v,s.reducedMotion?0:s.elapsed*7*a.side);
  }
}

export function board(s){
  const w=Math.min(133,s.width*.33),h=Math.min(142,s.height*.29);
  return {cx:s.cameraX+s.width*.5,top:s.renderCameraY+Math.max(112,s.height*.42-h/2),w,h};
}

function ball(fx,x,y,angle){
  for(let i=0;i<8;i++){
    const a=angle+i*Math.PI/4;
    fx.fillStyle(steel).fillTriangle(x+Math.cos(a-.46)*7,y+Math.sin(a-.46)*7,
      x+Math.cos(a)*13,y+Math.sin(a)*13,x+Math.cos(a+.46)*7,y+Math.sin(a+.46)*7);
  }
  fx.fillStyle(ink).fillCircle(x,y,9);
  fx.lineStyle(2,mint).strokeCircle(x,y,8);
  fx.fillStyle(white).fillCircle(x-2,y-3,3);
}

function lock(fx,x,y,lit,bound){
  const color=bound?steel:lit?white:gold;
  fx.fillStyle(ink).fillCircle(x,y,15);
  fx.lineStyle(3,color).strokeCircle(x,y-4,7);
  fx.fillStyle(color).fillRoundedRect(x-10,y-3,20,14,3);
  fx.fillStyle(ink).fillCircle(x,y+2,3).fillRect(x-1,y+2,2,5);
  if(lit)fx.lineStyle(3,gold).strokeCircle(x,y,14);
  if(bound){
    fx.lineStyle(6,ink).lineBetween(x-11,y-10,x+11,y+10);
    for(let i=-1;i<=1;i++)fx.lineStyle(2,red).strokeCircle(x+7*i,y+6*i,4);
  }
}
