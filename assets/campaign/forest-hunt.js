import {stealHeart,moveHeart,stepHeart} from './heart-run.js?v=88bc2776d3bc';
import {lockAntlers,lockDuration,placeLock,stepLock} from './antler-lock.js?v=d0e8afbbd0c6';
import {tendBloom,catchThorn,strikeRoot,strikeMs} from './bloom-trap.js?v=b14de983237e';
import {passingThorn,stepCut} from './time-step.js?v=194e14488b0b';
import {stride,ram,planted} from './burr-ram.js?v=ce0fabaab78f';
import {shed,stepBark} from './barkfall.js?v=5d5f178b5adb';
import {stepPendulum} from './thorn-pendulum.js?v=915bff2c0848';
import {liftVine,pullVine,stepSlam} from './snare-slam.js?v=92254ac18e11';
import {stringBow,drawString,fireBow,spring,stepBow} from './briar-bow.js?v=03e66ced5bb7';
import {recoil,rootBox} from './root-rush.js?v=b08f04284e29';
import {airborne, galeBox} from './gale.js?v=d584f2851629';
import {ForestGuardian as EarlierGuardian} from './guardian.js?v=869251ac87d7';
import {GroveArt, crossing, hartPose, chargeBurr, rollingBurr, vineU} from './forest-hunt-art.js?v=559d97137d22';

import {ThornTrail, earnFocus} from './thorn-trail.js?v=cd8b7208b51e';
const chaseDuration = .115;
const pulseDelay = 500, pulseWindow = 400;
const crossWindow = 700;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sound = (cue, u = .5) => window.GRIM_ACTION_AUDIO?.play('guardian-hart-' + cue, 2*u - 1);

// Coordinates on the two gateposts and the hart's path are fractions of the
// clearing. One scalar snapshot contains a cut vine, a moving burr and a catch.
export class ForestGuardian extends EarlierGuardian {
  constructor(campaign) {
    super(campaign);
    this.grove = new GroveArt(this.scene);
    this.trail = new ThornTrail(this.scene);
  }

  prepare() { this.grove.prepare(); }

  enter() {
    super.enter();
    const old = this.campaign.guardian;
    if (!old?.overhaul) { // The original 900 m route uses its original clearing.
      if (old) window.GRIM_ACTION_AUDIO?.play('guardian-phase');
      return;
    }
    const maxHp = this.campaign.hard ? 9 : 7;
    this.campaign.guardian = {
      overhaul:2, arena:true, standX:old.standX, facing:1, musicStart:old.musicStart,
      phase:'arrival', ms:0, hp:maxHp, maxHp, pass:0, dir:-1, anchor:1, caught:false,
      armed:-1, spent:-1, second:false, returning:false, hit:false,
      lastSwing:-1, cuts:0, flash:0,
      ...(this.campaign.barkfall?{bark:[],barkMs:0}:{})
    };
    this.prepare();
    if(this.campaign.routeVersion===4)this.scene.ui.runNotice('pickup-notice','');
    sound('arrive', 1);
  }

  // Put the first vine within reach on arrival. Keep the full travel lane,
  // but stage the animal between the two landscape touch-control columns.
  bounds(b, width = this.scene.width) {
    if (b.overhaul !== 2) return super.bounds(b, width);
    const start = b.standX - Math.min(220, width * .24);
    return {left:start+24, right:start+width-24};
  }

  cameraX(b = this.campaign.guardian, width = this.scene.width) {
    if (b.overhaul !== 2) return super.cameraX(b, width);
    const end = this.bounds(b,width).left-24;
    if (b.phase !== 'arrival') return end;
    const t = clamp(b.ms/520,0,1);
    const start = b.standX-width*window.GRIM_CONFIG.reaperXRatio;
    return start + (end-start)*t*t*(3-2*t);
  }

  span(width = this.scene.width) {
    return Math.min(640, width * (width < 500 || width >= 960 ? .52 : .445));
  }

  world(b, u) {
    const {left, right} = this.bounds(b);
    return (left + right) / 2 + (u - .5) * this.span();
  }

  resizeArena(b, p, previousWidth, width) {
    if (b?.overhaul !== 2) return super.resizeArena(b, p, previousWidth, width);
    if(b.phase==='lock')return placeLock(this,b,p);
    if (previousWidth === width) return;
    const before = this.bounds(b, previousWidth), after = this.bounds(b, width);
    if(b.phase==='bound' && this.campaign.routeVersion===4){
      b.ms*=this.chargeDuration(width)/this.chargeDuration(previousWidth);
    }
    if(b.phase==='burr'&&this.campaign.gale)
      b.ms*=this.burrDuration(width)/this.burrDuration(previousWidth);
    if(b.phase==='timeStep'){
      const old=(before.left+before.right)/2+(b.anchor-.5)*this.span(previousWidth);
      p.x=clamp(this.world(b,b.anchor)+(p.x-old),after.left,after.right);
      return;
    }
    if(b.phase==='lure'||b.lureAt!=null){
      // Keep the landing mark and the player's clearance together on rotation.
      const old=(before.left+before.right)/2+(b.anchor-.5)*this.span(previousWidth);
      const mark=after.left+(old-before.left)*(after.right-after.left)/(before.right-before.left);
      b.anchor=.5+(mark-(after.left+after.right)/2)/this.span(width);
      if(b.crossTravel!=null)this.placeCrosscut(b,p);
      else p.x=clamp(mark+(p.x-old),after.left,after.right);
      return;
    }
    if(b.crossTravel!=null){
      this.placeCrosscut(b,p);
      return;
    }
    const center = (before.left + before.right) / 2;
    // Preserve the player's relation to the animal and both gates mid-leap.
    const u = (p.x - center) / this.span(previousWidth);
    p.x = clamp((after.left + after.right) / 2 + u * this.span(width), after.left, after.right);
  }

