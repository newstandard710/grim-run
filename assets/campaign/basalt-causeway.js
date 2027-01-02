import {BasaltColossus as OriginalColossus} from './basalt-colossus.js?v=b14d9dd45e51';
import {MeteorHammer} from './meteor-hammer.js?v=9ff222d7f371';
import {DeathKnell} from './death-knell.js?v=49b890c1c09c';
import {SlabRide} from './slab-ride.js?v=0d39f01353f8';
import {TitanFeint} from './titan-feint.js?v=dd78c940646d';
import {AnvilRun} from './anvil-run.js?v=5abb6d42b65d';
import {CausewayArt} from './basalt-causeway-art.js?v=ae83b2fc45d0';

const clamp = t => Math.max(0, Math.min(1, t));
const mix = (a,b,t) => a+(b-a)*t;
const faultSound = name => window.GRIM_ACTION_AUDIO?.play('fault-'+name);
const sound = name => window.GRIM_ACTION_AUDIO?.play('guardian-basalt-'+name);

// The road, the fingers, the elbow joint and the far shoulder are world-space
// surfaces. The camera can change size without moving a committed landing.
export class BasaltColossus extends OriginalColossus {
  constructor(campaign) {
    super(campaign);
    this.art=new CausewayArt(this);
    this.ride=new SlabRide(this);
    this.knell=new DeathKnell(this);
    this.hammer=new MeteorHammer(this);
    this.anvil=new AnvilRun(this);
    this.titan=new TitanFeint(this);
  }

  prepare() { this.art.prepare(); }

  enter() {
    super.enter();
    const s=this.scene, b=this.campaign.guardian;
    const maxHp=this.campaign.hard?7:5;
    Object.assign(b,{
      causeway:1, origin:s.player.x, hp:maxHp, maxHp, pass:0, slab:0,
      double:false, hinge:false, palmHeight:32, onArm:false, boarded:false,
      missed:false, hitPart:'', scrollRate:.51, left:null, oldLeft:null, handX:null
    });
    this.prepare();
    sound('arrive');
  }

  mark(b,second=false) {
    const x=this.scene.player.x, hard=this.campaign.hard;
    if (!second) {
      if(b.anvil){
        delete b.anvil;delete b.anvilHits;delete b.firstRivet;delete b.impactAt;
      }
      b.pass++; b.slab=0; b.oldLeft=null; b.handX=null;
      b.onArm=false; b.boarded=false; b.missed=false; b.hitPart='';
      b.double=hard && b.pass%3===0;
      b.hinge=hard && b.pass%3===2;
      b.palmHeight=b.hinge?57:[32,43,35][(b.pass-1)%3];
    } else {
      b.slab=1; b.oldLeft=b.left; b.oldRight=b.right;
    }
    // The first split in a pair still has to be crossed.
    b.brace=this.campaign.faultLine&&(!b.double||second)?'intact':null;
    b.ramp=false; b.slipped=false; b.lift=0;
    b.markX=x;
    b.left=x+(second?161:[179,193,184][(b.pass-1)%3]);
    b.right=b.left+(second?61:[65,75,68][(b.pass-1)%3]);
    b.phase='mark'; b.ms=0; b.scrollRate=hard?.58:.54;
    sound(second?'aftershock':'wind');
  }

  plant(b) {
    const x=this.scene.player.x;
    b.plantX=x; b.handX=x+(b.hinge?127:119);
    b.elbowX=b.handX+116;
    b.shoulderX=b.elbowX+97;
    b.phase='plant'; b.ms=0; b.scrollRate=.48;
    sound('plant');
  }

  floor() { return this.scene.terrain.anchorAt(this.campaign.guardian.origin); }

  // Once a pass is locked the giant plants its hand and the Reaper overtakes
  // it. The running surface is shared by the renderer and the landing sweep.
  bridge(b) {
    const floor=this.floor(), reach=clamp((this.scene.player.x-b.handX)/190);
    const lift=reach*13;
    return {
      hand:{x:b.handX,y:floor-b.palmHeight},
      elbow:{x:b.elbowX,y:floor-68-lift},
      shoulder:{x:b.shoulderX,y:floor-79-lift}
    };
  }

  armY(x) {
    const b=this.campaign.guardian;
    if (b.ramp || b.anvil || !(b.phase==='bridge'||b.phase==='struck'&&b.ms<260)) return null;
    const {hand,elbow,shoulder}=this.bridge(b);
    if (x<hand.x || x>shoulder.x+38) return null;
    if (b.hinge && x>elbow.x+8 && x<elbow.x+48) return null;
    if (x<=elbow.x) return mix(hand.y,elbow.y,(x-hand.x)/(elbow.x-hand.x));
    return mix(elbow.y,shoulder.y,clamp((x-elbow.x)/(shoulder.x-elbow.x)));
  }

