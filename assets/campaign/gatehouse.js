import {SoulRescue} from './soul-rescue.js?v=51c810797f55';
import {BoltLadder} from './bolt-ladder.js?v=2dd03657928b';
import {IronPinball} from './iron-pinball.js?v=aa64988da46d';
import {BladeTheft} from './blade-theft.js?v=ceaa66bbaf13';
import {advanceDuel,recordCut} from './shadow-duel.js?v=db531f7f2681';
import {advanceKeys,cutKey} from './key-shuffle.js?v=97bcc9e1574f';
import {plantWire,pullWire,topple} from './tripwire.js?v=d57d60849117';
import {advanceClock,clockTarget,markCut,stopClock} from './time-fracture.js?v=c5c4607dba74';
import {haulMs,cutLink} from './bell-drop.js?v=4dd3460d03b7';
import {Gatekeeper as RoadGate} from './gatekeeper.js?v=47b695d43f7f';
import {GatehouseArt, keeperPose, lanternAt} from './gatehouse-art.js?v=74d520385df0';

const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const sound = (cue, u = .5) => window.GRIM_ACTION_AUDIO?.play('guardian-gate-'+cue, 2*u - 1);

// The road still teaches the lock. A guardian without the gatehouse marker is
// an interrupted original finale and finishes with its original rules.
export class Gatekeeper extends RoadGate {
  constructor(campaign) {
    super(campaign);
    this.rescue=new SoulRescue(this);
    this.ladder=new BoltLadder(this);
    this.pinball=new IronPinball(this);
    this.theft=new BladeTheft(this);
    this.art=new GatehouseArt(this.scene);
  }

  prepare() { super.prepare(); this.art.prepare(); }

  enter() {
    super.enter();
    const s=this.scene;
    this.campaign.guardian={gatehouse:1,phase:'approach',ms:0,court:1,hp:3,pass:0,
      arena:false,pursuit:false,facing:1,dir:-1,musicStart:s.elapsed};
    s.coins=[]; s.souls=[];
    this.startBreach(this.campaign.guardian);
    this.prepare();
  }

  startBreach(b) {
    const s=this.scene;
    b.pass++;
    delete b.triedCeiling;delete b.triedGhost;
    if(this.campaign.tripwire)delete b.toppled;
    b.anchor=s.player.x+clamp(s.width*.56,180,280);
    b.standX=b.anchor-113;
    b.arena=false; b.facing=1; b.dir=-1;
    b.high=(b.court===3)!==this.campaign.hard;
    b.turned=false; b.bellHit=false; b.unlocked=false; b.hit=false; b.lockWaitMs=0;
    this.phase(b,b.pass===1?'arrival':'approach');
    s.ui.setArena(false);
    sound('bell');
  }

  bounds(b,width=this.scene.width) {
    const span=Math.min(width*.73,clamp(width*.74-330,218,510));
    const left=b.standX-span*.32;
    return {left,right:left+span,span};
  }

  world(b,u) { const {left,span}=this.bounds(b); return left+span*u; }
  fraction(b,x) { const {left,span}=this.bounds(b); return clamp((x-left)/span,0,1); }

  cameraX(b=this.campaign.guardian,width=this.scene.width) {
    const {left,span}=this.bounds(b,width);
    const compact=width>this.scene.height&&width<1000;
    const target=left+span*.5-width*(compact?.425:.50);
    const entry=b.standX-width*window.GRIM_CONFIG.reaperXRatio;
    return b.phase==='doors'?lerp(entry,target,clamp(b.ms/600,0,1)):target;
  }

  resizeArena(b,p,oldWidth,width) {
    if (!b.arena||oldWidth===width) return;
    const prev=this.bounds(b,oldWidth), next=this.bounds(b,width);
    p.x=next.left+clamp((p.x-prev.left)/prev.span,0,1)*next.span;
  }

  phase(b,name) { b.phase=name; b.ms=0; }

  startCourt(b) {
    const s=this.scene;
    b.arena=true; b.standX=s.player.x; b.facing=1; b.dir=-1;
    b.keeper=.82; b.from=b.keeper; b.stop=b.keeper;
    b.exchange=0; b.returning=false; b.post=false; b.rung=false;
    this.phase(b,'doors');
    s.ui.setArena(true);
    sound('close');
  }

