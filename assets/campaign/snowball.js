// The arch counts snow layers. Firing now keeps the current size. Passing
// under the ice adds powder, but an oversized ball breaks on contact.
const tracks = [
  {size:2, gates:[{limit:1, gain:2, ms:1200}]},
  {size:2, gates:[{limit:2, gain:1, ms:920}, {limit:2, gain:2, ms:1060}]},
  {size:3, gates:[{limit:1, gain:3, ms:1570}]},
  {size:3, gates:[{limit:2, gain:2, ms:1370}]}
];
const flight=310, ink=0x13263f, frost=0x84dcff, white=0xf5ffff;
const gold=0xffcc56, mint=0x83ffcb, coral=0xff8065;
const radius=n=>8+6*n;
const gate=a=>tracks[a.track].gates[a.index];
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);

export class Snowball {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  // The three solo wisps at 45, 1330 and 2875 m. The last four markers
  // are shared by both routes, even though Hard has one fewer early wisp.
  trail(){
    const s=this.s,p=s.player;
    if(!this.f.campaign.snowball||p.wispMs==null||p.wispMs>800||p.twins||
      s.graveRush||s.bullets.some(v=>!v.dead&&v.campaignTarget==='wisp'+p.nextWisp))return;
    if(p.nextWisp===1)return 0;
    const left=s.forestRoute.wisps.length-p.nextWisp;
    if(left===3)return 1;
    if(left===1)return 2;
  }

  parry(b){
    return this.f.campaign.snowball&&b.wispDuel&&!b.snowSpent&&b.phase==='flight'&&
      !b.hit&&b.ms<=this.f.duration(b)*.48&&!this.s.graveRush;
  }

  cut(b){
    const s=this.s,p=s.player,a=p.snowball;
    if(a){
      if(!a.flying&&a.size>1&&p.grounded&&!s.lowProfile){
        p.snowball={...a,size:a.size-1};
        s.puff(p.x+56,s.terrain.anchorAt(p.x)-radius(a.size)*2,white,10);
        sound('pierce-glass');
      }
      return true;
    }
    if(!p.grounded||s.lowProfile)return false;
    let track;
    if(b){
      if(!this.parry(b))return false;
      track=[3,1,2][(b.cycle+Number(b.follow))%3];
      b.phase='snowball';b.ms=0;b.snowSpent=true;
    }else{
      track=this.trail();
      if(track==null)return false;
      p.wispMs=null;
    }
    p.snowball={track,size:tracks[track].size,index:0,ms:0};
    s.puff(p.x+56,s.terrain.anchorAt(p.x)-14,frost,10);
    sound('guardian-frost-turn');
    return true;
  }

  launch(){
    const p=this.s.player,a=p.snowball;
    if(!a||a.flying)return false;
    p.snowball={...a,flying:true,ms:0};
    sound('guardian-frost-cast');
    return true;
  }

  // Replace the whole record on every change. The engine keeps shallow
  // player snapshots, including a possible Rewind across the instant of impact.
  remaining(){
    const a=this.s.player.snowball;
    return (a.flying?flight:gate(a).ms)-a.ms;
  }

  step(dt,b){
    const s=this.s,p=s.player;
    while(p.snowball&&dt>0){
      const a=p.snowball,left=this.remaining();
      // An almost exact sum can round up to the deadline. Resolve it now
      // so the Crown never enters the next frame with a zero-length step.
      if(dt+1e-7<left){p.snowball={...a,ms:a.ms+dt};return;}
      dt-=left;
      if(a.flying){
        const at=this.destination(b);
        const n=b?Math.min(b.hp,a.size):a.size;
        if(b){
          b.hp-=n;p.snowDamage=(p.snowDamage||0)+n;
        }else{
          s.coinCount+=n;s.goldCollected+=n;p.snowGold=(p.snowGold||0)+n;
        }
        delete p.snowball;
        s.puff(at.x,at.y,gold,8+4*n);
        s.trailCounter('wheel-hit','Snowball · '+(b?n+' damage':'+'+n+' Gold'));
        if(b){
          this.f.finishCast(b,true);
          if(b.phase==='recover')b.phase='struck';
        }
        return;
      }
      const g=gate(a),x=p.x+58,y=s.terrain.anchorAt(p.x)-radius(a.size);
      if(a.size>g.limit){
        delete p.snowball;
        s.puff(x,y,white,17);
        s.trailCounter('twins-crack','Too big · Ice shattered');
        // Give back a full windup and dodge. Only one roll per incoming wave.
        if(b)this.f.gather(b);
        return;
      }
      p.snowball={...a,index:a.index+1,size:a.size+g.gain,ms:0};
      s.puff(x,y,mint,13);
      if(!gate(p.snowball))this.launch();
      else sound('twins-latch');
    }
  }

  destination(b){
    if(b)return this.f.currentHeart(b);
    const at=this.f.center();
    // The arch can pass directly below the wisp on a narrow display.
    // Aim the shot and the burst at the same lifted target.
    at.y-=61;
    return at;
  }

