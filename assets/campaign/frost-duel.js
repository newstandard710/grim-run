import {PolarShift} from './polar-shift.js?v=24a44cbc8daf';
import {Frostline} from './frostline.js?v=1ad28586d655';
import {Icefall} from './icefall.js?v=3cd1e84f5dda';
import {FrostEcho} from './frost-echo.js?v=0c5fc2dca78b';
import {PackHunt} from './pack-hunt.js?v=ec513e90a2c3';
import {IceCurl} from './ice-curl.js?v=05ecc7a9ca24';
import {FrostFlip} from './frost-flip.js?v=b489f800c593';
import {Snowball} from './snowball.js?v=7b197f6a4dbb';
import * as ice from './ice-quiver.js?v=247284102f32';
import {FrostCrown as OriginalCrown} from './frost-crown.js?v=6c2146a4f193';
import {touchesOutline} from './overhead.js?v=c7e144cc81b0';
import {CrownArt, crownPose, heartPoint, wispPoint, waveShape} from './frost-duel-art.js?v=dfcdc83bd593';

import {RimeTwins} from './rime-twins.js?v=afe31e77df33';

import {launchWheel, steerWheel, stepWheel, wheelMs, impact} from './frostwheel.js?v=da12a0775a21';

import {CrownSaw} from './crown-saw.js?v=27d616c465f1';
import {PiercingBolt} from './piercing-bolt.js?v=c4848b689022';

const sound = name => window.GRIM_ACTION_AUDIO?.play('guardian-frost-' + name);

// Earlier routes retain their solo wisps and original Crown fights.
// A new encounter carries every choice, timer and queued cast in the normal save.
export class FrostCrown extends OriginalCrown {
  constructor(campaign) {
    super(campaign);
    this.art = new CrownArt(this.scene);
    this.twins = new RimeTwins(this.scene);
    this.piercer = new PiercingBolt(this);
    this.saw = new CrownSaw(this);
    this.quiver = new ice.IceQuiver(this);
    this.snow = new Snowball(this);
    this.flip = new FrostFlip(this);
    this.curl = new IceCurl(this);
    this.pack = new PackHunt(this);
    this.echo = new FrostEcho(this);
    this.icefall = new Icefall(this);
    this.frostline = new Frostline(this);
    this.polar = new PolarShift(this);
  }

  prepare() {
    super.prepare();
    this.art.prepare();
  }

  crossing(dt) {
    if(this.scene.player.frostline)return this.frostline.step(dt);
    if(this.scene.player.icefall)return this.icefall.step(dt);
    if(this.scene.player.echo?.active)return this.echo.step(dt);
    this.echo.expire(dt);
    if(this.scene.player.pack)return this.pack.step(dt);
    if(this.scene.player.curl)return this.curl.step(dt);
    if(this.scene.player.flip)return;
    if(this.scene.player.snowball)return this.snow.step(dt);
    if (this.scene.forestRoute.twins) {
      this.twins.step(dt);
      // A rush can cross the next marker early. Let the current pair finish
      // before giving the solo wisp control of the reticle and damage clock.
      if (this.scene.player.twins || this.scene.state!=='playing') return;
    }
    super.crossing(dt);
  }

  enter() {
    delete this.scene.player.frostline;
    delete this.scene.player.twins;
    delete this.scene.player.flip;
    delete this.scene.player.curl;
    delete this.scene.player.pack;
    delete this.scene.player.echo;
    delete this.scene.player.icefall;
    delete this.scene.player.snowball;
    super.enter();
    const b = this.campaign.guardian;
    const hp = this.campaign.hard ? 9 : 7;
    Object.assign(b, {
      wispDuel: 1, hp, maxHp: hp, scrollRate: .46,
      kind: 'rake', follow: false, paired: false, fractured: false,
      returnFrom: 0, returnY: 0
    });
    this.prepare();
    sound('arrive');
  }

  duration(b) {
    const hard = this.campaign.hard;
    switch (b.phase) {
      case 'arrival': return 1100;
      case 'gather':
        if (b.cycle === 0) return 1580;
        if (b.follow) return hard ? 900 : 1240;
        return hard ? 1140 : 1360;
      case 'snowball': return this.snow.remaining();
      case 'flip': return this.flip.duration;
      case 'quiver': return ice.duration(b);
      case 'saw': return this.saw.duration;
      case 'wheel': return wheelMs;
      case 'flight': return hard ? 630 : 720;
      case 'return': return 510;
      case 'open': return hard ? 1370 : 1650;
      case 'struck': return 480;
      case 'recover': return 340;
      case 'fracture': return 1050;
      case 'fall': return 1060;
      default: return 1;
    }
  }

