import {ChainReaction} from './chain-reaction.js?v=a3572932c577';
import {Glassfall} from './glassfall.js?v=38ef0d4320d9';
import {MirrorRelay} from './mirror-relay.js?v=cac95e7c9150';
import {Shardflight} from './shardflight.js?v=8e7d35da689d';
import {StarSnare} from './star-snare.js?v=7d248e1f4975';
import {FacetGuard} from './facet-guard.js?v=c356d6e7def9';
import {ForkedLight} from './forked-light.js?v=cbe27febecc1';
import {LightRail} from './light-rail.js?v=1cb1a55f8ebc';
import {sweepSpan, sweepStep, finishSweep, drawSweep} from './prism-sweep.js?v=f95bacd77646';
import {hookId, hookCue, latch, sever, hookPoint, drawHook, drawBreak, reelMs} from './soul-hook.js?v=dfb8c9a20a1f';
import {reflect, clearGlass, linkBlades, drawTwin, convergeMs} from './glass-twin.js?v=96a1b849ae0e';
import {canCueShot, dodgeCaption, dodgeTiming, drawShotBrackets, soundDodge} from './road-cues.js?v=d4452cbbda33';
import {catchLight, drawGuard, drawCharge, ready, returnMs} from './light-thief.js?v=91ae74839c9e';

// Timers are simulation time. Route state uses scalar player fields, so the
// existing exact-attempt and Rewind snapshots capture each discharge and bolt.
const durations={reel:reelMs,arrival:1400,warning:1250,beam:140,open:1500,broken:1850,recover:700,struck:750,fall:1550};
const edge=0x211b3b,teal=0x7cf4e1,violet=0x9468d9,light=0xffefbb;
const clamp=t=>Math.min(1,Math.max(0,t));