  moveSpeed() { return clamp(this.scene.width * .72, 265, 550); }

  move(dt) {
    const b = this.campaign.guardian;
    if (b.overhaul !== 2) return super.move(dt);
    if (b.phase === 'fall' || b.phase === 'cleared' || b.phase === 'lock') return;
    if(b.phase==='heartRun')return moveHeart(this,b,dt);
    const s = this.scene, p = s.player, direction = s.ui.arenaDirection;
    if (b.ramPlant&&planted(this,b))return;
    if (b.runUp&&direction!==-b.dir)delete b.runUp;
    if (b.bow?.shot!=null && spring(this,b)) return;
    if (b.crossTravel!=null && this.skid(b,dt,direction)) return;
    if (b.brake && this.plant(b,direction)) return;
    if(b.planted){
      // Keep a held approach out of the charge lane through follow-through.
      // A change of direction or stance always takes priority.
      if(direction===b.planted&&p.attackMs>45&&p.grounded&&!p.holdSlide&&!s.lowProfile)return;
      delete b.planted;
    }
    if (this.chasing(b)) {
      // The feet and the swing run on player time, even during Death's Delay.
      // Hold the approach through blade contact, then immediately yield the stick.
      const t = clamp((s.elapsed-b.chaseAt)/chaseDuration,0,1);
      const start = this.world(b,b.chaseFrom);
      const {left,right} = this.bounds(b);
      const end = this.world(b,b.anchor)+b.dir*(31*this.scale()-78);
      b.facing = b.dir;
      p.x = clamp(start+(end-start)*t*t*(3-2*t),left,right);
      return;
    }
    if(this.campaign.brakeCut){
      // Remember an approach across a thumb lift and the moving heart's
      // last few frames. A deliberate reversal or dodge cancels it.
      const a=b.runIn;
      if(a&&(direction===-a.dir||s.elapsed-a.at>.18||!p.grounded||s.lowProfile||p.holdSlide))
        delete b.runIn;
      if(direction&&!p.attackCooldownMs&&(b.phase==='wind'||b.phase==='open')){
        const aim=this.brakeTarget(b);
        if(aim)b.runIn={dir:direction,slot:aim.slot??null,at:s.elapsed};
      }
    }
    if (direction) {
      const {left, right} = this.bounds(b);
      b.facing = direction;
      const before=p.x;
      // At 30 Hz the centers can cross during the contact frame.
      // Check the approach before either actor moves, the hit afterwards.
      const facingCharge=this.campaign.burrRam&&p.guardShell&&this.chargeTarget(b);
      p.x = clamp(p.x + direction * this.moveSpeed() * dt, left, right);
      if(facingCharge||b.runUp)stride(this,b,facingCharge?p.x-before:0);
      if(b.bow)drawString(this,b,p.x-before);
      if(b.crossDir===direction && b.phase==='open' && this.pulse(b)!=null){
        const line=this.crossLine(b);
        if((before-line)*direction<=0 && (p.x-line)*direction>=0){
          // Running or jumping past the wound spends the crossing, never the pulse.
          if(p.grounded && p.sliding && !s.graveRush && b.lastSwing===s.swingSequence){
            b.crossTravel=0;
            window.GRIM_ACTION_AUDIO?.play('cross-skid');
          }else delete b.crossDir;
        }
      }
    } else if (b.bow?.ready && p.attackMs<=0) {
      b.facing=-b.dir;
    } else if (p.attackMs <= 0 && !s.motionArt?.rising?.upright()) {
      const incoming=this.campaign.reapingWave&&p.sliding&&this.trail.wave.incoming(this,b);
      const aim = incoming || (b.phase==='snag'&&b.rooted&&!b.followed&&this.rootSeed(b)) ||
        this.windSeed(b) || this.rootTarget(b) || this.chargeTarget(b) || this.target();
      if (aim && Math.abs(aim.x - p.x) > 4) b.facing = Math.sign(aim.x - p.x);
    }
  }

  liftVine(b) { liftVine(this,b); }
  pullVine(b) { pullVine(this,b); }

  chargeDuration(width) {
    const hard=this.campaign.hard,base=hard?900:1120;
    return this.campaign.routeVersion===4 ? Math.max(base,this.span(width)/(hard ? .395 : .34)) : base;
  }

  burrDuration(width=this.scene.width){
    const base=this.campaign.hard?1090:1340;
    // At cover width a fixed-duration roll could spend nearly the whole
    // jump under the player. Keep time to react and still clear both edges.
    return this.campaign.gale?Math.min(base,((width+this.span(width))/2-46)/.24):base;
  }

  duration(b) {
    const hard = this.campaign.hard;
    switch (b.phase) {
      case 'arrival': return 1450;
      case 'lock': return lockDuration(this);
      case 'hoof': return b.second ? 760 : hard ? 870 : 1080;
      case 'return': return 510;
      case 'timeStep': return 920;
      case 'bloom': return 840;
      case 'reap': return 1500;
      case 'burr': return this.burrDuration();
      case 'wind': return b.pass === 0 ? 2180 : b.returning ? 1060 : hard ? 1160 : 1480;
      case 'bound': return this.chargeDuration();
      case 'lure': return hard ? 880 : 1100;
      case 'snag': return b.rooted?(b.followed?b.finishAt:1050):480;
      case 'land': return 380;
      case 'open':
        if (!b.caught) return hard ? 1090 : 1450;
        // Even a last-instant first hit leaves the full beat and time for
        // the blade to arrive, including a slide on the last pulse frame.
        return Math.max(hard ? 1980 : 2380, (b.pulseAt ?? 0)+pulseDelay+pulseWindow+350,
          (b.crossUntil??0)+350);
      case 'rise': return 760;
      case 'fall': return 1100-(b.finishingHoldMs||0);
      default: return 1;
    }
  }

