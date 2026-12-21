// A bramble releases a single moth. Its flight follows the road, so pausing,
// slowing the world and rewinding all preserve the point of interception.
const markers=[635,1095,1760];
const violet=0xc695ff, light=0xffedbb, ink=0x281934;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const mix=(a,b,t)=>a+(b-a)*t;
const play=key=>window.GRIM_ACTION_AUDIO?.play('moth-'+key);
const echoDuration=185,lureRadius=52;
// Keep the lower wing clear of the time button on tall cover displays.
const lowHeight=36;

// Four tapered wings, paired eyespots and swallowtails. Use the encounter's
// graphics layer so a first sighting never waits on another texture download.
function moth(g,x,y,size,beat,alpha=1){
  const span=size*(.78+.22*Math.cos(beat));
  g.fillStyle(violet,.18*alpha).fillCircle(x,y,size*1.18);
  g.fillStyle(ink,.68*alpha).fillEllipse(x,y,size*1.62,size*1.3);
  for(const d of [-1,1]){
    const w=d*span;
    g.lineStyle(size*.09,light,alpha).lineBetween(x,y-size*.24,x+w*.37,y-size*.60);
    g.fillStyle(ink,alpha).fillTriangle(x,y+size*.34,x+w*1.14,y-size*.91,x+w*.88,y+size*.26);
    g.fillStyle(violet,alpha).fillTriangle(x,y,x+w*.74,y+size*.24,x+w*.42,y+size*.95);
    g.fillStyle(light,alpha).fillTriangle(x,y+.17*size,x+w,y-size*.77,x+w*.80,y+size*.14);
    g.fillStyle(0x995ac6,alpha).fillTriangle(x,y+.12*size,x+w*.85,y-size*.50,x+w*.61,y+size*.10);
    g.fillStyle(ink,alpha).fillCircle(x+w*.66,y-size*.18,size*.13);
    g.fillStyle(light,alpha).fillCircle(x+w*.66,y-size*.18,size*.065);
  }
  g.fillStyle(light,alpha).fillEllipse(x,y,size*.25,size*.94);
}

function bloom(s,g,x,y,t){
  if(t>=1)return;
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,r=s.reducedMotion?27:15+ease(t)*(i%2?38:23);
    const dx=Math.cos(a),dy=Math.sin(a);
    g.lineStyle(2.5,i%2?violet:light,1-t).lineBetween(x+dx*r,y+dy*r,x+dx*(r-9),y+dy*(r-9));
  }
  if(!s.reducedFlashes)g.lineStyle(2,violet,.85*(1-t)).strokeCircle(x,y,16+t*27);
}

export class Mothlight {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  // Called only by a registered blade hit, never a rush or an area clear.
  release(ob){
    const s=this.s,p=s.player,a=p.moth;
    if(!a||a.x!==ob.x||ob.type!=='bramble'||ob.dealtDamage||a.launch!=null||s.graveRush)return;
    a.low=a.meters!==635;
    a.launch=p.x;
    // Let the runner collect the Gold at 647.5 m before asking for a jump.
    a.goal=a.meters===635?a.x+360:a.meters===1095?a.x+257:p.x+235;
    this.trail.observe('Moth freed',a.meters);
    play('free');
  }

  point(a){
    const s=this.s,p=s.player;
    const origin=a.turned?a.launch+36:a.x+28;
    if(a.launch==null)return {x:origin,y:s.terrain.anchorAt(origin)-113};
    const t=ease((p.x-a.launch)/((a.goal-a.launch)*.69));
    const x=Math.min(p.x+188,mix(origin,a.goal,t));
    const height=mix(a.turned?lowHeight:113,a.low?lowHeight:151,t)+Math.sin(t*Math.PI)*(a.low?21:37);
    return {x,y:s.terrain.anchorAt(x)-height};
  }

