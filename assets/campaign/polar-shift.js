// Two lanes share one field. A matching sign pushes a shard all the way
// back to the Crown. Until it hits, changing signs pulls it back too.
const ice=0x71eaff,violet=0xe1a2ff,gold=0xffc454,white=0xf6ffff,ink=0x101d39,red=0xff7664;
const color=sign=>sign>0?ice:violet;
const sound=id=>window.GRIM_ACTION_AUDIO?.play(id);
const clamp=t=>Math.max(0,Math.min(1,t));
const form=440,limit=4600,rest=500;
const speed=(a,r)=>!a.field?(r.far?-.11:-.27):
  a.field===r.sign?(r.far?.45:.84):(r.far?-.39:-1.10);

function volley(b,pair,hard){
  const first=b.fractured?-1:1;
  const shards=pair?
    [{sign:-first,x:.5,value:1},{sign:first,x:hard?.74:.78,value:hard?2:1,far:true}]:
    [{sign:first,x:.62,value:1}];
  return {pair,field:0,shards,paid:0,scrollRate:b.polar?.scrollRate??b.scrollRate};
}

export class PolarShift {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  eligible(b){
    const p=this.s.player;
    return this.f.campaign.polarShift&&b?.wispDuel&&b.hp>1&&p.hp>0&&p.grounded&&
      !p.sliding&&!p.holdSlide&&!p.onSoulPlatform&&!p.flip&&!this.s.graveRush;
  }

  // Allow a quick double tap even on a wide screen. Only the targeted
  // bolt can arm this reflection. A late bolt still leaves a wave to dodge.
  offer(b){
    if(!this.eligible(b))return false;
    if(b.phase==='return')return true;
    if(!this.f.bound(b))return false;
    const id=this.f.target()?.id;
    return !!id&&this.s.bullets.some(v=>!v.dead&&v.kind==='frost'&&v.campaignTarget===id);
  }

  shoot(b){
    if(b.polar){this.push(b,-1);return true;}
    if(b.polarArmed)return true;
    if(!this.offer(b))return false;
    b.polarArmed=true;
    sound('twins-latch');
    this.s.refreshTrailFeedback();
    return true;
  }

  begin(b){
    delete b.polarArmed;
    b.phase='polar';b.polar=volley(b,false,this.f.campaign.hard);
    b.scrollRate=0;
    this.s.player.bufferJumpMs=0;
    sound('twins-rise');
  }

  push(b,sign){
    const a=b.polar,s=this.s;
    if(a.end!=null||a.field===sign)return;
    b.polar={...a,field:sign};
    if(sign>0)s.swing();
    else{
      s.player.visualFireMs=window.GRIM_COMBAT_ART?.FIRE_MS||180;
      s.player.visualShotMotion=s.combatArt?.shotReady===true;
      s.motionArt?.rising?.acceptBow();
      sound('bow-shot');
    }
    sound('twins-turn');
    s.refreshTrailFeedback();
  }

  step(b,dt){
    const s=this.s,p=s.player,a=b.polar;
    if(a.end!=null){
      b.ms+=dt;
      if(b.ms<a.end+rest)return;
      if(!a.pair&&b.hp){
        b.ms-=a.end+rest;
        b.polar=volley(b,true,this.f.campaign.hard);
        sound('twins-rise');
        return;
      }
      b.scrollRate=a.scrollRate;
      delete b.polar;
      b.ms=0;
      this.f.finishCast(b,true);
      if(b.phase==='recover'&&a.paid)b.phase='struck';
      return;
    }
    // The lane runs from shield (0) to heart (1), independent of pixels.
    // Commit each hit once. Never mutate shards in an earlier Rewind frame.
    const start=Math.max(form,b.ms);
    b.ms+=dt;
    if(b.ms<form)return;
    const elapsed=(Math.min(limit,b.ms)-start)/1000;
    let paid=a.paid,last=0;
    const shards=a.shards.map(r=>{
      if(r.at!=null||!b.hp)return r;
      const v=speed(a,r),x=r.x+elapsed*v;
      if(x>0&&x<1&&b.ms<limit)return {...r,x};
      const hit=x>=1,edge=hit?1:0;
      const at=hit||x<=0?start+1000*(edge-r.x)/v:limit;
      last=Math.max(last,at);
      const n=hit?Math.min(b.hp,r.value):0;
      if(n){
        b.hp-=n;paid+=n;p.polarDamage=(p.polarDamage||0)+n;
        const h=this.f.currentHeart(b);
        s.puff(h.x,h.y,gold,12);
        s.trailCounter('guardian-frost-crack','Polar Shift · '+n+' damage');
      }else{
        s.puff(p.x+29,p.y-65,ice,6);
        s.trailCounter('twins-crack',x<=0?'Shard lost':'Field faded');
      }
      return {...r,x:clamp(x),at,hit};
    });
    const done=!b.hp||shards.every(r=>r.at!=null);
    b.polar={...a,shards,paid,...(done?{end:last}:{})};
  }