  startBound(b) {
    delete b.bow;
    delete b.burrU;delete b.seedU;delete b.runUp;
    delete b.slipped;delete b.chaseSwing;delete b.chaseFrom;delete b.chaseAt;
    delete b.chaseDamage;delete b.chaseHitAt;
    b.phase = 'bound'; b.hit = false;
    sound('leap', b.anchor);
  }

  transition(b) {
    switch (b.phase) {
      case 'arrival': b.phase = 'wind'; sound('call', b.anchor); break;
      case 'hoof': b.phase = 'burr'; b.hit = false; sound('burr', b.anchor); break;
      case 'bloom':
        delete b.bloomU;
        b.phase='wind';sound('call',b.anchor);break;
      case 'reap':
        delete this.scene.player.reap;
        b.phase='wind';sound('call',b.anchor);break;
      case 'return': {
        const s=this.scene,p=s.player,pt=this.heart(b);
        b.hp--;b.flash=190;
        p.returnsHit=(p.returnsHit||0)+1;
        this.trail.observe('Thorn returned','Guardian');
        s.puff(pt.x,pt.y,0x73ffe4,15);
        sound(b.hp?'split':'release',b.anchor);
        if(!b.hp){b.phase='fall';break;}
        b.phase='wind';sound('call',b.anchor);
        break;
      }
      case 'timeStep': {
        const struck=b.step.damage;
        delete b.step;
        // A clean counter interrupts the Hard follow-up. A miss still
        // has to face the second thorn, just like an ordinary dodge.
        if(struck){b.phase='wind';sound('call',b.anchor);break;}
      }
      // fall through
      case 'burr':
        delete b.loft;
        if (this.campaign.hard && b.hp <= b.maxHp / 2 && !b.second) {
          b.second = true; b.phase = 'hoof'; sound('paw', b.anchor);
        } else { b.phase = 'wind'; sound('call', b.anchor); }
        break;
      case 'lure': this.trail.moths.landLure(this,b); break;
      case 'wind': this.startBound(b); break;
      case 'bound':
        delete b.runUp;
        b.anchor = b.dir > 0 ? 1 : 0;
        b.phase = 'land'; sound('hoof', b.anchor); break;
      case 'snag':
        delete b.ramFrom;delete b.ramPoint;delete b.ramDamage;delete b.ramPlant;
        delete b.looseEnd;
        if(b.rooted&&!b.followed)b.caught=false;
        delete b.rooted;delete b.followed;delete b.rootFacing;delete b.finishAt;
        // fall through
      case 'land': b.phase = 'open'; b.cuts = 0; sound('open', b.anchor); break;
      case 'open':
        this.clearCrosscut(b);delete b.crossUntil;
        delete b.pulseAt; delete b.breakSwing;
        b.phase = 'rise'; break;
      case 'rise': {
        delete b.lureAt;delete b.lureDamage;
        delete b.pendulum;
        delete b.slamHit;delete b.slamHp;
        delete b.breakAt; delete b.breakDamage;delete b.crossHit;delete b.crossDamage;
        const again = !b.caught && !b.returning && b.hp <= b.maxHp / 2;
        b.dir *= -1; b.anchor = b.dir > 0 ? 0 : 1;
        b.returning = again; b.second = false; b.caught = false; b.countered = false;
        if (!again) { b.spent = b.armed; b.armed = -1; b.pass++; }
        b.phase = again ? 'wind' : 'hoof';
        sound(again ? 'call' : 'paw', b.anchor); break;
      }
      case 'fall': b.phase = 'cleared'; break;
    }
    b.ms = 0;
    if(b.chaseQueued){
      delete b.chaseQueued;
      if(this.chaseReady(b))this.scene.attack();
    }
    if(b.phase==='wind'&&b.bowPending){
      delete b.bowPending;
      stringBow(this,b);
    }
  }

  // The painted antlers reach a gate before the torso passes its post.
  catchU(b, slot) { return vineU(slot) - b.dir * Math.min(.13, 36 * this.scale() / this.span()); }

  scale() {
    const s = this.scene;
    return clamp((s.width > s.height ? s.height * .48 : s.width * .55) / 226, .62, 1.16);
  }

  vineReady(b, slot) {
    if (b.armed >= 0 || slot === b.spent) return false;
    if (b.phase === 'wind' || b.phase === 'hoof' || b.phase === 'burr') return true;
    return b.phase === 'bound' && (this.catchU(b, slot) - hartPose(this, b).u) * b.dir > 0;
  }

  vinePoint(b, slot) {
    const x = this.world(b, vineU(slot));
    return {x, y:this.scene.terrain.anchorAt(x) - 62};
  }

  heart(b) {
    const pose = hartPose(this, b);
    // As the pinned neck lifts, the painted heart moves from the center of
    // the chest to its leading edge. Register the target to that atlas pose.
    let offset = 31;
    if (b.phase === 'open' && b.caught) {
      const t = clamp(b.ms / (this.duration(b) * .15), 0, 1);
      offset = -3 + 34 * Math.round(t*t*(3-2*t)*5)/5;
    }
    // The stag is still standing when the Reaper steps through the roll.
    const height=b.phase==='timeStep'?91:51;
    return {x:pose.x + b.dir * offset * pose.scale, y:pose.y - height * pose.scale * pose.stretch};
  }

