import {viseTarget,startVise,moveVise,armVise,cutVise,passVise,viseDuration} from './cinder-vise.js?v=295f8b7c58be';
import {emberId,ignite,landSky} from './skyfire.js?v=a9235235ac27';
import {unhook,swingChain} from './cinder-skip.js?v=7508df876342';
import {dig,tunnel} from './ash-burrow.js?v=155c403f3bcb';
import {advanceBank,catchBank} from './bank-shot.js?v=b746dc4607a6';
import {light,burn,wildTarget} from './wildfire.js?v=93a11e230674';
import {kick,skidMs,pinTarget,settle,clearPin} from './furnace-pin.js?v=95d746f8f62e';
import {freeze,skate,clearIce,impact} from './frost-bolt.js?v=15a99760760d';
import {draftTarget,launch,cutCrest,liftMs} from './backdraft.js?v=1a33a83f27fe';
import {CinderKeeper as RoadKeeper} from './cinder-keeper.js?v=fdce2c32e282';
import {FurnaceArt, keeperPose, corePoint, flameShape, blastShapes} from './cinder-hearth-art.js?v=da18542ce4bd';

const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
const mix = (a, b, t) => a + (b-a)*t;
const hearths = [.12, .5, .88];
const destinations = [0, 2, 1, 0, 2, 0, 1, 2];
const sound = (cue, u = .5) => window.GRIM_ACTION_AUDIO?.play('guardian-cinder-' + cue, 2*u - 1);

// The roadside embers and active attempts from the previous release retain
// their original rules. All mutable furnace state fits in the guardian snapshot.
export class CinderKeeper extends RoadKeeper {
  constructor(campaign) {
    super(campaign);
    this.art = new FurnaceArt(this.scene);
  }

  prepare() { super.prepare(); this.art.prepare(); }

  bounds(b, width = this.scene.width) {
    const span = Math.min(660, width*.81, Math.max(252,width*.68-205));
    const left = b.standX - span*.37;
    return {left, span, right:left+span};
  }

  world(b, u) { const {left,span}=this.bounds(b); return left+span*u; }

  fraction(b,x) { const {left,span}=this.bounds(b); return clamp((x-left)/span,0,1); }

  hearth(b, slot) { return this.world(b,hearths[slot]); }

  cameraX(b=this.campaign.guardian, width=this.scene.width) {
    const {left,span}=this.bounds(b,width);
    const compact=width>this.scene.height && width<1000;
    const framed=left+span*.5-width*(compact?.41:.5);
    const entry=b.standX-width*window.GRIM_CONFIG.reaperXRatio;
    return b.phase==='arrival' ? mix(entry,framed,Math.min(1,b.ms/600)) : framed;
  }

  resizeArena(b, player, previousWidth, width) {
    if (!b?.hearthHunt || previousWidth===width) return;
    const old=this.bounds(b,previousWidth), next=this.bounds(b,width);
    if(b.vise){
      // Preserve the boot-to-pedal distance rather than stretching it with the room.
      const delta=player.x-(old.left+old.span*.5);
      player.x=clamp(next.left+next.span*.5+delta,next.left,next.right);
      return;
    }
    player.x=next.left+clamp((player.x-old.left)/old.span,0,1)*next.span;
  }

  enter() {
    super.enter();
    const s=this.scene, b=this.campaign.guardian, hp=this.campaign.hard?8:6;
    Object.assign(b,{hearthHunt:1,arena:true,standX:s.player.x,facing:1,hp,maxHp:hp,
      source:2,destination:0,via:-1,hot:-1,landing:hearths[2],quenched:false,
      blastHit:false,hotHit:false,hitValue:0});
    s.coins=[]; s.souls=[];
    if(this.campaign.coalJuggle)s.ui.runNotice('pickup-notice','');
    this.prepare(); s.ui.setArena(true);
    s.cameraX=this.cameraX(); s.syncWorldScroll();
    sound('arrive', hearths[b.source]);
  }