  crossing(dt){
    if(this.scene.player.sawFlight?.at!=null)this.theft.advance(dt);
    const p=this.scene.player;
    if(p.gate?.rescue||p.gate?.ladder){
      p.gate={...p.gate,ms:p.gate.ms+dt};
      return (p.gate.rescue?this.rescue:this.ladder).advance(p.gate);
    }
    super.crossing(dt);
  }

  move(dt,worldFactor=1) {
    const s=this.scene,b=this.campaign.guardian,p=s.player;
    if(b.phase==='disarm'||b.phase==='saw')return;
    if (b.arena) {
      // While the blades are locked the stick moves both fighters together.
      if (b.rescue||b.ladder||b.pin||b.duel||b.keyPairs||b.phase==='bind'||b.phase==='lever'||b.phase==='turn') return;
      const direction=s.ui.arenaDirection;
      if (!direction||b.phase==='fall'||b.phase==='cleared') return;
      const {left,right,span}=this.bounds(b);
      b.facing=direction;
      p.x=clamp(p.x+direction*clamp(span*1.13,272,440)*dt,left,right);
    } else {
      // The shut grille catches a late shot. A bolt fired on approach carries
      // the runner continuously through the opening and into the passing Cut.
      const speed=clamp(s.width*.22,81,124)*(b.phase==='passing'&&b.court===1?.72:1);
      p.x=Math.min(b.standX,p.x+speed*dt*worldFactor);
    }
  }

  duration(b) {
    const hard=this.campaign.hard;
    switch (b.phase) {
      case 'windGate': return hard?900:1000;
      case 'bar': return 450;
      case 'doors': return 1050;
      case 'measure': return b.returning?420:hard?720:900;
      case 'brace': return b.returning?870:hard?940:1160;
      case 'wire': return hard?1750:2150;
      case 'topple': return 480;
      case 'bind': return hard?1570:2000;
      case 'lever': return hard?640:890;
      case 'turn': return 540;
      case 'slip': return 530;
      case 'haul': return haulMs;
      case 'rush': return hard?490:590;
      case 'jam': return b.post?2760:hard?1670:2000;
      case 'struck': return 740;
      case 'miss': return 640;
      case 'fall': return 1450;
      default: return Infinity;
    }
  }

  aim(b) {
    if (b.rung) {
      b.stop=b.bell; b.dir=b.stop<b.keeper?-1:1; b.post=true;
      return;
    }
    const target=this.fraction(b,this.scene.player.x);
    const delta=target-b.keeper;
    b.dir=Math.abs(delta)>.035?Math.sign(delta):(b.keeper>.5?-1:1);
    // Once the toe strikes the floor these endpoints are final. Leave enough
    // room on either side for the Reaper to pass and turn back to the lantern.
    let mark=target+b.dir*.17;
    mark=b.dir<0?Math.min(b.keeper-.20,mark):Math.max(b.keeper+.20,mark);
    b.stop=clamp(mark,.11,.89);
    b.post=b.stop<=.111||b.stop>=.889;
  }

  startMeasure(b,returning=false) {
    b.exchange++;
    if(this.campaign.tripwire){delete b.triedWire;delete b.stake;delete b.taut;}
    if(this.campaign.timeFracture){delete b.triedClock;delete b.lastSlash;delete b.cuts;delete b.required;}
    b.returning=returning; b.from=b.keeper; b.hit=false;
    b.high=((b.court===3)!==this.campaign.hard)!==(b.exchange%2===0);
    const player=this.fraction(b,this.scene.player.x);
    b.rung=false; b.bell=b.keeper>.5?.11:.89;
    b.withdrawFrom=b.keeper;
    b.withdrawTo=player<.5?Math.max(.74,b.keeper):Math.min(.26,b.keeper);
    this.aim(b);
    this.phase(b,'measure');
  }

  // A single bright iron cutting edge crosses the foreground. Its two keyed
  // heights use the same rectangle for paint, anticipation and hit detection.
  blade(b) {
    const arena=b.arena;
    const live=b.phase===(arena?'rush':'bar');
    const t=live?clamp(b.ms/this.duration(b),0,1):0;
    const x=arena?this.world(b,b.keeper)+b.dir*(b.high?145:54):b.anchor+lerp(12,-100,t);
    const floor=this.scene.terrain.anchorAt(x);
    const width=arena?34:28, height=b.high?13:22;
    return {x:x-width/2,y:floor-(b.high?90:height),width,height};
  }

