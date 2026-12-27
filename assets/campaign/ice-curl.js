// Lane coordinates run from the launch point to the far edge of the ice.
// Sweeping preserves speed. On rough ice the stone loses one lane/s each
// second. At contact the front stone takes over with part of that speed.
const lanes=[
  {pins:[],center:.625,radius:.12,sweep:.93},
  {pins:[.49],center:.79,radius:.096,sweep:1.42},
  {pins:[.49,.71],center:.87,radius:.077,sweep:1.62}
];
const diameter=.1, near=.255, band=.078, flight=240;
const ink=0x10203b,blue=0x6edaff,white=0xf4ffff,gold=0xffc44f,red=0xff816b;
const play=id=>window.GRIM_ACTION_AUDIO?.play(id);

function glide(a,seconds,sweep){
  const pins=lanes[a.lane].pins;
  while(seconds>0&&a.v>0){
    const pin=pins[a.hits],end=pin==null?1:pin-diameter;
    const time=sweep?seconds:Math.min(seconds,a.v);
    const distance=time*(a.v-(sweep?0:time/2));
    if(a.x+distance<end){
      a.x+=distance;
      if(!sweep)a.v-=time;
      return;
    }
    // Split a frame at contact. The quadratic's smaller root also works
    // for a stone that just reaches the next one as it comes to rest.
    const dx=end-a.x,speed=sweep?a.v:Math.sqrt(Math.max(0,a.v*a.v-2*dx));
    seconds-=2*dx/(a.v+speed);
    if(pin==null){a.x=1;a.v=0;return;}
    a.x=pin;a.v=speed*.8;a.hits++;
  }
}

function score(a){
  const lane=lanes[a.lane];
  if(Math.abs(a.x-lane.center)<=lane.radius)return a.lane+2;
  return a.lane&&Math.abs(a.x-near)<=band?1:0;
}

export class IceCurl {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  available(){
    const s=this.s,p=s.player,b=s.campaign.guardian;
    if(!s.campaign.iceCurl||!p.grounded||p.curl||s.graveRush||p.hp<=0)return;
    if(b)return this.f.snow.parry(b)?(s.campaign.hard?2:1):undefined;
    return this.f.snow.trail();
  }

  begin(){
    const s=this.s,p=s.player,b=s.campaign.guardian;
    if(!p.sliding||!p.holdSlide)return false;
    const lane=this.available();
    if(lane==null)return false;
    if(b){b.phase='curl';b.ms=0;b.snowSpent=true;}
    else p.wispMs=null;
    p.rootSwing=s.swingSequence;
    p.curl={lane,x:0,v:.65,hits:0,left:lanes[lane].sweep};
    s.puff(p.x+35,p.y-8,blue,9);
    play('guardian-frost-turn');
    return true;
  }

  // The diamond runs the same collision solver with no more sweeping.
  forecast(){
    const a={...this.s.player.curl};
    glide(a,a.v,false);
    return {x:a.x,value:score(a)};
  }

  step(ms,b){
    const s=this.s,p=s.player,a={...p.curl};
    if(a.landed==null){
      const sweep=s.ui.cutting?Math.min(ms/1000,a.left):0;
      a.left-=sweep;
      glide(a,sweep,true);
      glide(a,ms/1000-sweep,false);
      if(a.hits>p.curl.hits){
        const {start,width,y}=this.layout();
        s.puff(start+width*a.x,y,white,10);
        play('twins-crack');
      }
      if(!a.v){
        a.landed=score(a);
        a.flight=0;
        if(a.landed)play('twins-latch');
      }
    }else a.flight+=ms;
    // Rewind holds shallow player snapshots. Never move a saved stone.
    p.curl=a;
    if(a.landed==null||b&&a.landed&&a.flight<flight)return;
    delete p.curl;
    const n=b?Math.min(b.hp,a.landed):a.landed;
    const {start,width,y}=this.layout(),at=b&&n?this.f.currentHeart(b):{x:start+width*a.x,y};
    s.puff(at.x,at.y,n?gold:blue,n?16:7);
    if(b){
      b.ms=0;
      if(n){
        b.hp-=n;p.curlDamage=(p.curlDamage||0)+n;
        this.f.finishCast(b,true);
        if(b.phase==='recover')b.phase='struck';
      }else this.f.gather(b);
    }else if(n){
      s.coinCount+=n;s.goldCollected+=n;p.curlGold=(p.curlGold||0)+n;
    }
    s.trailCounter(n?'wheel-hit':'twins-crack',n?'Ice Curl · '+(b?n+' damage':'+'+n+' Gold'):
      a.x>lanes[a.lane].center?'Too far · Release sooner':'Short · Sweep longer');
  }