  prompt(b){
    const s=this.s,p=s.player;
    if(p.snowball)return this.cue();
    if(!p.grounded||s.lowProfile||p.attackCooldownMs)return;
    if(this.trail()!=null)return {option:'Or Cut for Snowball'};
    if(!b||b.snowSpent||s.graveRush)return;
    if(b.phase==='gather'&&this.f.duration(b)-b.ms<500)return {option:'Cut as the wave flies'};
    if(this.parry(b))return {text:'Or Cut now for Snowball',control:'attack'};
  }

  cue(){
    const s=this.s,a=s.player.snowball;
    if(a.flying)return {text:'Snowball ×'+a.size};
    const g=gate(a),n=a.size-g.limit;
    const b=this.f.campaign.guardian;
    const nextSize=a.size+g.gain;
    const text=n>0?'Cut '+(n===1?'once':'twice')+' to fit':'Fits · grow to '+nextSize;
    const control=n>0&&!s.player.attackCooldownMs?'attack':'';
    const payout=b?Math.min(b.hp,a.size)+' damage':a.size+' Gold';
    const option=!s.gunCooldownMs?'Or shoot for '+payout:'';
    return {text,control,option};
  }

  draw(g,b){
    const s=this.s,p=s.player,a=p.snowball,floor=s.terrain.anchorAt(p.x);
    const r=radius(a.size),at=this.destination(b);
    const t=a.flying?a.ms/flight:0;
    const x=p.x+58+(at.x-p.x-58)*t;
    const y=floor-r+(at.y-floor+r)*t-42*Math.sin(t*Math.PI);
    if(!b){
      // Keep the wisp in view as the destination of an early shot.
      g.fillStyle(frost,.14).fillCircle(at.x,at.y,24);
      g.fillStyle(ink,.92).fillCircle(at.x,at.y,13);
      g.lineStyle(2,frost).strokeCircle(at.x,at.y,16);
      for(const d of [-1,1])g.fillStyle(d<0?gold:white)
        .fillTriangle(at.x,at.y-10,at.x+7*d,at.y,at.x,at.y+10);
    }
    if(!a.flying){
      const q=gate(a),fits=a.size<=q.limit,color=fits?mint:coral;
      const reach=Math.min(164,s.width*.29);
      const cx=x+r+(1-a.ms/q.ms)*reach,cy=floor-2*radius(q.limit)-4;
      // The dashed clearance line meets the actual underside of the ice.
      for(let u=x;u<cx-4;u+=9)g.lineStyle(2,color).lineBetween(u,cy,u+5,cy);
      g.fillStyle(ink,.82).fillRoundedRect(cx-24,cy-49,48,14,3);
      g.fillStyle(0x507d9b).fillRoundedRect(cx-22,cy-47,44,9,2);
      for(const d of [-1,0,1]){
        const k=cx+12*d,h=cy-(d?9:0);
        g.fillStyle(ink).fillTriangle(k-11,cy-43,k+12,cy-43,k,h+2);
        g.fillStyle(frost).fillTriangle(k-8,cy-41,k+9,cy-41,k,h);
        g.fillStyle(white).fillTriangle(k-8,cy-41,k,cy-41,k,h-2);
        g.fillStyle(0x44779c).fillTriangle(k+4,cy-35,k+9,cy-41,k,h);
      }
      g.fillStyle(ink).fillRoundedRect(cx-22,cy-61,44,20,6);
      for(let i=0;i<q.limit;i++)g.fillStyle(color).fillCircle(cx+(i-(q.limit-1)/2)*13,cy-51,5);
      if(fits)g.lineStyle(3,mint).beginPath().moveTo(cx-6,cy-28).lineTo(cx,cy-22).lineTo(cx+9,cy-34).strokePath();
      else g.lineStyle(3,coral).lineBetween(cx-5,cy-31,cx+5,cy-21).lineBetween(cx+5,cy-31,cx-5,cy-21);
    }
    // A dark rim and alternating bands make each layer readable over snow.
    const spin=s.reducedMotion?0:s.elapsed*6;
    if(!s.reducedMotion)for(let i=1;i<=3;i++)
      g.lineStyle(2+i,frost,.8-i*.14).lineBetween(x-r-8*i,y+r-i*6,x-r+6,y+r-i*6);
    g.fillStyle(ink).fillCircle(x,y,r+2);
    for(let i=a.size;i>0;i--){
      const k=radius(i);
      g.fillStyle(i%2?white:frost).fillCircle(x,y,k);
      g.lineStyle(2,0x5186ab).beginPath().arc(x,y,k-2,spin+i,spin+i+2.2).strokePath();
    }
    // A chipped snowy rim rolls with the ball. Leave the count upright.
    for(let i=0;i<9;i++){
      const angle=spin+i*Math.PI*2/9;
      g.fillStyle(i%3?white:0x9ad2ea).fillCircle(x+Math.cos(angle)*(r-2),y+Math.sin(angle)*(r-2),2+i%3*.6);
    }
    g.fillStyle(ink).fillCircle(x,y,11);
    for(let i=0;i<a.size;i++)g.fillStyle(gold).fillCircle(x+(i-(a.size-1)/2)*5.4,y,2.3);
  }
}
