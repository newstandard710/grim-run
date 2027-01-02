// Spin above a planted heel. Use the same tangent, gravity and plate crossing
// for the dotted preview, the live throw and a shot resumed on another screen.
const rad=38,gravity=212,speeds=[0,240,316,400];
const wind=200,turn=1720,final=wind+3*turn-340;
const dark=0x201422,iron=0x574053,brass=0xc97543,red=0xff5d2c;
const mint=0x82ffdc,gold=0xffc642,white=0xfff6d3;
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);
const clamp=t=>Math.max(0,Math.min(1,t));
const center=i=>wind+(i-.5)*turn;
const column=i=>76+51*i;
const turnAt=ms=>Math.max(1,Math.min(3,1+Math.floor((ms-wind)/turn)));

function launch(angle,power){
  const u=Math.cos(angle),v=Math.sin(angle);
  return {x:rad*v,y:-rad*u,vx:speeds[power]*u,vy:speeds[power]*v};
}
function point(shot,ms){
  const t=ms/1000;
  return {x:shot.x+shot.vx*t,y:shot.y+(shot.vy+gravity*t/2)*t};
}
function crossing(shot,x){return 1000*(x-shot.x)/shot.vx;}

// Space the plates along the fully wound throw. The last plate keeps
// moving after release, so the sight must lead it by the time of flight.
function plate(a,i,ms){
  const arc=launch(a.aim,a.count),x=column(i),dt=crossing(arc,x);
  const drift=i===2&&a.moving?32*Math.sin((ms-center(3)-dt)/490):0;
  return {x,y:point(arc,dt).y+drift};
}

export function sight(a,ms=a.ms){
  const power=turnAt(ms),t=(ms-center(power))*2/turn;
  // Stretch the top of the swing to give a thumb time to release.
  const angle=a.aim+Math.PI*t-.86*Math.sin(Math.PI*t);
  const shot=launch(angle,power),hits=[];
  if(shot.vx>100)for(let i=0;i<a.count&&hits.length<power;i++){
    const dt=crossing(shot,column(i)),at=plate(a,i,ms+dt);
    if(dt<=880&&Math.abs(point(shot,dt).y-at.y)<=16)hits.push({i,dt,...at});
  }
  return {shot,power,hits};
}

export class MeteorHammer {
  constructor(fight){this.s=fight.scene;}

  ready(){
    const s=this.s,p=s.player,w=p.knellWave,b=s.campaign.guardian;
    if(!s.campaign.meteorHammer||!w||w.boss!==!!b||p.hammer||!s.gunUnlocked||s.gunCooldownMs>0||
      !p.grounded||p.sliding||p.holdSlide||p.slab||s.graveRush||p.onSoulPlatform)return false;
    if(b)return b.causeway&&b.hp>0&&!b.boarded&&['plant','bridge'].includes(b.phase)&&p.x<b.handX;
    // Leave enough runway to jump the second half of a Hard pair.
    return !s.terrain.nextOpenGap(p.x,p.x+87);
  }

  shoot(){
    if(!this.ready())return false;
    const s=this.s,p=s.player,w=p.knellWave,b=s.campaign.guardian;
    const count=b?Math.min(3,b.hp):!w.double?1:w.left===s.forestRoute.gaps[1].x?2:3;
    const aim=b?(b.pass%2?.02:-.12):[0,-.08,.35,-.14][count];
    p.hammer={ms:0,boss:!!b,aim,count,moving:count===3&&(!b||s.campaign.hard),paid:0};
    delete p.knellWave;
    // A fast Shoot can catch the last part of the landing swing.
    delete p.cleaveSwing;
    p.attackMs=p.previousAttackMs=0;
    p.visualFireMs=window.GRIM_COMBAT_ART?.FIRE_MS||180;
    p.visualShotMotion=s.combatArt?.shotReady===true;
    s.motionArt?.rising?.acceptBow();
    if(b){b.phase='hammer';b.ms=0;b.handX=null;}
    play('bow-shot');
    s.refreshTrailFeedback();
    return true;
  }

  cut(){
    const s=this.s,p=s.player,a=p.hammer;
    if(a.fired!=null||a.ms<wind||a.done!=null)return;
    const {shot,hits,power}=sight(a);
    p.hammer={...a,shot,hits,power,fired:a.ms};
    s.swing();
    play('wire-snap');
    s.refreshTrailFeedback();
  }

