import {SilkSpring} from './silk-spring.js?v=d05628e03ed7';
import {Blindside} from './blindside.js?v=a30eac3c0663';
import {SilkSling} from './silk-sling.js?v=c87e5a2b7245';
import {SilkSpool} from './silk-spool.js?v=e855cebfff7b';
import {TwinWings} from './twin-wings.js?v=f5b90f3f32a8';
import {SilkSlice} from './silk-slice.js?v=62e46ddfe910';
import {BatRecall} from './bat-recall.js?v=5bec934e92c3';
import {Broodmother as OldBroodmother} from './broodmother.js?v=4e48ec7dd235';
import {AmbushArt, ambushPose, anchorPoint, bellyPoint, webRadius} from './brood-ambush-art.js?v=2180f28af38e';
import {EchoFlock,markRoosts} from './echo-flock.js?v=49114a54dd0d';
import {FangShot} from './fang-shot.js?v=43e827d6b23c';
import {BroodRider} from './brood-rider.js?v=521acd2eb754';
import {SilkSwitch} from './silk-switch.js?v=f96a8283d1dc';
import {SilkDraw} from './silk-draw.js?v=d5f0b43e02e1';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const mix = (a, b, t) => a + (b - a) * t;
const sound = (cue, u = .5) => window.GRIM_ACTION_AUDIO?.play('guardian-brood-' + cue, 2*u - 1);

export class Broodmother extends OldBroodmother {
  constructor(campaign) {
    super(campaign);
    this.art = new AmbushArt(this.scene);
    this.silk = new SilkDraw(this);
    this.sling = new SilkSling(this);
    this.pair = new SilkSwitch(this);
    this.flock = new EchoFlock(this.scene);
    this.recall = new BatRecall(this);
    this.slice = new SilkSlice(this);
    this.spool = new SilkSpool(this);
    this.wings = new TwinWings(this);
    this.rider = new BroodRider(this);
    this.fang = new FangShot(this);
    this.blindside = new Blindside(this);
    this.spring = new SilkSpring(this);
  }

  prepare() { this.art.prepare(); }

  markRoosts(route,origin,unit) { route.roosts = markRoosts(route,origin,unit); }

  crossing(dt) {
    super.crossing(dt);
    if (this.campaign.silkDraw) this.silk.step();
    if (this.scene.player.sling) this.sling.step(dt);
    if (this.campaign.echoFlock) this.flock.step(dt);
    if (this.scene.player.wings) this.wings.step(dt);
    if (this.scene.player.slice) this.slice.step(dt);
    if (this.scene.player.recall) this.recall.step(dt);
  }

  bounds(b, width = this.scene.width) {
    // Keep the arena stable when height changes alone (e.g. browser chrome).
    // Its entire floor lies within the flat ending of all Caves route versions.
    const span = Math.min(650, Math.max(width * .42, Math.min(260, width * .70)));
    const left = b.standX - span * .34;
    return {left, right: left + span, span};
  }

  world(b, fraction) {
    const {left, span} = this.bounds(b);
    return left + span * fraction;
  }

  playerFraction(b) {
    const {left, span} = this.bounds(b);
    return clamp((this.scene.player.x - left) / span, 0, 1);
  }

  cameraX(b = this.campaign.guardian, width = this.scene.width) {
    const {left, span} = this.bounds(b, width);
    const center = width > this.scene.height && width < 1080 ? width * .43 : width / 2;
    const framed = left - center + span / 2;
    return b.phase === 'arrival' ? mix(b.standX - width * window.GRIM_CONFIG.reaperXRatio,
      framed, Math.min(1, b.ms / 600)) : framed;
  }

  resizeArena(b, player, previousWidth, width) {
    if (!b?.silkArena || previousWidth === width) return;
    if (b.phase === 'broodRide') return this.rider.seat(b, player, width);
    const before = this.bounds(b, previousWidth), after = this.bounds(b, width);
    player.x = after.left + clamp((player.x - before.left) / before.span, 0, 1) * after.span;
    // The queen, both target marks and the silk anchor are already stored as fractions.
  }

