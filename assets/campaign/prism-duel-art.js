import {drawSweep} from './prism-sweep.js?v=f95bacd77646';
import {drawRally} from './prism-rally.js?v=0faf9ea312d3';
import {hookId, hookPoint, drawHook, drawBreak} from './soul-hook.js?v=dfb8c9a20a1f';
import {drawTwin} from './glass-twin.js?v=96a1b849ae0e';
import {drawCharge,drawGuard,wickDamage} from './light-thief.js?v=91ae74839c9e';
import {canCueShot,drawShotBrackets} from './road-cues.js?v=d4452cbbda33';

const atlas = 'prism-duel';
const frames = ['guard','lower','lift','open','hurt','shatter'];
const ink=0x211827, brass=0xc38c48, pearl=0xfff4d6, mint=0x7ffff0, gold=0xffc15c, violet=0xc7a7ff;
const clamp = n => Math.max(0,Math.min(1,n));
const ease = n => { const t=clamp(n); return t*t*(3-2*t); };
const mix = (a,b,t) => a+(b-a)*t;

export function beamLane(s,high) {
  // The underside of the bright high ray is 77.5px above the floor. Its last
  // leg is level across the Reaper, including on a Hard bank through a relay.
  return {y:s.terrain.anchorAt(s.player.x)-(high ? 82.5 : 19), half:5};
}

function pose(fight,b) {
  const s=fight.scene, floor=s.terrain.anchorAt(s.player.x);
  // The closed painting occupies 334 of its 384 source pixels. At this scale
  // it stands 161px tall beside the original lantern's 107px silhouette.
  const guarding=b.phase==='guard';
  const size=Math.min(185,s.width*(guarding?.40:.62),Math.max(150,s.height-84));
  const reserve=s.width>s.height && s.width<1080 ? Math.min(145,s.width*.176) : 9;
  const lead=Math.min(310,s.width*(guarding?.47:.40),s.width*(1-window.GRIM_CONFIG.reaperXRatio)-reserve-size*.415);
  const t=clamp(b.ms/fight.duration(b)),beat=Math.sin((s.elapsed-b.musicStart)*2.4);
  let x=s.player.x+lead, y=floor-size*.49-12+beat*2.5, angle=beat*1.8, alpha=1,frame='guard';
  switch (b.phase) {
    case 'arrival': {
      const drop=1-ease(t/.80);
      y-=drop*size*.42; x+=drop*28; angle-=drop*15; alpha=.25+.75*ease(t/.32); break;
    }
    case 'align':
    case 'pulse': {
      const tilt=b.phase==='pulse'?1:ease(t/.52),push=b.phase==='pulse'?Math.sin(Math.PI*t):0;
      frame=tilt>.15?(b.high?'lift':'lower'):'guard';
      y+=(b.high?-13:12)*tilt; x-=tilt*(b.high?2:10);
      angle+=(b.high?9:-12)*tilt+push*5; break;
    }
    case 'facet':
      frame=b.high?'lift':'lower'; angle+=(b.high?9:-12)*(1-ease(t/.6)); break;
    case 'converge':
      frame=t>.75?'hurt':'guard';angle-=t*t*9;break;
    case 'reaction':
    case 'glassfall': {
      const a=s.player.reaction||s.player.glassfall,kick=a.impact==null?0:1-ease((a.ms-a.impact)/230);
      frame=kick?'hurt':'open';
      if(!s.reducedMotion){x+=kick*9;angle+=kick*12;}
      break;
    }
    case 'relay': {
      const a=s.player.relay,kick=a.last==null?Infinity:a.ms-a.hitAt;
      frame=kick<270?'hurt':'open';
      if(!s.reducedMotion&&kick<270)angle+=10*(1-kick/270);
      break;
    }
    case 'flight':
      frame=s.player.shard.paid?'hurt':'open';
      break;
    case 'snare':
      frame=s.player.snare.paid?'hurt':'open';
      break;
    case 'guard': {
      const kick=fight.guard.kick();
      frame=kick?'hurt':'open';
      // Keep the incoming shape clear of the shield in portrait.
      if(!s.reducedMotion){x+=kick*6;angle+=kick*11;}
      break;
    }
    case 'fork': {
      const a=s.player.fork;
      const kick=a.hits?1-ease((a.ms-a.span)/290):0;
      frame=kick?'hurt':'open';
      angle+=kick*14;x+=kick*12;
      break;
    }
    case 'rail': {
      const rail=s.player.rail;
      const kick=rail?.broke?1-ease(rail.at/110):0;
      frame=kick?'hurt':'open';
      angle+=kick*13;x+=kick*12;
      break;
    }
    case 'sweep':
      frame='open';
      if(b.sweepAt!=null&&b.ms-b.sweepAt<290){
        const recoil=1-ease((b.ms-b.sweepAt)/290);
        frame='hurt';angle+=recoil*12;x+=recoil*10;
      }
      break;
    case 'rally':
      if(b.lob&&t<.29){
        const kick=1-ease(t/.29);
        frame='hurt';angle+=kick*13;x+=kick*10;
      }
      break;
    case 'smash':
      angle-=ease(t)*7;break;
    case 'turn':
      frame=t<.45?(b.high?'lift':'lower'):'guard'; break;
    case 'return':
      frame=t>.85?'hurt':'guard'; angle+=t>.85?(t-.85)*42:0; break;
    case 'reel':
      frame='open';angle-=ease(b.ms/310)*10;x-=18*ease(b.ms/310);break;
    case 'expose': {
      const drop=ease(b.ms/390);
      frame='open'; x-=drop*Math.min(31,lead*.15); y+=drop*9; angle-=drop*7; break;
    }
    case 'struck':
    case 'recover': {
      const back=1-ease(t);
      frame=b.phase==='struck'?'hurt':b.descended&&t<.6?'open':'guard';
      if(b.descended){ x-=back*Math.min(31,lead*.15); y+=back*9; }
      angle+=b.phase==='struck'?back*14:back*(-7); break;
    }
    case 'fall':
    case 'cleared':
      frame=t<.12?'hurt':'shatter';
      angle+=ease(t)*20; y+=ease(t)*size*.29; x-=Math.sin(Math.PI*t)*16;
      alpha=b.phase==='cleared'?0:1-ease((t-.55)/.45); break;
  }
  return {x,y,size,lead,angle,alpha,frame,floor};
}