  move(dt) {
    const b=this.campaign.guardian, s=this.scene, direction=s.ui.arenaDirection;
    if(b.vise)return moveVise(this,b,dt);
    if(b.phase==='ravens'){
      // Drift to the centre so either wing stays visible at the edge of a grate.
      const delta=this.world(b,.5)-s.player.x;
      s.player.x+=Math.sign(delta)*Math.min(Math.abs(delta),this.bounds(b).span*dt*1.6);
      if(direction)b.facing=direction;
      return;
    }
    if (!direction || b.phase==='fireline' || b.phase==='sky' || b.phase==='burrow' || b.phase==='fall' || b.phase==='cleared') return;
    const {left,right,span}=this.bounds(b);
    const previousX=s.player.x;
    b.facing=direction;
    s.player.x=clamp(s.player.x+direction*clamp(span*1.05,270,500)*dt,left,right);
    if(b.phase==='open'&&b.pinReady)kick(this,b,corePoint(this,b),previousX);
  }

  duration(b) {
    const hard=this.campaign.hard;
    switch (b.phase) {
      case 'arrival': return 1280;
      case 'stoke': return b.cycle===0?1100:hard?810:950;
      case 'carry': return (hard?1240:1480)+(b.via>=0?580:0);
      case 'vise': return viseDuration(this,b);
      case 'viseImpact': return 530;
      case 'fireline': return 320;
      case 'ravens': return 360; // Keeper rises as the first bird enters.
      case 'skate': return 3710; // Two sweeps. An actual crossing ends this phase.
      case 'ricochet': return 320;
      case 'juggle': return hard?1310:1490;
      case 'spike': return 240;
      case 'latch': return hard?700:890;
      case 'blast': return 650;
      case 'lift': return liftMs;
      case 'skid': return skidMs;
      case 'pin': return hard?540:680;
      case 'pinFlight': return 650;
      case 'surface': return 380;
      case 'open': return b.quenched?2350:hard?1510:1780;
      case 'struck': return 390;
      case 'withdraw': return 510;
      case 'fall': return 1280;
      default: return 1;
    }
  }

  // The coal leaves the Keeper's hands, strikes the intervening grate on a
  // banked throw, and finally settles on a different, visibly opening hearth.
  coal(b) {
    const t=clamp(b.ms/this.duration(b),0,1), source=this.hearth(b,b.source);
    const dest=this.hearth(b,b.destination), middle=b.via<0?dest:this.hearth(b,b.via);
    const dir=Math.sign(middle-source);
    const throwPose=keeperPose(this,b,'throw');
    const handX=throwPose.x+dir*throwPose.size*.36;
    const handH=throwPose.size*.57;
    let x,h;
    if (t<.23) {
      const u=t/.23;
      x=mix(handX,mix(source,middle,.32),u);
      h=mix(handH,25,u)+24*Math.sin(Math.PI*u);
    } else if (b.via>=0 && t<.55) {
      const u=(t-.23)/.32;
      x=mix(mix(source,middle,.32),middle,u);h=25+14*Math.sin(Math.PI*u);
    } else {
      const u=b.via>=0?(t-.55)/.45:(t-.23)/.77;
      x=mix(b.via>=0?middle:mix(source,dest,.32),dest,u);
      h=mix(25,44,u)+(b.via>=0?50:20)*Math.sin(Math.PI*u);
    }
    return {x,y:this.scene.terrain.anchorAt(x)-h};
  }

  // The first bat sends the coal to the farther grate. The second sends it
  // across the room. Store the contact in arena coordinates for rotation.
  flight(b,t=clamp(b.ms/this.duration(b),0,1)) {
    const spike=b.phase==='spike', u=spike?t*t:1-(1-t)**2;
    const x=this.world(b,mix(b.coalStart,b.landing,u));
    const h=spike?mix(b.coalHeight,18,u):mix(b.coalHeight,18,t)+4*t*(1-t)*(133-b.coalHeight*.5);
    return {x,y:this.scene.terrain.anchorAt(x)-h};
  }

  // Leave enough space for the cutting edge to sweep through the ring.
  stance(b) {
    return this.hearth(b,b.destination)+(b.destination===0?1:-1)*Math.min(76,this.bounds(b).span*.29);
  }