  groundAt(x) {
    const b=this.campaign.guardian, floor=this.floor();
    if (b.feint) return this.scene.player.y;
    if (b.onArm && this.scene.player.grounded) return this.armY(x);
    if (b.phase==='rescue') return floor+28*(1-clamp((x-b.rescueX)/82));
    if(b.ramp && x>=b.left)return this.deck(b,x);
    const broken=b.left!=null && b.phase!=='mark' && x>=b.left && x<b.right;
    const previous=b.oldLeft!=null && x>=b.oldLeft && x<b.oldRight;
    return broken||previous?null:floor;
  }

  // One-way support lets a missed board pass beneath the lifted fingers.
  // A jump at the hinged upper arm lands using the same test as the first one.
  armLanding(fromX,toX,fromY,toY) {
    const end=this.armY(toX);
    if (end===null || toY<end-1 || fromY>(this.armY(fromX)??end)+3) return null;
    const b=this.campaign.guardian;
    if (!b.boarded) sound('board');
    b.boarded=true; b.onArm=true;
    return end;
  }

  catchFall(b) {
    const s=this.scene, p=s.player;
    b.phase='rescue'; b.ms=0; b.missed=true; b.rescueX=p.x; b.onArm=false;
    p.y=this.floor()+28; p.grounded=true; p.onSoulPlatform=false; p.velocityY=0;
    p.jumpHeld=false; p.jumpsUsed=0; p.airJumpUsed=false; p.coyoteMs=0;
    s.puff(p.x,p.y,0xffa45d,8);
    sound('rescue');
    if (p.invulMs<=0) {
      p.invulMs=window.GRIM_CONFIG.damageInvulnerabilityMs;
      s.takeDamage(1,'collapsed causeway');
    }
  }

  // Both the painted incline and the boot sweep follow the broken plate.
  // Only the leading edge rises. Its stone base never opens into a pit.
  deck(b,x) { return this.floor()-56*b.lift*clamp((x-b.left)/132); }

  latch(b) { return {x:b.left-32,y:this.floor()-42}; }

  // A high hand on Hard sweeps later. Use distance along the causeway so
  // slowing time or rotating the phone keeps the fist on the same path.
  guard(b) {
    const dx=this.scene.player.x-b.sweepX;
    const t=clamp((dx+154)/68);
    const x=b.sweepX-Math.min(36,Math.max(-86,dx))*.84;
    return {x:mix(b.left+14,x,t), y:mix(this.floor()-12,this.deck(b,this.scene.player.x)-61-11*clamp((dx+31)/26),t)-29*Math.sin(t*Math.PI)};
  }

  heart(b) {
    return {x:b.sweepX+190,y:this.floor()-109};
  }

  sweep(b) {
    const s=this.scene,p=s.player,d=p.x-b.sweepX;
    b.lift=clamp((b.ms-112)/235);
    if(!b.warned&&d>=-88){b.warned=true;faultSound('sweep');}
    if(!b.slipped&&d>=-17){
      // Stay beneath the whole gauntlet. A block only loses this opening.
      if(!p.grounded||!p.sliding||s.graveRush){
        b.phase='recover';b.ms=0;b.missed=true;
        s.puff(p.x+15,p.y-54,0xff9454,7);sound('knock');return;
      }
      if(d>=17){b.slipped=true;faultSound('open');}
    }
    if(p.x>this.heart(b).x){
      b.phase='recover';b.ms=0;b.missed=true;
    }
  }

  counter(b,hits) {
    const s=this.scene,p=s.player;
    if(!p.grounded||s.graveRush)return;
    const core=b.slipped,t=core?this.heart(b):this.guard(b);
    if(!core&&(p.sliding||p.x<b.sweepX-86))return;
    if(!hits({x:t.x-18,y:t.y-19,width:core?36:46,height:core?38:44}))return;
    const damage=Math.min(b.hp,core?3:1);
    b.hp-=damage;p.faultDamage=(p.faultDamage||0)+damage;
    b.hitPart=core?'heart':'guard';b.impactX=t.x;b.impactY=t.y;b.lastHit=damage;
    b.phase=b.hp?'struck':'fall';b.ms=0;b.scrollRate=b.hp?.42:.31;
    s.puff(t.x,t.y,core?0xffe79a:0x89ffde,core?17:9);
    if(core)faultSound('break');
    if(!b.hp||!core)sound(b.hp?'knock':'fall');
  }

