import {sweepSpan, sweepStep, finishSweep} from './prism-sweep.js?v=f95bacd77646';
import {serve, incomingMs, flightMs, rallyCue, bat, resolveRally} from './prism-rally.js?v=0faf9ea312d3';
import {latch, sever, reelMs} from './soul-hook.js?v=dfb8c9a20a1f';
import {reflect, clearGlass, linkBlades, convergeMs} from './glass-twin.js?v=96a1b849ae0e';
import {PrismSentinel as GalleryPrism} from './prism-sentinel.js?v=fca5a9e80ad7';
import {PrismArt, beamLane, mirrorRig, mirrorLiftFraction, looseHeart, wickReady} from './prism-duel-art.js?v=8b821fb4e34e';
import {catchLight,wickDamage} from './light-thief.js?v=91ae74839c9e';

const sound = name => window.GRIM_ACTION_AUDIO?.play('guardian-prism-' + name);

// The chapter's small lanterns and attempts saved inside the old boss continue
// using the original controller. New fights store their optical state with the
// normal Campaign and Rewind snapshots, including a bolt already in flight.
export class PrismSentinel extends GalleryPrism {
  constructor(campaign) {
    super(campaign);
    this.art = new PrismArt(this.scene);
  }

  prepare() { this.art.prepare(); }

  enter() {
    super.enter();
    const b = this.campaign.guardian;
    const hp = this.campaign.hard ? 6 : 5;
    Object.assign(b, {mirrorDuel:1, hp, maxHp:hp, scrollRate:.43,
      twin:false, inverted:false, hit:false, descended:false});
    this.prepare();
    sound('arrive');
  }

  duration(b) {
    const hard = this.campaign.hard;
    switch (b.phase) {
      case 'arrival': return 1150;
      case 'align':
        if (!b.cycle && !b.twin) return 1550;
        return b.twin ? (hard ? 1110 : 1280) : (hard ? 1260 : 1390);
      case 'sweep': return sweepSpan(this.campaign)*b.sweepCount;
      case 'reel': return reelMs;
      case 'pulse': return 155;
      case 'facet': return b.twin ? (hard ? 1100 : 1370) : (hard ? 1170 : 1450);
      case 'converge': return convergeMs;
      case 'turn': return 360;
      case 'return': return b.twin ? 590 : 460;
      case 'expose': return hard ? 1580 : 1850;
      case 'recover': return b.descended ? 520 : 350;
      case 'rally': return incomingMs(b);
      case 'smash': return flightMs;
      case 'struck': return 560;
      case 'fall': return 1260;
      default: return 1;
    }
  }

  align(b,twin) {
    const hard = this.campaign.hard;
    const order = hard && b.hp <= 3 ? [true,false,false,true] : [false,true];
    const firstHigh = order[b.cycle % order.length];
    if(!twin){delete b.rallyImpact;delete b.hookSpent;delete b.hookBreak;delete b.stolenLight;clearGlass(b);}
    b.twin = twin;
    b.high = twin && !(hard && b.cycle % 3 === 1) ? !firstHigh : firstHigh;
    b.inverted = hard && (b.cycle + Number(twin)) % 2 === 1;
    b.hit = false;
    b.descended = false;
    b.phase = 'align';
    sound(b.high ? 'lift' : 'lower');
  }

  transition(b) {
    switch (b.phase) {
      case 'arrival': this.align(b,false); break;
      case 'sweep':
        if(finishSweep(b)){b.phase='struck';break;}
        // A missed sweep and an escaped hook both restore the original ray.
      case 'reel':
        b.phase='align';b.ms=this.duration(b)-900;
        sound(b.high?'lift':'lower');
        break;
      case 'align':
        b.phase = 'pulse';
        if(this.campaign.routeVersion===7&&catchLight(this.scene,b,beamLane(this.scene,b.high).y))b.hit=true;
        else sound('beam');
        if(this.campaign.glassTwin)reflect(this.scene,b,!b.hit);
        break;
      case 'pulse':
        b.phase = 'facet';
        delete b.chainStart;
        if(b.glassCount)b.glassStart=this.scene.swingSequence;
        if(b.stolenLight)this.releaseReturn(b);
        else sound('chime');
        break;
      case 'facet':
        if (b.twin) { delete b.stolenLight; b.phase = 'recover'; }
        else this.align(b,true);
        break;
      case 'converge': {
        const s=this.scene,p=s.player,at=mirrorRig(this,b).shell,n=Math.min(b.hp,b.glassCount);
        b.hp-=n;p.glassDamage=(p.glassDamage||0)+n;
        s.puff(at.x,at.y,0x97fff3,16);
        s.trailCounter('glass-split','Glass Twin · −'+n+' HP');
        b.phase=b.hp?'expose':'fall';b.descended=true;
        sound(b.hp?'release':'break');
        break;
      }
      case 'turn': b.phase = 'return'; sound('bank'); break;
      case 'return': {
        // The caught beam hits only after the bolt turns the mirror and the
        // returning ray reaches the shell. A charged wick has one hit left.
        if(b.stolenLight){
          const s=this.scene,p=s.player,damage=Math.min(b.hp,b.stolenLight);
          const at=mirrorRig(this,b).shell;
          b.hp-=damage;
          p.lightDamage=(p.lightDamage||0)+damage;
          s.puff(at.x,at.y,0xffc978,16);
          s.trailCounter('light-break','Sentinel · −'+damage+' HP');
          if(!b.hp){b.phase='fall';sound('break');break;}
        }
        b.phase = 'expose'; b.descended = true; sound('release'); break;
      }
      case 'expose': b.phase = 'recover'; break;
      case 'rally':
      case 'smash':
        resolveRally(this.scene,b,mirrorRig(this,b).shell);
        break;
      case 'struck':
        if(b.serveShard){
          delete b.serveShard;
          serve(this.scene,b,false);
          break;
        }
        // Other hits end the cycle immediately after recoil.
      case 'recover': b.cycle++; this.align(b,false); break;
      case 'fall': b.phase = 'cleared'; break;
    }
  }