  nearGrate(b) {
    const span=this.bounds(b).span;
    return Math.abs(this.scene.player.x-this.hearth(b,b.destination))<=Math.min(110,span*.35);
  }

  // Keep the warning visible until the whole stance clears the grate.
  overHotGrate(b) {
    if(!(b.hot>=0))return false;
    const s=this.scene,r=flameShape(this,b);
    const player=window.GRIM_CORE.collisionBox(s.player.x,s.feetY,s.lowProfile);
    return player.x<r.x+r.width && player.x+player.width>r.x;
  }

  canBat(b) {
    if(!this.campaign.coalJuggle||this.scene.graveRush)return false;
    const t=b.ms/this.duration(b);
    if(b.phase==='carry')return t>=.16&&t<.86;
    return b.phase==='juggle'&&t>=.6&&this.nearGrate(b);
  }

  // With the stick released, turn into the cut. A held direction always wins.
  faceCoal(b) {
    if(b.phase==='vise')return armVise(this,b);
    if(this.scene.ui.arenaDirection)return;
    if(this.campaign.wildfire&&b.phase==='latch'&&this.scene.player.sliding){
      b.facing=this.hearth(b,b.destination)<this.scene.player.x?-1:1;
      return;
    }
    if(!this.canBat(b))return;
    const a=b.phase==='carry'?this.coal(b):this.flight(b);
    b.facing=a.x<this.scene.player.x?-1:1;
  }

  bat(b,hits) {
    const s=this.scene, p=s.player;
    if(!this.canBat(b)||b.coalSwing===s.swingSequence)return;
    const a=b.phase==='carry'?this.coal(b):this.flight(b);
    const x=b.facing===-1?2*p.x-a.x:a.x;
    if(!hits({x:x-19,y:a.y-19,width:38,height:38}))return;
    b.coalSwing=s.swingSequence;
    b.bats=(b.bats||0)+1;
    b.coalStart=this.fraction(b,a.x);
    b.coalHeight=s.terrain.anchorAt(a.x)-a.y;
    b.hot=-1;
    b.via=-1;
    b.ms=0;
    if(b.bats<3){
      b.destination=b.coalStart<.5?2:0;
      b.phase='juggle';
      window.GRIM_ACTION_AUDIO?.play(b.bats===1?'coal-pop':'coal-rise',2*b.coalStart-1);
    }else{
      b.phase='spike';
      sound('cast',b.coalStart);
    }
    b.landing=hearths[b.destination];
    s.puff(a.x,a.y,b.bats===1?0xabffe3:0xffd676,9);
  }

  landCoal(b) {
    // Dropping the first volley gives the Keeper its eruption back. Once
    // the coal cracks, damage is committed only on impact with the grate.
    if(b.bats===1){
      this.clearJuggle(b);
      b.phase='blast';sound('vent',b.landing);
      return;
    }
    const s=this.scene,p=s.player,x=this.world(b,b.landing);
    b.hitValue=Math.min(b.hp,b.bats===3?3:1);
    b.hp-=b.hitValue;
    p.juggleDamage=(p.juggleDamage||0)+b.hitValue;
    b.phase=b.hp?'struck':'fall';
    s.puff(x,s.terrain.anchorAt(x)-18,0xffd676,18);
    window.GRIM_ACTION_AUDIO?.play('coal-smash',2*b.landing-1);
    if(!b.hp)sound('fall',b.landing);
  }

  clearJuggle(b) {
    delete b.bats;delete b.coalSwing;delete b.coalStart;delete b.coalHeight;
  }

  nextThrow(b) {
    const previous=b.destination;
    b.cycle++;
    b.destination=destinations[b.cycle%destinations.length];
    // A redirected coal can finish on the next scripted destination.
    if(b.destination===previous)b.destination=(previous+1)%3;
    delete b.lineTried;delete b.ravenTried;delete b.skyTried;delete b.skyHit;delete b.skipResult;delete b.burrowResult;delete b.bankTried;
    this.clearJuggle(b);clearIce(b);clearPin(b);
    b.source=3-previous-b.destination;
    b.hot=this.campaign.hard?previous:-1;
    b.via=b.hp<=b.maxHp/2 && b.cycle%2===0 ? previous : -1;
    delete b.crestOffset;delete b.crestDamage;delete b.crestBreakMs;
    b.hotHit=false; b.blastHit=false; b.hitValue=0; b.quenched=false;
  }

