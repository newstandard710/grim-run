import {dodgeTiming,soundDodge} from './road-cues.js?v=d4452cbbda33';
import {shadowAtlas} from './shadow-run.js?v=39d972975615';

const violet=0xd4a6ff,ink=0x19132a,mint=0x8affda,white=0xfff5df,gold=0xffcc61;
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);
const size=g=>g.arena?g.court:({0:1,1:2,4:3}[g.index]||0);
const reverse=g=>g.arena&&g.court===3;
const deadline=f=>f.campaign.hard?1750:2250;
const reward=tape=>1+Array.from(tape).filter((v,i)=>i&&v!==tape[i-1]).length;
const impact=340;

function offer(f,g){
  if(!g.arena)return g.phase==='arrival'&&size(g);
  // Leave room for the double behind the runner and the shield in front.
  const u=f.fraction(g,f.scene.player.x);
  return g.phase==='doors'&&g.facing===1&&u>=.22&&u<=.46;
}

// The opener is always a low Cut. After that, each real blade contact
// records one height. Keep the time between swings, but space rapid cuts
// far enough apart to land even a fully upgraded jump before the next cue.
export function recordCut(f,g,hits){
  const s=f.scene,p=s.player,low=p.sliding;
  if(!g.duel&&(!low||!offer(f,g)))return false;
  if((g.duel&&g.phase!=='record')||s.graveRush||!p.grounded||s.swingSequence===g.duelSwing)return true;
  const x=p.x+(low?51:69),y=s.terrain.anchorAt(p.x)-(low?31:91);
  if(!hits({x:x-16,y:y-23,width:32,height:46}))return true;
  if(!g.arena)g=p.gate={...g};
  g.duelSwing=s.swingSequence;
  g.intervals=g.duel?[...g.intervals,Math.max(f.campaign.hard?1180:1280,g.ms)]:[];
  g.duel=(g.duel||'')+(low?'L':'H');
  g.ms=0;
  s.puff(x,y,violet,7);
  play('fracture-store');
  if(g.duel.length<size(g)){g.phase='record';return true;}
  if(reverse(g)){
    g.duel=Array.from(g.duel).reverse().join('');
    g.intervals=g.intervals.slice().reverse();
  }
  g.phase='echo';g.stroke=0;g.contact=f.campaign.hard?1280:1500;
  p.roadDodgeCalled=false;
  return true;
}

function target(f,g){
  const s=f.scene,x=g.arena?f.world(g,g.keeper)-42:g.anchor;
  return {x,y:s.terrain.anchorAt(x)-(g.arena?110:83)};
}

export function advanceDuel(f,g,dt){
  const s=f.scene,p=s.player;
  if(g.phase==='record'){
    if(g.ms<deadline(f)||(p.attackMs>0&&s.swingSequence!==g.duelSwing))return;
    g.phase='caught';g.ms=0;
    play('fracture-miss');
    return;
  }
  if(g.phase==='echo'){
    const high=g.duel[g.stroke]==='H',left=g.contact-g.ms;
    soundDodge(s,high,left+dt,left);
    if(left>0)return;
    // Judge at the crossing of the player's feet, in the same two lanes
    // as the gate sweeps. A blocked copy dissolves without costing a heart.
    const y=s.terrain.anchorAt(p.x)-(high?72:16);
    const box=window.GRIM_CORE.collisionBox(p.x,s.feetY,s.lowProfile);
    const blocked=!(high&&s.clearingOverhead)&&box.y<y+5&&box.y+box.height>y-5;
    g.phase=blocked?'caught':'pierce';g.ms=0;
    s.puff(p.x,y,blocked?violet:mint,7);
    play(blocked?'fracture-miss':'bell-snap');
    return;
  }
  if(g.phase==='caught'){
    if(g.ms<610)return;
  }else{
    if(g.ms<impact)return;
    const {x,y}=target(f,g);
    s.puff(x,y,gold,10);
    if(++g.stroke<g.duel.length){
      g.phase='echo';g.contact=g.intervals[g.stroke-1]-impact;g.ms=0;
      p.roadDodgeCalled=false;
      play('guardian-gate-shatter');
      return;
    }
  }
  const won=g.phase==='pierce',gain=reward(g.duel);
  delete g.duel;delete g.duelSwing;delete g.intervals;delete g.contact;delete g.stroke;
  if(!won){
    if(g.arena)f.startMeasure(g);
    else{g.phase='recover';g.ms=0;}
  }else if(g.arena){
    const {x,y}=target(f,g);
    p.duelHits=(p.duelHits||0)+1;
    f.hitKeeper(g,x,y);
  }else{
    g.phase='passage';g.ms=0;g.standX=g.anchor+27;
    p.duelGold=(p.duelGold||0)+gain;
    s.coinCount+=gain;s.goldCollected+=gain;
    s.trailCounter('seal-break','Shadow Duel · +'+gain+' Gold');
  }
}

function arrow(fx,x,y,low,color){
  const d=low?-1:1;
  fx.lineStyle(3,color).lineBetween(x-6,y-3*d,x,y+3*d).lineBetween(x,y+3*d,x+6,y-3*d);
}