  cue(snow){
    const s=this.s,p=s.player,b=s.campaign.guardian,a=p.curl;
    if(!a){
      if(!p.grounded||p.attackCooldownMs||s.graveRush)return;
      if(b?.phase==='gather'&&!b.snowSpent&&this.f.duration(b)-b.ms<500&&
          !s.bullets.some(v=>!v.dead&&v.campaignTarget===this.f.target()?.id))
        return {text:'To curl · Slide, then Cut on launch',control:'slide'};
      if(this.available()==null)return;
      if(p.holdSlide&&p.sliding)return {text:'Hold Cut to curl',control:'attack'};
      if(b&&snow)return {...snow,option:'Slide + Cut to curl'};
      return {option:'Cut for snow · Slide + Cut to curl'};
    }
    if(a.landed)return {text:'Ice Curl ×'+Math.min(b.hp,a.landed)};
    const {x,value}=this.forecast();
    if(x>lanes[a.lane].center+lanes[a.lane].radius)return {text:'Too far'};
    if(!value)return a.left>0?{text:'Hold Cut to sweep',option:'Release on gold',control:'attack'}:{text:'Short of the ring'};
    const prize=b?Math.min(value,b.hp)+' damage':value+' Gold';
    const far=b?Math.min(b.hp,a.lane+2):a.lane+2;
    return {text:(s.ui.cutting&&a.left>0?'Release Cut · ':'Coasting · ')+prize,
      option:value===1&&far>1&&a.left>0?'Or sweep through for '+far:'',control:'attack'};
  }

  layout(){
    const s=this.s,p=s.player;
    const tall=s.height>=s.width,width=Math.min(295,s.width*(tall?.51:.4));
    // In portrait the Shoot button can reach the surface of the snow.
    return {start:p.x+35,width,y:s.terrain.anchorAt(p.x)-(tall?23:7)};
  }

  stone(g,x,y,r,color){
    g.fillStyle(ink,1).fillRoundedRect(x-r,y-r,r*2,r+4,5);
    g.fillStyle(0x465a76,1).fillRoundedRect(x-r+2,y-r+2,r*2-4,r,4);
    g.fillStyle(color,1).fillRoundedRect(x-r+1,y-r*.6,r*2-2,r*.5,2);
    g.fillStyle(white,.94).fillEllipse(x,y-r+2,r*1.55,4);
    for(const [w,tint] of [[6,ink],[3,color]])g.lineStyle(w,tint)
      .lineBetween(x-3,y-r,x-3,y-r-5).lineBetween(x-3,y-r-5,x+4,y-r-5);
  }

  draw(g,b){
    const s=this.s,a=s.player.curl,{start,width,y}=this.layout();
    const lane=lanes[a.lane],at=t=>start+t*width,r=Math.min(14,width*diameter/2);
    const stop=this.forecast(),tone=stop.value===1?blue:stop.value?gold:stop.x>lane.center?red:white;
    const line=(x1,y1,x2,y2,color,w)=>g.lineStyle(w,color,1).lineBetween(x1,y1,x2,y2);
    const ring=(center,radius,color)=>{
      const x=at(center),w=width*radius*2;
      g.fillStyle(ink,1).fillEllipse(x,y,w+5,22).fillStyle(color,1).fillEllipse(x,y,w,17);
      g.fillStyle(ink,1).fillEllipse(x,y,w*.64,11).fillStyle(color,1).fillEllipse(x,y,w*.36,6);
      for(const side of [-1,1]){
        const edge=x+side*w/2;
        line(edge,y-24,edge,y+2,ink,5);line(edge,y-23,edge,y,color,2);
      }
    };
    line(start,y,at(1),y,ink,10);line(start,y,at(1),y,blue,5);
    for(let i=1;i<10;i++)line(at(i/10),y-2,at(i/10),y+2,white,2);
    if(a.lane)ring(near,band,blue);
    ring(lane.center,lane.radius,gold);
    for(const [i,pin] of lane.pins.entries())
      this.stone(g,at(pin-(i<a.hits?diameter:0)),y,r,i<a.hits?0x55758b:blue);
    const x=at(a.x);
    if(a.landed){
      const t=a.flight/flight,h=this.f.currentHeart(b),u=x+(h.x-x)*t,v=y+(h.y-y)*t;
      line(x,y,u,v,ink,7);line(x,y,u,v,gold,3);
      this.stone(g,u,v,r,gold);
      return;
    }
    if(s.ui.cutting&&a.left>0){
      const offset=s.reducedMotion?0:Math.sin(a.x*49)*5;
      if(!s.reducedMotion)for(let i=1;i<=4;i++){
        const t=(a.x*11+i/4)%1;
        g.fillStyle(white,1-t).fillCircle(x+r+14-t*31,y-6-19*t*(2-t),2.6-t);
      }
      for(let i=1;i<4;i++){
        const u=x+r+i*6+offset;
        line(u-5,y-4,u,y-13,ink,5);line(u-5,y-4,u,y-13,white,2);
      }
    }
    this.stone(g,x,y,r,gold);
    const u=at(stop.x),v=y-37;
    line(u,v,u,y-18,ink,5);line(u,v,u,y-18,tone,2);
    for(const [size,c] of [[11,ink],[8,tone],[3,ink]]){
      g.fillStyle(c,1);
      for(const k of [-1,1])g.fillTriangle(u-size,v,u+size,v,u,v+size*k);
    }
  }
}