  transition(b) {
    switch (b.phase) {
      case 'arrival': b.phase='stoke'; sound('bell', hearths[b.source]); break;
      case 'stoke': b.phase='carry'; sound('cast', hearths[b.source]); break;
      case 'vise': passVise(this,b); break;
      case 'viseImpact':
        delete b.vise;
        if(!b.hp){b.phase='fall';sound('fall',b.landing);}
        else {this.nextThrow(b);b.phase='withdraw';}
        break;
      case 'juggle': case 'spike': this.landCoal(b); break;
      case 'skid': case 'pin': case 'pinFlight': settle(this,b); break;
      case 'ricochet': impact(this,b); break;
      case 'carry': b.phase='latch'; b.landing=hearths[b.destination]; sound('catch', b.landing); break;
      case 'latch': b.phase='blast'; sound('vent', b.landing); break;
      case 'blast': case 'surface': b.phase='open'; sound('open', b.landing); break;
      case 'lift': case 'open': case 'struck':
        this.nextThrow(b); b.phase='withdraw'; break;
      case 'withdraw': b.phase='stoke'; sound('bell', hearths[b.source]); break;
      case 'fall': b.phase='cleared'; break;
    }
  }

  damage(shapes, reason) {
    const s=this.scene, p=s.player;
    if (p.invulMs>0 || s.graveRush) return false;
    const box=window.GRIM_CORE.collisionBox(p.x,s.feetY,s.lowProfile);
    if (!shapes.some(shape=>window.GRIM_CORE.overlaps(shape,box))) return false;
    if (s.blockFireHit()) return true;
    p.invulMs=window.GRIM_CONFIG.damageInvulnerabilityMs;
    s.takeDamage(1,reason);
    return true;
  }

  step(dt) {
    const b=this.campaign.guardian;
    if (!b.hearthHunt) return super.step(dt);
    if(b.phase==='fireline'){b.ms+=dt;return this.line.step(dt);}
    if(b.phase==='ravens'){b.ms+=dt;return this.ravens.step(dt);}
    if(b.phase==='sky')return landSky(this,b);
    if(b.phase==='skip'){
      b.ms+=dt;
      return swingChain(this,b,dt);
    }
    if(b.phase==='burrow'){
      b.ms+=dt;
      return tunnel(this,b,dt);
    }
    if(b.phase==='bank'){
      b.ms+=dt;
      return advanceBank(this,b);
    }
    if(b.phase==='wildfire'){
      b.ms+=dt;
      return burn(this,b);
    }
    if(b.phase==='skate'){
      b.ms+=dt;
      skate(this,b);
      return;
    }
    while (dt>0 && b.phase!=='cleared') {
      const span=this.duration(b), amount=Math.min(dt,span-b.ms);
      const before = b.ms;
      b.ms+=amount; dt-=amount;
      if (b.phase==='carry' && b.via>=0 && before<span*.55 && b.ms>=span*.55)
        sound('relay', hearths[b.via]);
      if (b.hot>=0 && !b.hotHit && (b.phase==='carry'||b.phase==='latch'))
        b.hotHit=this.damage([flameShape(this,b)],'burning hearth');
      if (b.phase==='blast' && !b.blastHit)
        b.blastHit=this.damage(blastShapes(this,b),'hearth eruption');
      if (this.scene.state!=='playing' || b.ms<span) return;
      b.ms=0; this.transition(b);
    }
  }

  target(lock) {
    const b=this.campaign.guardian;
    if (!b?.hearthHunt) return super.target(lock);
    if(b.phase==='open'&&this.campaign.cinderVise)return viseTarget(this,b,lock,keeperPose(this,b));
    if (b.phase==='wildfire')return wildTarget(this,b,lock);
    if (b.phase==='pin'||b.phase==='pinFlight')return pinTarget(this,b,lock);
    if (b.phase==='blast') return draftTarget(this,lock);
    if (b.phase!=='carry') return null;
    return {...this.coal(b),kind:'ember',id:emberId(this,b,'keeper-coal-'+b.cycle,lock)};
  }