function pin(p,u,v) {
  const a=p.angle*Math.PI/180, dx=u*p.size,dy=v*p.size;
  return {x:p.x+dx*Math.cos(a)-dy*Math.sin(a),y:p.y+dx*Math.sin(a)+dy*Math.cos(a)};
}

export function wickReady(b) {
  return b.phase==='expose' && b.ms>=380;
}

export function looseHeart(fight,b,p=pose(fight,b)) {
  const s=fight.scene, socket=pin(p,0,3/384), t=ease(b.ms/465);
  return {x:mix(socket.x,s.player.x+69,t),y:mix(socket.y,p.floor-55,t)-Math.sin(Math.PI*t)*11,
    rx:b.twin?12:10,ry:b.twin?22:18};
}

// The chain follows the moving mirror. It only reaches the blade when the lift ends.
export const mirrorLiftFraction=.24;

// All mirrors, guides, live light and bolt targets share these world points.
export function mirrorRig(fight,b,p=pose(fight,b)) {
  const s=fight.scene, t=clamp(b.ms/fight.duration(b)), floor=p.floor, px=s.player.x;
  const lane=beamLane(s,b.high),bank=b.twin||b.inverted;
  const primaryX=px+Math.max(62,p.lead*(bank ? .61 : .54));
  const attackY=bank?floor-(b.inverted?149:117):lane.y;
  const offeredY=floor-(b.twin?(b.inverted?90:137):(b.high?101:62));
  let mirrorY=attackY;
  if(b.phase==='facet')mirrorY=mix(attackY,offeredY,ease(t/mirrorLiftFraction));
  if(b.phase==='turn'||b.phase==='return')mirrorY=floor-b.turnHeight;
  const mirror={x:primaryX,y:mirrorY},shell=pin(p,0,3/384);
  const source=pin(p,-.024,-.18);
  const relay={x:px+Math.max(37,p.lead*.30),y:lane.y};
  const left={x:b.phase==='pulse'&&b.stolenLight?px+32:s.cameraX-9,y:lane.y};
  const outgoing=bank?[source,mirror,relay,left]:[source,mirror,left];
  const returnRelay={x:relay.x,y:floor-(offeredY<floor-110?49:155)};
  const returning=b.twin?[source,mirror,returnRelay,shell]:[source,mirror,shell];
  return {source,mirror,relay,shell,outgoing,returning,bank,lane};
}

function diamond(g,x,y,w,h,color,alpha=1) {
  g.fillStyle(color,alpha).fillTriangle(x-w,y,x,y-h,x+w,y).fillTriangle(x-w,y,x+w,y,x,y+h);
}

