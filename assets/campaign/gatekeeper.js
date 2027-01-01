import {GhostStep} from './ghost-step.js?v=fbe15bdecd8d';
import {CeilingRun} from './ceiling-run.js?v=2cf2480e3779';
import {advanceDuel,drawDuel} from './shadow-duel.js?v=db531f7f2681';
import {advanceKeys,drawKeys} from './key-shuffle.js?v=97bcc9e1574f';
import {advanceClock,drawClock} from './time-fracture.js?v=c5c4607dba74';
import {dropMs,unhookMs,breakSeal,drawDrop} from './bell-drop.js?v=4dd3460d03b7';
import {canCueShot, dodgeCaption, dodgeTiming, drawShotBrackets, soundDodge} from './road-cues.js?v=d4452cbbda33';

// The portcullis, its seal and the Keeper occupy fixed world positions. Opening
// the gate moves the actual runner and camera through it before Cut can connect.
const times={unhook:unhookMs,drop:dropMs,arrival:1050,warning:1280,sweep:210,seal:1750,recover:670,exposed:1850,struck:740,fall:1450};
const iron=0x302a39,stone=0x665864,copper=0xcb985e,gold=0xffe091,soul=0xb1f6ee;
const courts=['COURT OF IRON','COURT OF BELLS','COURT OF SOULS'];
const clamp=t=>Math.min(1,Math.max(0,t));

