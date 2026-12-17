import {recoil,rootBox} from './root-rush.js?v=efec311fd15c';
import {airborne, galeBox} from './gale.js?v=d584f2851629';
import {ForestGuardian as EarlierGuardian} from './guardian.js?v=0b25cac4ace4';
import {GroveArt, hartPose, chargeBurr, rollingBurr, vineU} from './forest-hunt-art.js?v=959f9b2529ca';

import {ThornTrail, earnFocus} from './thorn-trail.js?v=20272af8a1f0';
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
      lastSwing:-1, cuts:0, flash:0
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
    if (previousWidth === width) return;
    const before = this.bounds(b, previousWidth), after = this.bounds(b, width);
    if(b.phase==='bound' && this.campaign.routeVersion===4){
      b.ms*=this.chargeDuration(width)/this.chargeDuration(previousWidth);
    }
    if(b.phase==='burr'&&this.campaign.gale)
      b.ms*=this.burrDuration(width)/this.burrDuration(previousWidth);
    const center = (before.left + before.right) / 2;
    // Preserve the player's relation to the animal and both gates mid-leap.
    const u = (p.x - center) / this.span(previousWidth);
    p.x = clamp((after.left + after.right) / 2 + u * this.span(width), after.left, after.right);
  }

  moveSpeed() { return clamp(this.scene.width * .72, 265, 550); }

  move(dt) {
    const b = this.campaign.guardian;
    if (b.overhaul !== 2) return super.move(dt);
    if (b.phase === 'fall' || b.phase === 'cleared') return;
    const s = this.scene, p = s.player, direction = s.ui.arenaDirection;
    if (direction) {
      const {left, right} = this.bounds(b);
      b.facing = direction;
      p.x = clamp(p.x + direction * this.moveSpeed() * dt, left, right);
    } else if (p.attackMs <= 0 && !s.motionArt?.rising?.upright()) {
      const aim = (b.phase==='snag'&&b.rooted&&!b.followed&&this.rootSeed(b)) ||
        this.windSeed(b) || this.rootTarget(b) || this.chargeTarget(b) || this.target();
      if (aim && Math.abs(aim.x - p.x) > 4) b.facing = Math.sign(aim.x - p.x);
    }
  }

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
      case 'hoof': return b.second ? 760 : hard ? 870 : 1080;
      case 'return': return 510;
      case 'burr': return this.burrDuration();
      case 'wind': return b.pass === 0 ? 2180 : b.returning ? 1060 : hard ? 1160 : 1480;
      case 'bound': return this.chargeDuration();
      case 'snag': return b.rooted?(b.followed?b.finishAt:1050):480;
      case 'land': return 380;
      case 'open': return b.caught ? (hard ? 1980 : 2380) : (hard ? 1090 : 1450);
      case 'rise': return 760;
      case 'fall': return 1100;
      default: return 1;
    }
  }

  startBound(b) {
    delete b.burrU;delete b.seedU;
    b.phase = 'bound'; b.hit = false;
    sound('leap', b.anchor);
  }

  transition(b) {
    switch (b.phase) {
      case 'arrival': b.phase = 'wind'; sound('call', b.anchor); break;
      case 'hoof': b.phase = 'burr'; b.hit = false; sound('burr', b.anchor); break;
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
      case 'burr':
        delete b.loft;
        if (this.campaign.hard && b.hp <= b.maxHp / 2 && !b.second) {
          b.second = true; b.phase = 'hoof'; sound('paw', b.anchor);
        } else { b.phase = 'wind'; sound('call', b.anchor); }
        break;
      case 'wind': this.startBound(b); break;
      case 'bound':
        b.anchor = b.dir > 0 ? 1 : 0;
        b.phase = 'land'; sound('hoof', b.anchor); break;
      case 'snag':
        if(b.rooted&&!b.followed)b.caught=false;
        delete b.rooted;delete b.followed;delete b.rootFacing;delete b.finishAt;
        // fall through
      case 'land': b.phase = 'open'; b.cuts = 0; sound('open', b.anchor); break;
      case 'open': b.phase = 'rise'; break;
      case 'rise': {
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
    return {x:pose.x + b.dir * offset * pose.scale, y:pose.y - 51 * pose.scale * pose.stretch};
  }

  contact(b, burr, overhead) {
    const s = this.scene, p = s.player;
    if (b.hit || p.invulMs > 0 || s.graveRush || (overhead && s.clearingOverhead)) return;
    const box = window.GRIM_CORE.collisionBox(p.x, p.y, s.lowProfile);
    const dx = burr.x - clamp(burr.x, box.x, box.x + box.width);
    const dy = burr.y - clamp(burr.y, box.y, box.y + box.height);
    if (dx * dx + dy * dy >= burr.radius * burr.radius) return;
    b.hit = true; p.invulMs = window.GRIM_CONFIG.damageInvulnerabilityMs;
    s.takeDamage(1, overhead ? 'guardian charge' : 'guardian thorn burr');
  }

  step(dt) {
    const b = this.campaign.guardian;
    if (b.overhaul !== 2) return super.step(dt);
    if (b.phase === 'cleared') return;
    const s = this.scene;
    b.flash = Math.max(0, b.flash - dt);
    b.ms += dt;
    if(b.echoMs>0)this.trail.moths.stepEcho(this,b,dt);
    if(this.campaign.gale&&(b.phase==='hoof'||b.phase==='burr'))this.trackJump(b);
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
      this.contact(b, chargeBurr(this, pose), true);
    }
    if (s.state === 'playing' && b.ms >= this.duration(b)) this.transition(b);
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

  wound(b,blade=false) {
    const pt = this.heart(b);
    b.hp--; b.cuts++; b.flash = 190;
    this.scene.puff(pt.x, pt.y, 0xffdc91, 10);
    sound(b.hp ? 'split' : 'release', b.anchor);
    if(blade&&b.hp>0&&this.campaign.mothlight)this.trail.moths.echo(b);
    if (!b.hp) { b.phase = 'fall'; b.ms = 0; }
    else if (b.cuts === (b.caught ? 2 : 1)) { b.phase = 'rise'; b.ms = 0; }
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
    b.hp=Math.max(0,b.hp-(follow?2:1));b.flash=190;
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
    b.phase='snag';b.ms=0;b.hp=Math.max(1,b.hp-2);b.flash=190;
    s.player.chargesBroken=(s.player.chargesBroken||0)+1;
    this.trail.observe('Charge interrupted');
    s.puff(q.x,q.y,0xffdf8c,18);
    sound('catch',q.u);earnFocus(s);
  }

  cut(hits) {
    const b = this.campaign.guardian;
    if (b?.overhaul !== 2) return super.cut(hits);
    const s = this.scene;
    if (b.lastSwing === s.swingSequence) return;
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
      if (!hits(this.cutBox(aim, b.facing))) continue;
      b.lastSwing = s.swingSequence;
      if (aim.slot === undefined) this.wound(b,true); else this.arm(b, aim.slot);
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
  }

  hide() { super.hide(); this.grove.hide(); this.trail.hide(); }
}