  cut(hits) {
    if(this.campaign.iceQuiver)ice.harvest(this.scene,hits);
  }

  cast() {
    const s=this.scene,b=this.campaign.guardian;
    if(s.graveRush||s.player.frostline||b?.polar||b?.polarArmed)return;
    if(this.campaign.icefall&&this.icefall.begin())return;
    if(this.campaign.frostEcho&&this.echo.cast())return;
    if(s.player.pack||this.pack.begin())return;
    if(s.player.curl||this.curl.begin())return;
    if(s.player.twins){
      ice.aim(s,s.player.twins);
      return this.twins.cast();
    }
    if(this.campaign.snowball&&this.snow.cut(b))return;
    if(b?.phase==='open')return this.saw.begin(b);
    if(!b?.wispDuel||!this.bound(b)||s.player.grounded===(b.kind==='halo'))return;
    const id=this.target().id;
    if(s.bullets.some(bolt=>!bolt.dead&&bolt.campaignTarget===id))return;
    launchWheel(s,b,b.kind==='halo');
  }

  steer(down) {
    steerWheel(this.scene.player.twins||this.campaign.guardian,down);
  }

  beginVolley(b) {
    if(this.campaign.piercingBolt)b.volleyHit=false;
    delete b.snowSpent;
    b.follow = false;
    b.paired = this.campaign.hard ? b.cycle > 0 : b.fractured && b.cycle % 2 === 0;
    // First teach each gesture alone. After the shell breaks, vary the leading
    // hand every four volleys. The body and the live wisp always agree.
    const order = b.fractured ? ['halo','rake','rake','halo'] : ['rake','halo'];
    b.kind = order[b.cycle % order.length];
    this.gather(b);
  }

  gather(b) {
    b.phase = 'gather';
    b.hit = false;
    sound(b.kind);
  }

  finishCast(b, reflected) {
    if (!b.hp) { b.phase = 'fall'; sound('break'); return; }
    if (b.paired && !b.follow) {
      delete b.snowSpent;
      b.follow = true;
      b.kind = b.kind === 'halo' ? 'rake' : 'halo';
      this.gather(b);
    } else {
      b.phase = reflected ? 'recover' : 'open';
      if (!reflected) sound('open');
    }
  }

  nextVolley(b) {
    b.cycle++;
    if (!b.fractured && b.hp * 2 <= b.maxHp) {
      b.fractured = true;
      b.phase = 'fracture';
      sound('fracture');
    } else this.beginVolley(b);
  }

  transition(b) {
    switch (b.phase) {
      case 'arrival':
      case 'fracture': this.beginVolley(b); break;
      case 'gather': delete b.polarArmed; b.phase = 'flight'; sound('cast'); break;
      case 'flight': this.finishCast(b, false); break;
      case 'quiver':
        b.phase=b.hp?'struck':'fall';
        if(!b.hp)sound('break');
        delete b.shards;delete b.landed;
        break;
      case 'saw': this.saw.finish(b); break;
      case 'wheel': {
        const s=this.scene,p=s.player;
        if(b.bent){
          const damage=Math.min(3,b.hp);
          b.hp-=damage;
          p.wheelDamage=(p.wheelDamage||0)+damage;
          const at=heartPoint(crownPose(this,b,1));
          s.puff(at.x,at.y,0xffcf68,17);
          s.trailCounter('wheel-hit','Frostwheel · '+damage+' damage');
          if(b.hp)sound('crack');
        }else s.trailCounter('wisp-pass','Frostwheel · missed heart');
        this.finishCast(b,true);
        if(b.phase==='recover'&&b.bent)b.phase='struck';
        break;
      }
      case 'return': {
        const at = heartPoint(crownPose(this,b,1));
        this.scene.puff(at.x,at.y,0xabf3ff,12);
        b.hp--;
        if(b.polarArmed&&b.hp){this.polar.begin(b);sound('crack');break;}
        if(this.scene.player.flip){b.phase='flip';sound('crack');break;}
        if (b.hp) sound('crack');
        this.finishCast(b, true);
        break;
      }
      case 'open':
      case 'struck':
      case 'recover': this.nextVolley(b); break;
      case 'fall': b.phase = 'cleared'; break;
    }
  }

