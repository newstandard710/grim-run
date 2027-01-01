import {recordStep,drawShadow,shadowResult,margin,meters} from './shadow-run.js?v=39d972975615';
// Each stretch ends before the next merchant. Both runners use the same world
// clock. The stag follows a fixed pace, independent of the Reaper's lead.
export const sprints=[
  {start:240,bell:332,coast:348,gale:368,finish:600,normal:8,hard:22},
  {start:1042,bell:1135,coast:1152,gale:1170,finish:1418,normal:16,hard:33},
  {start:1803,bell:1910,coast:1935,gale:1960,finish:2170,normal:26,hard:43}
];
// Registered Guardian frames, in gallop order. A small, cool-tinted atlas
// gives Canvas and WebGL the same translucent figure. Build once per scene.
const stride=[3,25,26,27,28,4,29,30,31,32,5,49,50,51,52,7,41,42,43,44,0,21,22,23,24];
const atlas='forest-stag';
function prepare(s){
  if(s.textures.exists(atlas))return true;
  if(!s.textures.exists('forest-hart'))return false;
  const w=128,h=104,source=s.textures.get('forest-hart').getSourceImage();
  const texture=s.textures.createCanvas(atlas,5*w,5*h),ctx=texture.context;
  stride.forEach((frame,i)=>{
    const x=(i%5)*w,y=Math.floor(i/5)*h;
    ctx.drawImage(source,(frame%8)*320,Math.floor(frame/8)*258,320,258,x,y,w,h);
    texture.add(i,0,x,y,w,h);
  });
  ctx.globalCompositeOperation='source-atop';
  ctx.fillStyle='rgba(86,198,246,0.72)';ctx.fillRect(0,0,5*w,5*h);
  ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.58;
  ctx.drawImage(texture.canvas,0,0);
  texture.refresh();
  return true;
}

const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const blue=0x76ddff,light=0xe5faff,gold=0xffd684,ink=0x0b2138;
const sound=cue=>window.GRIM_ACTION_AUDIO?.play('stag-'+cue);
const unit=()=>window.GRIM_CONFIG.pxPerMeter;
const signed=m=>(m>0?'+':'')+m.toFixed(1)+' m';

export function raceScore(r){
  if(r?.finished===sprints.length)return {wins:r.wins,margin:Math.round(r.total*10)/10};
}
export function beats(score,best){
  return !!score&&(!best||score.wins>best.wins||score.wins===best.wins&&score.margin>best.margin);
}
export function scoreText(score){
  return score.wins+'/3 · '+signed(score.margin);
}

// The player and the stag may cross a timing line between physics frames.
// Only count the fraction of this step inside the stretch. Travel from a
// revival or a rush gives no head start. Neither runner gets a hidden catch-up.
export function split(a,from,to,ordinary,hard){
  const leg=sprints[a.index],length=leg.finish-leg.start;
  const inside=Math.min(leg.finish,to)-Math.max(leg.start,from);
  if(inside<=0)return;
  const pace=1+(hard?leg.hard:leg.normal)/length;
  a.lead+=inside*(1-pace*ordinary/(to-from));
}

export class GhostStag {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  // A bell lights a stretch of clear ground. An air cut lights the opening
  // left by its broken branch. Both ease out before the next takeoff or knot.
  speed(){
    const s=this.s,a=s.player.race;
    if(!a||a.ended||a.boost==null||s.distance>=a.coast)return 1;
    return 1+1.32*ease((s.distance-a.boost)/4)*ease((a.coast-s.distance)/6);
  }

  advance(previousX,ordinary){
    const s=this.s,p=s.player,m=s.distance;
    if(s.teleportUsed||s.forestPracticeUsed){delete p.race;return;}
    const from=(previousX-s.startX)/unit();
    let a=p.race;
    const index=a?.finished||0,next=sprints[index];
    if(next&&m>=next.start&&(!a||a.ended)){
      const previous=a;
      a=p.race={index,finished:index,lead:0,total:a?.total||0,wins:a?.wins||0,splits:a?.splits||''};
      if(s.campaign.recording)a.banked=previous?.banked||0;
      if(s.campaign.shadow)a.deltas=previous?.deltas||'';
      sound(s.campaign.shadow?'shadow':'go');
      this.trail.observe((s.campaign.shadow?'Shadow sprint ':'Stag sprint ')+(index+1),next.start);
    }
    if(!a||a.ended)return;
    const leg=sprints[a.index];
    const step=s.graveRush?m-from:ordinary/unit();
    if(s.campaign.recording)recordStep(s,a,leg,from,m,step);
    if(!s.campaign.shadow)split(a,from,m,step,s.campaign.hard);
    if(p.gale?.meters===leg.gale&&p.gale.burst!=null&&!a.gust){
      a.gust=true;
      this.boost(a,p.gale.gate+147,'wind');
    }
    if(m<leg.finish)return;
    a.finished++;a.ended=true;a.at=s.elapsed;
    a.total+=a.lead;
    if(a.lead>0)a.wins++;
    const tied=a.diff===0;
    a.splits+=tied?'T':a.lead>0?'W':'L';
    const final=s.campaign.shadow&&a.finished===sprints.length;
    const result=final?Math.round(10*a.total):a.lead;
    sound(result>0?'win':result===0&&s.campaign.shadow?'bell':'pass');
    this.trail.observe('Sprint '+(a.index+1)+' · '+signed(a.lead),leg.finish);
  }