  advance(){
    const s=this.s,p=s.player;
    if(s.graveRush){delete p.moth;return;}
    if(!p.moth){
      const m=markers.find(m=>{
        const dx=s.startX+m*window.GRIM_CONFIG.pxPerMeter-p.x;
        return dx>0&&dx<430;
      });
      if(!m)return;
      const x=s.startX+m*window.GRIM_CONFIG.pxPerMeter;
      if(!s.obstacles.some(o=>o.x===x&&!o.destroyed&&!o.dealtDamage))return;
      p.moth={x,meters:m};
    }
    const a=p.moth;
    if(a.done){
      if(s.elapsed-a.at>1.04)delete p.moth;
      return;
    }
    if(a.launch==null){
      if(p.x>a.x+25||!s.obstacles.some(o=>o.x===a.x&&!o.destroyed&&!o.dealtDamage))delete p.moth;
      return;
    }
    if(p.x<a.goal-48)return;
    const q=this.point(a),core=window.GRIM_CORE;
    const body=core.collisionBox(p.x,p.y,s.lowProfile);
    const matching=a.low?p.grounded&&p.sliding:!p.grounded&&p.jumpsUsed>0;
    if(matching&&core.overlaps(body,{x:q.x-18,y:q.y-18,width:36,height:36})){
      if(a.meters===1760&&a.low){
        a.turned=true;a.low=false;a.launch=p.x;a.goal=p.x+245;
        this.trail.observe('Moth took flight',a.meters);
        s.puff(q.x,q.y,violet,6);play('rise');
        return;
      }
      a.done='caught';a.at=s.elapsed;
      p.rescues=(p.rescues||0)+1;
      this.trail.observe('Moth caught',a.meters);
      s.puff(q.x,q.y,violet,9);play('catch');
    }else if(p.x>a.goal+48){
      a.done='miss';a.at=s.elapsed;
      this.trail.observe(a.turned?'Missed rising moth':'Moth escaped',a.meters);
    }
  }

  cue(a){
    const s=this.s,p=s.player;
    if(a.done==='caught')return {text:'Moth '+p.rescues+'/3 · Extra boss hit'};
    if(a.done==='miss')return s.elapsed-a.at<.6?{text:'Moth flew away'}:null;
    if(a.launch==null){
      if(p.attackMs>0)return {text:'Free the moth'};
      const lead=a.x-p.x;
      if(lead>s.speed*1.13)return;
      if(lead<=150&&lead>45&&p.attackCooldownMs<=0)return {text:'Cut to free the moth',control:'attack'};
      return {text:'Moth in the brambles'};
    }
    // Jump and Slide release stored time. Death's Delay stays active.
    const slow=s.powerManager.slowEffect();
    const slowMs=a.low&&!p.slowCooldownMs?slow.durationMs:(p.slowMs||0);
    const during=ms=>s.speed*(ms-Math.min(ms,slowMs)*(1-slow.multiplier))/1000;
    const lead=a.goal-p.x;
    if(a.low){
      if(p.sliding)return {text:a.meters===1760?'Stay low · Jump next':'Keep sliding'};
      return lead<=Math.min(s.speed*.56,during(710)+28)?{text:'Hold Slide for the moth',control:'slide'}:
        {text:a.meters===1760?'Slide, then Jump':'Moth diving'};
    }
    if(!p.grounded)return {text:'Follow the moth'};
    if(lead<=during(570))return {text:'Hold Jump for the moth',control:'jump'};
    return {text:a.turned?'Release Slide · Jump next':'Moth rising'};
  }

  // Rescues stay on the receipt. A moth can either draw a dive or echo
  // one heart strike, never both. Count an echo in flight as spent.
  available(b){
    const p=this.s.player;
    return (p.rescues||0)-(p.echoHits||0)-(p.lures||0)-(b?.echoMs>0?1:0);
  }

  canCall(f,b){
    const s=this.s,p=s.player;
    return b.phase==='wind'&&b.armed<0&&b.ms/f.duration(b)<.79&&
      this.available(b)>0&&!s.graveRush&&p.hp>0&&!s.lowProfile&&
      !p.grounded&&p.jumpsUsed>0&&s.terrain.anchorAt(p.x)-p.y>=65;
  }