  strike(aim) {
    const b=this.campaign.guardian;
    if (!b?.hearthHunt) return super.strike(aim);
    if (!aim || aim.id!==this.target(aim.id)?.id) return;
    if(b.phase==='open')return startVise(this,b,aim);
    if(b.phase==='wildfire'){b.wildBurn=b.ms;return;}
    if(b.phase==='pin'||b.phase==='pinFlight')return settle(this,b,true);
    if(aim.id.startsWith('sky-'))return ignite(this,b,aim);
    if(aim.id.startsWith('ice-'))return freeze(this,b,aim);
    if (b.phase==='blast') {
      const s=this.scene,p=s.player;
      // A close shot blows the crown toward the room. From farther away
      // it hangs over its grate. Moving after impact can still miss it.
      const dir=b.destination===2?-1:b.destination===0?1:b.facing;
      b.crestOffset=Math.abs(p.x-aim.x)<44?dir*72:0;
      if(!s.ui.arenaDirection)b.facing=aim.x+b.crestOffset<p.x?-1:1;
      launch(s,aim);
      this.draftHit(b,1,'lift');
      return;
    }
    if(this.campaign.furnacePin)b.pinReady=true;
    b.landing=this.fraction(b,aim.x); b.quenched=true; b.phase='surface'; b.ms=0;
    this.scene.puff(aim.x,aim.y,0xb1efe8,14); sound('quench', b.landing);
  }

  draftHit(b,n,next) {
    const p=this.scene.player;
    b.hitValue=Math.min(b.hp,n);
    b.hp-=b.hitValue;
    b.crestDamage=(b.crestDamage||0)+b.hitValue;
    p.ashDamage=(p.ashDamage||0)+b.hitValue;
    b.phase=b.hp?next:'fall';b.ms=0;
    if(n===2)window.GRIM_ACTION_AUDIO?.play('draft-split');
    if(!b.hp||n===2)sound(b.hp?'break':'fall',b.landing);
  }

  cut(hits) {
    const b=this.campaign.guardian, s=this.scene;
    if (!b?.hearthHunt) return super.cut(hits);
    if(b.phase==='vise')return cutVise(this,b,hits);
    if(b.phase==='stoke'&&(unhook(this,b,hits)||dig(this,b,hits)||catchBank(this,b,4,hits)))return;
    if(b.phase==='carry'||b.phase==='juggle')return this.bat(b,hits);
    if(b.phase==='lift'){
      if(cutCrest(this,b,hits))this.draftHit(b,2,'struck');
      return;
    }
    const catchCoal=b.phase==='latch';
    if (!catchCoal && b.phase!=='open') return;
    const core=catchCoal?{x:this.hearth(b,b.destination),y:s.terrain.anchorAt(this.hearth(b,b.destination))-44}
      :corePoint(this,b);
    // Scythe artwork exports right-facing contact boxes. Reflect the target
    // into that space when the Reaper has turned toward a hearth on the left.
    const x=b.facing===-1?2*s.player.x-core.x:core.x;
    if (!hits({x:x-19,y:core.y-17,width:38,height:34})) return;
    if(catchCoal&&this.campaign.wildfire&&s.player.grounded&&s.player.sliding&&!s.graveRush)
      return light(this,b,4);
    b.hitValue=catchCoal?2:1; b.hp=Math.max(0,b.hp-b.hitValue);
    b.phase=b.hp?'struck':'fall'; b.ms=0;
    s.puff(core.x,core.y,catchCoal?0xffdf84:0xffae5b,catchCoal?18:12);
    sound(b.hp?'break':'fall', this.fraction(b,core.x));
  }

  render() {
    const b=this.campaign.guardian;
    if (!this.campaign.active || !b?.hearthHunt) {
      this.art.hide(); return super.render();
    }
    super.hide(); this.art.draw(this,b);
  }

  hide() { super.hide(); this.art.hide(); }
}