  // A slide earns pursuit only at the same circle/hood overlap that would
  // have wounded a standing runner. Standing safely off the path earns nothing.
  touches(burr, low) {
    const p=this.scene.player, box=window.GRIM_CORE.collisionBox(p.x,p.y,low);
    const dx=burr.x-clamp(burr.x,box.x,box.x+box.width);
    const dy=burr.y-clamp(burr.y,box.y,box.y+box.height);
    return dx*dx+dy*dy < burr.radius*burr.radius;
  }

  contact(b, burr, overhead, from) {
    const s = this.scene, p = s.player;
    if (b.hit || p.invulMs > 0 || s.graveRush || (overhead && s.clearingOverhead)) return;
    if (overhead && this.campaign.chaseCut && b.armed<0 && p.grounded &&
        p.sliding && !b.slipped && this.touches(burr,false)) b.slipped=true;
    if (!this.touches(burr,s.lowProfile)) return;
    delete b.slipped;
    if(overhead&&b.runUp&&ram(this,b,burr,from))return;
    b.hit = true; p.invulMs = window.GRIM_CONFIG.damageInvulnerabilityMs;
    s.takeDamage(1, overhead ? 'guardian charge' : 'guardian thorn burr');
  }

  // Resolve the entire tick, including traps, delayed echoes and blade hits,
  // before recording the lost health in the same Rewind frame.
  barkfall(b,dt) {
    stepBark(b,dt);
    if(b.bark.length<b.maxHp-b.hp)shed(this,b,hartPose(this,b));
  }

  step(dt) {
    const b = this.campaign.guardian;
    if (b.overhaul !== 2) return super.step(dt);
    if (b.phase === 'cleared') return;
    const s = this.scene;
    b.flash = Math.max(0, b.flash - dt);
    const previousMs=b.ms;
    b.ms += dt;
    if(b.phase==='lock')return stepLock(this,b,previousMs);
    if(b.bow){
      stepBow(this,b);
      if(b.phase==='fall'&&b.ms===0)return;
    }
    if(b.liftAt!=null&&stepSlam(this,b))return;
    if(this.campaign.thornPendulum&&b.countered&&b.phase==='open'){
      stepPendulum(this,b,previousMs);
      if(b.phase==='fall')return;
    }
    if(b.echoMs>0)this.trail.moths.stepEcho(this,b,dt);
    if(b.phase==='heartRun')return stepHeart(this,b,dt);
    if(b.carry)delete b.carry; // A moth finished the stag before the first post.
    if(b.phase==='open' && b.pulseAt!=null && b.crossTravel==null && b.crossUntil==null &&
       previousMs < b.pulseAt+pulseDelay && b.ms >= b.pulseAt+pulseDelay)
      window.GRIM_ACTION_AUDIO?.play('heart-pulse');
    if(b.phase==='reap'){
      this.trail.wave.step(this,b);
      if(b.phase==='fall')return;
    }
    if(this.campaign.bloomTrap){
      tendBloom(this,b,dt);
      if(b.phase==='burr'&&catchThorn(this,b,rollingBurr(this,b)))return;
      if(b.phase==='bloom'&&previousMs<strikeMs&&b.ms>=strikeMs){
        strikeRoot(this,b);
        if(b.phase==='fall')return;
      }
    }
    if(this.campaign.gale&&(b.phase==='hoof'||b.phase==='burr'))this.trackJump(b);
    if(b.phase==='timeStep'){
      const q=passingThorn(this,b);
      if(q)this.contact(b,q,false);
    }
    if (b.phase === 'burr') this.contact(b, rollingBurr(this, b), false);
    if (b.phase === 'bound') {
      const pose = hartPose(this, b);
      if (b.armed >= 0 && (pose.u - this.catchU(b, b.armed)) * b.dir >= 0) {
        b.anchor = this.catchU(b, b.armed); b.caught = true;
        b.hp = Math.max(1, b.hp - 1); b.phase = 'snag'; b.ms = 0;
        const knot = this.vinePoint(b, b.armed);
        s.puff(knot.x, knot.y - 28, 0xffcd75, 15); sound('catch', b.anchor);
        return;
      }
      this.contact(b, chargeBurr(this, pose), true, pose.u);
    }
    if (s.state === 'playing' && b.ms >= this.duration(b)) this.transition(b);
  }

  rollingThorn(b){
    return rollingBurr(this,b.phase==='hoof'?{...b,phase:'burr',ms:0}:b);
  }

  // A jump in the path of a rolling thorn pulls a seed up from it.
  // Measure against the actual crossing, including a point-blank takeoff
  // during the hoof tell. A jump behind an already-passed thorn earns nothing.
  trackJump(b){
    const s=this.scene,p=s.player;
    if(!airborne(s)||b.phase==='burr'&&b.hit){delete b.loft;return;}
    if(b.loft)return;
    const wind=b.phase==='hoof'?this.duration(b)-b.ms:0;
    const active={...b,phase:'burr',ms:b.phase==='hoof'?0:b.ms};
    const q=rollingBurr(this,active);
    const ahead=rollingBurr(this,{...active,ms:active.ms+Math.max(0,390-wind)});
    const gap=(p.x-q.x)*b.dir;
    if(wind>390||gap< -q.radius-18||(p.x-ahead.x)*b.dir>q.radius+21)return;
    b.loft=true;
    window.GRIM_ACTION_AUDIO?.play('gale-lift');
  }