  contact(b) {
    const s = this.scene, p = s.player;
    if(s.graveRush)clearGlass(b);
    if (b.hit || (b.high && s.clearingOverhead)) return;
    const box = window.GRIM_CORE.collisionBox(p.x,s.feetY,s.lowProfile);
    const lane = beamLane(s,b.high);
    if (box.y >= lane.y + lane.half || box.y + box.height <= lane.y - lane.half) return;
    b.hit = true;
    clearGlass(b);
    if (p.invulMs > 0 || s.graveRush) return;
    p.invulMs = window.GRIM_CONFIG.damageInvulnerabilityMs;
    s.takeDamage(1,b.twin ? 'split prism beam' : 'prism beam',undefined,b.high);
  }

  step(dt) {
    const b = this.campaign.guardian;
    if (!b.mirrorDuel) return super.step(dt);
    // Distance on the rail owns the phase until the runner touches down.
    if(b.phase==='rail')return;
    if(b.phase==='reaction')return this.reaction.step(dt);
    this.reaction.fade(dt);
    if(b.phase==='glassfall')return this.fall.step(dt);
    if(b.phase==='relay')return this.relay.step(dt);
    if(b.phase==='flight')return this.flight.step(dt);
    if(b.phase==='snare')return this.star.step(dt);
    if(b.phase==='guard')return this.guard.step(dt);
    if(b.phase==='fork')return this.fork.step(dt);
    while (dt > 0 && b.phase !== 'cleared') {
      const span = this.duration(b), step = Math.min(dt,span-b.ms);
      if(b.phase==='sweep'){
        sweepStep(this,mirrorRig(this,b).shell,b.ms,step);
        if(b.phase==='fall'){finishSweep(b);dt-=step;continue;}
      }
      if(b.phase==='rally'&&!b.lob){
        const bounce=span*.42;
        if(b.ms<bounce&&b.ms+step>=bounce)window.GRIM_ACTION_AUDIO?.play('rally-bounce');
      }
      // A swing already under way as the link comes into reach must leave
      // the original Cut → Shoot reflection available, even at low frame rates.
      if(this.campaign.glassfall&&b.phase==='facet'&&b.glassCount&&
          b.chainStart==null&&b.ms+step>=span*mirrorLiftFraction)
        b.chainStart=this.scene.swingSequence;
      b.ms += step;
      dt -= step;
      if (b.phase === 'pulse') {
        this.contact(b);
        if (this.scene.state !== 'playing') return;
      }
      if (b.ms < span) return;
      b.ms = 0;
      this.transition(b);
    }
  }

  target(locked) {
    const b = this.campaign.guardian;
    if (!b?.mirrorDuel) return super.target(locked);
    const id=this.star.target(locked);
    if(id)return {...mirrorRig(this,b).shell,id};
    if (b.phase !== 'facet') return null;
    return {...mirrorRig(this,b).mirror, id:'prism-mirror-'+b.cycle+'-'+Number(b.twin)};
  }

  strike(aim) {
    const b = this.campaign.guardian;
    if (!b?.mirrorDuel) return super.strike(aim);
    if(this.star.catchBolt(aim)||latch(this,aim))return;
    if (!aim || aim.id !== this.target()?.id) return;
    this.reaction.arm();
    clearGlass(b);
    b.turnHeight = this.scene.terrain.anchorAt(this.scene.player.x)-aim.y;
    b.phase = 'turn';
    b.ms = 0;
    this.scene.puff(aim.x,aim.y,0x97fff1,9);
    sound('turn');
  }

  rallyCue() { return rallyCue(this.scene,this.campaign.guardian); }

  cut(hits) {
    const b = this.campaign.guardian;
    if (!b?.mirrorDuel) return super.cut(hits);
    if(b.phase==='rally')return bat(this.scene,b,mirrorRig(this,b).shell,hits);
    if(b.phase==='reel')return sever(this,hits);
    if(b.phase==='facet'&&this.fall.catch(hits))return;
    if(b.phase==='facet'&&linkBlades(this.scene,b,hits)){
      b.phase='converge';b.ms=0;return;
    }
    if (!wickReady(b)) return;
    const h = looseHeart(this,b);
    if (!hits({x:h.x-h.rx,y:h.y-h.ry,width:h.rx*2,height:h.ry*2})) return;
    this.scene.puff(h.x,h.y,0xffc978,b.twin ? 20 : 13);
    b.hp = Math.max(0,b.hp-wickDamage(b));
    // Only the plain mirror path earns a rally. A captured beam, twin
    // strike or hooked wick already has its own payoff.
    if(this.campaign.prismRally&&b.hp&&!b.hit&&!b.stolenLight&&!b.glassCount&&!this.scene.graveRush)
      b.serveShard=true;
    b.phase = b.hp ? 'struck' : 'fall';
    b.ms = 0;
    sound(b.hp ? 'crack' : 'break');
  }

  render() {
    const b = this.campaign.guardian;
    if (!this.campaign.active || !b?.mirrorDuel) {
      this.art.hide();
      return super.render();
    }
    super.hide();
    this.art.draw(this,b);
  }

  hide() { super.hide(); this.art.hide(); }
}
