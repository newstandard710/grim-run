import {BasaltColossus as OriginalColossus} from './basalt-colossus.js?v=b14d9dd45e51';
import {SlabRide} from './slab-ride.js?v=eff3fe5588f2';
import {CausewayArt} from './basalt-causeway-art.js?v=a943df5ba6d2';

const clamp = t => Math.max(0, Math.min(1, t));
const mix = (a,b,t) => a+(b-a)*t;
const sound = name => window.GRIM_ACTION_AUDIO?.play('guardian-basalt-'+name);

// The road, the fingers, the elbow joint and the far shoulder are world-space
// surfaces. The camera can change size without moving a committed landing.
export class BasaltColossus extends OriginalColossus {
  constructor(campaign) {
    super(campaign);
    this.art=new CausewayArt(this);
    this.ride=new SlabRide(this);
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
      b.pass++; b.slab=0; b.oldLeft=null; b.handX=null;
      b.onArm=false; b.boarded=false; b.missed=false; b.hitPart='';
      b.double=hard && b.pass%3===0;
      b.hinge=hard && b.pass%3===2;
      b.palmHeight=b.hinge?57:[32,43,35][(b.pass-1)%3];
    } else {
      b.slab=1; b.oldLeft=b.left; b.oldRight=b.right;
    }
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
    if (!(b.phase==='bridge'||b.phase==='struck'&&b.ms<260)) return null;
    const {hand,elbow,shoulder}=this.bridge(b);
    if (x<hand.x || x>shoulder.x+38) return null;
    if (b.hinge && x>elbow.x+8 && x<elbow.x+48) return null;
    if (x<=elbow.x) return mix(hand.y,elbow.y,(x-hand.x)/(elbow.x-hand.x));
    return mix(elbow.y,shoulder.y,clamp((x-elbow.x)/(shoulder.x-elbow.x)));
  }

  groundAt(x) {
    const b=this.campaign.guardian, floor=this.floor();
    if (b.onArm && this.scene.player.grounded) return this.armY(x);
    if (b.phase==='rescue') return floor+28*(1-clamp((x-b.rescueX)/82));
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

  step(dt) {
    const b=this.campaign.guardian;
    if (!b.causeway) return super.step(dt);
    const s=this.scene, p=s.player;
    b.ms+=dt;
    if (b.onArm && p.grounded && p.y>=this.floor()-3) b.onArm=false;
    switch (b.phase) {
      case 'arrival':
        if (b.ms>=1250 && p.grounded) this.mark(b);
        break;
      case 'mark':
        if (p.x>=b.left-64) {
          b.phase='break'; b.ms=0; sound('break');
          s.puff((b.left+b.right)/2,this.floor()+3,0xeeb17f,10);
        }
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
      case 'bridge':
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
      return;
    }
    super.hide(); this.art.draw(b);
  }

  hide() { super.hide(); this.art.hide(); }
}