  call(f,b){
    if(!this.canCall(f,b))return false;
    const s=this.s,p=s.player;
    b.lureWind=b.ms/f.duration(b);
    b.anchor=(p.x-f.world(b,0))/f.span();
    b.phase='lure';b.ms=0;b.lastSwing=s.swingSequence;
    delete b.runIn;
    p.lures=(p.lures||0)+1;
    this.trail.observe('Moth called','Guardian');
    play('call');
    return true;
  }

  clearOfDive(f,b){
    return Math.abs(this.s.player.x-f.world(b,b.anchor))>=lureRadius;
  }

  landLure(f,b){
    const s=this.s,p=s.player,x=f.world(b,b.anchor);
    delete b.lureWind;
    b.caught=this.clearOfDive(f,b);
    b.lureAt=s.elapsed;b.cuts=0;b.phase='open';b.ms=0;
    b.lureDamage=b.caught?Math.min(2,b.hp):0;
    s.puff(x,s.terrain.anchorAt(x)-5,violet,14);
    play('crash');
    if(!b.caught){
      this.trail.observe('Caught in dive','Guardian');
      if(!s.graveRush&&p.invulMs<=0){
        p.invulMs=window.GRIM_CONFIG.damageInvulnerabilityMs;
        s.takeDamage(1,'guardian dive');
      }
      return;
    }
    b.hp-=b.lureDamage;b.flash=190;
    p.lureHits=(p.lureHits||0)+1;
    this.trail.observe('Moth Lure','Guardian');
    if(!b.hp){
      b.phase='fall';
      window.GRIM_ACTION_AUDIO?.play('guardian-hart-release',2*b.anchor-1);
    }
  }

  drawLure(f,b,g){
    const s=this.s,p=s.player;
    if(b.phase!=='lure'){
      if(b.lureAt!=null&&s.elapsed-b.lureAt<.48){
        const x=f.world(b,b.anchor);
        bloom(s,g,x,s.terrain.anchorAt(x)-12,(s.elapsed-b.lureAt)/.48);
      }
      if(b.phase==='wind'&&b.armed<0&&b.ms<550&&p.grounded&&!s.lowProfile&&!s.graveRush&&
        !s.ui.arenaDirection&&!p.attackCooldownMs&&this.available(b)>0)
        return {text:'Jump to lure · or cut a vine'};
      if(this.canCall(f,b)&&p.attackCooldownMs<=0)return {text:'Tap Cut · Call a moth',control:'cut'};
      return;
    }
    const x=f.world(b,b.anchor),y=s.terrain.anchorAt(x)-4,t=clamp(b.ms/f.duration(b));
    const clear=this.clearOfDive(f,b),tint=clear?0x89ffda:0xff8058;
    // The outer ring is fixed. Only the countdown shrinks. Use a check
    // or an outward arrow in addition to colour, even with motion reduced.
    const {left,right}=f.bounds(b);
    const d=x-left<lureRadius+20?1:right-x<lureRadius+20?-1:-b.dir;
    const cy=y-61;
    g.fillStyle(ink,.7).fillEllipse(x,y,lureRadius*2,23);
    g.lineStyle(6,ink).strokeEllipse(x,y,lureRadius*2,23);
    g.lineStyle(3,tint).strokeEllipse(x,y,lureRadius*2,23);
    for(const side of [-1,1]){
      const edge=x+side*lureRadius;
      g.lineStyle(3,tint).lineBetween(edge,y,edge,y-17);
    }
    g.fillStyle(ink,.9).fillCircle(x,cy,25);
    g.lineStyle(3,tint).beginPath().arc(x,cy,24,-Math.PI/2,Math.PI*(1.5-2*t)).strokePath();
    moth(g,x,cy,16,s.reducedMotion?0:s.elapsed*20);
    for(const [width,color] of [[7,ink],[3,light]]){
      g.lineStyle(width,color);
      if(clear)g.beginPath().moveTo(x-8,y-25).lineTo(x-2,y-19).lineTo(x+9,y-32).strokePath();
      else for(const off of [27,38]){
        const a=x+d*off;
        g.beginPath().moveTo(a,y-36).lineTo(a+d*8,y-28).lineTo(a,y-20).strokePath();
      }
    }
    return clear?{text:'Stay outside the ring'}:
      {text:d>0?'Move right · Clear the ring':'Move left · Clear the ring',control:d>0?'right':'left'};
  }

