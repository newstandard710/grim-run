import {StoneGuardian as OriginalPursuit} from './stone-guardian.js?v=c24c25040ac2';
import {touchesOutline} from './overhead.js?v=c7e144cc81b0';
import {PursuitArt, pursuitPose, ridgeOutline, sweepOutlines} from './stone-pursuit-art.js?v=3c60a8d22485';

import {QuakeClash} from './quake-clash.js?v=ea6453a903d0';
import {GeodeSplit} from './geode-split.js?v=6cabcae8c08a';
import {Gravebreaker} from './gravebreaker.js?v=f86887c4cd0c';
import {SummitStrike} from './summit-strike.js?v=eba8280e18b6';
import {OrbitBreak} from './orbit-break.js?v=491cf2e5b983';
import {CairnBreak} from './cairn-break.js?v=6f9ddc5b8275';
import {StoneSling} from './stone-sling.js?v=6368274d065b';
import {Cliffbound} from './cliffbound.js?v=5e688301a001';
import {Lodestone} from './lodestone.js?v=8bf325b9ebd0';
import {SkystonePass} from './skystone.js?v=2a83fe9fb979';

const opposite = action => action === 'ridge' ? 'sweep' : 'ridge';
const sound = cue => window.GRIM_ACTION_AUDIO?.play('guardian-stone-' + cue);

export class StoneGuardian {
  constructor(campaign) {
    this.campaign = campaign;
    this.scene = campaign.scene;
    this.original = new OriginalPursuit(campaign);
    this.art = new PursuitArt(this.scene);
    this.pass = new SkystonePass(this);
    this.cliff = new Cliffbound(this.pass);
    this.lode = new Lodestone(this.pass);
    this.orbit = new OrbitBreak(this);
    this.cairn = new CairnBreak(this);
    this.sling = new StoneSling(this.pass);
    this.breaker = new Gravebreaker(this);
    this.geode = new GeodeSplit(this);
    this.summit = new SummitStrike(this);
    this.quake = new QuakeClash(this);
  }

  prepare() { this.art.prepare(); }

  crossing() {
    if (this.scene.player.geode && this.geode.step()) return;
    if (this.scene.forestRoute?.stones) this.pass.step();
  }

  enter() {
    const s = this.scene;
    const maxHp = this.campaign.hard ? 10 : 8;
    this.campaign.guardian = {
      ridgeVersion: 2, pursuit: true, phase: 'arrival', ms: 0, musicStart: s.elapsed,
      hp: maxHp, maxHp, pass: 0, attack: 'ridge', follow: '', linked: false,
      hit: false, cuts: 0, lastSwing: -1, flash: 0, split: false
    };
    sound('arrive');
    for (const tip of s.tips) tip.label.destroy();
    s.tips = []; s.obstacles = []; s.enemies = []; s.fireballs = []; s.bullets = [];
  }

  duration(b) {
    const hard = this.campaign.hard, ridge = b.attack === 'ridge';
    switch (b.phase) {
      case 'arrival': return 1320;
      case 'summit': return 1700;
      case 'clash': return 3600;
      case 'stagger': return 910;
      case 'wind': return b.cast ? (hard ? 1260 : 1570) : hard ? (ridge ? 840 : 760) : (ridge ? 1080 : 980);
      case 'strike': return ridge ? 640 : 570;
      case 'link': return 340;
      case 'fracture': return 880;
      case 'open': return ridge ? (hard ? 1230 : 1510) : (hard ? 680 : 830);
      case 'recover': return hard ? 460 : 620;
      case 'fall': return 1100;
      default: return 1;
    }
  }

  nextPhase(b) {
    delete b.leavingSummit;
    switch (b.phase) {
      case 'stagger':
        delete b.cairnHit;
        b.cast = false;
        if (!b.hp) { b.phase = 'fall'; sound('break'); }
        else if (b.hp <= 2 && !b.split) {
          b.split = true; b.phase = 'fracture'; sound('fracture');
        } else { b.phase = 'open'; b.cuts = 0; sound('open'); }
        break;
      case 'arrival':
      case 'fracture':
      case 'recover': {
        // Teach both solo strokes first. Later Hard passes can reverse the
        // order or repeat a stroke; the other elbow advertises the return.
        const hard = this.campaign.hard;
        const pair = hard && b.pass >= 2 && b.pass % 2 === 0;
        const first = b.pass % 2 === 0 ? 'ridge' : 'sweep';
        b.attack = pair && b.pass % 4 === 2 ? 'sweep' : first;
        b.follow = pair ? (b.pass % 4 === 0 ? b.attack : opposite(b.attack)) : '';
        if (b.phase === 'fracture') {
          b.attack = 'sweep'; b.follow = 'ridge';
        }
        b.linked = false;
        b.pass++;
        b.phase = 'wind';
        // A thrown slab replaces the leading backswing. Linked return
        // strokes remain ordinary fists, and older approaches retain both.
        if (this.scene.forestRoute?.stones) {
          b.cast = b.attack === 'sweep';
          if (b.cast) this.pass.launch({paired:true,high:hard && b.pass>2},true);
        }
        sound(b.attack === 'ridge' ? 'grind' : 'knock');
        break;
      }
      case 'wind':
        b.phase = 'strike'; b.hit = false;
        sound(b.attack === 'ridge' ? 'heave' : 'swing');
        break;
      case 'strike':
        if (b.cast) b.cast = false;
        b.phase = b.follow ? 'link' : 'open';
        if (!b.follow) sound('open');
        b.cuts = 0;
        break;
      case 'link':
        b.attack = b.follow; b.follow = ''; b.linked = true;
        b.phase = 'wind';
        sound(b.attack === 'ridge' ? 'grind' : 'knock');
        break;
      case 'open': b.phase = 'recover'; break;
      case 'fall': b.phase = 'cleared'; break;
    }
  }