  boost(a,end,kind){
    const s=this.s;
    a.boost=s.distance;a.coast=(end-s.startX)/unit();
    sound(kind);
    this.trail.observe(kind==='bell'?'Blue bell':'Gale sprint',kind==='bell'?sprints[a.index].bell:sprints[a.index].gale);
  }

  ready(dx){
    const s=this.s,p=s.player;
    if(!p.grounded||s.lowProfile||p.attackCooldownMs>0||s.graveRush)return false;
    return dx>=50+s.speed*this.trail.worldMs(130)/1000&&dx<=119+s.speed*this.trail.worldMs(160)/1000;
  }

  cut(hits){
    const s=this.s,p=s.player,a=p.race;
    if(!a||a.ended||a.rang||!p.grounded||s.lowProfile||s.graveRush)return;
    const leg=sprints[a.index],x=s.startX+leg.bell*unit();
    if(x<p.x||x-p.x>260)return;
    const y=s.terrain.anchorAt(x)-74;
    if(!hits({x:x-22,y:y-24,width:44,height:48}))return;
    a.rang=true;a.rungAt=s.elapsed;
    this.boost(a,s.startX+leg.coast*unit(),'bell');
  }

  cue(){
    const s=this.s,a=s.player.race;
    if(!a||s.graveRush)return;
    const leg=sprints[a.index];
    const shadow=s.campaign.shadow;
    if(a.ended){
      // Leave the full cue window for the tree just beyond flag one.
      // The diamonds still show the result during the moth chase.
      if(s.player.moth)return;
      if(a.finished===3&&s.elapsed-a.at<1.65)return {text:this.result()};
      if(shadow&&s.elapsed-a.at<1.12)return {text:'Sprint '+(a.index+1)+' · '+margin(a.diff)};
      if(s.elapsed-a.at<1.12)return {text:(a.lead>0?'Sprint won':'Sprint lost')+' · '+signed(a.lead)};
      return;
    }
    if(shadow&&s.distance<leg.start+21)return {text:'Shadow boost · '+meters(shadow[a.index].gain)};
    if(s.distance<leg.start+21)return {text:['Race the stag · Cut blue bells','Break a branch for speed','Ride the canopy for speed'][a.index]};
    const dx=(leg.bell-s.distance)*unit();
    if(!a.rang&&dx>0&&dx<330){
      if(this.ready(dx))return {text:'Cut now for speed',control:'attack'};
      if(dx>125)return {text:'Blue bell · Get ready'};
    }
    if(this.speed()>1.04)return {text:a.gust?'Gale sprint':'Bell sprint'};
  }

  result(){
    const a=this.s.player.race;
    if(!a)return '';
    if(this.s.campaign.shadow)return shadowResult(a);
    const score=raceScore(a);
    if(score)return (score.wins>=2?'Stag beaten':'Stag wins')+' · '+scoreText(score);
    return a.finished?'Stag sprints won '+a.wins+'/'+a.finished:'First sprint unfinished';
  }

  hide(){
    this.ink?.clear();this.body?.setVisible(false);this.echo?.setVisible(false);
    if(this.panel&&!this.panel.hidden)this.panel.hidden=true;
  }

  draw(){
    const s=this.s,p=s.player,a=p.race;
    if(!a||a.ended&&s.elapsed-a.at>1.65){this.hide();return;}
    const g=this.ink??=s.add.graphics().setDepth(9.6);
    g.clear();
    const panel=this.panel??=document.getElementById('stag-split');
    const marks=this.marks??=panel.querySelectorAll('i');
    const leg=sprints[a.index],m=s.distance;
    const delta=Math.round(Math.abs(a.lead));
    const shadow=s.campaign.shadow;
    if(panel.classList.contains('shadow')!==!!shadow)panel.classList.toggle('shadow',!!shadow);
    const label=shadow?(a.ended?'Total '+margin(Math.round(a.total*10)):
      Math.abs(a.lead)<.05?'Even':margin(Math.round(a.lead*10))):a.ended?(a.lead>0?'Won':'Lost')+' · '+a.wins+'/'+a.finished:
      delta?delta+' m '+(a.lead>0?'ahead':'back'):'Even';
    if(panel.lastElementChild.textContent!==label)panel.lastElementChild.textContent=label;
    for(let i=0;i<3;i++){
      const state=a.splits[i]||(i===a.index?'now':'');
      if(marks[i].className!==state)marks[i].className=state;
    }
    if(panel.hidden)panel.hidden=false;
    const fade=a.ended?1-clamp((s.elapsed-a.at)/.75):ease((m-leg.start)/9);
    const fx=s.startX+leg.finish*unit();
    if(fx<s.cameraX+s.width+20&&fx>p.x-120)this.flag(g,fx,a);
    if(shadow){
      this.body?.setVisible(false);
      drawShadow(this,g,a,leg,fade);
    }else{
      this.echo?.setVisible(false);
      this.stag(g,a.lead,fade);
    }
    const x=s.startX+leg.bell*unit();
    if(!p.owl?.skip&&x-p.x<550&&p.x-x<130)this.bell(x,a);
    if(this.speed()>1.04&&!s.reducedMotion){
      for(let i=0;i<4;i++){
        const d=23+90*((s.elapsed*3+i*.29)%1),y=p.y-13-i*12;
        g.lineStyle(2,i%2?light:blue,.76).lineBetween(p.x-d,y+3,p.x-d-45,y);
      }
    }
  }

