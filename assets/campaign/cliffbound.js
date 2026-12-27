// The rebound pays before the second Jump. Each kick crosses the gap in
// the same time, but the slipping boot changes the height of the whole arc.
const spans={0:1,5:2,10:3};
const top=116,span=132,rise=34,flight=600,grip=1800,reach=14;
const ink=0x15182d,mint=0x7affdf,gold=0xffbd3e,light=0xfff6d5;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const sound=id=>window.GRIM_ACTION_AUDIO?.play(id);
const arc=t=>4*rise*t*(1-t);
const boot=ms=>top-100*clamp(ms/grip);
const side=a=>a.leg%2?-1:1;
const wall=(a,t=0)=>a.base+span*(side(a)>0?t:1-t);

// The rising crystal is still moving during the kick. Forecast its height
// at the crossing, then resolve the real contact there, even on a long frame.
function gem(a,ms){
  const levels=a.boss?(a.high?[42,94,0,55]:[88,0,42,94]):
    a.count===1?[72]:a.count===2?[42,94]:[94,0,42];
  return rise+(levels[a.leg]||36+clamp(ms/1900)*66);
}
const linedUp=(a,ms)=>Math.abs(boot(ms)+rise-gem(a,ms+flight/2))<=reach;

export class Cliffbound {
  constructor(pass){this.pass=pass;this.s=pass.s;}

  marked(a){return a.boss||!!spans[a.index];}

  ready(){
    const s=this.s,p=s.player,a=p.stone,b=s.campaign.guardian;
    return a?.phase==='bounce'&&this.marked(a)&&a.age<=480&&!a.diving&&!p.grounded&&
      !p.holdSlide&&!p.hovering&&!p.airJumpUsed&&!p.attackMs&&!s.graveRush&&
      (!a.boss||b.phase==='stagger'&&b.hp>0);
  }

  jump(){
    const s=this.s,p=s.player,a=p.stone,b=s.campaign.guardian;
    if(a.phase==='cliff'){
      if(a.mode==='grip'){
        a.mode='kick';a.launch=a.age;a.age=0;a.start=s.elapsed;
        p.velocityY=-4*rise*1000/flight;p.visualLaunchVelocity=-p.velocityY;
        s.puff(p.x,p.y,mint,6);sound('wall-kick');
      }
      return true;
    }
    if(!this.ready())return false;
    Object.assign(a,{phase:'cliff',base:p.x,mode:'catch',start:s.elapsed,age:0,
      entry:this.pass.height(),leg:0,paid:0,count:a.boss?Math.min(b.hp,s.campaign.hard?4:3):spans[a.index]});
    p.jumpHeld=false;p.hoverPressKind='none';p.bufferJumpMs=0;p.velocityY=0;
    if(a.boss){b.phase='cliff';b.cast=false;b.ms=0;}
    sound('summit-low');
    return true;
  }

  cue(){
    const a=this.s.player.stone;
    if(a.mode==='catch')return {text:'Let your boots slip'};
    if(a.mode==='grip'){
      if(linedUp(a,a.age))return {text:'Jump now · kick through',control:'jump'};
      return {text:boot(a.age)+rise>gem(a,a.age+flight/2)?'Wait for the gold arc':'Below the crystal'};
    }
    if(a.mode==='kick'&&a.hit==null)return {text:'Cliffbound · '+(a.leg+1)+' / '+a.count};
    return {text:a.hit?'Crystal broken':a.hit===false?'Missed the crystal':'Lost grip'};
  }

  // The road stays at the takeoff point. Only the Reaper crosses between
  // the pillars. Relative heights survive rotation and saved Rewind frames.
  step(){
    const s=this.s,p=s.player,a=p.stone,b=s.campaign.guardian;
    const floor=s.terrain.anchorAt(a.base);
    a.age=(s.elapsed-a.start)*1000;
    const change=mode=>{a.mode=mode;a.start=s.elapsed;a.age=0;};
    const settle=()=>{
      a.from=p.x-a.base;a.height=floor-p.y;change('return');
    };
    if(a.mode==='catch'){
      p.y=floor-a.entry-(top-a.entry)*ease(a.age/250);
      if(a.age>=250){change('grip');sound('wall-plant');}
    }else if(a.mode==='grip'){
      p.y=floor-boot(a.age);p.velocityY=100000/grip;
      if(linedUp(a,a.age)&&!a.chimedArc){a.chimedArc=true;sound('wall-ready');}
      if(a.age>=grip)settle();
    }else if(a.mode==='kick'){
      const t=clamp(a.age/flight),h=boot(a.launch);
      p.x=wall(a,t);p.velocityY=4*rise*(2*t-1)*1000/flight;
      if(t>=.5&&a.hit==null){
        a.hit=linedUp(a,a.launch);
        if(a.hit){
          s.puff(a.base+span/2,floor-gem(a,a.launch+flight/2),gold,12);
          if(a.boss)sound('sling-cast');
          else{
            a.paid++;s.coinCount++;s.goldCollected++;p.cliffGold=(p.cliffGold||0)+1;
            s.trailCounter('stone-seal','Cliffbound · +'+a.paid+' Gold');
          }
        }else sound('stone-skim');
      }
      // Striking a crystal lifts the landing end of the arc to the next hold.
      p.y=floor-h-arc(t)-(a.hit?(top-h)*ease(t*2-1):0);
      if(a.boss&&a.hit&&t>=.86&&a.paid===a.leg){
        b.hp--;b.flash=230;a.paid++;p.cliffDamage=(p.cliffDamage||0)+1;
        s.trailCounter('guardian-stone-crack','Cliffbound · '+a.paid+' damage');
      }
      if(t>=1){
        if(!a.hit||a.paid===a.count)settle();
        else{
          a.leg++;delete a.hit;delete a.chimedArc;change('grip');
          sound('wall-plant');s.puff(p.x,p.y,mint,6);
        }
      }
    }else{
      const t=clamp(a.age/460);
      p.x=a.base+a.from*(1-t);p.y=floor-a.height*(1-t)-arc(t);
      p.velocityY=(a.height+4*rise*(2*t-1))*1000/460;
      if(t>=1){
        p.x=a.base;p.y=floor-1;p.velocityY=180;
        if(a.boss){b.phase='stagger';b.ms=0;b.lastSwing=s.swingSequence;}
        delete p.stone;
        if(!a.paid)s.trailCounter('stone-skim','Rebound kept');
        else s.trailCounter('summit-high','Cliffbound · '+a.paid+(a.boss?' damage':' Gold'));
      }
    }
  }