  // A telescoping handle puts the ring in reach from the entry mark even
  // on a wide court. Both the painted dial and the blade use this point.
  ring(b) {
    const arm=clamp(this.bounds(b).span*.5-83,40,172);
    const body=this.world(b,b.keeper),p=this.scene.player;
    const x=body+b.dir*arm;
    const y=this.scene.terrain.anchorAt(x)-(b.high?50:83);
    const gap=(x-p.x)*-b.dir;
    // The handle folds against the shield as the fighters close.
    if (b.phase!=='brace') return {x:p.x-b.dir*Math.max(40,gap),y};
    const box={x:p.x+gap-17,y:y-22,width:34,height:44};
    const aligned=p.grounded&&!p.sliding&&!this.scene.graveRush&&b.facing===-b.dir&&gap>=12;
    return {x,y,box,aligned};
  }

  canBind(b,ring) {
    const s=this.scene;
    if (!ring.aligned||s.player.attackCooldownMs>0) return false;
    // Only offer Cut if the standing blade can reach the ring before launch.
    const left=this.duration(b)-b.ms;
    for (let age=60;age<=210&&age+20<left;age+=15) {
      if (s.motionArt?.standingCutContactAt(age,ring.box)) return true;
    }
    return false;
  }

  bind(b,hits) {
    const s=this.scene,p=s.player,ring=this.ring(b);
    if (!ring.aligned||!hits(ring.box)) return;
    b.grip=this.fraction(b,p.x);
    b.force=0;
    this.phase(b,'bind');
    s.puff(ring.x,ring.y,0xb5fff2,8);
    window.GRIM_ACTION_AUDIO?.play('turn-lock');
  }

  wrestle(b,dt) {
    const s=this.scene,p=s.player,axis=s.ui.arenaDirection*-b.dir;
    if (!p.grounded||p.sliding||b.ms>=this.duration(b)) {
      this.phase(b,'slip');
      sound('plant',b.keeper);
      return;
    }
    if (b.phase==='lever') {
      if (axis<0) {
        b.from=b.keeper;
        b.stop=b.dir<0?.11:.89;
        b.facing=b.dir;
        this.phase(b,'turn');
        window.GRIM_ACTION_AUDIO?.play('turn-fling');
      }
      return;
    }
    // Pushing winds up the shield. Letting go bleeds tension, pulling
    // early unwinds it faster. Store fractions so a rotation keeps the lock.
    b.force=clamp(b.force+dt*(axis>0?1:axis<0?-1.5:-.42)/(b.high?520:390),0,1);
    b.keeper=clamp(b.from-b.dir*.065*b.force,.05,.95);
    p.x=this.world(b,clamp(b.grip-b.dir*.15*b.force,0,1));
    if (b.force===1) {
      this.phase(b,'lever');
      window.GRIM_ACTION_AUDIO?.play('turn-gold');
    }
  }

  damage(b) {
    const s=this.scene,p=s.player;
    if (b.hit||p.invulMs>0||s.graveRush||(b.high&&s.clearingOverhead)) return;
    const hurt=window.GRIM_CORE.collisionBox(p.x,s.feetY,s.lowProfile);
    if (!window.GRIM_CORE.overlaps(hurt,this.blade(b))) return;
    b.hit=true; p.invulMs=window.GRIM_CONFIG.damageInvulnerabilityMs;
    s.takeDamage(1,b.arena?'Gatekeeper shield':'portcullis blade',undefined,b.high);
  }

