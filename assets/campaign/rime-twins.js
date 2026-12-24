import {mark, option, drawSpindle} from './ice-quiver.js?v=247284102f32';
import {wisp, waveShape, paintWave, splinters} from './frost-duel-art.js?v=164c6c5cd062';
import {drawShotBrackets, dodgeTiming, soundDodge} from './road-cues.js?v=d4452cbbda33';
import {touchesOutline} from './overhead.js?v=c7e144cc81b0';

import {launchWheel, wheelCue, stepWheel, drawWheel, castHit} from './frostwheel.js?v=da12a0775a21';

const play = name => window.GRIM_ACTION_AUDIO?.play(name);
const clamp = n => Math.max(0,Math.min(1,n));
const ease = n => {const t=clamp(n);return t*t*(3-2*t);};
const mix = (a,b,t) => a+(b-a)*t;
const ink=0x18223b, ice=0xa3eeff, violet=0xd6b5ff, gold=0xffc454, light=0xfff8d5;
const kind = high => high?'halo':'rake';
const shotReserve = 265;
const buffer = 150;
const flight = 540;
const windup = 560;
const contact = windup+flight*.54;

// All state on the player is scalar. A saved bolt keeps the chosen lane even if
// the runner lands, jumps or rotates the screen while it travels.
export class RimeTwins {
  constructor(scene){this.scene=scene;}

  reset(x){
    const s=this.scene,p=s.player;
    p.nextTwins=s.forestRoute.twins.filter(marker=>marker.x<=x).length;
    delete p.twins;delete p.bufferJumpMs;
    delete p.iceStock;delete p.iceDamage;
  }

  get a(){return this.scene.player.twins;}
  get chooseMs(){return this.scene.campaign.hard?1140:this.a.index===0?1940:1450;}
  get returnMs(){return this.scene.campaign.hard?890:this.a.index===0?1470:1150;}
  get reward(){return this.a.bonusHigh===this.a.shotHigh?2:1;}
  get openMs(){
    const a=this.a;
    return a.phase==='choose'?this.chooseMs-a.ms:a.phase==='return'?this.returnMs-a.ms:0;
  }

  // Converge into two distinct firing lanes. All positions are reconstructed
  // relative to the current viewport and floor, never stored as screen pixels.
  position(high,ms){
    const s=this.scene,p=s.player,t=clamp(ms/this.chooseMs);
    const compact=s.campaign.frostwheel&&s.width>s.height&&s.width<840;
    const lead=Math.min(s.width*(compact?.33:.40),252);
    const drift=s.reducedMotion?0:Math.sin(t*5.5)*13;
    const x=p.x+lead*(1.14-.37*t)+(high?1:-1)*drift;
    const y=s.terrain.anchorAt(p.x)-(high?138:48)+(high?1:-1)*drift*.65;
    return {x,y};
  }

  rebound(ms=this.a.ms){
    const s=this.scene,p=s.player,t=ms/this.returnMs;
    const rise=ease(t/.4);
    return {x:p.x+Math.min(213,s.width*.38)+t*43,
      y:s.terrain.anchorAt(p.x)-77-rise*48+23*ease((t-.4)/.6)};
  }

  target(lockedId){
    const s=this.scene,p=s.player,a=this.a;
    if(!a||this.openMs<=0)return null;
    const id='twins-'+a.index+'-';
    if(a.phase==='return')return {...this.rebound(),id:id+'return'};
    const high=lockedId?lockedId===id+'high':!p.grounded;
    return {...this.position(high,a.ms),id:id+(high?'high':'low'),high};
  }

  cast(){
    const a=this.a,s=this.scene;
    if(a.phase!=='choose'||a.inFlight||a.queued)return;
    a.shotHigh=!s.player.grounded;
    a.split=true;
    launchWheel(s,a,a.shotHigh);
  }

  onShot(aim){
    const a=this.a;
    a.inFlight=aim.id;
    a.frozenShot=a.phase==='choose'&&this.scene.player.slowMs>0;
    delete a.queued;
  }

  // Accept a slightly early press only for this target. Never carry a tap
  // across a dodge, into a different pair or into an automatic free shot.
  queueShot(){
    const a=this.a,s=this.scene;
    if(s.gunCooldownMs>buffer||a.inFlight)return false;
    if(a.phase==='dive'&&a.split&&!a.hit&&a.ms>=flight+windup-buffer){
      a.queued='twins-'+a.index+'-return';
      return true;
    }
    if(!s.gunCooldownMs||this.openMs<shotReserve+s.gunCooldownMs)return false;
    a.queued=this.target().id;
    return true;
  }
  releaseShot(){
    const a=this.a;
    if(!a?.queued||a.phase==='dive')return;
    const id=a.queued;
    delete a.queued;
    if(this.target()?.id===id && this.openMs>=shotReserve)this.scene.fireCrossbow();
  }