  enter() {
    this.prepare();
    const s = this.scene, maxHp = this.campaign.hard ? 8 : 6;
    this.campaign.guardian = {
      silkArena: 1, arena: true, standX: s.player.x, facing: 1, musicStart: s.elapsed,
      phase: 'arrival', ms: 0, hp: maxHp, maxHp, pass: 0, side: 1,
      perch: .71, from: .71, mark: .34, landing: .34, pod: 0, podMs: 0,
      slant: false, double: false, second: false, severed: false, molted: false,
      clutch: .74, crushed: false, burstMs: 0,
      hit: false, podHit: false, cuts: 0, flash: 0, lastSwing: -1
    };
    if (this.campaign.crossStitch) s.ui.runNotice('pickup-notice', '');
    s.player.spiderX = null;
    delete s.player.silkWrap;
    delete s.player.flock;
    delete s.player.recall;
    delete s.player.slice;
    delete s.player.sling; delete s.player.catchSpider;
    delete s.player.wings;
    delete s.player.silkPair;
    delete s.player.silkSpring;
    s.enemies = []; s.obstacles = []; s.fireballs = []; s.bullets = []; s.coins = []; s.souls = [];
    for (const tip of s.tips) tip.label.destroy();
    s.tips = [];
    s.ui.setArena(true);
    s.cameraX = this.cameraX();
    s.syncWorldScroll();
    sound('arrive', this.campaign.guardian.perch);
  }

  pace(span) { return clamp(span * .91, 255, 440); }

  move(dt, worldFactor=1) {
    const b = this.campaign.guardian, s = this.scene;
    if (b.phase === 'blindside' || b.phase === 'ambushCut') return this.blindside.move(b,dt*1000*worldFactor);
    if (b.phase === 'spool' || b.phase === 'spoolDrop') return;
    if (b.phase === 'silkSpring') return;
    if (b.phase === 'fall' || b.phase === 'cleared' || b.phase === 'wings' || b.phase === 'slice' || b.phase === 'silkSwitch' || b.phase === 'broodRide') return;
    const direction = s.ui.arenaDirection;
    if (!direction) return;
    const {left, right, span} = this.bounds(b);
    b.facing = direction;
    s.player.x = clamp(s.player.x + direction * this.pace(span) * dt, left, right);
  }

  duration(b) {
    const hard = this.campaign.hard;
    switch (b.phase) {
      case 'arrival': return 1350;
      case 'stalk': return b.pass === 0 ? 980 : (hard ? 590 : 750);
      case 'coil': return b.weaveEnd ?? (b.pass === 0 ? 1460 : b.second ? (hard ? 820 : 970) : (hard ? 980 : 1180));
      case 'dive': return b.severed ? 480 : (b.slant ? 475 : 405);
      case 'vault': return 490;
      case 'spool':
      case 'spoolDrop': return this.spool.duration(b);
      case 'blindside':
      case 'ambushCut': return this.blindside.duration(b);
      case 'wings': return b.wingEnd;
      case 'slice': return b.sliceEnd;
      case 'recall': return b.recallEnd;
      case 'silkSpring': return Infinity; // Ends on touchdown, including an early dive.
      case 'silkSwitch': return b.switchEnd;
      case 'fangAim': return this.fang.duration(b);
      case 'fangFall': return 560;
      case 'broodRide': return b.strikeAt == null ? this.rider.duration : b.strikeAt + 300;
      case 'buck': return 410;
      case 'pinned': return this.longPin(b) ? 2350 : (hard ? 1440 : 1700);
      case 'climb': return 650;
      case 'molt': return 1100;
      case 'fall': return 1060;
      default: return 1;
    }
  }

  longPin(b) { return b.severed || b.crushed || b.stitch === 2; }

  // Pin locations are fractions of the walkable floor. Rotation preserves
  // both the distance already run and which ends are tied.
  peg(b, side) {
    const u = b.mark + side * .26;
    return u >= 0 && u <= 1 ? this.world(b, u) : null;
  }