  step(dt) {
    const b=this.campaign.guardian,s=this.scene,p=s.player;
    if (!b.gatehouse) return super.step(dt);
    if (b.phase==='cleared') return;
    b.ms+=dt;
    if(b.phase==='disarm'||b.phase==='saw')return this.theft.advance(dt);
    if(b.phase==='ghost')return this.ghost.advance(b);
    if(b.phase==='ceiling')return this.ceiling.advance(b,dt);
    if(b.rescue)return this.rescue.advance(b);
    if(b.ladder)return this.ladder.advance(b);
    if(b.pin)return this.pinball.advance(b);
    if(b.duel)return advanceDuel(this,b,dt);
    if(b.keyPairs)return advanceKeys(this,b);
    switch (b.phase) {
      case 'wire': pullWire(this,b); break;
      case 'topple': topple(this,b); break;
      case 'fracture': case 'shatter':
        advanceClock(this,b);
        break;
      case 'arrival':
        if (b.ms>=720) this.phase(b,'approach');
        break;
      case 'approach':
        if (b.court===1 && !b.unlocked && p.x>=b.standX)
          b.lockWaitMs=(b.lockWaitMs??0)+dt;
        if (b.unlocked&&p.x>=b.anchor-115) {
          b.standX=b.anchor+215;
          this.phase(b,'windGate'); sound(b.high?'hoist':'chain');
        }
        break;
      case 'windGate':
        if (b.ms>=this.duration(b)) { this.phase(b,'bar'); sound('swing'); }
        break;
      case 'bar':
        this.damage(b);
        if (s.state==='playing'&&b.ms>=this.duration(b)) this.phase(b,'passing');
        break;
      case 'passing':
        if (b.court===3&&p.x>=b.anchor+36) this.startCourt(b);
        else if (p.x>=b.anchor+177) this.phase(b,'miss');
        break;
      case 'miss':
        if (b.ms>=this.duration(b)) this.startBreach(b);
        break;
      case 'doors':
        if (b.ms>=this.duration(b)) this.startMeasure(b);
        break;
      case 'measure': {
        const t=clamp(b.ms/this.duration(b),0,1);
        b.keeper=lerp(b.withdrawFrom,b.withdrawTo,t*t*(3-2*t));
        b.from=b.keeper;
        this.aim(b);
        if (b.ms>=this.duration(b)) { this.phase(b,'brace'); sound('plant', b.keeper); }
        break;
      }
      case 'brace':
        if (b.ms>=this.duration(b)) { this.phase(b,'rush'); sound('charge', b.keeper); }
        break;
      case 'bind': case 'lever':
        this.wrestle(b,dt);
        break;
      case 'slip':
        if (b.ms>=this.duration(b)) this.startMeasure(b);
        break;
      case 'turn': {
        const t=Math.min(1,b.ms/this.duration(b));
        b.keeper=lerp(b.from,b.stop,t*t);
        if (t===1) {
          b.turned=true;
          p.shieldTurns=(p.shieldTurns||0)+1;
          const x=this.world(b,b.stop);
          window.GRIM_ACTION_AUDIO?.play('turn-impact',2*b.stop-1);
          this.hitKeeper(b,x,s.terrain.anchorAt(x)-74);
        }
        break;
      }
      case 'haul': {
        // The cut chain pulls the shield into the post before the charge can start.
        const t=Math.min(1,b.ms/haulMs);
        b.keeper=lerp(b.from,b.stop,1-(1-t)**2);
        if(t===1){
          b.bellHit=true;
          p.bellHits=(p.bellHits||0)+1;
          const x=this.world(b,b.stop);
          window.GRIM_ACTION_AUDIO?.play('bell-crash');
          this.hitKeeper(b,x,s.terrain.anchorAt(x)-91);
        }
        break;
      }
      case 'rush': {
        const t=Math.min(1,b.ms/this.duration(b));
        b.keeper=lerp(b.from,b.stop,t*t*(3-2*t));
        this.damage(b);
        if (s.state==='playing'&&t===1) {
          sound(b.post?'crash':'plant', b.stop);
          if (this.campaign.hard&&b.court===3&&!b.post&&!b.returning) this.startMeasure(b,true);
          else this.phase(b,'jam');
        }
        break;
      }
      case 'jam':
        if (b.ms>=this.duration(b)) this.startMeasure(b);
        break;
      case 'struck':
        if (b.ms>=this.duration(b)) {
          b.court++;
          if (b.court===2) this.startCourt(b); else this.startBreach(b);
        }
        break;
      case 'fall':
        if (b.ms>=this.duration(b)) this.phase(b,'cleared');
        break;
    }
  }