function slash(fx,x,y,r,color){
  for(const [w,c] of [[9,ink],[6,color],[2,white]]){
    fx.lineStyle(w,c).beginPath().arc(x-r,y,r,-.93,.93).strokePath();
  }
}

export function drawDuel(f,g,fx){
  const s=f.scene,p=s.player,floor=s.terrain.anchorAt(p.x);
  const waiting=!g.duel;
  if(waiting&&(!offer(f,g)||g.ms>=885))return;
  const x=p.x-Math.min(101,(p.x-s.cameraX)*.61);
  const echo=g.phase==='echo',sending=g.phase==='pierce',record=g.phase==='record';
  const low=waiting||record?p.sliding:g.duel[g.stroke]==='L';
  const left=g.contact-g.ms;
  const swing=echo&&left<430;
  if(shadowAtlas(s)){
    const frame=low?14:swing&&!s.reducedMotion?10+Math.min(3,Math.floor((430-left)/100)):2;
    f.double??=s.add.image(0,0,'forest-shadow',frame).setOrigin(74/152,102/112).setDepth(9.7);
    f.double.setVisible(true).setFrame(frame).setPosition(x,floor).setScale(1.25).setAlpha(waiting?.70:.96);
  }
  fx.fillStyle(violet,.82).fillEllipse(x,floor,52,4);
  if(waiting||record){
    const a=p.x+(low?51:69),b=floor-(low?31:91);
    if(waiting&&!low){
      fx.fillStyle(ink).fillCircle(x,floor-98,12);
      arrow(fx,x,floor-98,false,violet);
      return g.index===0||g.arena?undefined:'SLIDE + CUT FOR SHADOW DUEL';
    }
    fx.lineStyle(2,violet,.68).lineBetween(x,floor-(low?18:66),a,b);
    fx.fillStyle(ink).fillCircle(a,b,16);
    fx.lineStyle(2,violet).strokeCircle(a,b,16);
    slash(fx,a+5,b,11,p.attackCooldownMs>0?violet:white);
    if(waiting)return 'CUT TO CAST YOUR SHADOW';
  }
  // The sequence reads left to right in playback order. A notch above or
  // below center shows the copied stroke, the arrow shows the escape.
  const n=size(g),tall=floor-s.renderCameraY>400;
  // Leave the entire jump arc visible. In a short arena put the strip to
  // the right of the Keeper, between its shoulder and the Shoot control.
  const mid=tall?s.cameraX+s.width/2:g.arena?s.cameraX+s.width*.725:g.anchor;
  const top=tall?(g.arena?s.renderCameraY+(floor-s.renderCameraY-242)*.87-50:floor-306):floor-185;
  fx.fillStyle(ink,.94).fillRoundedRect(mid-n*16-5,top-21,n*32+10,42,10);
  for(let i=0;i<n;i++){
    const a=mid+(i-(n-1)/2)*32,bit=g.duel[i];
    const color=i<g.stroke?gold:i===g.stroke?mint:violet;
    if(!bit){fx.lineStyle(2,violet,.65).strokeCircle(a,top,6);continue;}
    fx.lineStyle(3,color).lineBetween(a-9,top+(bit==='L'?12:-12),a+9,top+(bit==='L'?12:-12));
    arrow(fx,a,top,bit==='L',color);
  }
  if(g.phase==='caught')return g.stroke==null?'SHADOW FADED':'SHADOW CAUGHT YOU';
  const t=record?1-g.ms/deadline(f):echo?left/g.contact:0;
  fx.lineStyle(3,mint).lineBetween(mid-n*16,top+22,mid-n*16+32*n*Math.max(0,t),top+22);
  if(record){
    if(p.attackCooldownMs>0)return low?'LOW CUT STORED':'HIGH CUT STORED';
    return g.arena?'STAND OR SLIDE + CUT':g.duel.endsWith('L')?'STAND + CUT FOR EXTRA GOLD':'SLIDE + CUT FOR EXTRA GOLD';
  }
  const y=floor-(low?16:72),end=target(f,g);
  if(sending){
    const u=Math.min(1,g.ms/impact),a=p.x+(end.x-p.x)*u,b=y+(end.y-y)*u;
    fx.lineStyle(3,mint,.65).lineBetween(p.x,y,a,b);
    slash(fx,a,b,19,gold);
    fx.lineStyle(2,white).strokeCircle(end.x,end.y,35-19*u);
    return g.stroke+1<n?'HIT '+(g.stroke+1)+' OF '+n:g.arena?'SHADOW DUEL':'SHADOW DUEL · +'+reward(g.duel)+' GOLD';
  }
  const timing=dodgeTiming(s,!low,left),ready=timing==='act';
  const color=ready?gold:violet;
  fx.lineStyle(6,ink,.75).lineBetween(x,y,p.x+28,y);
  fx.lineStyle(2,color).lineBetween(x,y,p.x+28,y);
  slash(fx,x+(p.x-x)*(1-Math.min(1,left/460)),y,19,color);
  arrow(fx,p.x+22,y+(low?-21:21),low,color);
  if(ready)return low?'JUMP OVER YOUR CUT':'SLIDE UNDER YOUR CUT';
  if(reverse(g)&&!g.stroke&&left>680)return 'LAST SEAL · REVERSE ORDER';
  return low?'LOW SHADOW · GET READY':'HIGH SHADOW · GET READY';
}
