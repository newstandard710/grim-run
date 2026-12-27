import {hookId} from './soul-hook.js?v=dfb8c9a20a1f';

// Clockwise order from the front socket. The lower stone is one Cut away,
// the upper one is one Shoot away. The shield stays put between impacts.
const colors=[0xffc34f,0x61fadd,0xdca0ff];
const shapes=['circle','triangle','square'];
const ink=0x17112b,ivory=0xfff6d6,red=0xff7868;
const turn=2*Math.PI/3,flight=300,recoil=210;
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);
const incoming=a=>a.code[a.index];
const matched=a=>incoming(a)===a.face;
const span=a=>a.index===0?a.interval+450:a.interval;
const clamp=t=>Math.max(0,Math.min(1,t));

function pattern(s,b,hard){
  if(!b){
    if(s.player.nextPrism===1)return [1];
    if(s.player.nextPrism===2)return [2,1];
    return [1,1,2];
  }
  // Vary the double without advancing the chapter's seeded generator.
  const first=1+(((s.seed>>>0)+b.cycle)%2),other=3-first;
  const series=b.cycle%2?[first,0,0,other]:[first,first,other,0];
  return series.slice(0,Math.min(b.hp,hard?4:3));
}

export class FacetGuard {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  offered(){
    const s=this.s,p=s.player;
    return this.f.campaign.facetGuard&&!p.grounded&&!p.airTuck&&!p.holdSlide&&
      s.gunCooldownMs<=0&&hookId(this.f)&&!s.bullets.some(v=>!v.dead&&v.kind==='prism'&&v.campaignTarget);
  }

  begin(){
    if(!this.offered())return false;
    const s=this.s,p=s.player,c=this.f.campaign,b=c.guardian;
    p.facets={code:pattern(s,b,c.hard),interval:c.hard?830:1000,index:0,ms:0,face:0,hits:0};
    (b||p).hookSpent=true;
    if(b){b.phase='guard';b.ms=0;}
    else{p.prismPhase='guard';p.prismMs=0;}
    sound('glass-link');
    s.refreshTrailFeedback();
    return true;
  }

  rotate(direction){
    const p=this.s.player,a=p.facets;
    if(a.ms>=span(a))return false;
    // Input changes contact immediately. The turn animation settles by impact.
    p.facets={...a,face:(a.face+direction+3)%3,turned:a.ms,direction};
    sound(matched(p.facets)?'light-pair':'prism-open');
    this.s.refreshTrailFeedback();
    return true;
  }

  cue(){
    const s=this.s,p=s.player,a=p.facets;
    if(!a){
      if(!this.f.campaign.facetGuard)return;
      if(!this.f.campaign.guardian&&!p.nextPrism&&s.distance>=22&&!s.graveRush)
        return {text:'At the brackets · Jump then Cut',sweep:true};
      if(p.attackCooldownMs<=0&&this.offered())
        return {text:'Cut in the air to guard',control:'attack',sweep:true};
      return;
    }
    const front=matched(a);
    if(a.done)return {text:a.hits?'':'Miss · dodge the beam'};
    if(a.ms>=span(a))return {text:front?'Reflected':'Cracked'};
    if(front)return {text:'Matched · stay put'};
    const top=(a.face+2)%3===incoming(a);
    if(!this.f.campaign.guardian&&p.nextPrism<=2)
      return {text:(top?'Shoot':'Cut')+' to match the '+shapes[incoming(a)],control:top?'crossbow':'attack'};
    return {text:'Shoot for top · Cut for bottom',option:'Match the '+shapes[incoming(a)]};
  }

  step(dt){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    // World snapshots can share this object. Never mutate a prior frame.
    const a=p.facets={...p.facets};
    a.ms+=dt;
    const contact=span(a);
    if(!a.done){
      if(a.ms-dt<contact&&a.ms>=contact)sound(matched(a)?'light-catch':'flock-miss');
      if(a.ms<contact+flight)return;
      if(matched(a)){
        a.hits++;
        if(b){
          b.hp--;p.facetDamage=(p.facetDamage||0)+1;
          s.trailCounter(b.hp?'guardian-prism-crack':'guardian-prism-break','Facet Guard · −1 HP');
        }else{
          s.coinCount++;s.goldCollected++;p.facetGold=(p.facetGold||0)+1;
          s.trailCounter('prism-break','Facet Guard · +1 Gold');
        }
      }
      // Keep the orientation even on a miss. Another symbol can still land.
      a.kick=matched(a);
      if(a.index+1<a.code.length){
        a.ms-=contact+flight;a.index++;
        delete a.turned;
        return;
      }
      a.done=true;
    }
    if(a.ms<contact+flight+recoil)return;
    delete p.facets;
    if(b){
      b.ms=0;b.phase=b.hp===0?'fall':a.hits?'struck':'align';
      if(!a.hits)sound(b.high?'guardian-prism-lift':'guardian-prism-lower');
    }else{
      p.prismMs=0;
      if(a.hits)p.prismPhase=null;
      else this.f.warnRoad(p.prismHigh);
    }
  }

