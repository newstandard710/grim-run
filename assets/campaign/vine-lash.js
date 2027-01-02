// The last loop leaves a short tail on the Scythe. A second swing through
// that tail ropes a hornet. Keep the normal arc until the chain has paid out
// and the line is taut, including when the Cut lands just after release.
const amber=0xffb930,ivory=0xfff8d4,mint=0x8affce,ink=0x25172a;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const mix=(a,b,t)=>a+(b-a)*clamp(t);
const play=name=>window.GRIM_ACTION_AUDIO?.play('lash-'+name);
const duration=.17;
const flights=[
  {open:.32,close:.68,reach:267,height:58},
  {open:.37,close:.67,reach:268,height:91},
  {open:.4,close:.67,reach:304,height:120}
];

export class VineLash {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  offer(v,m){
    const row=v.row;
    this.s.player.lash={at:v.at,x:v.x+flights[row].reach,row,m};
  }

  ready(a){
    const s=this.s,p=s.player,t=s.elapsed-a.at,f=flights[a.row];
    return s.campaign.vineLash&&!s.campaign.guardian&&!s.graveRush&&!s.lowProfile&&
      p.vine?.at===a.at&&!p.grounded&&!p.hovering&&!p.attackCooldownMs&&
      a.cast==null&&t>=f.open&&t<=f.close;
  }

  begin(){
    const s=this.s,p=s.player,a=p.lash;
    if(this.ready(a))p.lash={...a,cast:s.elapsed,swing:s.swingSequence};
  }

  cut(hits){
    const s=this.s,p=s.player,a=p.lash;
    if(a.swing!==s.swingSequence||a.cast==null||a.hook!=null||s.lowProfile||
       s.graveRush||!hits({x:p.x+33,y:p.y-123,width:74,height:100}))return;
    p.lash={...a,hook:s.elapsed};
    play('snap');
  }

  step(){
    const s=this.s,p=s.player,a=p.lash,v=p.vine;
    if(s.graveRush||s.campaign.guardian||!s.campaign.vineLash){delete p.lash;return;}
    if(a.hit!=null){
      if(a.gate!=null&&a.burst==null){
        // The launched hornet follows travel. On a narrow screen, bring the
        // impact into view before clearing only the branch it actually hit.
        if(p.x<a.gate-147)return;
        const ob=s.obstacles.find(o=>o.x===a.gate&&o.type==='branch'&&!o.dealtDamage&&!o.destroyed);
        if(!ob){delete p.lash;return;}
        s.destroyObstacle(ob,null,'area');
        // The missed wind seed would otherwise call for a Slide here.
        if(p.gale?.gate===a.gate)p.gale={...p.gale,done:true};
        p.lash={...a,burst:s.elapsed};
        s.puff(a.gate,s.terrain.anchorAt(a.gate)-100,amber,12);
        s.trailCounter('lash-break','Vine Lash · Branch broken');
      }else if(s.elapsed-(a.burst??a.hit)>.34)delete p.lash;
      return;
    }
    if(!v||p.grounded||p.hovering){
      delete p.lash;return;
    }
    if(a.hook==null){
      if(s.elapsed-a.at>.91){
        this.trail.observe('Let the hornet go',a.m);
        delete p.lash;
      }
      return;
    }
    if(!v.released||s.elapsed-a.hook<.06)return;
    if(p.x>=a.x){delete p.lash;return;}
    // All transitions replace records shared with earlier Rewind frames.
    p.vine={...v,released:false,pull:s.elapsed,from:p.x,height:s.terrain.anchorAt(p.x)-p.y};
    p.bufferJumpMs=0;
  }

  // The pull uses the same unscaled clock as the vine and the blade.
  // The ravine ends before the second hornet. Stay above the full width
  // of the last rock, then hand the descent back to terrain collision.
  move(v){
    const s=this.s,p=s.player,t=clamp((s.elapsed-v.pull)/duration);
    p.x=mix(v.from,p.lash.x,t*(1.55-.55*t));
  }

  ride(v){
    const s=this.s,p=s.player,a=p.lash,t=clamp((s.elapsed-v.pull)/duration);
    const height=flights[a.row].height-43;
    p.y=s.terrain.anchorAt(p.x)-mix(v.height,height,t*t)-44*t*(1-t);
    p.velocityY=((v.height-height)*2*t-44*(1-2*t))/duration;
    if(t<1)return;
    p.velocityY=310;
    p.vine={...v,released:true};
    const gate=a.row===2?s.forestRoute.gales.find(g=>g.meters===2318)?.gate:undefined;
    p.lash={...a,hit:s.elapsed,gate};
    p.vineLashes=(p.vineLashes||0)+1;
    s.coins.push({x:p.x,baseY:p.y,offset:-32,kind:'lash',taken:false});
    s.puff(p.x,p.y-43,amber,10);
    this.trail.observe('Vine Lash',a.m);
    play('hit');
  }

