import {wisp} from './frost-duel-art.js?v=411b2d6c5332';

// Distances along the thread and heights above its resting line. Each
// diagonal fits the same full jump. A short hop can catch just a low skull.
const skulls=[{x:.28,h:89},{x:.72,h:89},{x:.28,h:35},{x:.72,h:35}];
const patterns=[1,6,7,15];
const delay=640,limit=3650,flight=115,rest=295;
const ink=0x101c36,mint=0x82ffdc,blue=0x8adfff,gold=0xffc549,white=0xfff9df;
const clamp=t=>Math.max(0,Math.min(1,t));
const mix=(a,b,t)=>a+(b-a)*t;
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);
const count=bits=>skulls.filter((_,i)=>bits&(1<<i)).length;

function linedUp(a){
  let mask=0;
  for(const [i,{x,h}] of skulls.entries()){
    if(Math.abs(mix(a.near,a.far,x)-h)<=20)mask|=1<<i;
  }
  return mask&a.left;
}

export class FrostEcho {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  track(){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    if(!this.f.campaign.frostEcho||s.graveRush||p.twins||p.hp<=0)return;
    if(b)return b.wispDuel&&b.hp?(this.f.campaign.hard?3:2):undefined;
    const marks=s.forestRoute.wisps,at=marks[p.nextWisp-1];
    // Keep room to land and read the next twin or gap, even on a late hit.
    if(at==null||p.x-at>(p.nextWisp===1?36:50)*window.GRIM_CONFIG.pxPerMeter)return;
    if(p.nextWisp===1)return 0;
    if(marks.length-p.nextWisp===3)return 1;
    if(marks.length-p.nextWisp===1)return 2;
  }

  // A quick Shoot → Cut can arrive while the bolt is still travelling.
  // Bind only after that exact shot lands, never after a dodge or a miss.
  cast(){
    const s=this.s,p=s.player,a=p.echo;
    if(a?.active){
      if(!a.slash&&a.end==null){
        p.echo={...a,cuts:a.cuts-1,slash:{ms:a.ms,near:a.near,far:a.far,mask:linedUp(a)}};
      }
      return true;
    }
    const track=this.track();
    if(track==null)return false;
    if(a?.offer){
      this.bind(track);
      return true;
    }
    const id=this.f.target()?.id;
    if(id&&(id.startsWith('wisp')||id.startsWith('crown-heart-'))&&
        s.bullets.some(v=>!v.dead&&v.campaignTarget===id)){
      p.echo={queued:id};
      return true;
    }
    return false;
  }

  offer(id){
    const p=this.s.player,b=this.f.campaign.guardian,track=this.track();
    if(track==null||b&&b.phase!=='struck')return;
    if(p.echo?.queued===id)this.bind(track);
    else{
      const windowMs=b?this.f.duration(b):760;
      p.echo={offer:windowMs,windowMs};
    }
  }

  bind(track){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    if(b){b.phase='echo';b.ms=0;}
    p.echo={active:true,ms:0,near:this.height(),far:0,path:[],left:patterns[track],cuts:2,hits:0};
    s.puff(p.x+32,p.y-44,mint,8);
    sound('twins-rise');
  }

  height(){
    const s=this.s,p=s.player;
    return Math.max(0,s.terrain.anchorAt(p.x)-p.y);
  }

  expire(dt,b){
    const p=this.s.player,a=p.echo;
    if(!a||a.active)return;
    if(this.track()==null||b&&b.phase!=='struck'&&!a.queued)delete p.echo;
    else if(a.queued){
      if(!this.s.bullets.some(v=>!v.dead&&v.kind==='frost'&&v.campaignTarget===a.queued))delete p.echo;
    }else if(a.offer>dt)p.echo={offer:a.offer-dt};
    else delete p.echo;
  }

  // Sample actual height, including an early release, wings or a second jump.
  // Retain one sample before the delayed instant for sub-frame interpolation.
  // Replace the array and state on every tick to preserve earlier Rewind frames.
  step(dt,b){
    const s=this.s,p=s.player,old=p.echo,ms=old.ms+dt,near=this.height();
    const path=old.path.concat([[ms,near]]),when=ms-delay;
    while(path.length>1&&path[1][0]<=when)path.shift();
    const [t0,h0]=path[0],[t1,h1]=path[1]??path[0];
    const far=when<=0?0:t0===t1?h0:mix(h0,h1,clamp((when-t0)/(t1-t0)));
    const a=p.echo={...old,ms,near,far,path};
    if(a.slash){
      const age=ms-a.slash.ms;
      if(age>=flight&&!a.slash.paid){
        a.slash={...a.slash,paid:true};
        this.impact(a,b);
        if(!a.cuts||!a.left||b?.hp===0)a.end=ms;
      }
      if(age>=rest)delete a.slash;
    }
    if(a.end==null&&!a.slash&&ms>=limit)a.end=ms;
    if(a.end==null){
      if(!a.slash&&(linedUp(a)&~linedUp(old)))sound('twins-latch');
      return;
    }
    if(ms-a.end<rest)return;
    delete p.echo;
    if(b){
      b.ms=0;b.phase=b.hp?'struck':'fall';
      if(!b.hp)sound('guardian-frost-break');
    }
    s.trailCounter(a.hits?'twins-gold':'wisp-pass',a.hits?
      'Frost Echo · '+(b?a.hits+' damage':'+'+a.hits+' Gold'):'Frost Echo · Cut on gold');
  }