  kick(){
    const a=this.s.player.facets;
    const elapsed=a.done?a.ms-span(a)-flight:a.ms;
    return a.kick?1-clamp(elapsed/recoil):0;
  }

  draw(g,target){
    const s=this.s,p=s.player,a=p.facets,front=matched(a),hit=this.kick();
    const lift=a.index||s.reducedMotion?1:clamp(a.ms/330);
    const x=p.x+61+72*(1-lift)**2,y=s.terrain.anchorAt(p.x)-98,r=31;
    const contact=span(a),delay=a.index?0:330;
    const t=clamp((a.ms-delay)/(contact-delay)),back=clamp((a.ms-contact)/flight);
    const color=colors[incoming(a)],at=x+r+17;
    const spin=s.reducedMotion||a.turned==null?0:a.direction*turn*(1-clamp((a.ms-a.turned)/155))**2*clamp((contact-a.ms)/100);
    // Keep the three silhouettes upright, even while the rim is turning.
    g.lineStyle(5,ink).lineBetween(p.x+17,s.feetY-50,x,y);
    g.lineStyle(2,ivory).lineBetween(p.x+17,s.feetY-50,x,y);
    g.fillStyle(ink,.92).fillCircle(x,y,r+3);
    g.lineStyle(2,0xbd905d).strokeCircle(x,y,r);
    for(let i=0;i<3;i++){
      const theta=i*turn+spin,u=x+Math.cos(theta)*r,v=y+Math.sin(theta)*r;
      g.lineStyle(5,0x81587d).lineBetween(x,y,u,v);
      g.lineStyle(1.6,ivory).lineBetween(x,y,u,v);
    }
    for(let i=0;i<3;i++){
      const theta=(i-a.face)*turn+spin;
      gem(g,x+r*Math.cos(theta),y+r*Math.sin(theta),i,i===a.face?16:13);
    }
    g.fillStyle(ivory).fillCircle(x,y,5);
    g.fillStyle(ink).fillCircle(x,y,3);
    const tint=front?ivory:back?red:0xb7a4d9;
    g.lineStyle(front?3:2,tint).strokeCircle(x+r,y,18);
    if(front)g.lineStyle(3,color).beginPath().arc(x+r,y,22,-1.16,1.16).strokePath();
    // The projectile flies to the shield, then follows a straight ray back.
    // Only a complete return breaks the lantern or removes a health pip.
    const u=back?1-back:t,tx=target.x,ty=target.y;
    const dx=tx+(at-tx)*u,dy=ty+(y-ty)*u-(back?0:104*u*(1-u));
    if(lift<1)return;
    if(!back){
      for(let i=1;i<=10;i++){
        const q=i/11;
        if(q>t)g.fillStyle(ivory,.8).fillCircle(tx+(at-tx)*q,ty+(y-ty)*q-104*q*(1-q),1.7);
      }
      gem(g,dx,dy,incoming(a),14);
      g.lineStyle(2.5,ivory).beginPath().arc(dx,dy,17,-Math.PI/2,Math.PI*(1.5-2*t)).strokePath();
    }else if(front&&!a.done){
      for(const [width,c] of [[9,ink],[6,color],[2,ivory]])g.lineStyle(width,c).lineBetween(at,y,dx,dy);
      gem(g,dx,dy,incoming(a),11);
    }
    if(back&&!front)burst(g,s,at,y,red,back);
    if(hit)burst(g,s,tx,ty,ivory,1-hit);
  }
}

function gem(g,x,y,i,r){
  const c=colors[i],d=r*.57;
  g.fillStyle(ink).fillCircle(x,y,r);
  g.lineStyle(1.5,c).strokeCircle(x,y,r-1);
  g.fillStyle(c);
  if(i===0)g.fillCircle(x,y,d);
  if(i===1)g.fillTriangle(x,y-d-2,x-d-1,y+d,x+d+1,y+d);
  if(i===2)g.fillRect(x-d,y-d,2*d,2*d);
}

function burst(g,s,x,y,color,t){
  const r=s.reducedMotion?20:12+32*t;
  g.lineStyle(s.reducedFlashes?2:4,color,1-t).strokeCircle(x,y,r);
  if(s.reducedMotion)return;
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,dx=x+Math.cos(a)*r,dy=y+Math.sin(a)*r;
    g.fillStyle(color,1-t).fillTriangle(dx-4,dy,dx+4,dy-6,dx+1,dy+5);
  }
}