  step(dt) {
    const b = this.campaign.guardian, s = this.scene;
    if (!b.wispDuel) return super.step(dt);
    if(b.phase==='frostline')return this.frostline.step(dt,b);
    if(b.phase==='icefall')return this.icefall.step(dt,b);
    if(b.phase==='echo')return this.echo.step(dt,b);
    this.echo.expire(dt,b);
    while (dt > 0 && b.phase !== 'cleared') {
      if(b.phase==='polar')return this.polar.step(b,dt);
      // Only the moving stone can end this parry. A miss restores the
      // full windup with both ice counters spent for this wave.
      if(b.phase==='pack'){this.pack.step(dt,b);return;}
      if(b.phase==='curl'){this.curl.step(dt,b);return;}
      if(b.phase==='flip'){b.ms+=dt;return;}
      const duration = this.duration(b), part = Math.min(dt, duration - b.ms);
      if(b.phase==='snowball'){
        // Its own clock ends at the next arch or impact, including an early shot.
        this.snow.step(part,b);
        dt-=part;
        continue;
      }
      if(b.phase==='quiver')ice.volley(this,b,part);
      else if(b.phase==='saw')this.saw.step(b,part);
      else if(b.phase==='wheel')stepWheel(s,b,part,this.wheelWisp(b));
      else b.ms += part;
      dt -= part;
      if (b.phase === 'flight' && !b.hit) {
        const p = s.player;
        const box = window.GRIM_CORE.collisionBox(p.x,s.feetY,s.lowProfile);
        const wave = waveShape(this,b,b.ms/duration);
        if (!(b.kind === 'halo' && s.clearingOverhead) && touchesOutline(box,wave.points)) {
          b.hit = true;
          if (p.invulMs <= 0 && !s.graveRush) {
            p.invulMs = window.GRIM_CONFIG.damageInvulnerabilityMs;
            if(this.campaign.piercingBolt)b.volleyHit=true;
            s.takeDamage(1,b.kind === 'halo' ? 'crown of razors' : 'raking ice');
            if (s.state !== 'playing') return;
          }
        }
      }
      if (b.ms < duration) return;
      if(b.phase==='struck')delete s.player.echo;
      b.ms = 0;
      this.transition(b);
    }
  }

  currentHeart(b) {
    return heartPoint(crownPose(this,b,b.ms/this.duration(b)));
  }

  wheelWisp(b) {
    const windup={...b,phase:'gather'};
    // Pull a late halo clear of the heart so the downward return stays visible.
    const w=wispPoint(this,windup,b.wheelAt/this.duration(windup));
    const y=this.scene.terrain.anchorAt(this.scene.player.x)-(b.wheelHigh?167:42);
    w.y+=(y-w.y)*Math.min(1,b.ms/impact);
    return w;
  }

  bound(b) { return b.phase === 'gather' && b.ms >= this.duration(b)*.32; }

  target(lockedId) {
    if(this.scene.player.frostline)return null;
    if(this.scene.player.icefall||this.scene.player.echo?.active||this.scene.player.pack||this.scene.player.snowball||this.scene.player.curl)return null;
    if (this.scene.player.twins) return this.twins.target(lockedId);
    const b = this.campaign.guardian;
    if (!b?.wispDuel) return super.target();
    const id = b.cycle + '-' + Number(b.follow);
    if (this.bound(b)) {
      return {...wispPoint(this,b,b.ms/this.duration(b)),id:'crown-wisp-' + id};
    }
    if (b.phase === 'open') {
      return {...heartPoint(crownPose(this,b,b.ms/this.duration(b))),id:'crown-heart-' + id};
    }
    return null;
  }

  strike(aim, pierced=false) {
    if(this.scene.player.frostline)return;
    if(this.scene.player.icefall||this.scene.player.echo?.active||this.scene.player.pack||this.scene.player.snowball||this.scene.player.curl)return;
    if (this.scene.player.twins) return this.twins.strike(aim);
    const b = this.campaign.guardian, s = this.scene;
    if (pierced && (!this.campaign.piercingBolt||!aim||aim.id!==this.target()?.id))return;
    if(!b&&!pierced){
      super.strike(aim);
      this.echo.offer(aim.id);
      return;
    }
    if (!b && pierced) {
      const p=s.player;
      p.wispMs=null;
      p.pierceGold=(p.pierceGold||0)+1;
      s.coinCount++;s.goldCollected++;
      s.puff(aim.x,aim.y,0xffcf68,14);
      s.trailCounter('pierce-hit','Piercing Bolt · +1 Gold');
      this.echo.offer(aim.id);
      return;
    }
    if (!b?.wispDuel) return super.strike(aim);
    if (!aim || aim.id !== this.target()?.id) return;
    if (b.phase === 'gather') {
      // Store the start of the ricochet in runner-relative coordinates. Both the
      // runner and Crown continue travelling while the wisp flies back.
      b.returnFrom = (aim.x-s.player.x)/s.width;
      b.returnY = s.terrain.anchorAt(s.player.x)-aim.y;
      b.phase = 'return';
      s.puff(aim.x,aim.y,0xc4f5ff,9);
      sound('turn');
    } else {
      const damage=Math.min(b.hp,pierced?4:2);
      b.hp-=damage;
      if(pierced){
        s.player.pierceDamage=(s.player.pierceDamage||0)+damage;
        s.trailCounter('pierce-hit','Piercing Bolt · '+damage+' damage');
      }
      b.phase = b.hp ? 'struck' : 'fall';
      ice.release(s,b);
      this.echo.offer(aim.id);
      s.puff(aim.x,aim.y,0xffc269,17);
      sound(b.hp ? 'crack' : 'break');
    }
    b.ms = 0;
  }