  windSeed(b){
    if(!b.loft||!airborne(this.scene)||b.phase==='burr'&&b.hit)return;
    const p=this.scene.player,{left,right}=this.bounds(b);
    // Keep the seed inside the arena, including jumps beside either edge.
    const dir=(b.dir===1?p.x-left:right-p.x)<68?b.dir:-b.dir;
    const dist=Math.min(94,dir===1?right-p.x:p.x-left);
    const x=p.x+dir*dist;
    return {x,y:this.scene.terrain.anchorAt(p.x)-175,dir};
  }

  canReturn(b){
    const p=this.scene.player;
    return b.loft&&p.attackCooldownMs<=0&&p.jumpAgeMs>=115&&p.jumpAgeMs<=385&&
      (b.phase==='hoof'||this.duration(b)-b.ms>=185);
  }

  sendBack(b,q){
    const s=this.scene;
    const burr=rollingBurr(this,{...b,phase:'burr',ms:b.phase==='hoof'?0:b.ms});
    // Store normalized positions so a pause, Rewind or turn of the phone
    // cannot move the origin or award the hit a second time.
    b.seedU=(q.x-this.world(b,0))/this.span();
    b.burrU=(burr.x-this.world(b,0))/this.span();
    b.phase='return';b.ms=0;b.lastSwing=s.swingSequence;
    delete b.loft;
    s.puff(q.x,q.y,0x73ffe4,10);
    if(s.campaign.manualFocus)this.trail.bank();
    window.GRIM_ACTION_AUDIO?.play('gale-send');
  }

  arm(b, slot) {
    b.armed = slot;
    const knot = this.vinePoint(b, slot);
    this.scene.puff(knot.x, knot.y, 0xf7c585, 8); sound('twang', vineU(slot));
  }

  chaseWindow(b) {
    // Accept a slightly early tap while the stag is coming down. Even at
    // minimum world speed the heart will open before the blade gets there.
    if(b.phase==='land' && this.duration(b)-b.ms<=this.trail.worldMs(90))return 1;
    return b.phase==='open' ? Math.max(0,1-b.ms/520) : 0;
  }

  chaseReady(b) {
    const s=this.scene,p=s.player;
    if(!this.campaign.chaseCut||!b.slipped||b.hit||b.caught||b.armed>=0||
       !p.grounded||p.attackCooldownMs>0||s.graveRush)return false;
    return this.chaseWindow(b)>0;
  }

  beginChase(b) {
    if(!this.chaseReady(b))return;
    const s=this.scene,p=s.player;
    delete b.slipped;
    b.chaseSwing=s.swingSequence;
    b.chaseAt=s.elapsed;
    b.chaseFrom=(p.x-this.world(b,0))/this.span();
    b.facing=b.dir;
    p.sliding=false;p.slideRiseMs=0;
    window.GRIM_ACTION_AUDIO?.play('chase-step');
  }

  chasing(b) {
    const s=this.scene,p=s.player;
    return this.campaign.chaseCut&&b.chaseSwing!=null&&b.chaseSwing===s.swingSequence&&p.attackMs>0&&
      !b.chaseDamage&&p.grounded&&!p.sliding&&!s.graveRush&&(b.phase==='land'||b.phase==='open');
  }

  // The stripe stays under the settled heart while the shoulders recoil.
  crossLine(b) { return this.world(b,b.anchor)+b.dir*31*this.scale(); }

  crossReach(b) {
    const {left,right}=this.bounds(b),x=this.crossLine(b);
    return Math.min(72,b.crossDir>0?right-x:x-left);
  }

  crossTime(b) { return clamp((b.crossUntil-b.ms)/crossWindow,0,1); }

  placeCrosscut(b,p) {
    p.x=this.crossLine(b)+b.crossDir*this.crossReach(b)*(1-(1-b.crossTravel)**2);
  }

  clearCrosscut(b) {
    delete b.crossDir;delete b.crossTravel;
    delete b.crossQueued;delete b.crossSwing;
  }

  skid(b,dt,direction) {
    const s=this.scene,p=s.player;
    const striking=b.crossSwing===s.swingSequence && p.attackMs>0;
    // Follow through on player time, then give the turn a full window on
    // the boss clock. Let go or hold the diagonal through blade contact.
    if(b.phase!=='open'||!p.grounded||s.graveRush||this.crossReach(b)<50||
       (b.crossTravel===1 && !striking && (b.ms>b.crossUntil ||
         direction && !(direction===b.crossDir && p.holdSlide)))){
      // After the turn, keep the pin deadline but never reopen the old pulse.
      this.clearCrosscut(b);
      return false;
    }
    b.crossTravel=Math.min(1,b.crossTravel+dt/.16);
    this.placeCrosscut(b,p);
    if(b.crossTravel<1){
      p.sliding=true;p.slideMs=0;
      return true;
    }
    b.facing=-b.crossDir;
    p.sliding=false;p.slideRiseMs=0;
    if(b.crossUntil==null){
      b.crossUntil=b.ms+crossWindow;
      s.puff(p.x,p.y-5,0xffce70,7);
      window.GRIM_ACTION_AUDIO?.play('cross-turn');
    }
    if(b.crossQueued && p.attackCooldownMs<=0){
      delete b.crossQueued;
      s.attack();
    }
    return true;
  }

  // The two halves of the mark close from -1 to 0, then drain to 1.
  // The Guardian's clock lets a slowdown stretch the cue and input together.
  pulse(b) {
    if (b.phase!=='open' || b.pulseAt==null || b.crossUntil!=null) return;
    const age=b.ms-b.pulseAt-pulseDelay;
    if (age<=pulseWindow) return age/(age<0 ? pulseDelay : pulseWindow);
  }