  strike(aim){
    const s=this.scene,a=this.a;
    if(!aim||aim.id!==this.target(aim.id)?.id)return;
    delete a.inFlight;
    s.puff(aim.x,aim.y,aim.high?violet:ice,9);
    if(a.phase==='return'){this.finish(aim,false);return;}
    a.shotHigh=aim.high;
    a.split=true;
    if(a.frozenShot||s.powerManager.level('chainShot')>0){
      const other=this.position(!aim.high,a.ms);
      s.chainArcs.push({x1:aim.x,y1:aim.y,x2:other.x,y2:other.y,lifeMs:250});
      s.powerArt?.trigger(a.frozenShot?'deathsDelay':'chainShot',other.x,other.y);
      play('chain-1');
      this.finish(other,true);
      return;
    }
    mark(s,a);
    play('twins-crack');
    this.dive(!aim.high);
  }

  finish(at,chained){
    const s=this.scene,p=s.player,a=this.a;
    const value=this.reward;
    s.coinCount+=value;s.goldCollected+=value;
    p.twinGold=(p.twinGold||0)+value;
    p.twinFinishes=(p.twinFinishes||0)+1;
    s.puff(at.x,at.y,gold,12);
    a.burstX=at.x-p.x;
    a.burstY=at.y-s.terrain.anchorAt(p.x);
    a.phase='won';a.ms=0;
    const wheel=a.bent===true;
    if(wheel)p.wheelPairs=(p.wheelPairs||0)+1;
    s.trailCounter(wheel?'wheel-hit':'twins-gold',(wheel?'Frostwheel':chained?(a.frozenShot?'Ice link':'Chain Shot'):'Twin finish')+' · +'+value+' Gold');
  }

  dive(high){
    const a=this.a;
    a.high=high;a.at=a.ms;a.phase='dive';a.ms=0;
    delete a.inFlight;delete a.queued;
    this.scene.player.roadDodgeCalled=false;
    play(high?'wisp-high':'wisp-low');
  }

  wave(){
    return waveShape(this,{kind:kind(this.a.high)},clamp((this.a.ms-windup)/flight));
  }

  step(dt){
    const s=this.scene,p=s.player;
    const marker=s.forestRoute.twins[p.nextTwins||0];
    if(marker&&p.x>=marker.x&&!p.twins&&p.wispMs==null){
      p.nextTwins=marker.index+1;
      p.twins={index:marker.index,bonusHigh:marker.bonusHigh,phase:'choose',ms:0};
      play('twins-rise');
    }
    const a=p.twins;
    if(!a)return;
    if(a.phase==='wheel'){
      const first=this.position(a.shotHigh,a.wheelAt);
      if(stepWheel(s,a,dt,first)){
        if(a.bent)this.finish(this.position(!a.shotHigh,a.wheelAt),false);
        else{
          // The survivor still attacks. Preserve its original position for the dive.
          a.ms=a.wheelAt;
          this.dive(!a.shotHigh);
        }
      }
      return;
    }
    a.ms+=dt;
    if(a.phase==='choose'){
      if(a.ms>=this.chooseMs)this.dive(false);
    }else if(a.phase==='dive'){
      if(!a.hit)soundDodge(s,a.high,contact-a.ms+dt,contact-a.ms);
      if(a.ms<windup)return;
      // The actual Crown outline is shared between the road and the duel.
      if(!a.hit&&!(a.high&&s.clearingOverhead)&&touchesOutline(
        window.GRIM_CORE.collisionBox(p.x,s.feetY,s.lowProfile),this.wave().points)){
        a.hit=true;
        if(!s.graveRush&&p.invulMs<=0&&(a.index!==0||s.campaign.hard)){
          p.invulMs=window.GRIM_CONFIG.damageInvulnerabilityMs;
          s.takeDamage(1,'frost wisp',undefined,a.high);
          if(s.state!=='playing')return;
        }
      }
      if(a.ms<windup+flight)return;
      if(a.hit||!a.split){
        if(!a.hit)s.trailCounter('wisp-pass','Twins evaded');
        else if(a.index===0&&!s.campaign.hard)s.trailCounter('wisp-pass','Practice · dodge the second wisp');
        delete p.twins;
      }else{
        a.phase='return';a.ms=0;
        play('twins-turn');
        if(!s.gunCooldownMs)this.releaseShot();
      }
    }else if(a.phase==='return'&&a.ms>=this.returnMs){
      s.trailCounter('wisp-pass','Wisp escaped');
      delete p.twins;
    }else if((a.phase==='won'||a.phase==='caught')&&a.ms>=510)delete p.twins;
  }