  // The painted hart runs in the far lane. Cycle through its registered
  // gather, reach, tuck, landing and recovery poses. Feet follow the terrain.
  stag(g,lead,alpha){
    const s=this.s,p=s.player;
    if(alpha<=0){this.body?.setVisible(false);return;}
    // Project the far lane into the visible trail. Use real distance for
    // hoofbeats. Projected separation never changes who reaches the flag first.
    const span=lead>0?Math.min(122,s.width*.16):Math.min(266,s.width*.46);
    const x=p.x-span*Math.tanh(lead*8/span);
    const y=s.terrain.anchorAt(p.x)-Math.min(134,s.height*.29);
    const phase=s.reducedMotion ? .36 : ((s.distance-lead)*unit()/254)%1;
    const base=y-Math.sin(Math.PI*phase)*17;
    // A wake of fading motes leaves the outline of the hooves and antlers clear.
    if(!s.reducedMotion)for(let i=0;i<11;i++){
      const t=(phase+i*.38196)%1,px=x-27-t*80,py=base-27-i%5*7-13*Math.sin(t*4+i);
      g.fillStyle(i%2?light:blue,alpha*(1-t)).fillCircle(px,py,1.1+i%3*.4);
    }
    for(let i=0;i<3;i++){
      const d=44+(s.reducedMotion?14:34*((phase+i*.3)%1)),v=base-27-i*7;
      g.lineStyle(1.6,blue,.8*alpha).lineBetween(x-d,v,x-d-31,v+3);
    }
    if(prepare(s)){
      const frame=Math.floor(phase*stride.length);
      const body=this.body??=s.add.image(x,base,atlas,frame).setDepth(9.7)
        .setOrigin(.5,247/258).setFlipX(true);
      body.setVisible(true).setPosition(x,base).setFrame(frame).setAlpha(.84*alpha);
    }else{
      // Keep the rival's position visible even when the hart image is unavailable.
      for(const d of [-1,1]){
        g.lineStyle(3,light,alpha).beginPath().moveTo(x,base-24).lineTo(x+d*16,base-46)
          .lineTo(x+d*21,base-63).moveTo(x+d*16,base-46).lineTo(x+d*28,base-51).strokePath();
      }
      g.fillStyle(blue,alpha).fillTriangle(x-8,base-50,x+8,base-50,x,base-32);
    }
  }

  flag(g,x,a){
    const y=this.s.terrain.anchorAt(x),color=a.ended&&a.lead>0?gold:this.s.campaign.shadow?0xe3b0ff:blue;
    g.lineStyle(5,ink,.82).lineBetween(x,y,x,y-153);
    g.lineStyle(2,color,.96).lineBetween(x,y,x,y-155);
    g.fillStyle(ink,.9).fillTriangle(x,y-152,x+53,y-134,x,y-114);
    g.fillStyle(color,.95).fillTriangle(x+3,y-148,x+45,y-134,x+3,y-119);
    for(let i=0;i<3;i++)g.fillStyle(ink,1).fillRect(x+6+i*7,y-137+(i%2)*6,7,6);
    g.fillStyle(light,.85).fillEllipse(x,y,37,6);
  }

  bell(x,a){
    const s=this.s,g=this.trail.ink,y=s.terrain.anchorAt(x)-74;
    if(a.rang){
      const t=clamp((s.elapsed-a.rungAt)/.38);
      if(t<1&&!s.reducedFlashes)g.lineStyle(3,blue,1-t).strokeCircle(x,y,24+34*t);
      return;
    }
    const ready=this.ready(x-s.player.x),r=ready?26:31;
    g.fillStyle(ink,.85).fillCircle(x,y,r);
    g.lineStyle(2.5,ready?gold:blue,1).strokeCircle(x,y,r);
    g.fillStyle(blue).fillCircle(x,y-4,12).fillRect(x-12,y-4,24,11)
      .fillTriangle(x-12,y-4,x-19,y+10,x+18,y+10).fillTriangle(x+12,y-4,x-18,y+10,x+19,y+10);
    g.fillStyle(light).fillCircle(x,y+14,4).fillRect(x-17,y+8,34,3).fillCircle(x,y-17,3);
    g.lineStyle(2,light).lineBetween(x-7,y-8,x-7,y+3);
    if(ready)for(const d of [-1,1])g.lineStyle(3,gold).beginPath()
      .moveTo(x+d*40,y-9).lineTo(x+d*32,y).lineTo(x+d*40,y+9).strokePath();
  }
}