  impact(a,b){
    const s=this.s,p=s.player,mask=a.slash.mask;
    if(!mask){sound('wisp-pass');return;}
    const n=Math.min(count(mask),b?b.hp:4),{x,y,w}=this.span();
    a.left&=~mask;a.hits+=n;
    for(const [i,k] of skulls.entries())if(mask&(1<<i))s.puff(x+w*k.x,y-k.h,gold,9);
    if(b){
      b.hp-=n;p.echoDamage=(p.echoDamage||0)+n;
      const heart=this.f.currentHeart(b);
      s.puff(heart.x,heart.y,gold,13);
    }else{
      s.goldCollected+=n;s.coinCount+=n;p.echoGold=(p.echoGold||0)+n;
    }
    sound(b?'guardian-frost-crack':'wheel-hit');
  }

  cue(){
    const p=this.s.player,a=p.echo;
    if(!a)return;
    if(a.queued)return {text:'Echo queued'};
    if(a.offer)return {text:'Cut to bind the wisp',option:'Frost Echo',control:'attack'};
    const hits=linedUp(a),option=a.cuts===2?'Two cuts':'Last cut';
    if(a.end!=null||a.slash)return {option:a.end==null?option:'',text:a.hits?'Frost Echo ×'+a.hits:a.slash?.mask?'Frost Echo':'Missed cut'};
    // The lower skull briefly crosses the thread on takeoff. Let a player
    // bank it, but teach the longer shot before asking for the last cut.
    if(hits&&(hits&3)===0&&(a.left&3))return {text:a.near>a.far?'Wait for the peak':'Wait for the echo',option};
    if(hits&&!p.attackCooldownMs)return {text:'Cut now ×'+count(hits),option,control:'attack'};
    if(a.far>10&&a.near<10)return {text:'Watch the echo',option};
    if((a.left&1)===0&&(a.near>10||a.far>0))return {text:'Land · Wait for the echo',option};
    return {text:p.grounded?'Hold Jump':'Cut when gold',option,control:p.grounded?'jump':''};
  }

  span(){
    const s=this.s,p=s.player;
    return {x:p.x+20,y:s.terrain.anchorAt(p.x)-43,w:Math.min(256,s.width*.46)};
  }

  draw(g){
    const s=this.s,a=s.player.echo,{x,y,w}=this.span(),time=s.steadyCues?0:s.elapsed;
    if(!a.active){
      const cx=x+w*.55,cy=y-28;
      g.fillStyle(ink,.95).fillCircle(cx,cy,20);
      wisp(g,cx,cy,'halo',13,time);
      g.lineStyle(3,mint).beginPath().arc(cx,cy,22,-Math.PI/2,-Math.PI/2+Math.PI*2*a.offer/a.windowMs).strokePath();
      return;
    }
    const ready=!a.slash&&!s.player.attackCooldownMs&&a.end==null?linedUp(a):0;
    const color=ready?gold:mint;
    const stroke=(near,far,width,tint,alpha=1)=>g.lineStyle(width,tint,alpha).lineBetween(x,y-near,x+w,y-far);
    stroke(a.near,a.far,8,ink,.94);
    stroke(a.near,a.far,ready?5:3,color);
    g.fillStyle(white).fillCircle(x,y-a.near,4);
    // The past half-second of movement rolls towards the wisp like a wave.
    if(!s.reducedMotion)for(let i=0;i<a.path.length;i+=3){
      const [ms,h]=a.path[i],t=clamp((a.ms-ms)/delay);
      g.fillStyle(blue,.65).fillCircle(x+w*t,y-h,2);
    }
    const cx=x+w,cy=y-a.far;
    g.fillStyle(ink,.96).fillCircle(cx,cy,18);
    wisp(g,cx,cy,'halo',14,time);
    g.lineStyle(3,blue).beginPath().arc(cx,cy,21,-Math.PI/2,-Math.PI/2+Math.PI*2*clamp(1-a.ms/limit)).strokePath();
    for(const [i,k] of skulls.entries()){
      if(!(a.left&(1<<i)))continue;
      const hot=ready&(1<<i),sx=x+k.x*w,sy=y-k.h,tint=hot?gold:blue;
      g.fillStyle(ink,.98).fillCircle(sx,sy,16);
      g.lineStyle(hot?3:1.5,tint).strokeCircle(sx,sy,15);
      g.fillStyle(tint).fillCircle(sx,sy-2,9).fillRoundedRect(sx-6,sy,12,10,2);
      for(const side of [-1,1]){
        g.fillTriangle(sx+side*5,sy-7,sx+side*12,sy-13,sx+side*9,sy);
        g.fillStyle(ink).fillCircle(sx+side*4,sy-1,2.8).fillRect(sx+side*2-1,sy+6,2,4);
        g.fillStyle(tint);
        if(hot)g.fillTriangle(sx-5,sy+side*23,sx+5,sy+side*23,sx,sy+side*18);
      }
    }
    if(a.slash){
      const {near,far,ms,mask}=a.slash,fade=clamp(1-(a.ms-ms)/rest);
      stroke(near,far,s.reducedMotion?5:14,mask?gold:blue,fade);
      stroke(near,far,4,white,fade);
    }
  }
}