  canHook(b) {
    const s = this.scene, p = s.player;
    return this.campaign.crossStitch && b.phase === 'coil' && b.stitch == null &&
      p.grounded && !p.sliding && Math.abs(p.x - this.world(b, b.mark)) <= 38;
  }

  beginSwing(b) {
    if (b.phase === 'blindside') return this.blindside.arm(b);
    if (this.campaign.silkSpool) this.spool.arm(b);
    if (b.phase === 'broodRide') return this.rider.arm(b);
    // Sample the marked floor on button-down. The loose end follows the
    // blade during windup, even when both thumbs move on the same frame.
    if (this.canHook(b)) b.loopSwing = this.scene.swingSequence;
  }

  hooking(b) {
    return b.phase === 'coil' && b.stitch == null && b.loopSwing != null &&
      b.loopSwing === this.scene.swingSequence;
  }

  hook(b, hits) {
    const s = this.scene, x = s.player.x, floor = s.terrain.anchorAt(b.standX);
    // The loose loop crosses the blade on the side the Reaper faces.
    if (!hits({x:x+33, y:floor-102, width:50, height:74})) return;
    b.stitch = 0;
    b.hookAt = b.ms;
    b.coilProgress = b.ms / this.duration(b);
    // Give the first turn extra room. Repeated swings cannot delay the dive.
    const {span} = this.bounds(b);
    const travel = 1000 * .78 * span / this.pace(span);
    b.weaveEnd = b.ms + travel + (!b.pass ? 1000 : this.campaign.hard ? 530 : 700);
    s.puff(x+b.facing*58, floor-65, 0xb1f9ea, 7);
    window.GRIM_ACTION_AUDIO?.play('stitch-hook');
  }

  weave(b) {
    if (b.stitch == null || b.stitch === 2 || !this.scene.player.grounded) return;
    const s = this.scene, dx = this.playerFraction(b) - b.mark;
    if (Math.abs(dx) < .26 - 1e-8) return;
    const side = Math.sign(dx), x = this.peg(b, side);
    if (x == null || b.stitch === side) return;
    // One end stores its side. Only reaching the opposite end makes an X.
    b.stitch = b.stitch ? 2 : side;
    s.puff(x, s.terrain.anchorAt(x)-22, b.stitch === 2 ? 0xffca67 : 0xabfbea, 8);
    window.GRIM_ACTION_AUDIO?.play(b.stitch === 2 ? 'stitch-cross' : 'stitch-peg');
  }

  catchDive(b, pose) {
    const s = this.scene, p = s.player, cross = b.stitch === 2;
    const amount = Math.min(b.hp, cross ? 2 : 1);
    b.hp -= amount;
    b.flash = 265;
    p.webCatches = (p.webCatches || 0) + 1;
    p.webDamage = (p.webDamage || 0) + amount;
    if (cross) p.crosses = (p.crosses || 0) + 1;
    s.puff(pose.x, pose.floor-36, cross ? 0xffca67 : 0xabfbea, 14);
    b.webHit = amount;
    window.GRIM_ACTION_AUDIO?.play('stitch-impact');
    if (!b.hp) {
      sound('fall', b.landing);
      b.phase = 'fall'; b.podMs = 0;
    }
  }

  startCoil(b) {
    delete b.spoolSwing; delete b.loopSwing; delete b.coilProgress;
    delete b.stitch; delete b.weaveEnd; delete b.hookAt; delete b.webHit;
    b.mark = clamp(this.playerFraction(b), .06, .94);
    if (this.campaign.crossStitch && !this.scene.ui.arenaDirection && !this.scene.player.attackMs) {
      if (this.peg(b, b.facing) == null) b.facing *= -1;
    }
    b.landing = b.mark;
    b.drawn = false;
    b.hit = false;
    // The nursery occupies the far side of the lock. Even on a cover display
    // there is a traversable lane between the fangs and this cocoon.
    if (!b.second) { b.podHit = false; b.pod = b.mark < .5 ? .95 : .05; }
    b.phase = 'coil';
    sound('pluck', b.perch);
  }