  cue(){
    const s=this.scene,a=this.a;
    if(s.campaign.frostwheel&&(a.phase==='choose'||a.phase==='wheel')&&s.holdingUnderOverhang())
      return {text:'Hold Slide under ice',control:'slide'};
    if(a.phase==='wheel')return wheelCue(a);
    if(a.phase==='won'||a.phase==='caught'||a.hit)return;
    if(a.phase==='dive'){
      const high=a.high,left=contact-a.ms;
      if(a.ms>=flight+windup-buffer&&a.split)return a.queued?
        {text:'Shot queued'}:{text:'Shoot on the rebound',control:'crossbow'};
      if(left< -110)return null;
      if(dodgeTiming(s,high,left)==='forming')return {text:high?'High sweep · get low':'Low wave · get ready',option:option(s,a)};
      if(!high&&!s.player.grounded&&s.player.velocityY>0 && left>220 &&
        s.terrain.anchorAt(s.player.x)-s.player.y>s.player.velocityY*.12+11)
        return {text:'Land, then jump'};
      return {text:high?'Hold Slide now':'Hold Jump now',control:high?'slide':'jump',option:option(s,a)};
    }
    if(a.inFlight)return {text:'Bolt in flight'};
    if(s.campaign.frostwheel&&a.phase==='choose'&&!a.queued&&!s.player.attackCooldownMs&&s.player.slowMs<=0){
      const low=s.player.grounded,combo=low?'Cut → Jump':'Cut → Slide';
      if(this.openMs<shotReserve||s.gunCooldownMs>buffer)return {text:combo,control:'attack'};
      return {text:(low?'Shoot low or ':'Shoot high or ')+combo,control:'crossbow'};
    }
    if(this.openMs<shotReserve)return {text:a.phase==='choose'?'Low wave forming':'Wisp escaping'};
    if(a.queued)return {text:'Shot queued'};
    if(s.gunCooldownMs>buffer)return {text:'Reloading'};
    if(a.phase==='choose'&&s.player.slowMs>0)return {text:'Ice link · Shoot both',control:'crossbow'};
    if(a.phase==='return')return {text:'Shoot again · +'+this.reward+' Gold',control:'crossbow'};
    return {text:s.player.grounded?'Shoot low · Jump to aim high':'Shoot high · land to aim low',control:'crossbow'};
  }

  hide(){
    this.ink?.setVisible(false);
    this.low?.setVisible(false);this.high?.setVisible(false);
  }