  step(dt){
    const s=this.s,p=s.player,b=s.campaign.guardian,old=p.hammer;
    // Every Rewind frame owns its count and clock. Flight data is immutable.
    const a=p.hammer={...old,ms:old.ms+dt};
    if(a.done!=null){
      if(a.ms-a.done<340)return;
      delete p.hammer;
      if(b){
        b.phase=b.hp?'recover':'fall';b.ms=0;b.hitPart='hammer';
        b.scrollRate=b.hp?.42:.31;b.missed=!a.paid;
        if(!b.hp)play('guardian-basalt-fall');
      }
      const result=b?a.paid+' damage':'+'+a.paid+' Gold';
      s.trailCounter(a.paid?'slab-smash':'slab-land',a.paid?'Meteor Hammer · '+result:
        a.fired==null?'Stone cooled · Cut on gold':'Miss · Cut on gold');
      return;
    }
    if(a.fired==null){
      if(a.ms>=final){a.done=final;return;}
      if(old.ms<wind&&a.ms>=wind)play('sling-hook');
      if(old.ms>=wind&&turnAt(old.ms)!==turnAt(a.ms))play('wire-tight');
      const now=sight(a);
      if(now.hits.length===a.count&&sight(old).hits.length<a.count)play('slab-ring');
      return;
    }

    const age=a.ms-a.fired;
    while(a.paid<a.hits.length&&age>=a.hits[a.paid].dt){
      const hit=a.hits[a.paid++],at=this.frame().at(hit);
      if(b){
        b.hp--;p.hammerDamage=(p.hammerDamage||0)+1;
      }else{
        s.coinCount++;s.goldCollected++;p.hammerGold=(p.hammerGold||0)+1;
      }
      s.puff(at.x,at.y,gold,9);
      play('chain-'+a.paid);
    }
    if(a.paid&&a.paid===a.hits.length&&(a.paid===a.power||a.paid===a.count))
      a.done=a.fired+a.hits.at(-1).dt;
    else if(age>=880||point(a.shot,age).y>78||point(a.shot,age).x>211)
      a.done=a.ms;
  }

  cue(){
    const a=this.s.player.hammer;
    if(!a)return this.ready()?{text:'Shoot to hook the stone',control:'crossbow'}:null;
    if(a.done!=null)return {text:a.paid?'Smashed ×'+a.paid:a.fired==null?'Stone cooled':'Miss'};
    if(a.fired!=null)return {text:'Meteor Hammer ×'+a.power};
    if(a.ms<wind)return {text:'Hooked'};
    const {hits,power}=sight(a),n=hits.length;
    if(n)return {text:n===a.count?'Cut now · smash '+n:
      'Cut for '+n+(power<a.count?' or wind again':' · aim for '+a.count),control:'attack'};
    return {text:power===3?'Last turn · Cut on gold':power<a.count?'One more turn adds power':'Cut on gold'};
  }

  frame(){
    const s=this.s,p=s.player;
    const room=s.cameraX+s.width-p.x-(s.width>s.height?132:10);
    const scale=Math.max(.64,Math.min(1.22,(room-40)/199));
    const x=p.x+40,y=p.y-80;
    return {x,y,scale,at:q=>({x:x+q.x*scale,y:y+q.y*scale})};
  }

  // The Colossus holds the seals out along the forearm. Use the same
  // anchors as the contact test even on the narrow cover display.
  pose(){
    const s=this.s,a=s.player.hammer,{at}=this.frame();
    const age=a.paid?a.ms-a.fired-a.hits[a.paid-1].dt:1000;
    const recoil=s.reducedMotion?0:Math.sin(Math.PI*clamp(age/240));
    const hand=at(plate(a,0,a.ms)),elbow=at(plate(a,1,a.ms));
    // Only the outer seal slides. Keep the shoulder socket and both feet planted.
    const shoulder={x:at({x:column(2),y:0}).x,y:s.player.y-96};
    hand.x+=recoil*10;elbow.y-=recoil*9;
    return {hand,elbow,shoulder,frame:3,lean:6*recoil,sole:shoulder.y+83,bridge:null};
  }