  hasPod(b) { return b.stitch !== 2 && this.campaign.hard && b.pass > 0 && !b.second && !b.severed; }

  beginClimb(b) {
    if (b.fang != null) this.fang.reset(b);
    delete b.mountAt; delete b.rideHit;
    b.from = b.landing;
    b.perch = b.landing < .5 ? .76 : .24;
    b.phase = !b.molted && b.hp <= b.maxHp / 2 ? 'molt' : 'climb';
    if (b.phase === 'molt') { b.molted = true; sound('molt'); }
    b.ms = 0;
  }

  advancePhase(b) {
    switch (b.phase) {
      case 'arrival':
      case 'climb':
      case 'molt':
        if (b.phase !== 'arrival') b.pass++;
        if (b.crushed) { b.clutch = b.clutch > .5 ? .23 : .77; b.crushed = false; }
        b.side = b.perch >= .5 ? 1 : -1;
        b.slant = b.pass % 2 === 1;
        b.double = b.molted && b.pass % 2 === 0;
        delete b.switched;
        b.second = false; b.severed = false; b.cuts = 0;
        b.phase = 'stalk'; sound('stalk', b.perch); break;
      case 'stalk':
      case 'vault':
        this.startCoil(b); break;
      case 'coil':
        b.phase = 'dive'; sound('rush', b.perch); break;
      case 'dive': {
        const p = ambushPose(this, b, 1);
        this.scene.puff(p.x, p.floor - 5, b.severed ? 0xe5eaca : 0xb59aab, 11);
        sound('land', b.landing);
        if (b.stitch) {
          this.catchDive(b, p);
          if (!b.hp) break;
        }
        if (this.hasPod(b)) { b.podMs = 680; sound('pod', b.pod); }
        const eggX = this.world(b, b.clutch);
        if ((!b.severed || b.drawn) && !b.crushed && Math.abs(eggX-p.x) <= webRadius(this.scene)+9) {
          b.crushed = true; b.burstMs = 460; b.hp--;
          if (b.drawn) {
            const player = this.scene.player;
            player.silkCrushes = (player.silkCrushes || 0) + 1;
            this.scene.trailCounter('silk-crash', 'Clutch crushed · 1 hit');
          }
          this.scene.puff(eggX, p.floor-22, 0xffc67b, 16);
          sound(b.hp ? 'crack' : 'fall', b.clutch);
          if (!b.hp) { b.phase = 'fall'; b.podMs = 0; break; }
        }
        if (b.double && !b.second && !b.severed && !b.crushed && !b.stitch) {
          b.second = true; b.slant = true;
          b.from = b.landing;
          b.perch = b.landing < .5 ? .69 : .31;
          b.phase = 'vault';
        } else { b.cuts = 0; b.phase = 'pinned'; }
        break;
      }
      case 'spool':
      case 'spoolDrop': this.spool.finish(b); break;
      case 'blindside': this.blindside.resolve(b,0,'SHE ESCAPED'); break;
      case 'ambushCut': this.blindside.finish(b); break;
      case 'wings': this.wings.finish(b); break;
      case 'slice': this.slice.finish(b); break;
      case 'recall': this.recall.finish(b); break;
      case 'silkSwitch': this.pair.finish(b); break;
      case 'fangAim': this.fang.resolve(b); break;
      case 'fangFall':
        if (b.hp) this.beginClimb(b);
        else { b.phase = 'fall'; sound('fall', b.landing); }
        break;
      case 'broodRide': this.rider.drop(b, 0); break;
      case 'buck':
      case 'pinned': this.beginClimb(b); break;
      case 'fall': b.phase = 'cleared'; break;
    }
  }