  draw(g){
    const s=this.s,p=s.player,a=p.stone,y=s.terrain.anchorAt(a.base),x=a.base+span/2;
    const scale=a.mode==='catch'?ease(a.age/250):a.mode==='return'?1-ease(a.age/460):1;
    for(const d of [-1,1]){
      const edge=x+d*(span/2+16);
      pillar(g,edge,y,d,scale);
      if(a.mode==='grip'&&side(a)===-d){
        const col=linedUp(a,a.age)?gold:mint;
        g.lineStyle(6,ink).lineBetween(edge,p.y,edge+d*20,p.y)
          .lineStyle(3,col).lineBetween(edge,p.y,edge+d*20,p.y);
        if(!s.reducedMotion)for(let i=0;i<4;i++){
          const t=(a.age/315+i*.25)%1;
          g.fillStyle(col,1-t).fillCircle(edge+d*10*t,p.y+40*t,2);
        }
      }
    }
    if(a.mode==='return')return;
    const flying=a.mode==='kick',ms=flying?a.launch:a.mode==='grip'?a.age:0;
    const aligned=linedUp(a,ms),c=aligned?gold:mint;
    if(a.mode!=='catch')for(let i=1;i<16;i++){
      const t=i/16;
      if(flying&&t>a.age/flight)continue;
      const dx=wall(a,t),dy=y-boot(ms)-arc(t)-(a.hit?(top-boot(ms))*ease(t*2-1):0);
      g.fillStyle(ink,.9).fillCircle(dx,dy,4).fillStyle(c).fillCircle(dx,dy,aligned?2.7:2);
    }
    const cy=y-gem(a,ms+(flying?Math.min(a.age,flight/2):0));
    if(!a.hit){
      const aim=y-gem(a,ms+flight/2);
      if(!flying&&cy>aim+1)for(const [width,col] of [[6,ink],[3,light]])
        g.lineStyle(width,col).lineBetween(x,cy-16,x,aim-20)
          .lineBetween(x-6,aim-14,x,aim-20).lineBetween(x+6,aim-14,x,aim-20);
      crystal(g,x,cy,aligned);
    }else{
      const t=clamp((a.age/flight-.5)/.36);
      if(!s.reducedMotion)g.lineStyle(4,light,1-t).strokeCircle(x,cy,14+32*t);
      const torso=this.pass.owner.art.pieces?.get('torso');
      if(a.boss&&torso&&t<1){
        const px=x+(torso.x-x)*t,py=cy+(torso.y-cy)*t-32*Math.sin(Math.PI*t);
        g.lineStyle(4,gold).lineBetween(px-14,py+6,px,py).fillStyle(light).fillCircle(px,py,6);
      }
    }
  }
}

function pillar(g,x,y,d,k){
  const at=(u,v)=>({x:x+d*u,y:y-k*v});
  const edge=[[0,0],[0,167],[9,184],[24,171],[20,138],[29,96],[22,54],[33,0]].map(p=>at(...p));
  g.fillStyle(0x41455d).fillPoints(edge,true).lineStyle(4,ink).strokePoints(edge,true);
  for(let i=0;i<4;i++){
    const h=i*40;
    g.fillStyle(i%2?0x606780:0x86879a).fillPoints([at(2,h),at(3,h+38),at(20,h+28)],true)
      .fillStyle(0x272440).fillPoints([at(6,h),at(18,h+24),at(23,h+3)],true)
      .fillStyle(0xc5bca7).fillPoints([at(3,h+37),at(3,h+29),at(13,h+29)],true)
      .lineStyle(1,0xf8d891).strokePoints([at(2,h+36),at(11,h+26),at(20,h+31)],false)
      .lineStyle(2,ink).strokePoints([at(1,h+38),at(11,h+28),at(23,h+34)],false);
  }
  g.lineStyle(3,mint).lineBetween(x,y,x,y-166*k);
  for(const n of [148,160])g.lineStyle(3,light).strokePoints([at(4,n),at(11,n-6),at(18,n)],false);
}

function crystal(g,x,y,ready){
  const c=ready?gold:mint;
  g.fillStyle(ink,.9).fillCircle(x,y,17).lineStyle(2,c).strokeCircle(x,y,16);
  g.fillStyle(c).fillTriangle(x,y-13,x-9,y,x,y+13).fillTriangle(x,y-13,x+9,y,x,y+13)
    .fillStyle(light).fillTriangle(x,y-13,x-9,y,x,y+3);
  if(ready)for(const d of [-1,1])g.lineStyle(3,gold).lineBetween(x-6,y+d*24,x,y+d*19)
    .lineBetween(x,y+d*19,x+6,y+d*24);
}