  draw(g){
    const s=this.s,p=s.player,a=p.hammer;
    if(!a){
      if(!this.ready())return;
      const t=clamp((s.elapsed-p.knellWave.at)/.66);
      const x=p.x+78,y=p.y-36-28*Math.sin(t*Math.PI);
      g.lineStyle(6,dark).strokeCircle(x,y,18);
      g.lineStyle(3,mint).beginPath().arc(x,y,18,-Math.PI/2,Math.PI*(1.5-2*t)).strokePath();
      rock(g,x,y,10);
      return;
    }
    const {x,y,scale,at}=this.frame();
    const flying=a.fired!=null,view=flying?a:sight(a);
    const {shot,hits,power}=view,lit=hits.length>0;
    const age=flying?(a.done??a.ms)-a.fired:0;
    if(!flying){
      const u=clamp(a.ms/wind),stone=at(shot);
      const tip={x:stone.x*u+(p.x+78)*(1-u),y:stone.y*u+(p.y-47)*(1-u)};
      g.lineStyle(5,dark,.7).strokeCircle(x,y,rad*scale);
      g.lineStyle(1.5,brass,.8).strokeCircle(x,y,rad*scale);
      g.lineStyle(6,dark).lineBetween(p.x+15,p.y-60,x,y).lineBetween(x,y,tip.x,tip.y);
      g.lineStyle(2,white).lineBetween(p.x+15,p.y-60,x,y).lineBetween(x,y,tip.x,tip.y);
      for(let i=0;i<6;i++){
        const t=i/6,bx=x+(tip.x-x)*t,by=y+(tip.y-y)*t;
        g.fillStyle(dark).fillCircle(bx,by,3.8).fillStyle(i%2?brass:white).fillCircle(bx,by,2.3);
      }
      if(a.done==null&&shot.vx>100&&u===1){
        for(let d=12;d<=222;d+=10){
          const q=point(shot,1000*d/speeds[power]);
          if(q.x>200||q.y>75||q.y< -86)break;
          if((hits.length===power||hits.length===a.count)&&q.x>=hits.at(-1).x)break;
          const dot=at(q);
          g.fillStyle(dark,.95).fillCircle(dot.x,dot.y,3.5);
          g.fillStyle(lit?gold:white).fillCircle(dot.x,dot.y,2);
        }
      }
      for(let i=0;i<3;i++){
        const ax=x+(i-1)*13,ay=y+rad*scale+22;
        g.fillStyle(dark).fillCircle(ax,ay,6).fillStyle(i<power?gold:iron).fillCircle(ax,ay,4);
      }
      if(a.done==null)rock(g,tip.x,tip.y,12*scale);
    }else if(a.done==null){
      if(!s.reducedMotion)for(let i=7;i>0;i--){
        const tail=at(point(shot,Math.max(0,age-10*i)));
        g.fillStyle(i>4?red:gold,.9-i*.092).fillCircle(tail.x,tail.y,(12-i)*scale);
      }
      const q=at(point(shot,age));
      rock(g,q.x,q.y,12*scale);
    }

    for(let i=0;i<a.count;i++){
      const hit=hits.find(v=>v.i===i);
      if(flying&&hit&&age>=hit.dt){
        const t=clamp((a.ms-a.fired-hit.dt)/320),q=at(hit);
        g.lineStyle(4,gold,1-t).strokeCircle(q.x,q.y,s.reducedMotion?18:14+t*22);
        if(!s.reducedMotion)for(let j=0;j<7;j++){
          const dx=Math.cos(j*.9),dy=Math.sin(j*.9),r=14+30*t;
          g.lineStyle(4,j%2?white:brass,1-t).lineBetween(q.x+dx*r,q.y+dy*r+20*t*t,
            q.x+dx*(r+8),q.y+dy*(r+8)+20*t*t);
        }
        continue;
      }
      const q=at(plate(a,i,a.ms));
      if(i===2&&a.moving){
        g.lineStyle(6,dark).lineBetween(q.x,q.y-23,q.x,q.y+23);
        g.lineStyle(2,brass).lineBetween(q.x,q.y-23,q.x,q.y+23);
      }
      seal(g,q.x,q.y,14*scale,!!hit&&a.done==null);
    }
  }
}

function rock(g,x,y,r){
  g.fillStyle(dark).fillCircle(x,y,r+2).fillStyle(red).fillCircle(x,y,r);
  g.fillStyle(iron).fillTriangle(x-r,y,x+r*.3,y-r,x,y+r);
  g.fillStyle(dark).fillTriangle(x+r,y,x+r*.5,y-r,x-r*.4,y);
  g.lineStyle(2.5,gold).lineBetween(x-r*.6,y-r*.5,x+r*.2,y).lineBetween(x+r*.2,y,x-r*.4,y+r*.75);
  g.lineStyle(1.6,white).beginPath().arc(x,y,r,3.7,5.2).strokePath();
}

function seal(g,x,y,r,lit){
  const rim=lit?gold:brass;
  g.fillStyle(dark).fillCircle(x,y,r+4).lineStyle(lit?4:2,rim).strokeCircle(x,y,r+1);
  g.fillStyle(lit?white:0xffc093).fillCircle(x,y-r*.13,r*.68).fillRect(x-r*.42,y,r*.84,r*.65);
  for(const side of [-1,1]){
    g.fillStyle(dark).fillTriangle(x+side*r*.56,y-r*.32,x+side*r*.11,y-r*.1,x+side*r*.4,y+r*.13);
    g.lineStyle(1.5,dark).lineBetween(x+side*2,y+r*.42,x+side*2,y+r*.7);
  }
  if(lit)g.fillStyle(gold).fillTriangle(x+6,y-r-13,x-6,y-r-13,x,y-r-6);
}