  step(dt) {
    const b = this.campaign.guardian, s = this.scene;
    if (!b.silkArena) return super.step(dt);
    while (dt > 0 && b.phase !== 'cleared') {
      const duration = this.duration(b), amount = Math.min(dt, duration - b.ms);
      b.ms += amount; dt -= amount;
      b.flash = Math.max(0, b.flash - amount);
      b.burstMs = Math.max(0, b.burstMs - amount);
      if (b.phase === 'stalk') {
        const offset = b.side * (b.slant ? .32 : .10);
        const goal = clamp(this.playerFraction(b) + offset, .14, .86);
        b.perch = mix(b.perch, goal, 1 - Math.exp(-amount / 270));
      }
      if (b.phase === 'silkSwitch')
        b.perch = mix(b.from, b.facing === 1 ? .82 : .18, clamp(b.ms/430,0,1));
      if (b.phase === 'spool' || b.phase === 'spoolDrop') this.spool.step(b, b.ms-amount);
      if (b.phase === 'blindside') this.blindside.step(b,b.ms-amount);
      if (b.phase === 'wings') this.wings.step(amount);
      if (b.phase === 'slice') this.slice.step(amount);
      if (b.phase === 'recall') this.recall.step(amount);
      if (b.phase === 'coil') this.weave(b);
      if (b.phase === 'pinned' && b.ms < duration && b.fang != null) this.fang.collect(b);
      if (b.mountAt != null && s.player.grounded) delete b.mountAt;
      if (b.phase === 'broodRide') this.rider.step(b, b.ms - amount);
      if (b.phase === 'dive' && !b.hit && !b.severed) {
        const p = ambushPose(this, b, b.ms / duration);
        if (b.ms >= duration*.38 && p.bottom > p.floor - 102) {
          // The forward fangs and thorax lead the dive. Silk, raised hind legs
          // and the wide silhouette after landing are safe to approach.
          const half = webRadius(this.scene);
          const shape = {x:p.x-half, y:p.bottom-p.h*.47, width:2*half, height:p.h*.45};
          if (this.damage(shape, 'Broodmother fangs')) {
            b.hit = true;
            delete b.stitch;
          }
        }
      }
      if (b.podMs > 0) {
        const x = this.world(b, b.pod), floor = s.terrain.anchorAt(x);
        if (!b.podHit && this.damage({x:x-16, y:floor-26, width:32, height:26}, 'burst silk cocoon')) b.podHit = true;
        b.podMs = Math.max(0, b.podMs - amount);
      }
      if (s.state !== 'playing' || b.ms < duration) break;
      b.ms = 0;
      this.advancePhase(b);
    }
  }

  target(lock) {
    const b = this.campaign.guardian;
    if (b?.phase === 'pinned' && this.campaign.blindside) return this.blindside.target(b,lock);
    if (this.campaign.twinWings) {
      const aim = this.wings.target(lock);
      if (aim) return aim;
    }
    if (!b && this.campaign.echoFlock && this.scene.player.flock) return this.flock.target(lock);
    if (!b && this.campaign.silkDraw) return this.silk.roadTarget(lock);
    if (!b?.silkArena) return super.target();
    if (b.phase !== 'coil' || b.ms < 160) return null;
    const key = b.pass + '-' + Number(b.second);
    const drawn = this.campaign.silkDraw && (lock != null ? lock === 'brood-draw-' + key :
      this.scene.player.sliding && this.scene.player.grounded);
    return {...anchorPoint(this, b), drawn, id:(drawn ? 'brood-draw-' : 'brood-anchor-') + key};
  }