  cue(b){
    const a=b.polar;
    if(!a){
      if(b.polarArmed)return ['Polar Shift','Watch the signs'];
      if(this.offer(b))return ['Shoot again · Polar Shift',this.f.flip.available()?'Or hold Cut to flip':'','crossbow'];
      if(this.eligible(b)&&this.f.bound(b)&&this.f.canCueShot(this.f.duration(b)-b.ms))
        return ['Shoot twice · Polar Shift','','crossbow'];
      return;
    }
    if(a.end!=null)return [a.paid?'Polar Shift · '+a.paid+' damage':'Shards lost',
      !a.pair&&b.hp?'Next up · two signs':''];
    const live=a.shards.filter(r=>r.at==null);
    const sent=live.find(r=>r.sign===a.field);
    if(sent){
      const other=live.find(r=>r!==sent);
      const arrival=(1-sent.x)/speed(a,sent);
      const remaining=(limit-Math.max(form,b.ms))/1000;
      if(arrival>remaining)return ['Field fading',''];
      if(!other||sent.value>=b.hp)return ['Wait for impact',''];
      // Only promise a switch if the second shard can survive this push.
      const left=other.x+speed(a,other)*arrival;
      const room=remaining-arrival;
      const both=left>0&&left+room*speed({field:other.sign},other)>=1;
      return ['Wait for impact',both?'Then switch signs':'Other shard at risk'];
    }
    const plus=live[0].sign>0;
    return [plus?'Cut pushes +':'Shoot pushes −',live.length>1?'Opposites pull closer':
      a.pair?'Send it back!':'Match the sign',plus?'attack':'crossbow'];
  }

  draw(g,b,heart,floor){
    const s=this.s,a=b.polar,left=s.player.x+28;
    const tint=a.field?color(a.field):white;
    const line=(x,y,u,v,w,c,alpha=1)=>g.lineStyle(w,c,alpha).lineBetween(x,y,u,v);
    const sign=(x,y,k)=>{
      line(x-6,y,x+6,y,3.6,white);
      if(k>0)line(x,y-6,x,y+6,3.6,white);
    };
    const shieldY=floor-75;
    for(const [w,c] of [[8,ink],[4,tint]]){
      line(left-8,shieldY-52,left,shieldY-34,w,c);
      line(left,shieldY-34,left,shieldY+34,w,c);
      line(left,shieldY+34,left-8,shieldY+52,w,c);
    }
    if(a.field){
      g.fillStyle(ink).fillCircle(left,shieldY,11);
      g.lineStyle(2,tint).strokeCircle(left,shieldY,11);
      sign(left,shieldY,a.field);
    }
    // The paths converge on the registered heart, including during recoil.
    const pos=(r,x)=>{
      const t=clamp((x-.74)/.26);
      const y=shieldY-r.sign*32;
      return {x:left+x*(heart.x-left),y:y+t*t*(heart.y-y)};
    };
    for(const r of a.shards){
      if(r.at!=null)continue;
      const c=color(r.sign);
      let from=pos(r,0);
      for(let i=1;i<=20;i++){
        const to=pos(r,i/20);
        line(from.x,from.y,to.x,to.y,6,ink,.77);
        line(from.x,from.y,to.x,to.y,2,c,.9);
        from=to;
      }
    }
    g.fillStyle(ink).fillCircle(heart.x,heart.y,14);
    g.lineStyle(3,gold).strokeCircle(heart.x,heart.y,12);
    g.fillStyle(gold).fillTriangle(heart.x-6,heart.y-4,heart.x+6,heart.y-4,heart.x,heart.y+8);
    for(const r of a.shards){
      const u=clamp(b.ms/form);
      const {x,y}=pos(r,1-(1-r.x)*u*(2-u));
      if(r.at!=null){
        const t=clamp((b.ms-r.at)/380);
        if(!s.reducedMotion)g.lineStyle(4,r.hit?gold:ice,1-t).strokeCircle(x,y,13+28*t);
        continue;
      }
      const dir=u<1?-1:Math.sign(speed(a,r));
      const c=color(r.sign),rim=dir>0?gold:r.x<.23?red:c;
      for(let i=0;i<3;i++){
        const py=y+(i-1)*6;
        line(x-dir*12,py,x-dir*(i===1?36:24),py,3,c,.64);
      }
      const points=[{x:x-17,y},{x:x-10,y:y-15},{x:x+10,y:y-15},
        {x:x+17,y},{x:x+10,y:y+15},{x:x-10,y:y+15}];
      g.fillStyle(ink).fillPoints(points,true).lineStyle(3,rim).strokePoints(points,true);
      g.fillStyle(c,.32).fillTriangle(x-9,y-12,x+8,y-12,x-11,y+6);
      sign(x,y,r.sign);
      for(let i=0;i<r.value;i++){
        const at=x+dir*(22+i*8);
        for(const [w,k] of [[6,ink],[3,r.value===2?gold:rim]]){
          line(at,y-6,at+dir*6,y,w,k);
          line(at,y+6,at+dir*6,y,w,k);
        }
      }
    }
    const width=heart.x-left;
    line(left,floor-18,left+width,floor-18,5,ink);
    line(left,floor-18,left+width*clamp(1-b.ms/limit),floor-18,2,tint);
  }
}