  render() {
    this.frostline.hide();
    this.icefallInk?.setVisible(false);
    this.flipInk?.setVisible(false);
    this.echoInk?.setVisible(false);
    this.snowInk?.setVisible(false);
    this.packInk?.setVisible(false);
    this.curlInk?.setVisible(false);
    this.quiver.draw();
    const b=this.campaign.guardian,p=this.scene.player;
    if(this.campaign.active&&p.frostline){
      this.frostline.draw(b);
      if(!b){
        super.hide();this.art.hide();this.twins.hide();
        return;
      }
    }
    if(this.campaign.active&&p.icefall){
      this.icefallInk??=this.scene.add.graphics().setDepth(12.12);
      this.icefall.draw(this.icefallInk.setVisible(true).clear(),b);
      if(!b){
        super.hide();this.art.hide();this.twins.hide();
        return;
      }
    }
    if(this.campaign.active&&p.echo&&!p.echo.queued){
      this.echoInk??=this.scene.add.graphics().setDepth(12.12);
      this.echo.draw(this.echoInk.setVisible(true).clear());
      if(!b){
        super.hide();this.art.hide();this.twins.hide();
        return;
      }
    }
    if(this.campaign.active&&p.pack){
      this.packInk??=this.scene.add.graphics().setDepth(12.12);
      this.pack.draw(this.packInk.setVisible(true).clear(),b);
      if(!b){
        super.hide();this.art.hide();this.twins.hide();
        return;
      }
    }
    if(this.campaign.active&&p.curl){
      this.curlInk??=this.scene.add.graphics().setDepth(12.12);
      this.curl.draw(this.curlInk.setVisible(true).clear(),b);
      if(!b){
        super.hide();this.art.hide();this.twins.hide();
        return;
      }
    }
    if(this.campaign.active&&(p.flip||(b&&p.flipImpact&&this.scene.elapsed-p.flipImpact.at<.36))){
      this.flipInk??=this.scene.add.graphics().setDepth(12.12);
      const g=this.flipInk.setVisible(true).clear();
      if(p.flip)this.flip.draw(g);
      else this.flip.impact(g,b);
    }
    if(this.campaign.active&&!b&&this.scene.player.flip){
      super.hide();this.art.hide();this.twins.hide();
      return;
    }
    if(this.campaign.active&&!b&&this.scene.player.snowball){
      super.hide();this.art.hide();this.twins.hide();
      this.snowInk??=this.scene.add.graphics().setDepth(7.85);
      this.snow.draw(this.snowInk.setVisible(true).clear());
      return;
    }
    if (this.campaign.active && this.scene.player.twins) {
      super.hide();
      this.art.hide();
      this.twins.draw();
      return;
    }
    this.twins.hide();
    if (!this.campaign.active || !b?.wispDuel) {
      this.art.hide();
      super.render();
      if(this.campaign.active&&this.campaign.piercingBolt&&this.scene.player.wispMs!=null)
        this.piercer.draw(this.ink);
      // At the second wisp the high diamond can push the shot label
      // behind Pause. Keep it over the wisp while the choice is open.
      if(this.campaign.active&&!b&&this.icefall.track()!=null&&this.label?.visible)
        this.label.y=this.center().y-22;
      return;
    }
    super.hide();
    this.art.draw(this,b);
    if(this.campaign.piercingBolt&&b.phase==='open')this.piercer.draw(this.art.front);
  }

  hide() { this.frostline.hide(); this.icefallInk?.setVisible(false); this.echoInk?.setVisible(false); this.packInk?.setVisible(false); this.curlInk?.setVisible(false); this.flipInk?.setVisible(false); this.snowInk?.setVisible(false); this.quiver.hide(); super.hide(); this.art.hide(); this.twins.hide(); }
}