  target(inFlight) {
    const b=this.campaign.guardian;
    const clock=clockTarget(this,b||this.scene.player.gate,inFlight);
    if(clock)return clock;
    if (!b?.gatehouse) return super.target();
    if (b.phase==='measure'&&!b.returning&&!b.rung) {
      const x=this.world(b,b.bell);
      return {x,y:this.scene.terrain.anchorAt(x)-115,kind:'seal',id:'gate-bell-'+b.court+'-'+b.exchange};
    }
    if ((b.phase!=='approach'&&b.phase!=='arrival')||b.unlocked) return null;
    return {x:b.anchor,y:this.scene.terrain.anchorAt(b.anchor)-108,kind:'seal',id:'gate-lock-'+b.pass};
  }

  strike(aim) {
    const b=this.campaign.guardian;
    if (stopClock(this,b||this.scene.player.gate,aim)) return;
    if (!b?.gatehouse) return super.strike(aim);
    if (!aim||this.target()?.id!==aim.id) return;
    if (b.phase==='measure') {
      b.rung=true; b.withdrawTo=b.keeper; b.withdrawFrom=b.keeper;
      this.aim(b);
      this.scene.puff(aim.x,aim.y,0xffda85,9); sound('lure', b.bell);
      return;
    }
    b.unlocked=true;
    this.scene.puff(aim.x,aim.y,0xb7fff2,12); sound('unlock');
  }

  lantern(b) { return lanternAt(keeperPose(this,b)); }

  cut(hits) {
    const b=this.campaign.guardian,s=this.scene,p=s.player;
    const g=b||p.gate;
    if(g?.ladder||g?.rescue)return;
    if(this.campaign.ironPinball&&g&&(g.pin||this.pinball.cut(g,hits)))return;
    if(this.campaign.bladeTheft&&g&&this.theft.cut(g,hits))return;
    if(this.campaign.ghostStep&&g&&this.ghost.cut(g,hits))return;
    if(this.campaign.ceilingRun&&g&&this.ceiling.cut(g,hits))return;
    if(this.campaign.shadowDuel&&g&&recordCut(this,g,hits))return;
    if(this.campaign.keyShuffle&&g&&cutKey(this,g,hits))return;
    if(this.campaign.timeFracture&&g){
      if(g.phase==='fracture')return markCut(this,g,hits);
      if(g.phase==='shatter'||g.triedClock&&g.lastSlash===s.swingSequence)return;
    }
    if(this.campaign.shieldTurn&&b?.gatehouse&&b.phase==='brace'&&!b.rung){
      if(plantWire(this,b,hits))return;
      return this.bind(b,hits);
    }
    if(this.campaign.bellDrop&&(!b||b.phase==='brace'))return cutLink(this,b||p.gate,hits);
    if (!b?.gatehouse) return super.cut(hits);
    const passing=b.court===1&&b.phase==='passing'&&p.x>b.anchor+7;
    if (!passing&&b.phase!=='jam') return;
    if (b.arena&&(p.x-this.world(b,b.keeper))*-b.dir<9) return;
    const lantern=this.lantern(b);
    const x=b.arena&&b.facing<0?2*p.x-lantern.x:lantern.x;
    const glass={x:x-13,y:lantern.y-15,width:26,height:30};
    const key={x:x-8,y:lantern.y+11,width:16,height:26};
    if (!hits(glass)&&!hits(key)) return;
    this.hitKeeper(b,lantern.x,lantern.y);
  }

  hitKeeper(b,x,y) {
    b.hp--;
    this.phase(b,b.hp?'struck':'fall');
    this.scene.puff(x,y,0xb9ffe6,18);
    sound(b.hp?'shatter':'release');
  }

  render() {
    const b=this.campaign.guardian;
    if (!this.campaign.active||!b?.gatehouse) { this.art.hide(); super.render(); }
    else { super.hide(); this.art.draw(this,b); }
    if(this.campaign.active&&this.campaign.soulRescue)this.rescue.draw(b||this.scene.player?.gate);
    else this.rescue.hide();
    if(this.campaign.active&&this.campaign.boltLadder)this.ladder.draw(b||this.scene.player?.gate);
    else this.ladder.hide();
    if(this.campaign.active&&this.campaign.ironPinball)this.pinball.draw(b||this.scene.player?.gate);
    else this.pinball.hide();
    if(this.campaign.active&&this.campaign.bladeTheft)this.theft.draw();
    else this.theft.hide();
  }
  hide() { super.hide(); this.art.hide(); this.theft.hide(); this.pinball.hide(); this.ladder.hide(); this.rescue.hide(); }
}