export class Gatekeeper {
  constructor(campaign){this.campaign=campaign;this.scene=campaign.scene;this.ceiling=new CeilingRun(this);this.ghost=new GhostStep(this);}
  prepare(){
    const s=this.scene;
    if(this.prepared)return;
    this.prepared=true;
    for(const key of ['gatekeeper','gatekeeper-shield']){
      if(s.textures.exists(key))continue;
      const source=new Image();
      source.onload=()=>{if(s.sys.isActive()&&!s.textures.exists(key))s.textures.addImage(key,source);};
      source.onerror=()=>{this.prepared=false;};
      source.src=new URL('./'+key+'.webp',import.meta.url).href;
    }
  }
  newGate(x,index,boss=false){
    const s=this.scene,reach=Math.min(138,s.width*.32);
    // Both lead heights appear on the approach before the last gate adds a third sweep.
    let sweeps=boss?(index===2?2:1):(index>=5?2:1);
    if(this.campaign.hard)sweeps=boss?index+1:[1,1,2,2,2,2,3][index];
    return {phase:'arrival',ms:0,index,high:boss?index===1:index%2===1,
      sweepIndex:0,sweeps,anchor:x+reach,standX:x,cycle:0};
  }
  enter(){
    const s=this.scene;
    this.campaign.guardian={...this.newGate(s.player.x,0,true),hp:3,musicStart:s.elapsed,pursuit:false};
    s.player.gate=null;
    s.obstacles=[];s.enemies=[];s.bullets=[];s.fireballs=[];
    for(const tip of s.tips)tip.label.destroy();
    s.tips=[];
  }
  crossing(dt){
    const s=this.scene,p=s.player,i=p.nextGate||0,x=s.forestRoute.gates[i];
    if(!p.gate&&!(p.x>=x))return;
    // Rewind takes shallow player snapshots. Give each frame its own gate state.
    p.gate=p.gate?{...p.gate}:this.newGate(p.x,i);
    if(i===p.gate.index)p.nextGate=i+1;
    this.update(p.gate,dt,false);
  }
  step(dt){this.update(this.campaign.guardian,dt,true);}
  update(g,dt,boss){
    const s=this.scene,p=s.player;
    if(g.phase==='cleared')return;
    g.ms+=dt;
    if(!boss&&(g.phase==='disarm'||g.phase==='saw'))return this.theft.advance(dt);
    if(!boss&&g.phase==='ghost')return this.ghost.advance(g);
    if(!boss&&g.phase==='ceiling')return this.ceiling.advance(g,dt);
    if(!boss&&g.pin)return this.pinball.advance(g);
    if(!boss&&g.duel)return advanceDuel(this,g,dt);
    if(!boss&&g.keyPairs)return advanceKeys(this,g);
    if(!boss&&(g.phase==='fracture'||g.phase==='shatter'))return advanceClock(this,g);
    if(!boss&&g.phase==='warning'){
      const left=times.warning-g.ms;
      soundDodge(s,g.high,left+dt,left);
    }
    if(g.phase==='passage'){
      if(p.x<g.standX-1)return;
      if(boss){g.phase='exposed';g.ms=0;}
      else p.gate=null;
      return;
    }
    if(g.ms<times[g.phase])return;
    g.ms=0;
    switch(g.phase){
      case 'struck':
        Object.assign(g,this.newGate(p.x,3-g.hp,true));
        break;
      case 'drop':breakSeal(s,g);break;
      case 'unhook':
        g.high=!g.high;g.sweepIndex++;g.phase='warning';break;
      case 'arrival':case 'recover':
        if(!boss&&this.campaign.bellDrop)g.links=0;
        g.phase='warning';g.high=g.index%2===1;g.sweepIndex=0;g.cycle++;break;
      case 'warning':{
        g.phase='sweep';
        const lane=s.terrain.anchorAt(p.x)-(g.high?82:14);
        const hit=window.GRIM_CORE.collisionBox(p.x,s.feetY,s.lowProfile);
        g.missed=!(g.high&&s.clearingOverhead)&&hit.y<lane+5&&hit.y+hit.height>lane-5;
        if(g.missed&&p.invulMs<=0&&!s.graveRush){
          p.invulMs=window.GRIM_CONFIG.damageInvulnerabilityMs;
          s.takeDamage(1,'gate sweep',undefined,g.high);
        }else if(!boss&&!g.missed&&!s.graveRush){
          s.trailCounter('gate-pass','Sweep cleared');
        }
        break;
      }
      case 'sweep':{
        // Older interrupted Normal attempts stored a double/second pair.
        const index=g.sweepIndex??Number(!!g.second),count=g.sweeps??(g.double?2:1);
        if(g.missed)g.phase='recover';
        else if(index+1<count){g.high=!g.high;g.sweepIndex=index+1;g.phase='warning';}
        else g.phase='seal';
        break;
      }
      case 'seal':g.phase='recover';break;
      case 'exposed':
        // The Keeper retreats to the *next* gate. Another opening can be earned.
        Object.assign(g,this.newGate(p.x,3-g.hp,true));break;
      case 'fall':g.phase='cleared';break;
    }
    if (boss && g.phase==='warning') window.GRIM_ACTION_AUDIO?.play(g.high ? 'guardian-gate-hoist' : 'guardian-gate-chain');
    if (boss && g.phase==='sweep') window.GRIM_ACTION_AUDIO?.play('guardian-gate-swing');
    if(!boss&&g.phase==='warning'){
      p.roadDodgeCalled=false;
      window.GRIM_ACTION_AUDIO?.play(g.high?'gate-high':'gate-low');
    }
    if(!boss&&g.phase==='seal')window.GRIM_ACTION_AUDIO?.play('seal-open');
  }
  target(){
    const s=this.scene,g=this.campaign.guardian||s.player.gate;
    if(g?.phase!=='seal')return null;
    return {x:g.anchor,y:s.terrain.anchorAt(g.anchor)-83,kind:'seal',id:g.anchor+':'+g.cycle};
  }
  strike(aim){
    if(this.target()?.id!==aim.id)return;
    const s=this.scene,b=this.campaign.guardian;
    const g=b||(s.player.gate={...s.player.gate});
    g.phase='passage';g.ms=0;g.standX=g.anchor+27;
    s.puff(aim.x,aim.y,soul,12);
    if(b)window.GRIM_ACTION_AUDIO?.play('guardian-gate-unlock');
    else s.trailCounter('seal-break','Seal broken');
  }
  cut(hits){
    const b=this.campaign.guardian;
    if(b?.phase!=='exposed')return;
    const x=b.anchor+83,y=this.scene.terrain.anchorAt(x)-50;
    if(!hits({x:x-16,y:y-22,width:32,height:44}))return;
    b.hp--;b.phase=b.hp?'struck':'fall';b.ms=0;
    this.scene.puff(x,y,gold,12);window.GRIM_ACTION_AUDIO?.play(b.hp ? 'guardian-gate-shatter' : 'guardian-gate-release');
  }
  hide(){this.double?.setVisible(false);this.body?.setVisible(false);this.shield?.setVisible(false);this.ink?.setVisible(false);this.clockFx?.setVisible(false);this.label?.setVisible(false);}
  render(){
    const s=this.scene,b=this.campaign.guardian;
    if(!this.campaign.active){this.hide();return;}
    this.double?.setVisible(false);
    let state=b||s.player?.gate;
    if(!state){
      const trigger=s.forestRoute?.gates[s.player?.nextGate||0];
      const anchor=trigger+Math.min(138,s.width*.32);
      if(!(anchor<=s.cameraX+s.width+36)){this.hide();return;}
      state={phase:'approach',ms:0,anchor};
    }
    if(!this.ink){
      this.ink=s.add.graphics().setDepth(7.8);
      this.label=s.add.text(0,0,'',{fontFamily:'Georgia, serif',fontSize:'14px',fontStyle:'bold',
        color:'#fff5db',stroke:'#161322',strokeThickness:4}).setOrigin(.5,1).setDepth(12);
    }
    const g=this.ink.setVisible(true).clear(),{phase,ms,anchor:x,high}=state;
    const floor=s.terrain.anchorAt(x),opened=['exposed','struck','fall','cleared'].includes(phase)?1:phase==='passage'?clamp(ms/330):0;
    // Heavy jambs and an iron grille. The teeth rise from the floor when hit.
    for(const offset of [-27,27]){
      const a=x+offset;
      g.fillStyle(iron).fillRect(a-8,floor-130,16,132);
      for(let i=0;i<6;i++){
        g.fillStyle(i%2?0x776571:0x514551).fillRect(a-7,floor-21*i-19,13,17);
        g.fillStyle(0x352e3c).fillTriangle(a+6,floor-21*i-19,a+6,floor-21*i-2,a+2,floor-21*i-3);
        g.lineStyle(1,0xa99191,.6).lineBetween(a-6,floor-21*i-17,a-6,floor-21*i-5);
        g.lineStyle(1,copper,.56).lineBetween(a-7,floor-21*i-19,a+5,floor-21*i-19);
      }
      g.fillStyle(stone).fillTriangle(a-13,floor-123,a,floor-148,a+13,floor-123);
    }
    g.fillStyle(iron).fillRect(x-34,floor-131,68,12);
    g.lineStyle(2,copper).lineBetween(x-33,floor-128,x+33,floor-128);
    for(let i=-2;i<=2;i++){
      const top=x+i*12,h=12-Math.abs(i)*2;
      g.fillStyle(stone).fillTriangle(top-6,floor-131,top,floor-132-h,top+6,floor-131);
      g.lineStyle(1,copper).lineBetween(top-6,floor-131,top,floor-132-h);
    }
    const tip=floor-4-opened*106;
    for(let i=-2;i<=2;i++){
      const a=x+i*9;
      g.fillStyle(0x92808a).fillRect(a-2,floor-120,4,Math.max(0,tip-floor+112));
      g.fillStyle(copper).fillTriangle(a-4,tip-9,a+4,tip-9,a,tip);
    }
    const sealY=floor-83-opened*30;
    g.fillStyle(iron).fillCircle(x,sealY,12);
    g.lineStyle(2,phase==='seal'?soul:copper).strokeCircle(x,sealY,11);
    if(phase==='seal'){
      g.lineStyle(2,gold).strokeCircle(x,sealY,17+(s.steadyCues?0:2*Math.sin(ms/95)));
      g.fillStyle(soul).fillTriangle(x,sealY-7,x-5,sealY+4,x+5,sealY+4);
    }
    this.body?.setVisible(false);this.shield?.setVisible(false);
    if(b)this.drawKeeper(g,x+83,s.terrain.anchorAt(x+83),phase,ms);
    if(phase==='warning'||phase==='sweep'){
      const y=s.terrain.anchorAt(s.player.x)-(high?82:14),left=s.cameraX;
      if(phase==='warning'){
        for(let at=left;at<x;at+=20)g.lineStyle(2,gold,.8).lineBetween(at,y,Math.min(x,at+10),y);
        const direction=high?1:-1,ax=s.player.x+40;
        g.lineStyle(3,soul).beginPath().moveTo(ax-7,y+direction*6).lineTo(ax,y+direction*15).lineTo(ax+7,y+direction*6).strokePath();
        g.lineStyle(2,gold).strokeCircle(x,y,4+14*(1-clamp(ms/times.warning)));
      }else{
        g.lineStyle(10,iron).lineBetween(left,y,x,y);
        g.lineStyle(4,gold).lineBetween(left,y,x,y);
      }
    }
    let cue=phase==='arrival'?(b?'THE GATEKEEPER':courts[state.index<2?0:state.index<4?1:2]):
      phase==='warning'?(high?'HIGH SWEEP · SLIDE':'LOW SWEEP · JUMP'):phase==='seal'?'EXPOSED SEAL · SHOOT':
      phase==='exposed'?'KEEPER EXPOSED · CUT':phase==='passage'?'GATE OPEN':'';
    if(!b&&phase==='warning')cue=dodgeCaption(high,'SWEEP',dodgeTiming(s,high,times.warning-ms),high?s.lowProfile:s.player.jumpHeld);
    if(!b&&phase==='seal'){
      const ready=canCueShot(s,times.seal-ms);
      cue=ready?'SHOOT THE SEAL':'EXPOSED SEAL';
      if(ready)drawShotBrackets(g,x,sealY,19);
    }
    if(!b&&this.campaign.bellDrop&&phase!=='approach'){
      const prompt=drawDrop(this,state,g);
      if(prompt)cue=prompt;
    }
    this.clockFx?.setVisible(false);
    if(!b&&this.campaign.timeFracture&&phase!=='approach'){
      this.clockFx??=s.add.graphics().setDepth(12.2);
      this.clockFx.setDepth(phase==='ceiling'||phase==='ghost'?11.7:12.2);
      cue=drawClock(this,state,this.clockFx.setVisible(true).clear())||cue;
      if(this.campaign.keyShuffle)cue=drawKeys(this,state,this.clockFx)||cue;
      if(this.campaign.shadowDuel)cue=drawDuel(this,state,this.clockFx)||cue;
      if(this.campaign.ceilingRun)cue=this.ceiling.draw(state,this.clockFx)||cue;
      if(this.campaign.ghostStep)cue=this.ghost.draw(state,this.clockFx)||cue;
    }
    // Leave room for the alternative dodge beside the Shoot button.
    if(!b&&phase==='warning'&&this.campaign.bladeTheft&&this.theft.prompt())
      cue=high?'OR SLIDE':'OR JUMP';
    if(this.label.text!==cue)this.label.setText(cue);
    const margin=this.label.width/2+8;
    // Keep the instruction above both the pulley and the jumping blade.
    const raised=!b&&this.campaign.bellDrop&&(phase==='ceiling'||state.duel||state.keyPairs||['warning','sweep','unhook','drop','fracture','shatter'].includes(phase));
    const side=raised&&floor-s.renderCameraY<328&&s.width>565;
    const lx=Math.max(s.cameraX+margin,Math.min(x+(side?margin+27:0),s.cameraX+s.width-margin));
    // Keep the other choices clear of the ball hanging above the key.
    const ball=this.campaign.ironPinball&&this.pinball.offer(state);
    const lift=ball?(floor-s.renderCameraY>=310?226:140):raised&&!side?226:state.duel?138:152;
    const ly=Math.max(s.renderCameraY+77,floor-lift);
    this.label.setVisible(Boolean(cue)).setPosition(lx,ly);
    if(b)for(let i=0;i<3;i++)g.fillStyle(i<b.hp?gold:iron).fillRect(lx-22+i*16,ly+3,12,4);
  }
  drawKeeper(g,x,y,phase,ms){
    const fall=phase==='fall'?clamp(ms/times.fall):0;
    const exposed=['exposed','struck','fall'].includes(phase);
    const s=this.scene;
    if(s.textures.exists('gatekeeper')&&s.textures.exists('gatekeeper-shield')){
      if(!this.body){
        this.body=s.add.image(0,0,'gatekeeper').setDepth(7.6).setOrigin(.5,254/280);
        this.shield=s.add.image(0,0,'gatekeeper-shield').setDepth(7.7).setOrigin(.5,254/280);
      }
      const recoil=phase==='struck'?Math.sin(Math.PI*clamp(ms/times.struck))*8:0;
      this.body.setVisible(true).setPosition(x+recoil,y).setScale(.61).setRotation(fall*1.22).setAlpha(1-fall*.8);
      this.shield.setVisible(true).setPosition(x+recoil+(exposed?34:0),y+(exposed?5:0))
        .setScale(.61).setRotation(fall*1.35).setAlpha(1-fall*.8);
      if(phase==='exposed'){
        g.lineStyle(2,gold,.9).strokeCircle(x-3,y-54,11+2*Math.sin(ms/110));
        g.fillStyle(soul).fillCircle(x-3,y-54,4);
      }
      return;
    }
    // Outline fallback while the painted armour is loading.
    g.save().translateCanvas(x,y).rotateCanvas(fall*.98);
    g.fillStyle(0x241e2a).fillTriangle(-9,-96,-29,-1,28,-4);
    g.fillStyle(0x675166).fillTriangle(3,-90,15,-65,25,-9);
    for(const side of [-1,1]){
      g.fillStyle(0x524857).fillRect(side*9-5,-38,10,34);
      g.fillStyle(iron).fillRect(side*10-8,-7,17,7);
      g.fillStyle(stone).fillTriangle(side*8,-88,side*28,-72,side*16,-59);
    }
    g.fillStyle(0x9c857c).fillTriangle(-17,-77,18,-77,2,-38);
    g.fillStyle(iron).fillTriangle(-17,-76,2,-38,-9,-42);
    g.fillStyle(0x453d4d).fillEllipse(0,-92,28,31);
    g.lineStyle(3,soul).lineBetween(-11,-93,1,-95);
    g.fillStyle(copper).fillTriangle(-14,-104,-16,-123,-4,-109);
    g.fillStyle(gold).fillTriangle(-5,-105,1,-126,7,-104);
    g.fillStyle(copper).fillTriangle(5,-105,17,-119,14,-101);
    const shield=exposed?21:-12;
    g.fillStyle(iron).fillRoundedRect(shield-12,-77,24,43,5);
    g.lineStyle(2,copper).strokeRoundedRect(shield-12,-77,24,43,5);
    if(exposed){g.fillStyle(gold).fillCircle(-3,-54,7);g.lineStyle(2,soul).strokeCircle(-3,-54,12);}
    g.restore();
  }
}