export class PrismSentinel {
  constructor(campaign){
    this.campaign=campaign;this.scene=campaign.scene;
    this.rail=new LightRail(this);this.fork=new ForkedLight(this);
    this.guard=new FacetGuard(this);this.star=new StarSnare(this);
    this.flight=new Shardflight(this);
    this.relay=new MirrorRelay(this);
    this.fall=new Glassfall(this);
    this.reaction=new ChainReaction(this);
  }
  get warningMs(){return durations.warning;}
  hookCue(){
    const spark=this.campaign.chainReaction&&this.reaction.cue();
    if(spark)return spark;
    const chain=this.fall.cue();
    if(chain)return chain;
    if(this.scene.player.relay)return this.relay.cue();
    if(this.campaign.mirrorRelay&&this.flight.offered())
      return {...hookCue(this),option:'Slide for Mirror Relay',priority:true};
    if(this.scene.player.shard)return this.flight.cue();
    if(this.flight.offered())return {...hookCue(this),option:'Shoot again to fly',priority:true};
    const star=this.star.cue();
    if(star){
      if(this.campaign.shardflight&&!this.scene.player.nextPrism&&!this.campaign.guardian)
        return {text:'Stand and Shoot to hook',option:this.campaign.mirrorRelay?'Then tap Slide for mirrors':'Shoot again to fly',sweep:true};
      return star;
    }
    const guard=this.guard.cue();
    if(guard)return guard;
    const offer=this.fork.cue();
    if(this.campaign.mirrorRelay&&offer?.sweep)
      return {...offer,option:'Shoot then Slide for mirrors',priority:true};
    if(this.campaign.shardflight&&offer?.sweep)return {...offer,option:'Shoot twice to fly',priority:true};
    if(this.campaign.starSnare&&offer?.sweep)return {...offer,option:'Jump + Shoot for Star Snare'};
    if(this.campaign.facetGuard&&offer?.sweep)return {...offer,option:'Jump + Cut to guard'};
    return offer||this.rail.cue()||hookCue(this);
  }
  enter(){
    const s=this.scene;
    this.campaign.guardian={phase:'arrival',hp:3,cycle:0,ms:0,musicStart:s.elapsed,
      high:false,second:false,pursuit:true,scrollRate:.54};
    s.player.prismPhase=null;
    delete s.player.rail;
    delete s.player.fork;
    delete s.player.glassfall;
    delete s.player.reaction;
    delete s.player.facetSpark;
    delete s.player.relay;
    delete s.player.shard;
    delete s.player.shardRecovery;
    delete s.player.snare;
    delete s.player.facets;
    finishSweep(s.player);
    clearGlass(s.player);
    delete s.player.lightShot;
    delete s.player.lightGuard;
    delete s.player.stolenLight;
    s.obstacles=[];s.enemies=[];s.bullets=[];s.fireballs=[];
    for(const tip of s.tips)tip.label.destroy();
    s.tips=[];
  }
  raiseMirror(){
    const s=this.scene,b=this.campaign.guardian,p=s.player;
    if(this.campaign.routeVersion!==7)return;
    if(b?(!b.mirrorDuel||b.phase!=='align'):p.prismPhase!=='warning')return;
    if(this.guard.begin()||this.rail.begin()||this.fork.begin())return;
    const holder=b||p,left=b?this.duration(b)-b.ms:durations.warning-p.prismMs;
    if(ready(s,holder,left))holder.lightGuard=true;
  }
  queueReturn(){
    const b=this.campaign.guardian,p=this.scene.player,h=b||p;
    if(!h.stolenLight||(b?b.phase!=='pulse':p.prismPhase!=='beam'))return false;
    // Accept a fast second thumb at the flash. Use the normal bow as soon
    // as the mirror opens, preserving reload and projectile travel.
    h.lightShot=true;
    return true;
  }
  releaseReturn(h){
    if(!h.lightShot)return;
    delete h.lightShot;
    this.scene.fireCrossbow();
  }
  canBank(){
    const s=this.scene,p=s.player;
    return p.stolenLight===1&&!p.prismSecond&&!p.prismRepeat&&s.forestRoute.prisms[p.nextPrism-1]?.paired;
  }
  discharge(high,road=false){
    const s=this.scene,p=s.player,floor=s.terrain.anchorAt(p.x);
    const box=window.GRIM_CORE.collisionBox(p.x,s.feetY,s.lowProfile);
    const y=floor-(high?82:14);
    if(road&&this.campaign.routeVersion===7&&catchLight(s,p,y)){
      clearGlass(p);return;
    }
    const contact=!(high&&s.clearingOverhead)&&box.y<y+4.5&&box.y+box.height>y-4.5;
    if(road&&this.campaign.glassTwin&&!p.prismRepeat)reflect(s,p,!contact);
    if(contact){
      if(p.invulMs<=0&&!s.graveRush){
        p.invulMs=window.GRIM_CONFIG.damageInvulnerabilityMs;
        s.takeDamage(1,'prism beam',undefined,high);
      }
    }else if(road&&!s.graveRush){
      s.trailCounter('prism-pass','Beam cleared');
    }
  }
  warnRoad(high){
    const p=this.scene.player;
    p.prismPhase='warning';p.prismHigh=high;p.roadDodgeCalled=false;
    window.GRIM_ACTION_AUDIO?.play(high?'prism-high':'prism-low');
  }
  crossing(dt){
    const s=this.scene,p=s.player,index=p.nextPrism??0;
    if(p.hookBreak&&s.elapsed-p.hookBreak.at>.32)delete p.hookBreak;
    if(p.reaction)return this.reaction.step(dt);
    this.reaction.fade(dt);
    if(p.glassfall)return this.fall.step(dt);
    if(p.relay)return this.relay.step(dt);
    if(p.shard)return this.flight.step(dt);
    if(p.snare)return this.star.step(dt);
    if(p.facets)return this.guard.step(dt);
    if(p.fork)return this.fork.step(dt);
    if(p.rail)return;
    if(!p.prismPhase){
      if(!(p.x>=s.forestRoute.prisms[index]?.x))return;
      clearGlass(p);
      delete p.hookSpent;
      p.nextPrism=index+1;p.prismMs=0;p.prismRepeat=false;
      if(this.campaign.hard||this.campaign.routeVersion===7)p.prismSecond=false;
      this.warnRoad(s.forestRoute.prisms[index].high);
    }
    if(p.prismPhase==='sweep'){
      const span=sweepSpan(this.campaign)*p.sweepCount;
      sweepStep(this,this.position(),p.prismMs,Math.min(dt,span-p.prismMs));
      p.prismMs+=dt;
      if(p.prismMs>=span){
        p.prismMs-=span;
        if(finishSweep(p))p.prismPhase=null;
        else{
          // A total miss re-arms the original beam with a full dodge cue.
          this.warnRoad(p.prismHigh);
          p.prismMs+=durations.warning-900;
        }
      }
      return;
    }
    p.prismMs+=dt;
    if(p.prismPhase==='warning'){
      const left=durations.warning-p.prismMs;
      soundDodge(s,p.prismHigh,left+dt,left);
    }
    const span=p.prismPhase==='converge'?convergeMs:p.prismPhase==='open'&&p.stolenLight?returnMs:durations[p.prismPhase];
    if(p.prismMs<span)return;
    p.prismMs-=span;
    switch(p.prismPhase){
      case 'reel':
        // A miss restores the original lane with a fresh dodge cue. This
        // lantern stays spent even if its open facet times out.
        this.warnRoad(p.prismHigh);
        p.prismMs+=durations.warning-900;
        break;
      case 'warning':delete p.shardRecovery;p.prismPhase='beam';this.discharge(p.prismHigh,true);break;
      case 'beam':
        if(p.stolenLight){
          p.prismPhase='open';
          this.releaseReturn(p);
        }else if(this.campaign.hard&&!p.prismSecond){
          p.prismSecond=true;this.warnRoad(!p.prismHigh);
        }else{
          p.prismPhase=p.prismRepeat?null:'open';
          if(p.glassCount)p.glassStart=s.swingSequence;
          if(p.prismPhase)window.GRIM_ACTION_AUDIO?.play('prism-open');
        }
        break;
      case 'converge': {
        const n=p.glassCount,at=this.position();
        p.glassGold=(p.glassGold||0)+n;
        s.coinCount+=n;s.goldCollected+=n;
        s.puff(at.x,at.y,0x97fff3,14);
        s.trailCounter('glass-split','Glass Twin · +'+n+' Gold');
        clearGlass(p);p.prismPhase=null;
        break;
      }
      case 'open':
        clearGlass(p);
        if(p.stolenLight&&!this.canBank()){
          delete p.stolenLight;
          p.prismPhase=null;
        }else{
          p.prismRepeat=true;
          // Waiting for a second catch risks the first. A miss loses both.
          if(p.stolenLight)p.prismSecond=true;
          this.warnRoad(p.stolenLight?!p.prismHigh:p.prismHigh);
        }
        break;
    }
  }
  step(dt){
    const b=this.campaign.guardian;
    if(b.phase==='cleared')return;
    b.ms+=dt;
    if(b.ms<durations[b.phase])return;
    b.ms-=durations[b.phase];
    switch(b.phase){
      case 'arrival':case 'recover':case 'struck':
        b.high=b.hp===2||b.hp===1&&b.cycle%2===1;b.second=false;b.phase='warning';break;
      case 'warning':b.phase='beam';this.discharge(b.high);break;
      case 'beam':
        if(!b.second&&(b.hp===1||(this.campaign.hard&&b.hp===2))){
          // On the last Hard shell the second beam can hold its height.
          if(!(this.campaign.hard&&b.hp===1&&b.cycle%2===0))b.high=!b.high;
          b.second=true;b.phase='warning';
        }
        else b.phase='open';
        break;
      case 'open':case 'broken':b.cycle++;b.phase='recover';break;
      case 'fall':b.phase='cleared';break;
    }
    if (b.phase==='warning') window.GRIM_ACTION_AUDIO?.play(b.high ? 'guardian-prism-lift' : 'guardian-prism-lower');
    if (b.phase==='beam') window.GRIM_ACTION_AUDIO?.play('guardian-prism-beam');
    if (b.phase==='open') window.GRIM_ACTION_AUDIO?.play('guardian-prism-chime');
  }
  position(){
    const s=this.scene,b=this.campaign.guardian;
    const far=s.player.facets?Math.min(244,s.width*(s.width>s.height?.42:.56)):Math.min(176,s.width*.33);
    const near=b?.phase==='broken'?clamp(b.ms/320):b?.phase==='struck'?1-clamp(b.ms/500):0;
    const x=s.player.x+far+(61-far)*near;
    return {x,y:s.terrain.anchorAt(s.player.x)-95+44*near+4*Math.sin(s.elapsed*3)};
  }
  target(locked){
    const b=this.campaign.guardian,p=this.scene.player;
    const id=this.star.target(locked);
    if(id)return {...this.position(),id};
    if((b?.phase??p.prismPhase)!=='open')return null;
    // A late bolt from the first opening cannot collect the second one.
    const extra=p.stolenLight?'-light-'+p.stolenLight:'';
    return {...this.position(),id:b?'facet'+b.cycle:'prism'+p.nextPrism+extra};
  }
  strike(aim){
    if(this.star.catchBolt(aim)||latch(this,aim))return;
    if(!aim?.id||aim.id!==this.target()?.id)return;
    this.scene.puff(aim.x,aim.y,teal,11);
    const b=this.campaign.guardian;
    if(b){
      window.GRIM_ACTION_AUDIO?.play('guardian-prism-turn');
      b.phase='broken';b.ms=0;
    }else{
      const s=this.scene,p=s.player,n=p.stolenLight;
      this.reaction.arm();
      p.prismPhase=null;clearGlass(p);
      if(n){
        delete p.stolenLight;
        p.lightGold=(p.lightGold||0)+n;
        s.coinCount+=n;s.goldCollected+=n;
        s.puff(aim.x,aim.y,0xffbf57,10);
        s.trailCounter('light-break','Light Thief · +'+n+' Gold');
      }else s.trailCounter('prism-break','Facet shattered');
    }
  }
  cut(hits){
    const b=this.campaign.guardian;
    if(!b){
      const s=this.scene,p=s.player;
      if(p.prismPhase==='reel')return sever(this,hits);
      if(p.prismPhase==='open'&&this.fall.catch(hits))return;
      if(p.prismPhase==='open'&&linkBlades(s,p,hits)){
        p.prismPhase='converge';p.prismMs=0;
      }
      return;
    }
    if(b.phase!=='broken'||b.ms<260)return;
    const {x,y}=this.position();
    if(!hits({x:x-17,y:y-18,width:34,height:36}))return;
    this.scene.puff(x,y,light,14);window.GRIM_ACTION_AUDIO?.play(b.hp>1 ? 'guardian-prism-crack' : 'guardian-prism-break');
    b.hp--;b.cycle++;b.phase=b.hp?'struck':'fall';b.ms=0;
  }
  hide(){this.ink?.setVisible(false);this.label?.setVisible(false);this.glassLabel?.setVisible(false);}
  render(){
    const s=this.scene,b=this.campaign.guardian,p=s.player,phase=b?.phase??p.prismPhase;
    if(!this.campaign.active||!phase){
      this.hide();
      if(this.campaign.active&&this.reaction.offered()){
        this.ink??=s.add.graphics().setDepth(7.8);
        this.reaction.spark(this.ink.setVisible(true).clear(),this.position());
      }
      if(this.campaign.active&&p.hookBreak){
        this.ink??=s.add.graphics().setDepth(7.8);
        drawBreak(this.ink.setVisible(true).clear(),s,p.hookBreak);
      }
      return;
    }
    if(!this.label){
      this.ink??=s.add.graphics().setDepth(7.8);
      this.label=s.add.text(0,0,'',{fontFamily:'Georgia, serif',fontSize:'14px',fontStyle:'bold',
        color:'#fff5db',stroke:'#19122d',strokeThickness:4}).setOrigin(.5,1).setDepth(12);
    }
    const reel=phase==='reel',pos=reel?hookPoint(s):this.position();
    // The aiming plane sits above the runner and uncollected coins.
    const depth=p.reaction||p.glassfall?17:7.8;
    if(this.ink.depth!==depth)this.ink.setDepth(depth);
    const g=this.ink.setVisible(true).clear(),ms=b?.ms??p.prismMs;
    const high=b?.high??p.prismHigh,open=phase==='open',broken=phase==='broken';
    // Lift the lantern out of the path of a pane on narrow screens.
    if(p.rail)pos.y-=Math.min(88,Math.max(0,pos.y-s.renderCameraY-82));
    const x=pos.x,y=pos.y+(phase==='fall'?ms*.035:0);
    const fade=phase==='fall'?1-clamp(ms/durations.fall):1;
    g.setAlpha(fade);
    // The shattered lantern is now the moving chain. Clear its old labels
    // and keep the emitter out of the path, especially in portrait.
    if(!b&&p.reaction){
      this.label.setVisible(false);
      this.glassLabel?.setVisible(false);
      this.reaction.draw(g);
      return;
    }
    // A hinged, six-bladed lantern. The shell opens radially for a shot,
    // then splinters outward while the exposed heart falls into scythe range.
    const size=b?1.0:.52;
    g.save().translateCanvas(x,y).scaleCanvas(size,size);
    if(b){
      // The dark iron spine stays upright as the refracting blades turn.
      // Three copper sockets mark the crown, with a keystone beneath the eye.
      g.fillStyle(0x282138).fillTriangle(-24,-12,0,-56,24,-12);
      g.fillStyle(0x786282).fillTriangle(-20,-13,0,-50,-4,-15);
      g.fillStyle(0x39324f).fillTriangle(0,-50,20,-13,1,-11);
      g.lineStyle(2,0xe4bb8d,.85).lineBetween(-17,-15,0,-45);
      for(const side of [-1,1]){
        g.fillStyle(0x49415b).fillTriangle(side*20,-10,side*44,-29,side*26,10);
        g.fillStyle(0xc49c84).fillTriangle(side*26,-9,side*41,-25,side*31,-3);
        g.lineStyle(2,0x746276).lineBetween(side*24,0,side*15,33);
      }
      g.fillStyle(0x322e48).fillTriangle(-16,13,0,49,16,13);
      g.fillStyle(0x9d84a5).fillTriangle(-12,15,0,43,-2,20);
      g.fillStyle(0x4a5475).fillTriangle(0,43,12,15,-2,20);
    }
    g.fillStyle(edge).fillCircle(0,0,20);
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3+(s.reducedMotion?0:s.elapsed)*(broken?.24:.52);
      const spread=broken?29:open?16:3;
      g.save().rotateCanvas(a).translateCanvas(0,-spread);
      g.fillStyle(edge).fillTriangle(-14,-9,2,-54,19,-18);
      g.fillStyle(i%2?0x8463b9:0x467d9c).fillTriangle(-11,-11,2,-49,3,-20);
      g.fillStyle(i%2?0xcea7f2:teal).fillTriangle(2,-49,15,-19,3,-20);
      g.fillStyle(0x5e507a).fillTriangle(-9,-14,3,-20,13,-18);
      g.lineStyle(1.4,light,.8).lineBetween(2,-49,15,-19);
      g.lineStyle(1,0xeee1f8,.6).lineBetween(-4,-25,2,-42);
      g.fillStyle(0x4c394c).fillCircle(1,-14,4);
      g.fillStyle(0xd5af85).fillCircle(0,-15,2);

      g.restore();
    }
    g.fillStyle(0x4d394a).fillEllipse(0,0,33,28);
    g.lineStyle(2,0xb79378,.93).strokeEllipse(0,0,31,25);
    g.fillStyle(0x242339).fillEllipse(0,0,24,18);
    const r=broken?15:open?11:7;
    g.fillStyle(broken?light:open?teal:violet).fillTriangle(-r,0,0,-r*1.4,r,0);
    g.fillStyle(broken?0xe39a66:0x44869c).fillTriangle(-r,0,0,r*1.4,r,0);
    if(open||broken)g.lineStyle(2,light,.85).strokeCircle(0,0,r+6);
    g.restore();
    if(reel)drawHook(g,s,pos);
    if(hookId(this)&&s.gunCooldownMs<=0)drawShotBrackets(g,x,y,33);
    if(phase==='warning'||phase==='beam'){
      const lane=s.terrain.anchorAt(p.x)-(high?82:14),left=s.cameraX-5;
      g.lineStyle(2,teal,.7).lineBetween(x,y,x,lane);
      if(phase==='warning'){
        for(let at=left;at<x;at+=18)g.lineStyle(2,light,.8).lineBetween(at,lane,Math.min(x,at+9),lane);
        const arrow=p.x+43,dir=high?1:-1;
        g.lineStyle(3,teal,1).beginPath().moveTo(arrow-7,lane+dir*6).lineTo(arrow,lane+dir*14).lineTo(arrow+7,lane+dir*6).strokePath();
        g.lineStyle(2,light,1).strokeCircle(x,lane,4+12*(1-clamp(ms/durations.warning)));
      }else{
        const end=!b&&p.stolenLight?p.x+32:left;
        g.lineStyle(9,s.reducedFlashes?edge:violet,.9).lineBetween(end,lane,x,lane);
        g.lineStyle(s.reducedFlashes?2:4,s.reducedFlashes?teal:light,1).lineBetween(end,lane,x,lane);
      }
    }
    let cue=phase==='warning'?(high?'HIGH BEAM · SLIDE':'LOW BEAM · JUMP'):open?'OPEN FACET · SHOOT':
      broken?'SHELL BROKEN · CUT':phase==='arrival'?'THE PRISM SENTINEL':'';
    if(!b&&phase==='warning')cue=dodgeCaption(high,'BEAM',dodgeTiming(s,high,durations.warning-ms),high?s.lowProfile:p.jumpHeld);
    if(!b&&this.campaign.routeVersion===7&&!open){
      const lane=s.terrain.anchorAt(p.x)-(high?82:14);
      const guard=drawGuard(g,s,p,lane,phase==='warning'?durations.warning-ms:0,phase==='beam');
      if(guard==='CUT')cue=high?'SLIDE OR CUT':durations.warning-ms<90?'CUT':'JUMP OR CUT';
      else if(guard)cue=guard;
      if(p.stolenLight&&phase==='warning')drawCharge(g,s,p,null);
    }
    if(!b&&open){
      const span=p.stolenLight?returnMs:durations.open;
      const shoot=canCueShot(s,span-ms);
      cue=shoot?'SHOOT THE FACET':'OPEN FACET';
      if(p.stolenLight){
        const pair=this.canBank(),sent=drawCharge(g,s,p,this.target().id,1-ms/span,pair);
        cue=sent?'':shoot?(pair?'SHOOT OR WAIT FOR ×2':'SHOOT · +'+p.stolenLight+' GOLD'):
          pair?'SECOND BEAM':'LIGHT FADING';
      }
      if(shoot)drawShotBrackets(g,x,y,18);
    }
    this.glassLabel?.setVisible(false);
    const twin=!b&&p.glassCount&&(open||phase==='converge');
    if(twin){
      const action=drawTwin(g,s,p,pos,1-ms/durations.open,open?null:ms);
      const text=action+' · +'+p.glassCount+' GOLD';
      if(!this.glassLabel)this.glassLabel=s.add.text(0,0,'',{fontFamily:'Georgia, serif',fontSize:'14px',fontStyle:'bold',
        color:'#adfff4',stroke:'#19122d',strokeThickness:4}).setOrigin(.5,1).setDepth(12);
      this.glassLabel.setText(text).setPosition(p.x+48,Math.max(s.renderCameraY+89,y-(s.width<610?100:79))).setVisible(true);
    }
    if(!b&&(open||p.glassfall))this.fall.draw(g,pos);
    if(!b&&p.relay)this.relay.draw(g,pos);
    if(!b&&p.shard)this.flight.draw(g,pos);
    if(!b&&p.snare)this.star.draw(g,pos);
    if(!b&&p.facets)this.guard.draw(g,pos);
    if(!b&&p.fork)this.fork.draw(g,pos);
    if(!b&&p.rail)this.rail.draw(g,pos);
    if(!b&&phase==='sweep')cue=drawSweep(g,this,pos);
    if(this.label.text!==cue)this.label.setText(cue);
    const margin=this.label.width/2+8;
    const lx=Math.max(s.cameraX+margin,Math.min(x,s.cameraX+s.width-margin)),ly=Math.max(s.renderCameraY+92,y-(phase==='sweep'?83:twin&&s.width<610?77:b?64:40));
    this.label.setPosition(lx,ly).setVisible(Boolean(cue)).setAlpha(fade);
    if(b)for(let i=0;i<3;i++)g.fillStyle(i<b.hp?teal:edge).fillRoundedRect(lx-23+i*16,ly+2,12,4,2);
  }
}