  cue(){
    const s=this.s,p=s.player,a=p.lash;
    if(a.hit!=null){
      if(a.gate&&a.burst==null)return {text:'Hornet → Branch'};
      if(!p.grounded)return {text:'Vine Lash'};
      return;
    }
    if(a.hook!=null||a.cast!=null)return {text:'Vine Lash'};
    if(this.ready(a))return {text:'Cut again · Lash the hornet',control:'attack'};
    if(s.elapsed-a.at<flights[a.row].open)return {text:'Hornet · Cut again on gold'};
  }

  draw(g){
    const s=this.s,p=s.player,a=p.lash,f=flights[a.row],t=s.elapsed-a.at;
    const left=1-ease(t/f.open),away=a.cast==null?ease((t-f.close)/.25):0;
    const x=a.x+65*left+95*away,y=s.terrain.anchorAt(x)-f.height+
      (a.row===1?52:-74)*left-110*away;
    const ready=this.ready(a);
    if(a.hit!=null){
      const dt=s.elapsed-(a.burst??a.hit),cx=a.burst==null?a.x:a.gate;
      const cy=s.terrain.anchorAt(cx)-(a.burst==null?f.height:100);
      if(a.gate&&a.burst==null){
        const u=clamp((p.x-a.x)/(a.gate-147-a.x));
        const bx=mix(a.x,a.gate,u),by=mix(y,s.terrain.anchorAt(a.gate)-100,u)-140*u*(1-u);
        g.lineStyle(4,amber,.88).lineBetween(bx-32,by+10-18*u,bx,by);
        hornet(g,bx,by,0,true);
      }
      const r=s.reducedMotion?28:17+dt*79;
      for(let i=0;i<9;i++){
        const angle=i*2.4,u=Math.cos(angle),v=Math.sin(angle);
        g.lineStyle(3,i%2?ivory:amber,clamp(1-dt/.31))
          .lineBetween(cx+r*u,cy+r*v,cx+(r+9)*u,cy+(r+9)*v);
      }
      return;
    }
    if(a.hook!=null){
      const u=clamp((s.elapsed-a.hook)/.06);
      const sx=p.x+12,sy=p.y-54;
      for(const [w,c] of [[7,ink],[4,mint],[1.5,ivory]]){
        g.lineStyle(w,c).beginPath().moveTo(sx,sy);
        for(let i=1;i<=12;i++){
          const k=i/12;
          g.lineTo(mix(sx,x,k*u),mix(sy,y,k*u)+36*(1-u)*Math.sin(k*Math.PI));
        }
        g.strokePath();
      }
    }
    const r=ready?27:33+10*left;
    if(!away)for(const [w,c] of [[6,ink],[3,ready?amber:mint]]){
      g.lineStyle(w,c).strokeCircle(x,y,r);
      if(ready)for(const d of [-1,1])g.lineBetween(x+d*(r-6),y,x+d*(r+6),y);
    }
    hornet(g,x,y,s.reducedMotion?0:Math.sin(42*t),false);
  }
}

// Copper abdomen, tapered stripes, paired glass wings and a hooked sting.
export function hornet(g,x,y,beat,flung){
  const d=flung?-1:1;
  for(const side of [-1,1]){
    const tip=x+d*(7+10*side),top=y-18-5*beat;
    g.fillStyle(ink).fillTriangle(x-7,y,x+7,y,tip,top-5).fillCircle(tip,top,6);
    g.fillStyle(ivory).fillTriangle(x-4,y-4,x+4,y-4,tip,top).fillCircle(tip,top,4);
    g.lineStyle(2,ink).lineBetween(x+side*5,y+2,x+side*8,y+13);
  }
  g.fillStyle(ink).fillTriangle(x+10*d,y-5,x+26*d,y,x+10*d,y+4)
    .fillEllipse(x+4*d,y,33,20).fillCircle(x-12*d,y+1,9);
  g.fillStyle(amber).fillEllipse(x+5*d,y-1,25,14);
  for(const n of [1,9])g.fillStyle(ink).fillTriangle(x+d*(n-4),y-8,x+d*(n+2),y-8,x+d*(n+4),y+7);
  g.fillStyle(ivory).fillCircle(x-15*d,y,3).fillCircle(x+5*d,y-5,1.8);
}