// A silvered face actually bisects the incident and exit directions. Turning
// the brass axle rotates the plate to the angle used by the returning ray.
function plateAngle(from,at,to) {
  const incoming=Math.atan2(at.y-from.y,at.x-from.x),out=Math.atan2(to.y-at.y,to.x-at.x);
  const difference=Math.atan2(Math.sin(out-incoming),Math.cos(out-incoming));
  return incoming+difference/2;
}
function tilt(from,to,t) {
  const delta=to-from;
  return from+.5*Math.atan2(Math.sin(delta*2),Math.cos(delta*2))*t;
}
function plate(g,at,angle,r,lit,paired,time) {
  const glow=paired?gold:mint;
  const {x,y}=at;
  if(lit) {
    const k=1+.09*Math.sin(time*7);
    g.lineStyle(2.5,ink,.86).strokeCircle(x,y,r*1.5*k);
    for(let i=0;i<(paired?2:1);i++){
      const a=time*2+i*Math.PI;
      g.lineStyle(2.2,glow,.95).beginPath().arc(x,y,r*(1.4+i*.31)*k,a,a+4.5).strokePath();
    }
  }
  g.save().translateCanvas(x,y).rotateCanvas(angle);
  g.fillStyle(ink).fillRoundedRect(-r-2,-5,r*2+4,10,3);
  g.fillStyle(brass).fillRoundedRect(-r-1,-3.4,r*2+2,6.8,3);
  g.fillStyle(lit?glow:0xb6c8de).fillTriangle(-r,-1,0,-4.7,r,-1);
  g.fillStyle(lit?0x538b98:0x5e607f).fillTriangle(-r,-1,r,-1,0,2.7);
  g.lineStyle(1.4,pearl,.95).lineBetween(-r,-1,0,-4);
  g.fillStyle(ink).fillCircle(0,2,3.9);
  g.fillStyle(lit?pearl:brass).fillCircle(0,2,1.9);
  g.restore();
}

function pathLength(points) {
  let total=0;
  for(let i=1;i<points.length;i++) total+=Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y);
  return total;
}

function strokePath(g,points,width,color,alpha,dashed=false,stop=Infinity) {
  g.lineStyle(width,color,alpha).beginPath();
  for(let i=1;i<points.length&&stop>0;i++){
    const a=points[i-1],b=points[i],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
    const end=Math.min(len,stop);
    if(dashed){
      for(let k=0;k<end;k+=13){
        const tail=Math.min(k+7,end);
        g.moveTo(a.x+dx*k/len,a.y+dy*k/len).lineTo(a.x+dx*tail/len,a.y+dy*tail/len);
      }
    }else g.moveTo(a.x,a.y).lineTo(a.x+dx*end/len,a.y+dy*end/len);
    stop-=len;
  }
  g.strokePath();
}

function glint(g,at,r,color) {
  diamond(g,at.x,at.y,r*.56,r,color);
  diamond(g,at.x,at.y,r,r*.31,pearl);
}

function fragments(g,x,y,spread,t,alpha) {
  for(let i=0;i<10;i++){
    const a=i*Math.PI*.2+.35,d=spread*(.55+(i%3)*.18)*ease(t);
    const xx=x+Math.cos(a)*d, yy=y+Math.sin(a)*d+t*t*23;
    diamond(g,xx,yy,2+i%3,5+i%5,i%3===0?mint:i%3===1?gold:violet,alpha*(1-t));
  }
}

export class PrismArt {
  constructor(scene) { this.scene=scene; }

  prepare() {
    const s=this.scene;
    if(this.loading||s.textures.exists(atlas))return;
    this.loading=true;
    const sheet=new Image();
    sheet.onload=()=>{
      this.loading=false;
      if(!s.sys.isActive()||s.textures.exists(atlas))return;
      const tex=s.textures.addImage(atlas,sheet);
      frames.forEach((name,i)=>tex.add(name,0,(i%3)*384,Math.floor(i/3)*384,384,384));
      tex.add('wick',0,0,768,96,96);
    };
    sheet.onerror=()=>{this.loading=false;};
    sheet.src=new URL('./prism-duel.webp?v=7007822e9b7c',import.meta.url).href;
  }

  hide() {
    if(!this.back?.visible)return;
    document.getElementById('game').classList.remove('prism-duel');
    for(const view of [this.back,this.body,this.front,this.heart,this.caption])view?.setVisible(false);
  }