  step(dt) {
    const b=this.campaign.guardian;
    if (!b.causeway) return super.step(dt);
    const s=this.scene, p=s.player;
    b.ms+=dt;
    if(b.ramp&&b.phase!=='ramp')b.lift=Math.max(0,b.lift-dt/400);
    if (b.onArm && p.grounded && p.y>=this.floor()-3) b.onArm=false;
    switch (b.phase) {
      case 'arrival':
        if (b.ms>=1250 && p.grounded) this.mark(b);
        break;
      case 'mark':
        if (p.x>=b.left-64) {
          if(b.brace==='cut'){
            b.phase='ramp';b.ramp=true;b.ms=0;b.warned=false;
            b.sweepX=b.left+(b.hinge?168:132);b.scrollRate=this.campaign.hard?.55:.50;
            sound('plant');break;
          }
          b.phase='break'; b.ms=0; sound('break');
          s.puff((b.left+b.right)/2,this.floor()+3,0xeeb17f,10);
        }
        break;
      case 'ramp':
        this.sweep(b);
        break;
      case 'break':
        if (p.y>this.floor()+15) this.catchFall(b);
        else if (p.x>b.right+4 && p.grounded) {
          if (b.double && !b.slab) this.mark(b,true);
          else this.plant(b);
        }
        break;
      case 'plant':
        if (p.x>=b.handX-60) { b.phase='bridge'; b.ms=0; }
        break;
      case 'feint':
        this.titan.step(b,dt);
        break;
      case 'anvil':
        this.anvil.step(b);
        break;
      case 'bridge':
        if(this.campaign.anvilRun&&this.anvil.enter(b))break;
        if (p.x>b.shoulderX+42 || !b.boarded && p.x>b.elbowX+4 && p.grounded) {
          b.phase='recover'; b.ms=0; b.missed=true;
        }
        break;
      case 'struck':
        if (b.ms>=520) { b.phase='recover'; b.ms=0; }
        break;
      case 'rescue': case 'recover':
        if (b.ms>=(b.phase==='rescue'?1120:830) && p.grounded) this.mark(b);
        break;
      case 'fall':
        if (b.ms>=1420) b.phase='cleared';
        break;
    }
  }

  // The first bronze pin offers a quick single hit. Stay on the arm and the
  // stone shoulder exposes its much larger gold keystone above the far ledge.
  targetPart(b,part) {
    const {elbow,shoulder}=this.bridge(b);
    return part==='shoulder' ? {x:shoulder.x+17,y:shoulder.y-41}
      : {x:elbow.x-11,y:elbow.y-22};
  }

  cut(hits) {
    const b=this.campaign.guardian;
    if (!b?.causeway) return super.cut(hits);
    if(b.phase==='mark'&&b.brace==='intact'&&this.scene.player.stackEdge==null){
      const s=this.scene,p=s.player,t=this.latch(b);
      if(p.grounded&&!p.sliding&&!s.graveRush&&hits({x:t.x-14,y:t.y-21,width:28,height:42})){
        b.brace='cut';s.puff(t.x,t.y,0x8bffdf,10);faultSound('snap');
      }
      return;
    }
    if(b.phase==='ramp')return this.counter(b,hits);
    if (b.phase!=='bridge' || !b.onArm) return;
    const p=this.scene.player, high=p.x>=b.elbowX+(b.hinge?45:5);
    // On a broken joint the runner must make the far landing. A slash from
    // the lower deck or up through the bridge cannot damage the keystone.
    if (high && b.hinge && !p.grounded) return;
    const part=high?'shoulder':'elbow', t=this.targetPart(b,part);
    if (!hits({x:t.x-15,y:t.y-17,width:30,height:34})) return;
    b.hp=Math.max(0,b.hp-(high?2:1)); b.hitPart=part;
    b.phase=b.hp?'struck':'fall'; b.ms=0; b.scrollRate=b.hp?.42:.31;
    this.scene.puff(t.x,t.y,high?0xffe59a:0xdba079,high?15:9);
    sound(b.hp?(high?'keystone':'knock'):'fall');
  }

  render() {
    const b=this.campaign.guardian;
    if (!this.campaign.active) { this.hide(); return; }
    if (!b?.causeway) {
      this.art.hide();
      if (b) super.prepare();
      super.render();
      if(!b&&this.campaign.slabRide)this.ride.draw(this.ink,null);
      if(!b&&this.campaign.deathKnell)this.knell.draw(this.ink,null);
      if(!b&&this.campaign.meteorHammer)this.hammer.draw(this.ink);
      return;
    }
    super.hide(); this.art.draw(b);
  }

  hide() { super.hide(); this.art.hide(); }
}