  companions(g,arena=false){
    const s=this.s,p=s.player,b=s.campaign.guardian;
    const count=this.available(b);
    const dir=arena&&p.x-s.cameraX<95?1:-1;
    for(let i=0;i<count;i++){
      const t=s.reducedMotion?0:s.elapsed*4+i*2.1;
      const x=p.x+dir*(50+i*19),y=p.y-(s.lowProfile?62:102)+i*6+5*Math.sin(t);
      moth(g,x,y,9,t*3,.92);
    }
  }

  draw(g){
    const s=this.s,p=s.player,a=p.moth;
    this.companions(g);
    if(!a)return;
    const beat=s.reducedMotion?0:s.elapsed*18;
    const q=this.point(a);
    if(a.done){
      const t=clamp((s.elapsed-a.at)/.46);
      if(a.done==='caught')bloom(s,g,q.x,q.y,t);
      else if(t<1)moth(g,q.x,q.y-(s.reducedMotion?0:85*t),16,beat,1-t);
      return;
    }
    if(a.launch==null){
      g.lineStyle(2,violet,.9).lineBetween(q.x-12,q.y+8,q.x+6,q.y+55)
        .lineBetween(q.x+12,q.y+8,q.x-6,q.y+55);
      g.lineStyle(2,light,.93).strokeCircle(q.x,q.y,24);
    }else{
      const dy=a.low?1:-1;
      if(!s.reducedMotion)for(let i=1;i<6;i++){
        const phase=s.elapsed*7-i;
        g.fillStyle(i%2?violet:light,.86-i*.13).fillCircle(q.x-i*9,q.y+Math.sin(phase)*7-i*dy*2,3-i*.35);
      }
      const y=q.y-30;
      for(const [w,c] of [[6,ink],[3,light]])g.lineStyle(w,c,1).beginPath()
        .moveTo(q.x-8,y-dy*4).lineTo(q.x,y+dy*4).lineTo(q.x+8,y-dy*4).strokePath();
    }
    moth(g,q.x,q.y,20,beat);
  }

  // Each surviving heartwood hit can send one companion after the blade.
  // The echo is faster than the next swing. Both its timer and the number
  // already used are part of the same world snapshot as the Guardian's HP.
  echo(b){
    if(b.echoMs>0||this.available(b)<=0)return;
    b.echoMs=echoDuration;
  }

  stepEcho(fight,b,dt){
    b.echoMs=Math.max(0,b.echoMs-dt);
    if(b.echoMs>0||!b.hp)return;
    const s=this.s,p=s.player,q=fight.heart(b);
    p.echoHits=(p.echoHits||0)+1;
    b.hp--;b.flash=160;b.echoAt=s.elapsed;
    this.trail.observe('Moth echo','Guardian');
    s.puff(q.x,q.y,violet,12);play('echo');
    if(!b.hp){
      b.phase='fall';b.ms=0;
      window.GRIM_ACTION_AUDIO?.play('guardian-hart-release',2*b.anchor-1);
    }
  }

  drawEcho(fight,b,g){
    const s=this.s,p=s.player;
    if(b.hp)this.companions(g,true);
    const q=fight.heart(b);
    if(b.echoMs>0){
      const t=1-b.echoMs/echoDuration;
      const x=mix(p.x,q.x,t),y=mix(p.y-77,q.y,t)-Math.sin(Math.PI*t)*(s.reducedMotion?0:49);
      g.lineStyle(2,violet,.85).lineBetween(x,y,q.x,q.y);
      moth(g,x,y,16,s.reducedMotion?0:t*9);
    }
    if(b.echoAt!=null)bloom(s,g,q.x,q.y,(s.elapsed-b.echoAt)/.39);
  }
}