  draw(){
    const s=this.scene,p=s.player,a=p.twins;
    this.hide();
    this.ink??=s.add.graphics().setDepth(7.85);
    const g=this.ink.setVisible(true).clear();
    const floor=s.terrain.anchorAt(p.x),time=s.steadyCues?0:s.elapsed;
    const ready=this.openMs>=shotReserve&&!a.inFlight&&s.gunCooldownMs<=buffer;
    const drawWisp=(at,high,selected,prize)=>{
      const {x,y}=at,tint=high?violet:ice;
      // Twin comets, an ivory bracket for aim and a gold diadem for the bonus.
      for(let i=1;i<=5;i++){
        const tail=y+Math.sin(time*6-i*.6)*5;
        g.fillStyle(tint,.54-.09*i).fillTriangle(x+5, y-4,x+6+i*8,tail,x+6,y+5);
      }
      if(s.textures.exists('tundra-frost-crown')){
        const key=high?'high':'low';
        this[key]??=s.add.image(0,0,'tundra-frost-crown','wisp').setDepth(7.8);
        const size=selected?74:62;
        this[key].setPosition(x,y).setDisplaySize(size,size).setTint(high?0xe5cdff:0xb6f7ff)
          .setAngle(6*Math.sin(time*5+(high?0:2))).setVisible(true);
      }
      g.fillStyle(ink,.82).fillCircle(x,y,18);
      wisp(g,x,y,kind(high),17,time,selected);
      if(selected)drawShotBrackets(g,x,y,26);
      if(prize){
        g.fillStyle(ink,1).fillRoundedRect(x-13,y-42,26,12,3);
        for(let i=-1;i<=1;i++)g.fillStyle(gold,1).fillTriangle(x+7*i-4,y-33,x+7*i,y-42+Math.abs(i)*3,x+7*i+4,y-33);
        g.lineStyle(2,light,1).lineBetween(x-10,y-33,x+10,y-33);
      }
    };
    if(a.phase==='wheel'){
      const first=this.position(a.shotHigh,a.wheelAt),second=this.position(!a.shotHigh,a.wheelAt);
      if(!castHit(a))drawWisp(first,a.shotHigh,false,a.shotHigh===a.bonusHigh);
      drawWisp(second,!a.shotHigh,a.bent,false);
      drawWheel(s,g,a,first,second);
    }else if(a.phase==='choose'){
      const low=this.position(false,a.ms),high=this.position(true,a.ms);
      const link=a.inFlight?a.frozenShot:p.slowMs>0;
      if(link)g.lineStyle(10,ice,.64).lineBetween(low.x,low.y,high.x,high.y);
      g.lineStyle(4,ink,.65).lineBetween(low.x,low.y,high.x,high.y);
      g.lineStyle(1.5,ice,.9).lineBetween(low.x,low.y,high.x,high.y);
      const air=a.inFlight?a.inFlight.endsWith('high'):!p.grounded;
      drawWisp(low,false,ready&&(link||!air),!a.bonusHigh);
      drawWisp(high,true,ready&&(link||air),a.bonusHigh);
      const x=low.x,y=low.y+32;
      g.fillStyle(ink,.95).fillRoundedRect(x-24,y-3,48,6,3);
      g.fillStyle(light,1).fillRect(x-22,y-1,44*clamp((this.openMs-shotReserve)/(this.chooseMs-shotReserve)),2);
    }else if(a.phase==='dive'){
      const w=this.wave(),t=clamp(a.ms/windup);
      if(a.ms<windup){
        const start=this.position(a.high,a.at);
        const x=mix(start.x,w.x,ease(t))+Math.sin(t*Math.PI)*22;
        const y=mix(start.y,w.y-(a.high?0:19),ease(t));
        const lineY=w.y-(a.high?0:12);
        g.lineStyle(4,ink,.56).lineBetween(p.x-20,lineY,w.x,lineY);
        g.lineStyle(2,a.high?violet:ice,.9).lineBetween(p.x-20,lineY,w.x,lineY);
        if(!a.split){
          const other=this.position(true,a.at);
          drawWisp({x:mix(other.x,x,ease(t)),y:mix(other.y,y,ease(t))},true,false,false);
        }
        drawWisp({x,y},a.high,false,false);
        if(a.split&&!s.reducedMotion){
          const hit=this.position(a.shotHigh,a.at),burst=clamp(a.ms/410),color=a.shotHigh?violet:ice;
          g.lineStyle(3,color,.86*(1-burst)).strokeCircle(hit.x,hit.y,15+47*ease(burst));
          splinters(g,{...hit,size:96},burst,color);
        }
      }else{
        paintWave(g,w,kind(a.high),s.steadyCues?0:(a.ms-windup)/flight);
        if(a.split&&!a.hit&&a.ms>contact+90){
          const to=this.rebound(0),rise=ease((a.ms-contact-90)/(flight+windup-contact-90));
          const x=mix(p.x-48,to.x,rise),y=mix(w.y,to.y,rise)-Math.sin(Math.PI*rise)*94;
          g.fillStyle(gold,.66).fillCircle(x,y,8);
          g.fillStyle(light,1).fillCircle(x,y,4);
        }
      }
      drawSpindle(s,g,a,w);
    }else if(a.phase==='return'){
      const at=this.rebound();
      drawWisp(at,a.high,ready,true);
      g.lineStyle(3,gold,1).beginPath().arc(at.x,at.y,31,-Math.PI/2,-Math.PI/2+Math.PI*2*clamp(this.openMs/this.returnMs)).strokePath();
    }else if(a.phase==='won'){
      const at={x:p.x+a.burstX,y:floor+a.burstY,size:99};
      if(!s.reducedMotion)splinters(g,at,clamp(a.ms/510),gold);
      const t=ease(a.ms/510);
      g.fillStyle(gold,1-t).fillCircle(mix(at.x,p.x,t),mix(at.y,p.y-53,t),8);
    }
    if(s.gunCooldownMs>0){
      const rate=1-s.gunCooldownMs/window.GRIM_COMBAT.SHOT_MS[s.powerManager.level('rapidFire')];
      const x=p.x+39,y=p.y-(s.lowProfile?34:62);
      g.fillStyle(ink,.88).fillRoundedRect(x-4,y-13,8,26,4);
      g.fillStyle(s.gunCooldownMs<=buffer?gold:ice,1).fillRect(x-2,y+11-22*rate,4,22*rate);
    }
  }
}