  // A running Cut brakes for the near post or the first exposed heart.
  // A retreat, a dodge and the existing follow-ups keep their own movement.
  brakeTarget(b,aim=this.target(),onPress=false) {
    const s=this.scene,p=s.player,a=b.runIn;
    const recent=onPress&&a&&a.slot===(aim?.slot??null)&&s.elapsed-a.at<=.18&&
      s.ui.arenaDirection!==-a.dir;
    const dir=s.ui.arenaDirection||(recent&&a.dir);
    if(!this.campaign.brakeCut||!dir||!aim||p.attackCooldownMs>0||s.graveRush||
       !p.grounded||s.lowProfile||p.holdSlide||b.brake||this.duration(b)-b.ms<230)return;
    if(b.phase==='open'){
      if(b.cuts||this.chaseReady(b)||b.chaseSwing===s.swingSequence||b.crossTravel!=null)return;
    }else if(b.phase!=='wind'||b.armed>=0)return;
    const gap=(aim.x-p.x)*dir;
    if(gap>148||gap<(recent?-86:0))return;
    if(!s.ui.arenaDirection&&gap>0&&s.elapsed-a.at>.035)return;
    const {left,right}=this.bounds(b);
    if((dir>0?aim.x-left:right-aim.x)<48)return;
    return aim;
  }

  // Save the takeoff in arena coordinates. A released stick or a resume
  // finishes the plant. Reversing, jumping or sliding gives control back.
  plant(b,direction) {
    const s=this.scene,p=s.player,a=b.brake;
    if(a.swing!==s.swingSequence||p.attackMs<=0||!p.grounded||s.graveRush||
       p.holdSlide||s.lowProfile||direction===-a.dir||b.lastSwing===a.swing||
       (a.slot==null?b.phase!=='open'||b.cuts:b.phase!=='wind'||b.armed>=0)){
      delete b.brake;
      return false;
    }
    const start=this.world(b,a.from),{left,right}=this.bounds(b);
    const target=a.slot==null?this.heart(b):this.vinePoint(b,a.slot);
    const stop=target.x-a.dir*68;
    const t=clamp((s.elapsed-a.at)/.1,0,1);
    p.x=clamp(start+(stop-start)*t*(2-t),left,right);
    b.facing=a.dir;
    return true;
  }

  beginSwing(b) {
    if(this.campaign.mothLure&&this.trail.moths.call(this,b))return;
    if(b.bow)fireBow(this,b);
    // Judge timing on the tap. The matching swing must still reach the heart.
    if(b.crossTravel===1 && b.ms<=b.crossUntil && this.scene.player.grounded){
      delete b.crossQueued;
      b.crossSwing=this.scene.swingSequence;
    }else if (this.campaign.heartwoodBreak && this.pulse(b)>=0)
      b.breakSwing=this.scene.swingSequence;
    this.beginChase(b);
    if(this.campaign.brakeCut){
      const aim=this.brakeTarget(b,this.target(),true);
      if(aim){
        const s=this.scene;
        b.facing=s.ui.arenaDirection||b.runIn.dir;
        b.brake={at:s.elapsed,swing:s.swingSequence,dir:b.facing,slot:aim.slot??null,
          from:(s.player.x-this.world(b,0))/this.span()};
        window.GRIM_ACTION_AUDIO?.play('brake-step');
      }
      delete b.runIn;
    }
  }

  wound(b,blade=false) {
    const pt = this.heart(b);
    const chase=blade&&this.chasing(b);
    const s=this.scene,p=s.player;
    const pinned=blade&&this.campaign.heartwoodBreak&&b.caught;
    const split=pinned&&b.cuts===1&&b.pulseAt!=null&&b.breakSwing===s.swingSequence;
    const cross=pinned && b.cuts===1 && b.crossSwing===s.swingSequence &&
      p.grounded && b.facing===-b.crossDir;
    const damage=Math.min(b.hp,cross?3:chase||split?2:1);
    b.hp-=damage; b.cuts++; b.flash = 190;
    if(blade&&this.campaign.scytheBite)this.trail.bite.hit(pt,damage);
    delete b.pulseAt; delete b.breakSwing;
    this.clearCrosscut(b);delete b.crossUntil;
    if(pinned&&b.cuts===1&&b.hp>0){
      b.pulseAt=b.ms;
      if(this.campaign.crosscut&&p.grounded&&!s.graveRush&&(this.crossLine(b)-p.x)*b.facing>0){
        b.crossDir=b.facing;
        if(this.crossReach(b)<50)delete b.crossDir;
      }
    }
    if(cross){
      b.crossHit=s.elapsed;b.crossDamage=damage;
      p.crosscuts=(p.crosscuts||0)+1;
      this.trail.observe('Crosscut','Guardian');
      window.GRIM_ACTION_AUDIO?.play('cross-hit',2*b.anchor-1);
    }else if(split){
      b.breakDamage=damage;b.breakAt=s.elapsed;
      p.heartBreaks=(p.heartBreaks||0)+1;
      this.trail.observe('Heartwood Break','Guardian');
      window.GRIM_ACTION_AUDIO?.play('heart-break');
    }
    if(chase){
      b.chaseDamage=damage;b.chaseHitAt=s.elapsed;
      p.chaseHits=(p.chaseHits||0)+1;
      this.trail.observe('Chase Cut','Guardian');
      window.GRIM_ACTION_AUDIO?.play('chase-hit',2*b.anchor-1);
    }
    this.scene.puff(pt.x, pt.y, 0xffdc91, 10);
    sound(b.hp ? 'split' : 'release', b.anchor);
    if(blade&&b.hp>0&&this.campaign.mothlight)this.trail.moths.echo(b);
    if (!b.hp) { b.phase = 'fall'; b.ms = 0; }
    else if (b.cuts === (b.caught ? 2 : 1)) {
      b.phase = 'rise'; b.ms = 0;
      if(chase)stealHeart(this,b);
    }
  }