  draw(fight,b) {
    const s=this.scene,p=pose(fight,b),r=mirrorRig(fight,b,p),t=clamp(b.ms/fight.duration(b));
    const time=s.steadyCues?0:s.elapsed-b.musicStart, tint=b.twin||b.stolenLight?gold:mint;
    let lesson='';
    if(!this.back){
      this.back=s.add.graphics().setDepth(7.55).setVisible(false);
      this.front=s.add.graphics().setDepth(7.87);
      this.caption=s.add.text(0,0,'',{fontFamily:'Georgia, serif',fontStyle:'bold',fontSize:'14px',
        color:'#fff0c8',stroke:'#1a1527',strokeThickness:4}).setOrigin(.5,1).setDepth(12);
    }
    if(!this.back.visible)document.getElementById('game').classList.add('prism-duel');
    const back=this.back.setVisible(true).clear(),g=this.front.setVisible(true).clear();
    const depth=b.phase==='reaction'||b.phase==='glassfall'?17:7.87;
    if(g.depth!==depth)g.setDepth(depth);
    const alive=b.phase!=='fall'&&b.phase!=='cleared';
    if(alive){
      back.fillStyle(0x252036,.37).fillEllipse(p.x,p.floor-2,p.size*.48,7);
      // A staggered brass gimbal frames the lantern. It opens with the shell.
      for(let i=0;i<2;i++){
        const a=(i?Math.PI:0)-1.20+p.angle*.018+Math.sin(time*1.4)*.08;
        const radius=p.size*(b.phase==='expose' ? .36 : .30);
        back.lineStyle(3.5,ink,.72).beginPath().arc(p.x,p.y,radius,a,a+1.55).strokePath();
        back.lineStyle(1.2,brass,.76).beginPath().arc(p.x,p.y,radius,a,a+1.55).strokePath();
        diamond(back,p.x+Math.cos(a)*radius,p.y+Math.sin(a)*radius,2.5,4,pearl,.85);
      }
    }
    if(s.textures.exists(atlas)){
      if(!this.body)this.body=s.add.image(0,0,atlas,'guard').setDepth(7.7);
      this.body.setFrame(p.frame).setPosition(p.x,p.y).setDisplaySize(p.size,p.size)
        .setAngle(p.angle).setAlpha(p.alpha).setVisible(true);
    }else{
      // Interactive optics remain available while the painted texture loads.
      diamond(back,p.x,p.y,p.size*.22,p.size*.40,ink,p.alpha);
      diamond(back,p.x,p.y,p.size*.14,p.size*.34,brass,p.alpha);
      diamond(back,p.x,p.y,p.size*.11,p.size*.28,violet,p.alpha);
    }
    if(this.heart)this.heart.setVisible(false);
    const guiding=b.phase==='align',firing=b.phase==='pulse',offering=b.phase==='facet';
    const turning=b.phase==='turn',returning=b.phase==='return';
    if(guiding||firing||offering||turning||returning){
      const a=plateAngle(r.source,r.mirror,r.outgoing[2]),bank=plateAngle(r.source,r.mirror,r.returning[2]);
      let angle=a;
      if(guiding)angle=tilt(a+.97,a,ease(t/.45));
      if(offering)angle=tilt(a,a-.22,ease(t/.32));
      if(turning)angle=tilt(a-.22,bank,ease(t));
      if(returning)angle=bank;
      if(guiding){
        strokePath(g,r.outgoing,4,ink,.93,true);
        strokePath(g,r.outgoing,2.1,b.high?violet:mint,.98,true);
        const charge=ease((t-.20)/.66);
        const light={x:mix(r.source.x,r.mirror.x,charge),y:mix(r.source.y,r.mirror.y,charge)};
        glint(g,light,4+4*charge,pearl);
        const cueX=s.player.x+37,dir=b.high?1:-1;
        for(let i=0;i<2;i++){
          const y=r.lane.y+dir*(8+i*5);
          g.lineStyle(2,pearl,.88).beginPath().moveTo(cueX-4,y-dir*3).lineTo(cueX,y).lineTo(cueX+4,y-dir*3).strokePath();
        }
        g.lineStyle(2,tint,.78).strokeCircle(r.mirror.x,r.mirror.y,9+18*(1-t));
        if(t>.68)glint(g,r.source,4+11*ease((t-.68)/.32),pearl);
      }
      if(firing){
        // Keep the complete solid danger lane, with a dark body and a thin core in the reduced palette.
        const laneColor=b.high?violet:mint;
        strokePath(g,r.outgoing,r.lane.half*2,s.reducedFlashes?ink:laneColor,.96);
        strokePath(g,r.outgoing,s.reducedFlashes?2:3.8,s.reducedFlashes?laneColor:pearl,1);
        if(!s.reducedFlashes)glint(g,r.source,15*(1-t)+5,pearl);
      }
      if(offering||turning){
        strokePath(g,r.returning,3,ink,.70,true);
        strokePath(g,r.returning,1.5,tint,.7,true);
        const at=r.returning.at(-1);
        g.lineStyle(1.2,tint,.68).strokeCircle(at.x,at.y,7);
      }
      if(returning){
        const stop=pathLength(r.returning)*ease(t/.84);
        strokePath(g,r.returning,7,tint,.92,false,stop);
        strokePath(g,r.returning,2.7,pearl,1,false,stop);
        if(t>.74)glint(g,r.shell,6+16*Math.sin(Math.PI*clamp((t-.74)/.26)),gold);
      }
      if(r.bank&&(guiding||firing))
        plate(g,r.relay,plateAngle(r.mirror,r.relay,r.outgoing[3]),9,false,false,time);
      if(b.twin&&((offering&&!b.glassCount)||turning||returning))
        plate(g,r.returning[2],plateAngle(r.mirror,r.returning[2],r.shell),11,false,true,time);
      plate(g,r.mirror,angle,offering?17:14,offering,b.twin,time);
      if(fight.campaign.routeVersion===7){
        if(guiding||firing){
          const guard=drawGuard(g,s,b,r.lane.y,guiding?fight.duration(b)-b.ms:0,firing);
          lesson=guard==='CUT'?(b.high?'SLIDE OR CUT':fight.duration(b)-b.ms<90?'CUT':'JUMP OR CUT'):guard;
          if(guiding&&b.stolenLight)drawCharge(g,s,b,null);
        }
        if(offering&&b.stolenLight){
          const sent=drawCharge(g,s,b,fight.target().id,1-t,!b.twin);
          if(!sent&&canCueShot(s,fight.duration(b)-b.ms)){
            drawShotBrackets(g,r.mirror.x,r.mirror.y,22);
            lesson=b.twin?'SHOOT · '+b.stolenLight+' DAMAGE':'SHOOT OR WAIT FOR ×2';
          }else lesson=sent?'BEAM LOCKED':b.twin?'LIGHT FADING':'SECOND BEAM';
        }
      }
    }
    if(hookId(fight)&&s.gunCooldownMs<=0)drawShotBrackets(g,r.shell.x,r.shell.y,29);
    if(b.glassCount&&(offering||b.phase==='converge')){
      const cue=drawTwin(g,s,b,r.shell,1-t,offering?null:b.ms);
      lesson=offering&&canCueShot(s,fight.duration(b)-b.ms)?cue+' OR SHOOT':cue;
      if(!offering)lesson+=' · −'+Math.min(b.hp,b.glassCount)+' HP';
    }
    const reel=b.phase==='reel',hook=reel?hookPoint(s):null;
    const ready=reel?hook.ready:wickReady(b);
    if(b.phase==='expose'||reel){
      const h=reel?{...hook,rx:12,ry:20}:looseHeart(fight,b,p);
      if((b.stolenLight||b.glassCount)&&b.ms<360){
        const n=b.stolenLight||b.glassCount;
        const progress=b.ms/360;
        if(!s.reducedMotion)fragments(g,r.shell.x,r.shell.y,42+13*n,progress,1);
        if(!s.reducedFlashes)glint(g,r.shell,(20+7*n)*(1-progress),gold);
      }
      g.lineStyle(1.3,brass,.79).beginPath().moveTo(r.shell.x,r.shell.y)
        .lineTo(mix(r.shell.x,h.x,.53),mix(r.shell.y,h.y,.53)+9).lineTo(h.x,h.y).strokePath();
      if(ready)g.fillStyle(gold,.25).fillCircle(h.x,h.y,h.ry*1.12);
      if(s.textures.exists(atlas)){
        if(!this.heart)this.heart=s.add.image(0,0,atlas,'wick').setDepth(7.92);
        this.heart.setPosition(h.x,h.y).setDisplaySize(h.ry*2.16,h.ry*2.16)
          .setTint(ready?0xffffff:0x968276).setAlpha(ready?1:.55).setVisible(true);
      }else diamond(g,h.x,h.y,h.rx,h.ry,ready?gold:brass);
      if(reel)drawHook(g,s,hook);
      if(ready&&wickDamage(b)===2)for(const side of [-1,1])diamond(g,h.x+side*(h.rx+3),h.y-3,2.5,8,pearl);
    }
    const reacting=b.phase==='reaction';
    if(reacting)fight.reaction.draw(g,r.shell);
    const falling=b.phase==='glassfall';
    if(falling||offering)fight.fall.draw(g,r.shell);
    const relaying=b.phase==='relay';
    if(relaying)fight.relay.draw(g,r.shell);
    const flying=b.phase==='flight';
    if(flying)fight.flight.draw(g,r.shell);
    const snaring=b.phase==='snare';
    if(snaring)fight.star.draw(g,r.shell);
    const guarding=b.phase==='guard';
    if(guarding)fight.guard.draw(g,r.shell);
    const forking=b.phase==='fork';
    if(forking)fight.fork.draw(g,r.shell);
    const skating=b.phase==='rail';
    if(skating)fight.rail.draw(g,r.shell);
    const sweeping=b.phase==='sweep';
    if(sweeping)lesson=drawSweep(g,fight,r.shell);
    const rally=b.phase==='rally'||b.phase==='smash';
    if(rally)lesson=drawRally(g,s,b,r.shell,t);
    if(b.serveShard)lesson='PRISM RALLY';
    if((b.rallyImpact||(b.phase==='rally'&&b.lob))&&b.ms<300){
      const burst=b.ms/300,color=b.rallyImpact?gold:mint;
      g.lineStyle(3,color,1-burst).strokeCircle(r.shell.x,r.shell.y,s.reducedMotion?31:18+37*ease(burst));
      if(!s.reducedMotion)fragments(g,r.shell.x,r.shell.y,57,burst,1);
    }
    if(b.hookBreak)drawBreak(g,s,b.hookBreak);
    if(!s.reducedMotion&&(b.phase==='struck'||!alive)){
      if(!b.hookBreak&&!b.rallyImpact)fragments(g,s.player.x+69,p.floor-55,47,t,p.alpha);
      if(!alive)fragments(g,p.x,p.y,p.size*.60,t,p.alpha);
    }
    // Leave room for the high arc on portrait screens and for the two
    // lines of action feedback in the middle of a short landscape screen.
    const volley=reacting||falling||relaying||flying||snaring||guarding||forking||skating||sweeping||rally||b.serveShard||b.rallyImpact;
    const chain=offering&&fight.fall.offered();
    const hudX=chain&&s.height<=450?s.cameraX+s.width*.5:s.player.x+p.lead*(volley?1:.71);
    const hudY=Math.max(s.renderCameraY+(s.height<=450?(chain?82:69):95),(reacting||falling||relaying||flying||snaring)&&s.height>500?p.floor-188:volley?p.floor-235:p.y-p.size*.49-8);
    const width=b.maxHp*11;
    g.fillStyle(ink,.90*p.alpha).fillRoundedRect(hudX-width/2-5,hudY-5,width+10,11,4);
    const atRisk=flying?(s.player.shard.paid?0:s.player.shard.hits):snaring?(s.player.snare.paid?0:s.player.snare.hits||0):guarding?Number(!s.player.facets.done):forking?(s.player.fork.hits==null?s.player.fork.count:0):skating||sweeping||rally?1:reel?(hook.air?2:1):b.glassCount&&(offering||b.phase==='converge')?b.glassCount:ready ? wickDamage(b) : (turning||returning?b.stolenLight||0:0);
    for(let i=0;i<b.maxHp;i++){
      const x=hudX-width/2+i*11+5;
      diamond(g,x,hudY,4,3.7,i<b.hp?gold:0x574858,p.alpha);
      if(i<b.hp&&i>=b.hp-atRisk)diamond(g,x,hudY,2.5,2.2,pearl,.65+.35*Math.sin(time*9));
    }
    const cue=lesson||(ready&&(b.stolenLight||b.glassCount)?'EXPOSED WICK · CUT':
      b.phase==='arrival'?'PRISM SENTINEL':b.cycle<2&&offering?(b.twin?'TWIN FACET · SHOOT':'SHOOT OR DODGE AGAIN'):
      b.cycle<2&&ready&&!reel?'EXPOSED WICK · CUT':'');
    this.caption.setVisible(Boolean(cue)).setText(cue);
    const margin=this.caption.width/2+6;
    this.caption.setPosition(Math.min(s.cameraX+s.width-margin,Math.max(s.cameraX+margin,hudX)),hudY-7);
  }
}
