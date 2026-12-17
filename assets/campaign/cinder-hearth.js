import {draftTarget,launch,cutCrest,liftMs} from './backdraft.js?v=1a33a83f27fe';
import {CinderKeeper as RoadKeeper} from './cinder-keeper.js?v=4fa19dfddc56';
import {FurnaceArt, keeperPose, corePoint, flameShape, blastShapes} from './cinder-hearth-art.js?v=7eb7986ae2d8';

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
    player.x=next.left+clamp((player.x-old.left)/old.span,0,1)*next.span;
  }

  enter() {
    super.enter();
    const s=this.scene, b=this.campaign.guardian, hp=this.campaign.hard?8:6;
    Object.assign(b,{hearthHunt:1,arena:true,standX:s.player.x,facing:1,hp,maxHp:hp,
      source:2,destination:0,via:-1,hot:-1,landing:hearths[2],quenched:false,
      blastHit:false,hotHit:false,hitValue:0});
    s.coins=[]; s.souls=[];
    this.prepare(); s.ui.setArena(true);
    s.cameraX=this.cameraX(); s.syncWorldScroll();
    sound('arrive', hearths[b.source]);
  }

  move(dt) {
    const b=this.campaign.guardian, s=this.scene, direction=s.ui.arenaDirection;
    if (!direction || b.phase==='fall' || b.phase==='cleared') return;
    const {left,right,span}=this.bounds(b);
    b.facing=direction;
    s.player.x=clamp(s.player.x+direction*clamp(span*1.05,270,500)*dt,left,right);
  }

  duration(b) {
    const hard=this.campaign.hard;
    switch (b.phase) {
      case 'arrival': return 1280;
      case 'stoke': return b.cycle===0?1100:hard?810:950;
      case 'carry': return (hard?1240:1480)+(b.via>=0?580:0);
      case 'latch': return hard?700:890;
      case 'blast': return 650;
      case 'lift': return liftMs;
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

  nextThrow(b) {
    const previous=b.destination;
    b.cycle++;
    b.destination=destinations[b.cycle%destinations.length];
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
    if (b.phase==='blast') return draftTarget(this,lock);
    if (b.phase!=='carry') return null;
    return {...this.coal(b),kind:'ember',id:'keeper-coal-'+b.cycle};
  }

  strike(aim) {
    const b=this.campaign.guardian;
    if (!b?.hearthHunt) return super.strike(aim);
    if (!aim || aim.id!==this.target(aim.id)?.id) return;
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