  chargePath(b) {
    if(b.overhaul===2&&b.armed<0&&(b.phase==='wind'||b.phase==='bound'))
      return crossing(this,b,false);
  }

  // Only the thorn leading an untrapped charge can be turned against the stag.
  // Mirror its contact space in exactly the same way as the stationary vines.
  chargeTarget(b) {
    if(this.campaign.routeVersion!==4||b.hit||b.armed>=0||b.phase!=='bound')return;
    const pose=hartPose(this,b),q=chargeBurr(this,pose);
    if((q.x-this.scene.player.x)*b.dir>=0)return;
    return {...q,u:pose.u,slot:'charge'};
  }

  // A charge can cross up to 640 pixels. Offer Slow Time once the
  // incoming thorn can actually reach the blade within one stored use.
  focusGuide(b) {
    if(!this.trail.available())return false;
    const q=this.chargeTarget(b);
    if(!q)return false;
    const travel=this.span()/this.chargeDuration()*500;
    return Math.abs(q.x-this.scene.player.x)<=104+travel;
  }

  chargeGuide(b) {
    const s=this.scene,p=s.player;
    const q=this.chargeTarget(b);
    if(!q||!p.grounded||s.lowProfile||p.attackCooldownMs>0||s.graveRush||
       s.ui.arenaDirection||b.facing!==-b.dir)return;
    const core=window.GRIM_CORE,reach=core.attackBox(p.x,s.feetY,126*s.powerManager.attackBonus());
    // Predict where the moving seed will meet the registered standing swing.
    if(Math.abs(q.x-p.x)>reach.width+210)return;
    for(let age=96;age<=204;age+=12){
      const ms=b.ms+this.trail.worldMs(age);
      if(ms>=this.duration(b))break;
      const next=this.chargeTarget({...b,ms});
      if(!next||Math.abs(next.x-p.x)<41)break;
      const box=this.cutBox(next,b.facing);
      if(core.overlaps(reach,box)&&(s.motionArt?.standingCutContactAt(age,box)??true))return q;
    }
  }

  // Slide underneath an untrapped charge. Its trailing root stays within
  // reach a little longer than the high thorn, even on the cover screen.
  rootTarget(b){
    const s=this.scene,p=s.player;
    if(!this.campaign.rootRush||b.phase!=='bound'||b.hit||b.armed>=0||
       !p.sliding||!p.grounded||s.graveRush)return;
    const pose=hartPose(this,b),thorn=chargeBurr(this,pose);
    const x=thorn.x-b.dir*43;
    if((p.x-x)*b.dir<0)return;
    return {x,y:s.terrain.anchorAt(x)-42,u:pose.u,thorn};
  }

  rootReady(b,q){
    const s=this.scene,p=s.player;
    return p.attackCooldownMs<=0&&b.facing===-b.dir&&
      this.duration(b)-b.ms>130&&Math.abs(q.x-p.x)<=157+this.span()/this.duration(b)*125;
  }

  rootStrike(b,q,follow){
    const s=this.scene,p=s.player;
    b.lastSwing=s.swingSequence;
    if(!follow){
      delete b.slipped;
      b.anchor=q.u;b.rooted=true;b.caught=true;b.rootFacing=b.facing;
      p.rootCounters=(p.rootCounters||0)+1;
      this.trail.observe('Root Rush · charge stopped');
      window.GRIM_ACTION_AUDIO?.play('root-rush');
      s.puff(q.x,q.y,0xff795a,10);
    }else{
      b.followed=true;b.finishAt=b.ms+430;
      p.rootFinishes=(p.rootFinishes||0)+1;
      this.trail.observe('Root Rush · double hit');
      this.trail.roots.burst(q);
      if(this.campaign.manualFocus)this.trail.bank();
    }
    const damage=Math.min(b.hp,follow?2:1);
    b.hp-=damage;b.flash=190;
    if(this.campaign.scytheBite)this.trail.bite.hit(q,damage);
    b.phase=b.hp?'snag':'fall';
    if(!follow||!b.hp)b.ms=0;
    sound(b.hp?'catch':'release',b.anchor);
  }

  rootSeed(b){
    // Lock the second target to the side of the original cut when possible.
    // Turn it inward near an edge so it survives rotation and movement.
    const s=this.scene,p=s.player,{left,right}=this.bounds(b);
    const dir=(b.rootFacing===1?right-p.x:p.x-left)<74?-b.rootFacing:b.rootFacing;
    const q=recoil(s,b.ms/1000,dir);
    return {...q,x:clamp(q.x,left,right),dir};
  }

  counter(b,q) {
    const s=this.scene;
    b.lastSwing=s.swingSequence;b.anchor=q.u;b.caught=true;b.countered=true;
    const damage=Math.min(b.hp-1,2);
    b.phase='snag';b.ms=0;b.hp-=damage;b.flash=190;
    if(this.campaign.scytheBite)this.trail.bite.hit(q,damage);
    s.player.chargesBroken=(s.player.chargesBroken||0)+1;
    this.trail.observe('Charge interrupted');
    s.puff(q.x,q.y,0xffdf8c,18);
    sound('catch',q.u);earnFocus(s);
    lockAntlers(this,b);
  }