  strike(aim) {
    const b = this.campaign.guardian;
    if (aim?.id?.startsWith('eye-') && this.blindside.target(b,aim.id)) return this.blindside.begin(b,aim);
    if (aim?.id?.startsWith('wings-') && this.wings.target(aim.id)) return this.wings.begin(aim);
    if (!b && this.campaign.silkDraw) {
      if (this.campaign.echoFlock && aim && this.flock.target(aim.id)) this.flock.hit(aim);
      else if (aim && this.silk.roadTarget(aim.id)) {
        this.silk.wrap(aim);
        const p = this.scene.player;
        if (this.campaign.silkSling && p.catchSpider === p.nextSpider) this.sling.catch();
      }
      return;
    }
    if (!b?.silkArena) return super.strike(aim);
    const target = aim && this.target(aim.id);
    if (!target || target.id !== aim.id) return;
    // A bolt reaching the ceiling takes precedence over a floor trap.
    delete b.stitch;
    b.drawn = target.drawn;
    b.severed = true; b.landing = b.drawn ? b.clutch : b.perch;
    if (b.drawn) window.GRIM_ACTION_AUDIO?.play('silk-reel');
    b.phase = 'dive'; b.ms = 0; b.hit = false;
    this.scene.puff(aim.x, aim.y, 0xd3f6e9, 12);
    sound('snap', b.perch);
  }

  cut(hits) {
    const b = this.campaign.guardian, s = this.scene;
    if (b?.phase === 'ambushCut') return this.blindside.contact(b,hits);
    if (this.campaign.silkSwitch && this.pair.cut(hits)) return;
    if (!b && this.campaign.echoFlock) {
      if (s.player.flock) return this.flock.cut(hits);
      const x = s.player.spiderX;
      if (x == null) return;
      super.cut(hits);
      if (s.player.spiderX == null) this.flock.wake(x);
      return;
    }
    if (!b?.silkArena) return super.cut(hits);
    if (this.campaign.silkSpool && this.spool.catch(b, hits)) return;
    if (b.phase === 'broodRide') return this.rider.cut(b, hits);
    if (this.hooking(b)) return this.hook(b, hits);
    if (b.phase !== 'pinned' || b.lastSwing === s.swingSequence) return;
    const p = bellyPoint(this, b);
    const k = {x:p.x-26, y:p.y-23, width:52, height:46};
    if (b.facing === -1) k.x = 2*s.player.x-k.x-k.width;
    if (!hits(k)) return;
    b.hp--; b.cuts++; b.lastSwing = s.swingSequence; b.flash = 265;
    s.puff(p.x, p.y, 0xffbd73, 12);
    sound(b.hp ? 'crack' : 'fall', b.landing);
    if (!b.hp) { b.phase = 'fall'; b.ms = 0; b.podMs = 0; }
    else if (b.cuts >= (this.longPin(b) ? 2 : 1)) this.beginClimb(b);
    else this.fang.offer(b);
  }

  render() {
    const b = this.campaign.guardian;
    this.silk.hide();
    this.sling.hide();
    this.flock.hide();
    this.recall.hide();
    this.slice.hide();
    this.wings.hide();
    this.pair.hide();
    this.spring.hide();
    if (!this.campaign.active || !b?.silkArena) {
      this.art.hide();
      if (b && this.campaign.active && !b.silkArena) super.prepare();
      super.render();
      if (!b && this.campaign.active && this.campaign.silkSpring) this.spring.draw();
      if (!b && this.campaign.active && this.campaign.silkDraw) this.silk.draw();
      if (!b && this.campaign.active && this.campaign.silkSling) this.sling.draw();
      if (!b && this.campaign.active && this.campaign.echoFlock) this.flock.draw();
      if (!b && this.campaign.active && this.campaign.silkSlice) this.slice.draw();
      if (!b && this.campaign.active && this.campaign.batRecall) this.recall.draw();
      if (!b && this.campaign.active && this.campaign.silkSwitch) this.pair.draw();
      if (!b && this.campaign.active && this.campaign.twinWings) this.wings.draw();
      return;
    }
    super.hide();
    this.art.draw(this, b);
    if (this.campaign.silkSpring) this.spring.draw();
    if (this.campaign.twinWings) this.wings.draw();
    if (this.campaign.silkSlice) this.slice.draw();
    if (this.campaign.batRecall) this.recall.draw();
    if (this.campaign.silkSwitch) this.pair.draw();
  }

  hide() { super.hide(); this.art.hide(); this.silk.hide(); this.sling.hide(); this.flock.hide(); this.recall.hide(); this.slice.hide(); this.wings.hide(); this.pair.hide(); this.spring.hide(); }
}
