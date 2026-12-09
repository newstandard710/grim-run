import {touchesOutline} from './overhead.js?v=c7e144cc81b0';
import {canCueShot, dodgeCaption, dodgeTiming, drawShotBrackets, soundDodge} from './road-cues.js?v=d4452cbbda33';
// Wisp timing lives on the runner. The ordinary world snapshot consequently
// restores the warning, shot and next scheduled encounter together.
const duration={arrival:1450,warning:1120,cast:380,open:1750,recover:720,struck:740,fall:1150};
const wispReleaseMs=1440;
const ice=0xa4def5,white=0xf5ffff,shadow=0x304568,signal=0xffce79;
// The shard's opaque outer triangle is shared by painting and impact.
function shardOutline(x,y,w,h,lean){return [x-w,y+4,x+lean,y-h,x+w,y];}
const fraction=t=>Math.max(0,Math.min(1,t));

export class FrostCrown {
  constructor(campaign){this.campaign=campaign;this.scene=campaign.scene;}
  prepare(){
    const s=this.scene,key='tundra-frost-crown';
    if(this.loading||s.textures.exists(key))return;
    this.loading=true;
    const art=new Image();
    art.onload=()=>{
      if(!s.sys.isActive()||s.textures.exists(key))return;
      const texture=s.textures.addImage(key,art);
      texture.add('crown',0,0,0,256,256);texture.add('wisp',0,256,0,256,256);
    };
    art.onerror=()=>{this.loading=false;};
    art.src=new URL('./frost-crown.webp',import.meta.url).href;
  }
  crossing(dt){
    const s=this.scene,p=s.player,markers=s.forestRoute.wisps;
    const next=p.nextWisp??0;
    if(p.wispMs==null&&next<markers.length&&p.x>=markers[next]){
      p.nextWisp=next+1;p.wispMs=0;p.wispHit=false;p.roadDodgeCalled=false;
      const cue=p.nextWisp===1&&!this.campaign.hard?'wisp-form':p.nextWisp%2?'wisp-low':'wisp-high';
      window.GRIM_ACTION_AUDIO?.play(cue);
    }
    if(p.wispMs==null)return;
    p.wispMs+=dt;
    const dangerous=this.campaign.hard||p.nextWisp>1,high=p.nextWisp%2===0;
    if(dangerous){
      const left=this.timeToDart();
      if(!this.incomingBolt())soundDodge(s,high,left+dt,left);
    }
    if(p.wispMs>=wispReleaseMs&&p.wispMs<1780&&dangerous&&!p.wispHit){
      const dart=this.dart(),box=window.GRIM_CORE.collisionBox(p.x,p.y,s.lowProfile);
      if(!(high&&s.clearingOverhead)&&touchesOutline(box,shardOutline(dart.x,dart.y+6,9,14,-7))){
        p.wispHit=true;
        if(!s.graveRush&&p.invulMs<=0){
          p.invulMs=window.GRIM_CONFIG.damageInvulnerabilityMs;s.takeDamage(1,'frost wisp',undefined,high);
        }
      }
    }
    if(p.wispMs>=1800){
      if(dangerous&&!p.wispHit&&!s.graveRush)s.trailCounter('wisp-pass','Wisp evaded');
      p.wispMs=null;p.wispHit=false;
    }
  }
  timeToDart(){
    const s=this.scene,p=s.player,lead=this.center().x-p.x;
    // The dart's leading tip is 9 px left of center. A standing runner reaches 22 px forward.
    return wispReleaseMs+300*(lead-31)/(lead+54)-p.wispMs;
  }
  incomingBolt(){
    const s=this.scene,p=s.player;
    if(!s.bullets.length||p.wispMs>=wispReleaseMs)return false;
    const aim=this.target(),remaining=(wispReleaseMs-p.wispMs-34)/1000;
    // Reserve one capped frame and allow for the wisp moving with the trail.
    // A late bolt can lose its target, so it must leave the dodge cue available.
    const reach=remaining*(window.GRIM_CONFIG.boltSpeed-2*s.speed);
    return s.bullets.some(b=>!b.dead&&b.kind==='frost'&&(b.campaignTarget??b.frostId)===aim.id&&
      Math.hypot(aim.x-b.x,aim.y-b.y)<=reach);
  }
  dart(){
    const s=this.scene,p=s.player,center=this.center(),t=fraction((p.wispMs-wispReleaseMs)/300);
    return {x:center.x+(p.x-54-center.x)*t,
      y:s.terrain.anchorAt(p.x)-(p.nextWisp===1&&!this.campaign.hard?107:p.nextWisp%2?16:87)};
  }
  enter(){
    const s=this.scene;
    this.campaign.guardian={phase:'arrival',ms:0,hp:3,cycle:0,hit:false,
      musicStart:s.elapsed,pursuit:true,scrollRate:.38};
    s.player.wispMs=null;s.obstacles=[];s.enemies=[];s.bullets=[];s.fireballs=[];
    for(const tip of s.tips)tip.label.destroy();
    s.tips=[];
  }
  center(){
    const s=this.scene,p=s.player,b=this.campaign.guardian;
    return {x:p.x+Math.min(s.width*.38,215),y:s.terrain.anchorAt(p.x)-(b?109:89)+4*Math.sin(s.elapsed*3)};
  }
  target(){
    const b=this.campaign.guardian,p=this.scene.player;
    if(b?b.phase!=='open':p.wispMs==null||p.wispMs>=wispReleaseMs)return null;
    return {...this.center(),id:b?'core'+b.cycle:'wisp'+p.nextWisp};
  }
  canCueShot(remainingMs){
    return canCueShot(this.scene,remainingMs);
  }
  drawShotBrackets(g,x,y,r){
    drawShotBrackets(g,x,y,r);
  }
  strike(aim){
    const s=this.scene,b=this.campaign.guardian;
    s.puff(aim.x,aim.y,white,b?15:8);
    if(!b){s.player.wispMs=null;s.trailCounter('wisp-break','Wisp dispersed');return;}
    b.hp--;b.phase=b.hp?'struck':'fall';b.ms=0;
    window.GRIM_ACTION_AUDIO?.play(b.hp ? 'guardian-frost-crack' : 'guardian-frost-break');
  }
  cut(){} // The airborne core sits beyond scythe reach.
  step(dt){
    const b=this.campaign.guardian,s=this.scene;
    if(b.phase==='cleared')return;
    b.ms+=dt;
    if(b.phase==='cast'&&!b.hit){
      const wave=this.wave(b),p=s.player;
      const box=window.GRIM_CORE.collisionBox(p.x,p.y,s.lowProfile);
      if(!(this.highWave(b)&&s.clearingOverhead)&&touchesOutline(box,shardOutline(wave.x,wave.y+8,13,19,-9))){
        b.hit=true;
        if(p.invulMs<=0){
          p.invulMs=window.GRIM_CONFIG.damageInvulnerabilityMs;s.takeDamage(1,'ice wave',undefined,this.highWave(b));
          if(s.state!=='playing')return;
        }
      }
    }
    if(b.ms<duration[b.phase])return;
    b.ms-=duration[b.phase];
    switch(b.phase){
      case 'arrival':b.phase='warning';break;
      case 'warning':b.phase='cast';b.hit=false;break;
      case 'cast':
        if(this.campaign.hard&&b.cycle>0&&!b.secondWave){
          b.secondWave=true;
          b.phase='warning';
        }else b.phase='open';
        break;
      case 'open':b.phase='recover';break;
      case 'recover':case 'struck':if(this.campaign.hard)b.secondWave=false;b.cycle++;b.phase='warning';break;
      case 'fall':b.phase='cleared';break;
    }
    if (b.phase==='warning') window.GRIM_ACTION_AUDIO?.play(this.highWave(b) ? 'guardian-frost-halo' : 'guardian-frost-rake');
    if (b.phase==='cast') window.GRIM_ACTION_AUDIO?.play('guardian-frost-cast');
    if (b.phase==='open') window.GRIM_ACTION_AUDIO?.play('guardian-frost-open');
  }
  highWave(b){
    return Boolean(b.cycle%2)!==Boolean(b.secondWave);
  }
  wave(b){
    const s=this.scene,p=s.player,start=this.center().x;
    const travel=b.phase==='cast'?fraction(b.ms/300):0;
    const x=start+(p.x-54-start)*travel;
    return {x,y:s.terrain.anchorAt(p.x)-(this.highWave(b)?89:16)};
  }
  hide(){this.carving?.setVisible(false);this.ink?.setVisible(false);this.label?.setVisible(false);}
  render(){
    const s=this.scene,b=this.campaign.guardian,p=s.player;
    if(!this.campaign.active||(!b&&p.wispMs==null)){this.hide();return;}
    if(!this.ink){
      this.ink=s.add.graphics().setDepth(7.8);
      this.label=s.add.text(0,0,'',{fontFamily:'Georgia, serif',fontStyle:'bold',fontSize:'14px',
        color:'#fff3d4',stroke:'#162133',strokeThickness:4,align:'center'}).setOrigin(.5,1).setDepth(12);
    }
    const g=this.ink.setVisible(true).clear();
    const pos=this.center(),x=pos.x,y=pos.y+(b?.phase==='fall'?b.ms*.055:0);
    const open=b?b.phase==='open':p.wispMs<wispReleaseMs,fade=b?.phase==='fall'?1-fraction(b.ms/1150):1;
    const radius=b?15:6,pulse=s.steadyCues ? .5 : .5+.5*Math.sin(s.elapsed*(open?8:3));
    // Split facets and dark edges keep the white crystal readable against snow.
    function shard(cx,cy,w,h,lean,tint){
      g.fillStyle(shadow,fade).fillTriangle(...shardOutline(cx,cy,w,h,lean));
      g.fillStyle(tint,fade).fillTriangle(cx-w+2,cy+1,cx+lean,cy-h+3,cx,cy-2);
      g.lineStyle(1.5,white,.8*fade).lineBetween(cx+lean,cy-h+2,cx+w-1,cy);
    }
    const painted=s.textures.exists('tundra-frost-crown');
    if(painted){
      const frame=b?'crown':'wisp',size=b?124:42;
      if(!this.carving)this.carving=s.add.image(x,y,'tundra-frost-crown',frame).setDepth(7.7);
      this.carving.setFrame(frame).setPosition(x,y).setDisplaySize(size,size)
        .setAngle(3*Math.sin(s.elapsed*2)).setAlpha(fade).setVisible(true);
    }
    if(b&&!painted){
      const spread=open?16:0;
      for(const side of [-1,1]){
        shard(x+side*(28+spread),y+10,14,43,side*27,ice);
        shard(x+side*(17+spread*.7),y-5,12,46,side*10,0x79b8d8);
        shard(x+side*19,y+25,10,24,side*19,0x6089af);
      }
      shard(x,y-12,11,48,0,white);
    }else if(!b){
      for(let i=1;i<5;i++)g.fillStyle(ice,(1-i/5)*.54).fillCircle(x+7*i,y-4*Math.sin(s.elapsed*5-i),5-i*.6);
    }
    g.fillStyle(shadow,fade).fillCircle(x,y,radius+3);
    const charge=b?pulse:fraction(p.wispMs/1480);
    g.fillStyle(open?signal:0x6a97ba,fade).fillCircle(x,y,radius*(open?.72+.2*charge:.7));
    if(open)g.lineStyle(2,white,.6+.4*charge).strokeCircle(x,y,radius+4+4*charge);
    let cue=b?({arrival:'THE FROST CROWN',warning:this.highWave(b)?'HIGH SWEEP · SLIDE':'LOW WAVE · JUMP'}[b.phase]||''):'';
    if(b?.phase==='open'){
      const ready=this.canCueShot(duration.open-b.ms);
      cue=ready?'SHOOT THE CORE':'EXPOSED CORE';
      if(ready)this.drawShotBrackets(g,x,y,22);
    }
    if(!b){
      const dart=this.dart();
      g.lineStyle(open?1.5:3,ice,open?.65:1).lineBetween(s.player.x-18,dart.y,dart.x,dart.y);
      shard(dart.x,dart.y+6,9,14,-7,white);
      const dangerous=this.campaign.hard||p.nextWisp>1,high=p.nextWisp%2===0;
      const counter=high?'SLIDE':'JUMP';
      if(this.incomingBolt()){
        cue='BOLT IN FLIGHT';
      }else if(this.canCueShot(wispReleaseMs-p.wispMs)){
        cue=dangerous?'SHOOT THE WISP\nOR '+counter+' AS IT FIRES':'SHOOT THE WISP';
        this.drawShotBrackets(g,x,y,18);
      }else if(dangerous&&!p.wispHit&&dart.x+9>=window.GRIM_CORE.collisionBox(p.x,p.y,false).x){
        const timing=dodgeTiming(s,high,this.timeToDart());
        // The whole shard must pass before the player can stand up.
        cue=dodgeCaption(high,high?'SWEEP':'WAVE',timing,high?s.lowProfile:p.jumpHeld);
      }else if(!dangerous)cue='FROST WISP';
    }
    if(b&&['warning','cast'].includes(b.phase)){
      const wave=this.wave(b);
      g.lineStyle(b.phase==='cast'?5:2,ice,b.phase==='cast'?1:.6).lineBetween(s.player.x-18,wave.y,wave.x,wave.y);
      shard(wave.x,wave.y+8,13,19,-9,white);
    }
    if(this.label.text!==cue)this.label.setText(cue);
    const margin=this.label.width/2+8;
    const lx=Math.max(s.cameraX+margin,Math.min(s.cameraX+s.width-margin,x));
    const ly=Math.max(s.renderCameraY+80,y-(b?63:22));
    this.label.setPosition(lx,ly).setVisible(Boolean(cue));
    if(b)for(let i=0;i<3;i++)g.fillStyle(i<b.hp?signal:shadow,fade).fillRoundedRect(lx-24+i*17,ly+3,13,4,2);
  }
}