  cut(hits) {
    const b = this.campaign.guardian;
    if (b?.overhaul !== 2) return super.cut(hits);
    const s = this.scene;
    if (b.lastSwing === s.swingSequence) return;
    if(b.phase==='timeStep')return stepCut(this,b,hits);
    // Wait for the lunge to settle. A chase still needs real blade contact.
    if (this.chasing(b) && s.elapsed-b.chaseAt < chaseDuration) return;
    const wind=this.windSeed(b);
    if(wind){
      if(b.facing===wind.dir&&hits(galeBox(s.player,wind,b.facing)))this.sendBack(b,wind);
      return;
    }
    if(b.phase==='snag'&&b.rooted&&!b.followed){
      const q=this.rootSeed(b);
      if(b.ms>=180&&s.player.grounded&&!s.graveRush&&b.facing===q.dir&&hits(rootBox(s,q,q.dir)))
        this.rootStrike(b,q,true);
      return;
    }
    const root=this.rootTarget(b);
    if(root&&b.facing===-b.dir&&hits(rootBox(s,root,b.facing))){
      this.rootStrike(b,root,false);return;
    }
    const seed=this.chargeTarget(b);
    // A nearby stationary vine must not spend a swing aimed at the moving thorn.
    if(seed && b.facing===-b.dir && !s.lowProfile) {
      if(hits(this.cutBox(seed,b.facing)))this.counter(b,seed);
      return;
    }
    for (const aim of this.targets(b)) {
      // Planting never bypasses the registered Scythe sweep or hands a
      // missed strike to the other post on narrow screens.
      if(b.brake&&((aim.slot??null)!==b.brake.slot||s.elapsed-b.brake.at<.085))continue;
      if (!hits(this.cutBox(aim, b.facing))) continue;
      if(b.brake){
        b.planted=b.brake.dir;
        delete b.brake;
        s.player.brakeCuts=(s.player.brakeCuts||0)+1;
        this.trail.observe(aim.slot==null?'Brake Cut · heartwood':'Brake Cut · vine','Guardian');
      }
      b.lastSwing = s.swingSequence;
      if (aim.slot === undefined) this.wound(b,true);
      else {
        this.arm(b,aim.slot);
        if(this.campaign.snareSlam&&!s.graveRush)b.looseEnd=true;
        if(this.campaign.briarBow){
          if(b.phase==='hoof'||b.phase==='burr')b.bowPending=true;
          else stringBow(this,b);
        }
        if(this.campaign.scytheBite)this.trail.bite.hit(aim);
      }
      return;
    }
  }

  cutBox(aim, facing) {
    const width = aim.slot === undefined ? 46 : 30;
    const x = facing < 0 ? 2 * this.scene.player.x - aim.x : aim.x;
    return {x:x - width / 2, y:aim.y - 24, width, height:48};
  }

  canReachWithScythe(b, target, facing) {
    const s = this.scene, p = s.player, core = window.GRIM_CORE;
    const bonus = 126 * s.powerManager.attackBonus();
    const reach = core.attackBox(p.x, s.feetY, bonus);
    if (Math.abs(target.x - p.x) > reach.width + 65) return false;
    // Check the blade against the knot, or where the lifting heart will be
    // during the swing. Use a small inset so grazing contact isn't required.
    for (let age = 104; age <= 218; age += 6) {
      const worldMs = this.trail.worldMs(age);
      const aim = target.slot === undefined ? this.heart({...b, ms:b.ms+worldMs, flash:Math.max(0,b.flash-worldMs)}) : target;
      const box = this.cutBox(aim, facing);
      const inset = {x:box.x+1, y:box.y+1, width:box.width-2, height:box.height-2};
      if (core.overlaps(reach,inset) && (s.motionArt?.standingCutContactAt(age,inset) ?? true)) return true;
    }
    return false;
  }

  targets(b) {
    if(b.phase==='timeStep'&&!b.step.damage)return [{...this.heart(b),id:'step-heart-'+b.pass,kind:'brood'}];
    if (b.phase === 'open') return [{...this.heart(b), id:'hart-heart-' + b.pass + '-' + b.returning, kind:'brood'}];
    const p = this.scene.player;
    return [0, 1].filter(slot => this.vineReady(b, slot))
      .map(slot => ({...this.vinePoint(b, slot), slot, kind:'brood', id:'hart-vine-' + b.pass + '-' + slot}))
      .sort((a, z) => Math.abs(a.x - p.x) - Math.abs(z.x - p.x));
  }

  target() {
    const b = this.campaign.guardian;
    if (b?.overhaul !== 2) return super.target();
    return this.targets(b)[0] || null;
  }

  strike(aim) {
    const b = this.campaign.guardian;
    if (b?.overhaul !== 2) return super.strike(aim);
    const live = this.targets(b).find(point => aim?.id === point.id);
    if(b.phase==='timeStep')return; // Only the Scythe can claim this opening.
    if (live?.slot !== undefined) this.arm(b, live.slot);
    else if (live) this.wound(b);
  }

  render() {
    const b = this.campaign.guardian;
    if(this.campaign.active)this.trail.syncButton();
    if (b?.overhaul !== 2 || !this.campaign.active) {
      this.grove.hide();
      if(this.campaign.active && !b && this.scene.forestRoute?.snares)this.trail.draw();
      else this.trail.hide();
      return super.render();
    }
    super.hide();
    this.trail.hide();
    this.grove.draw(this, b);
    if(this.campaign.burrGuard)this.trail.guard.draw();
    if(this.scene.player.bite)this.trail.bite.draw();
  }

  hide() { super.hide(); this.grove.hide(); this.trail.hide(); }
}