  step(dt) {
    const b = this.campaign.guardian;
    if (!b.ridgeVersion) return this.original.step(dt);
    if (b.phase === 'cleared') return;
    b.flash = Math.max(0, b.flash - dt);
    if (b.clash) return this.quake.step(b,dt,()=>pursuitPose(this.scene,b,0));
    // Keep the wrist opening after the last fragment lands.
    if (this.scene.player.geode && this.geode.step()) return;
    if (this.campaign.summitStrike && this.summit.step(b)) return;
    if (this.scene.player.stone) {
      this.pass.step();
      if (this.scene.state !== 'playing') return;
    }
    // A captured stone owns the clock until its counter resolves.
    if (b.phase === 'sling' || b.phase === 'cairn' || b.phase === 'orbit' || b.phase === 'lode' || b.phase === 'cliff') return;
    // Preserve the remainder on frame boundaries, including after a slow frame.
    while (dt > 0 && b.phase !== 'cleared') {
      const duration = this.duration(b);
      const amount = Math.min(dt, duration - b.ms);
      b.ms += amount; dt -= amount;
      if (b.phase === 'strike' && !b.hit && !b.cast) {
        this.contact(b, b.ms / duration);
        if (this.scene.state !== 'playing') return;
      }
      if (b.ms < duration) break;
      b.ms = 0;
      this.nextPhase(b);
    }
  }

  rebound(dive) {
    const s = this.scene, b = this.campaign.guardian;
    if (!b.hp) return;
    if (!dive) {
      b.phase = 'stagger'; b.ms = 0; b.follow = ''; b.hit = true;
    }
    b.hp--; b.flash = 230;
    s.player.stoneHits = (s.player.stoneHits || 0) + 1;
    if (!b.hp) s.player.stone.paired = false;
    s.trailCounter(dive ? 'stone-seal' : 'stone-spring',
      dive ? 'Seal broken · double hit' : 'Stone returned · 1 hit');
    sound('crack');
  }

  contact(b, t) {
    const s = this.scene, p = s.player;
    if (p.invulMs > 0 || (b.attack === 'sweep' && s.clearingOverhead)) return;
    const pose = pursuitPose(s, b, t);
    const areas = b.attack === 'ridge' ? [ridgeOutline(pose,t)] : sweepOutlines(pose,t);
    const box = window.GRIM_CORE.collisionBox(p.x,p.y,s.lowProfile);
    if (!areas.some(outline => touchesOutline(box,outline))) return;
    b.hit = true;
    p.invulMs = window.GRIM_CONFIG.damageInvulnerabilityMs;
    s.takeDamage(1, b.attack === 'ridge' ? 'shale ridge' : 'stone backswing');
  }

  cut(hits) {
    const b = this.campaign.guardian;
    if (this.campaign.gravebreaker && this.scene.player.breaker?.swing) {
      const id = this.scene.player.breaker.id;
      if (this.breaker.hit(hits)) {
        if (this.campaign.geodeSplit) this.geode.offer(id);
        return;
      }
    }
    if (this.campaign.cairnBreak && this.cairn.cut(hits)) return;
    if (this.campaign.stoneSling && this.sling.hook(hits)) return;
    if (!b) return;
    if (!b.ridgeVersion) return this.original.cut(hits);
    if (b.phase === 'summit') return this.summit.cut(b,hits);
    const s = this.scene;
    if (b.clash) return this.quake.contact(b,hits,pursuitPose(s,b,0).wrist);
    if (b.phase !== 'open' || b.lastSwing === s.swingSequence) return;
    const {wrist} = pursuitPose(s,b,b.ms / this.duration(b));
    // The fist has dropped away from this bearing. Both standing and sliding
    // cuts must reach it with the equipped Scythe's actual moving blade.
    if (!hits({x:wrist.x-18, y:wrist.y-17, width:38, height:35})) return;
    b.lastSwing = s.swingSequence;
    b.hp--; b.cuts++; b.flash = 230;
    s.puff(wrist.x,wrist.y,0xffd98c,9);
    const fractures = b.hp === 2 && !b.split;
    sound(!b.hp ? 'break' : fractures ? 'fracture' : 'crack');
    if (fractures) {
      b.split = true; b.phase = 'fracture'; b.ms = 0;
    } else if (!b.hp || b.cuts >= (b.attack === 'ridge' ? 2 : 1)) {
      b.phase = b.hp ? 'recover' : 'fall';
      b.ms = 0;
    }
  }

  render() {
    const b = this.campaign.guardian;
    if (!this.campaign.active) return this.hide();
    this.geode.draw();
    if (this.campaign.gravebreaker) this.breaker.draw();
    else this.breaker.hide();
    if (!b?.ridgeVersion) {
      this.summit.hide();
      this.art.hide();
      if (b) this.original.prepare();
      if (this.scene.player.geode?.active) this.pass.hide(); else this.pass.draw();
      this.original.render(); // Also owns the three Souls on the chapter approach.
      return;
    }
    this.original.hide();
    const pose = this.art.draw(b, b.ms / this.duration(b));
    if (b.clash) this.quake.draw(this.art.edge,b,pose);
    if (this.campaign.summitStrike) this.summit.draw(b,pose);
    else this.summit.hide();
    this.pass.draw();
  }

  hide() { this.original.hide(); this.art.hide(); this.pass.hide(); this.breaker.hide(); this.geode.hide(); this.summit.hide(); }
}
