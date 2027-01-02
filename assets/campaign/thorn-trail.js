import {WraithLoop} from './wraith-loop.js?v=63c667c5787e';
import {BurrBilliards} from './burr-billiards.js?v=c80463895244';
import {ShellFlip} from './shell-flip.js?v=d686ea3c497d';
import {ShellSpike} from './shell-spike.js?v=d5150fc88921';
import {OwlFlight} from './owl-flight.js?v=fcce90589e03';
import {WallKick} from './wall-kick.js?v=43ff55aac5c3';
import {stepWindow,timeStep} from './time-step.js?v=194e14488b0b';
import {TimeCast} from './time-cast.js?v=16895ba3f46a';
import {DiveSlide} from './dive-slide.js?v=e0ff69368c54';
import {BoulderRush} from './boulder-rush.js?v=8418ebb7c243';
import {GoldBraid} from './gold-braid.js?v=151ca558975a';
import {RootBridge} from './root-bridge.js?v=9a7b6c15731e';
import {Timberfall} from './timberfall.js?v=2332920038e3';
import {BurrBounce} from './burr-bounce.js?v=a480a01aeeac';
import {dropThorn} from './thorn-pendulum.js?v=915bff2c0848';
// The point of contact is the gold knot, just like the seed carried by the stag.
// Distance drives the drop and rolling seed, including during Death's Delay.
// The thrown seed, blade and jump use the player's clock.
import {chase,shardCue} from './shard-chase.js?v=77e6b295404c';
import {TrunkSplit} from './trunk-split.js?v=6f5090711867';
import {BranchSpring} from './branch-spring.js?v=0347a8de99bf';
import {MossRun} from './moss-run.js?v=13e641882181';
import {TimberKick} from './timber-kick.js?v=01b0508ea7ce';
import {Backcut} from './backcut.js?v=f8ec1841f58f';
import {BurrGuard} from './burr-guard.js?v=a170df1531e5';
import {CloseShave} from './close-shave.js?v=e28b84b4fe82';
import {HeartReap} from './heart-reap.js?v=dcc47738f949';
import {HareStep} from './hare-step.js?v=19adf709078c';
import {ScytheBite} from './scythe-bite.js?v=d88f1fc419cd';
import {LeafSail} from './leaf-sail.js?v=94eb6b87e678';
import {ReapingWave} from './reaping-wave.js?v=312e93e52bb5';
import {VineSwing,drawVines} from './vine-swing.js?v=87799b5937bf';
import {VineLash} from './vine-lash.js?v=69410b5ce269';
import {offerThread,tickThread,threadInput,cutThread,rideThread,threadCue,drawThread} from './last-thread.js?v=316580f9b6dc';
import {vaultReady,vaultJump,vaultContact,vaultFlight,vaultPace,drawVault} from './thorn-vault.js?v=1583db90dc56';
import {RootRush} from './root-rush.js?v=b08f04284e29';
import {GhostStag} from './ghost-stag.js?v=8c9313177346';
import {Mothlight} from './mothlight.js?v=be36f7c773a3';
import {Gale} from './gale.js?v=85f8a7ee2590';
import {Canopy} from './canopy.js?v=ee9b775aea70';

const clamp = t => Math.max(0, Math.min(1,t));
const ease = t => clamp(t)**2*(3-2*clamp(t));
const play = cue => window.GRIM_ACTION_AUDIO?.play(cue);
const gold=0xffcc6d, light=0xfff2cb, deep=0x30211e, ice=0xa8f9ee;
const focusDuration=780, storedDuration=1300;
const focusSpeed=.48;
const trailArt='forest-grove';

function diamond(g,x,y,r,ready) {
  for(const [width,color] of [[5,deep],[2,ready?light:gold]]) {
    g.lineStyle(width,color,1).beginPath().moveTo(x-r,y).lineTo(x,y-r)
      .lineTo(x+r,y).lineTo(x,y+r).closePath().strokePath();
  }
  g.fillStyle(ready?light:gold).fillTriangle(x-4,y-3,x+4,y-3,x,y+5);
}

export function earnFocus(s) {
  play('thorn-split');
  if(s.campaign.manualFocus)s.campaign.encounter.trail.bank();
  else if(s.campaign.focusEnabled)s.player.focusMs=focusDuration;
}

export class ThornTrail {
  constructor(scene) {
    this.s=scene;
    this.loop=new WraithLoop(this);
    this.billiards=new BurrBilliards(this);
    this.flip=new ShellFlip(this);this.spike=new ShellSpike(this);this.owl=new OwlFlight(this);this.wall=new WallKick(this);this.cast=new TimeCast(this);this.dive=new DiveSlide(this);this.boulder=new BoulderRush(this);this.braid=new GoldBraid(this);this.bridge=new RootBridge(this);this.fall=new Timberfall(scene);this.bounce=new BurrBounce(this);this.split=new TrunkSplit(this);this.spring=new BranchSpring(this);this.moss=new MossRun(this);this.timber=new TimberKick(this);this.backcut=new Backcut(this);this.guard=new BurrGuard(this);this.shave=new CloseShave(this);this.heartReap=new HeartReap(this);this.hare=new HareStep(this);this.bite=new ScytheBite(scene);this.sail=new LeafSail(this);this.wave=new ReapingWave(this);this.vines=new VineSwing(this);this.lash=new VineLash(this);this.canopy=new Canopy(this);this.gale=new Gale(this);this.moths=new Mothlight(this);this.stag=new GhostStag(this);this.roots=new RootRush(this);}

  jump(){
    if(this.s.player.wraithLoop)this.loop.jump();
    if(this.s.campaign.hareStep)this.hare.jump();
    vaultJump(this);
    if(this.s.campaign.mossRun)this.moss.takeoff();
  }
  get vaulting(){return vaultFlight(this.s.player);}

  speed(dt=1/60){
    const p=this.s.player;
    if(p.vine?.released&&p.slowMs>0&&p.x<p.vine.coast)return 1/this.s.powerManager.slowEffect().multiplier;
    if(p.wraithLoop)return this.loop.speed();
    if(p.billiards)return 0;
    if(p.shellFlip)return .14;
    if(p.spike)return .28;
    if(p.owl)return this.owl.speed();
    if(p.kick)return this.wall.speed();
    if(p.dive?.at!=null)return this.dive.speed(dt);
    if(p.boulder?.drives)return this.boulder.speed(dt);
    if(p.spring?.at!=null)return this.spring.speed(dt);
    if(p.onSoulPlatform==='moss'&&!p.sliding)return 1.65;
    if(p.hare)return this.hare.speed(dt);
    if(p.sail&&p.sail.to==null)return 1.22;
    // The previous knot can still be on screen when the bell rings.
    if(this.vaulting)return vaultPace(this.s,p.thorn);
    const route=p.thorn?.action==='rush'?this.roots.speed(p.thorn):this.canopy.speed();
    return p.race?Math.max(route,this.stag.speed()):route;
  }

  rate(p) {
    if(p.thread&&p.thread.cut==null)return 0;
    return p.focusMs>0?focusSpeed:1;
  }

  threadInput(){threadInput(this.s);}
  rideThread(){rideThread(this.s);}

  // The blade runs at full speed. Predict the actual ground (or stag) travel
  // during a swing, including a slowdown which ends before contact.
  worldMs(ms) {
    const s=this.s,p=s.player;
    const delay=p.slowMs>0 ? (1-s.powerManager.slowEffect().multiplier)*Math.min(ms,p.slowMs) : 0;
    return ms-Math.max(delay,(1-focusSpeed)*Math.min(ms,p.focusMs||0));
  }

  bank() {
    const s=this.s,p=s.player;
    if(p.focusReady)return; // One charge. Another cut cannot extend the timer.
    p.focusReady=true;
    p.focusAt=s.elapsed;
    p.focusReclaimed=p.focusMs>0;
    if(p.focusReclaimed){
      p.focusReturns=(p.focusReturns||0)+1;
      play('time-reclaim');
      this.observe('Time reclaimed');
    }else{
      play('time-bank');
      this.observe('Slow Time ready');
    }
    this.syncButton();
  }

  available() {
    const s=this.s,p=s.player,b=s.campaign.guardian;
    return p.focusReady && !p.billiards && !p.split && !(p.focusMs>0||p.slowMs>0||s.graveRush||s.lowProfile||
      p.holdSlide||!p.grounded||b?.phase==='arrival'||b?.phase==='fall'||b?.phase==='cleared');
  }

  spend() {
    const s=this.s,p=s.player,b=s.campaign.guardian;
    if(b&&s.campaign.timeStep&&p.focusMs>0&&timeStep(s.campaign.encounter,b)){
      this.syncButton();return true;
    }
    if(!this.available())return false;
    if(b&&s.campaign.thornPendulum)dropThorn(s,b);
    p.focusReady=false;
    p.focusMs=storedDuration;
    p.focusUses=(p.focusUses||0)+1;
    this.observe(b?'Slow Time · '+b.phase:'Slow Time',b?'Guardian':Math.floor(s.distance));
    play('time-spend');
    this.syncButton();
    return true;
  }

  syncButton() {
    const s=this.s,p=s.player;
    if(!s.campaign.manualFocus||s.gunUnlocked)return;
    const active=p.focusMs>0;
    const c=s.campaign;
    const step=active&&c.timeStep&&c.guardian&&stepWindow(c.encounter,c.guardian)?.ready;
    const state=step?'step':active?(p.focusReady?'refilled':'active'):
      this.available()?'ready':p.focusReady?'held':p.focusUses||p.threadSaves?'empty':'';
    s.ui.showForestTime(state,active?Math.ceil(p.focusMs/storedDuration*60):0);
  }

  result() {
    const s=this.s,p=s.player;
    if(!s.forestRoute?.snares||s.teleportUsed||s.forestPracticeUsed)return '';
    const counts=[];
    if(p.race)counts.push(this.stag.result());
    if(p.loopGold)counts.push('Wraith Loop · '+p.loopGold+' Gold');
    if(p.billiardsGold)counts.push('Burr Billiards · '+p.billiardsGold+' Gold');
    if(p.flipGold)counts.push('Shell Flip · '+p.flipGold+' Gold');
    if(p.shellGold)counts.push('Shell Spike · '+p.shellGold+' Gold');
    if(p.skipGold)counts.push('Burr Skip · '+p.skipGold+' Gold');
    if(p.owlGold)counts.push('Owl Flight · '+p.owlGold+' Gold');
    if(p.wallKicks)counts.push('Wall Kicks '+p.wallKicks);
    if(p.bloomDamage)counts.push('Bloom Trap · '+p.bloomDamage+' damage');
    if(p.timeSteps)counts.push('Time Step · '+(p.stepDamage||0)+' damage');
    if(p.castTrees)counts.push('Time Cast · '+(p.castCatches||0)+'/'+p.castTrees+' caught');
    if(p.ramDamage)counts.push('Burr Ram · '+p.ramDamage+' damage');
    if(p.diveSlides)counts.push('Dive Slides '+p.diveSlides);
    if(p.boulderRushes)counts.push('Boulder Rush '+p.boulderRushes+'/3');
    if(p.goldBraids)counts.push('Gold Braids '+p.goldBraids+'/3');
    if(p.rootBridges)counts.push('Root Bridges '+p.rootBridges+'/3');
    if(p.timberGold)counts.push('Timber Kick · '+p.timberGold+' Gold');
    if(p.backcuts)counts.push('Backcut · '+(p.backcuts+(p.maskSplit?1:0))+' Gold');
    if(p.bounceGold)counts.push('Burr Bounce · '+p.bounceGold+' Gold · Best ×'+p.bounceBest);
    if(p.shardChases)counts.push('Shields rebuilt '+p.shardChases);
    if(p.guardsCaught&&(!p.ramDamage||p.guardsBroken))counts.push('Burr Guard · '+(p.guardsBroken||0)+' blocked'+(p.guardShell?' · Shield intact':''));
    if(p.trunkSplits)counts.push('Trunk Splits '+p.trunkSplits);
    if(p.springs)counts.push('Branch Springs '+p.springs);
    if(p.closeShaves)counts.push('Close Shaves '+p.closeShaves);
    if(p.heartReaped)counts.push('Heart Reap · +1 HP');
    if(p.mossRuns)counts.push('Moss Runs '+p.mossRuns);
    if(p.hareBest)counts.push('Best Hare Step ×'+p.hareBest);
    if(p.sailFlares)counts.push('Sail Flares '+p.sailFlares);
    if(p.sailGold)counts.push('Leaf Sail · '+p.sailGold+' Gold');
    if(p.snareCuts||p.snareDodges)counts.push('Snares cut '+(p.snareCuts||0),'Dodged '+(p.snareDodges||0));
    if(p.vineCatches)counts.push('Vine Swings '+p.vineCatches+' · Best chain '+p.vineBest);
    if(p.vineLashes)counts.push('Vine Lash · '+p.vineLashes+' Gold');
    if(p.vaults)counts.push('Thorn Vaults '+p.vaults);
    if(p.rootDashes)counts.push('Root Rush '+p.rootDashes+' · Double cuts '+(p.rootChains||0));
    if(p.rootCounters)counts.push('Roots severed '+p.rootCounters+' · Follow-ups '+(p.rootFinishes||0));
    if(p.boughs)counts.push('Climbs '+p.boughs+' · Shortcuts '+(p.tailwinds||0));
    if(p.gales)counts.push('Branches broken '+p.gales);
    if(p.returnsHit)counts.push('Thorns returned '+p.returnsHit);
    if(p.rescues)counts.push('Moths saved '+p.rescues+'/3','Echo hits '+(p.echoHits||0));
    if(p.lures)counts.push('Moth Lures '+(p.lureHits||0)+'/'+p.lures);
    if(p.heartRunDamage)counts.push('Heart Run · '+p.heartRunDamage+' damage');
    if(p.antlerDamage)counts.push('Antler Lock · '+p.antlerDamage+' damage');
    if(p.pendulumHits)counts.push('Thorn Pendulum · '+p.pendulumDamage+' damage');
    if(p.chargesBroken)counts.push('Charges broken '+p.chargesBroken);
    if(p.focusUses)counts.push('Time slowed '+p.focusUses,'Reclaimed '+(p.focusReturns||0));
    else if(p.focusReady&&!p.threadSaves)counts.push('Slow Time unused');
    return counts.join(' · ');
  }

  reset(p) {
    delete p.wraithLoop;delete p.loopGold;
    delete p.billiards;delete p.billiardsGold;
    delete p.shellFlip;delete p.shellShot;delete p.flipGold;
    delete p.spike;delete p.lastShell;delete p.shellBurst;delete p.shellGold;
    delete p.owl;delete p.owlGold;delete p.skipGold;
    delete p.wall;delete p.kick;delete p.wallKicks;
    delete p.heartRunDamage;delete p.antlerDamage;
    delete p.bloomDamage;
    delete p.timeSteps;delete p.stepDamage;
    delete p.pendulumHits;delete p.pendulumDamage;
    delete p.split;delete p.splitHit;delete p.trunkSplits;
    delete p.spring;delete p.springs;
    delete p.focusReady; delete p.focusAt; delete p.focusReclaimed;
    delete p.thread;delete p.threadTried;delete p.threadSaves;
    delete p.timber;delete p.timberGold;delete p.kickSlide;
    delete p.wraith;delete p.backSwing;delete p.backcuts;delete p.maskSplit;
    delete p.bounce;delete p.bounceHit;delete p.bounceGold;delete p.bounceBest;
    delete p.shards;delete p.shardChases;
    delete p.ramDamage;delete p.guardShell;delete p.guardBreak;delete p.guardsCaught;delete p.guardsBroken;
    delete p.shave;delete p.shaveExit;delete p.closeShaves;
    delete p.heartCrow;delete p.heartReaped;
    delete p.hare;delete p.hareLand;delete p.hareTap;delete p.hareBest;
    delete p.mossAim;delete p.mossArc;delete p.mossRuns;delete p.mossHit;
    delete p.bite;delete p.fallingTree;
    delete p.cast;delete p.castCatches;delete p.castTrees;
    delete p.dive;delete p.diveSlides;
    delete p.boulder;delete p.boulderChase;delete p.boulderRushes;
    delete p.goldBraids;
    delete p.rootBridge;delete p.rootBridges;
    delete p.sail;delete p.sailFlares;delete p.sailGold;delete p.lastDraft;delete p.sailHit;
    delete p.reap;delete p.buds;delete p.waveDamage;
    delete p.vine;delete p.vineCatches;delete p.vineBest;
    delete p.lash;delete p.vineLashes;
    delete p.vaults;delete p.rootSwing;delete p.rootDashes;delete p.rootChains;delete p.rootCounters;delete p.rootFinishes;
    delete p.race;delete p.moth;delete p.rescues;delete p.echoHits;delete p.lures;delete p.lureHits;
    delete p.thorn; delete p.gale; delete p.focusMs; delete p.bufferCutMs; delete p.bufferJumpMs;
  }

  // A short buffer accepts the next tap as the feet land or the blade recovers.
  // Do not replace wing presses or intentionally airborne swings.
  tick(ms,worldMs=ms) {
    const s=this.s,p=s.player;
    if(p.thorn?.braiding||p.thorn?.tied!=null)this.braid.step(p.thorn);
    if(p.wraithLoop)this.loop.tick();
    if(p.billiards)this.billiards.tick(ms);
    if(p.fallingTree)this.fall.tick(worldMs);
    if(p.shellBurst&&s.elapsed-p.shellBurst.at>=.42)delete p.shellBurst;
    if(p.kick)this.wall.tick();
    if(p.cast)this.cast.step();
    if(p.rootBridge)this.bridge.tick();
    if(p.splitHit&&s.elapsed-p.splitHit.at>=.32)delete p.splitHit;
    if(p.shaveExit&&s.elapsed-p.shaveExit.at>=.7)delete p.shaveExit;
    if(p.sailHit&&s.elapsed-p.sailHit.at>=.45)delete p.sailHit;
    if(p.vine&&(p.grounded||s.graveRush))delete p.vine;
    if(p.lash)this.lash.step();
    if(s.campaign.lastThread){
      offerThread(this);
      tickThread(this);
    }
    // Avoid an extra slowed frame from fractional millisecond residue.
    if(p.focusMs>0)p.focusMs=p.focusMs-ms>1e-7?p.focusMs-ms:0;
    if(p.bounce||p.bounceHit)this.bounce.tick();
    if(p.shards)chase(this);
    if(p.heartCrow)this.heartReap.tick();
    if(s.campaign.mossRun)this.moss.tick();
    if(s.campaign.hareStep)this.hare.tick();
    if(p.bufferJumpMs>0) {
      p.bufferJumpMs=Math.max(0,p.bufferJumpMs-ms);
      if(p.grounded) {p.bufferJumpMs=0;s.jump();}
    }
    if(p.bufferCutMs>0) {
      p.bufferCutMs=Math.max(0,p.bufferCutMs-ms);
      if(p.attackCooldownMs<=0) {p.bufferCutMs=0;s.attack();}
    }
  }

  observe(action,at=this.s.player.thorn?.meters??'Guardian') {
    const s=this.s,study=s.campaign.study;
    if(!study)return;
    const events=study.choices??=[];
    events.push({at,action,seconds:+s.elapsed.toFixed(2)});
  }

  // Keep only the current encounter in the frame, including its follow-up.
  // Its mutable state is copied separately from the immutable route on Rewind.
  advance(previousX,ordinary) {
    const s=this.s,p=s.player;
    if(p.shellShot)this.flip.advance();
    if(p.boulder)this.boulder.step();
    if(p.timber)this.timber.advance();
    if(p.reap)this.wave.step();
    if(s.campaign.backcut)this.backcut.advance(previousX);
    // A triple takes the owl across the last gap. The Gale Cut seed
    // would invite an air swing the rider cannot make on that crossing.
    this.gale.advance();
    if(p.owl?.skip?.cross&&p.gale)p.gale.done=true;
    if(s.campaign.stag)this.stag.advance(previousX,ordinary);
    if(s.campaign.mothlight)this.moths.advance();
    const next=s.forestRoute.snares.find(k=>k.x-p.x<=450 &&
      (k.fork?p.x<=k.gate+405:k.x-p.x>=-478));
    if(!next){delete p.thorn;return;}
    if(next.x!==p.thorn?.x)p.thorn={...next};
    const a=p.thorn,dx=a.x-p.x;
    if(!a.warned && dx<=s.speed*1.18 && dx>0) {
      a.warned=true;
      play('thorn-wind');
    }
    if((!a.action||a.action==='evade') && (s.graveRush||a.x<=s.brittleClearUntilX) && dx<=100) {
      a.action='cleared';a.burr='cleared';
    }
  }

  knot(a) {
    const s=this.s;
    const drop=ease((s.speed*1.14-(a.x-s.player.x))/(s.speed*.56));
    return {x:a.x,y:s.terrain.anchorAt(a.x)-77-90*(1-drop),drop};
  }

  roller(a,ahead=0) {
    const s=this.s;
    // A second seed falls from the outer bough and rolls ahead, losing
    // momentum. The player catches it even on a cover screen. Solve for the
    // crossing on that same parabola so the jump cue leads actual contact.
    const drag=s.campaign.hard ? .00138 : .0011;
    const distance=Math.max(0,s.player.x+ahead-a.x+130);
    const travel=Math.min(distance,.5/drag);
    const x=a.x+76+travel-drag*travel*travel;
    const fall=clamp(distance/115);
    const lift=fall<1?122*(1-fall*fall):Math.max(0,1-((distance-153)/38)**2)*21;
    return {x,y:s.terrain.anchorAt(x)-18-lift,lead:Math.sqrt(206/drag)-distance};
  }

  ready(a) {
    const s=this.s,p=s.player;
    const dx=a.x-p.x;
    if(a.action||!p.grounded||s.lowProfile||p.attackCooldownMs>0||s.graveRush)return false;
    const travel=ms=>s.speed*this.worldMs(ms)/1000;
    const reach=119+travel(170)+126*s.powerManager.attackBonus();
    // Even a long blade has to wait for the knot to descend.
    return dx>46+travel(160) && dx<=Math.min(reach,s.speed*.66+travel(140));
  }

  cut(hits) {
    const s=this.s,p=s.player,a=p.thorn;
    if(p.thread){cutThread(this,hits);return;}
    if(s.campaign.shellFlip)this.flip.cut(hits);
    if(s.campaign.shellSpike)this.spike.cut(hits);
    if(s.campaign.owlFlight)this.owl.cut(hits);
    if(p.cast)this.cast.cut(hits);
    if(s.campaign.boulderRush)this.boulder.cut(hits);
    if(p.wraith)this.backcut.cut(hits);
    if(p.heartCrow)this.heartReap.cut(hits);
    if(s.campaign.rootBridge)this.bridge.cut(hits);
    if(s.campaign.leafSail)this.sail.cut(hits);
    if(s.campaign.vineSwing)this.vines.cut(hits);
    if(p.lash)this.lash.cut(hits);
    if(a?.action==='evade'&&s.campaign.burrGuard)this.guard.cut(a,hits);
    if(p.race)this.stag.cut(hits);
    if(p.gale&&!p.vine)this.gale.cut(hits);
    if(a&&s.campaign.rootRush&&(a.action==='rush'||!a.action&&p.sliding)){
      this.roots.cut(a,hits);return;
    }
    if(a?.path==='high'){this.canopy.cut(a,hits);return;}
    if(!a || a.action || a.x<p.x || s.graveRush || s.lowProfile)return;
    const {x,y,drop}=this.knot(a);
    if(drop<.9 || !hits({x:x-19,y:y-24,width:38,height:48}))return;
    a.action='cut';a.time=s.elapsed;a.launch=p.x;
    p.snareCuts=(p.snareCuts||0)+1;
    this.observe(a.paired?'Cut against rolling seed':'Cut');
    s.puff(x,y,gold,12);
    earnFocus(s);
    this.bite.hit({x,y});
    if(a.fork)this.canopy.open(a);
    // Both paths fit a base jump. The first pickup commits the choice.
    else for(const [distance,offset,lane] of [[148,-138,'high'],[191,-140,'high'],[170,-36,'low']]) {
      const cx=p.x+distance;
      s.coins.push({x:cx,baseY:s.terrain.anchorAt(cx),offset,kind:'thorn',knot:a.x,lane,taken:false});
    }
    vaultContact(this,a);
    this.braid.catch(a);
  }

  collect(coin) {
    const s=this.s,a=s.player.thorn;
    // A short hop with Wings can reach the low pickup before an air jump.
    // Committing to that lane closes the bough, just like the ordinary arc.
    if(a?.path==='jump'&&a.x===coin.knot&&coin.lane==='low'){
      a.path='low';a.closed=s.elapsed;
      this.observe('Low jump under the bough');
    }
    for(const other of s.coins)
      if(other.knot===coin.knot&&other.lane!==coin.lane)other.taken=true;
    if(a?.x===coin.knot&&a.tied!=null)this.braid.collect(a);
    this.observe(coin.lane==='high'?'Upper Gold':'Lower Gold');
  }

  resolve() {
    const s=this.s,p=s.player,a=p.thorn;
    if(!a)return;
    if(a.action==='rush'){this.roots.resolve(a);return;}
    const core=window.GRIM_CORE,box=core.collisionBox(p.x,p.y,s.lowProfile);
    const hurt=kind=>{
      if(p.invulMs>0 || s.graveRush)return;
      p.invulMs=window.GRIM_CONFIG.damageInvulnerabilityMs;
      s.takeDamage(1,kind);
    };
    if(!a.action) {
      const {x,y}=this.knot(a);
      if(core.overlaps(box,{x:x-15,y:y-18,width:30,height:36})) {
        a.action='miss';a.time=s.elapsed;
        this.observe(a.practice?'Practice miss':'Miss');
        s.puff(x,y,0xb5835b,7);
        if(a.practice)play('bramble-snap');
        else hurt('thorn snare');
      } else if(box.x>a.x+17) {
        a.action='evade';p.snareDodges=(p.snareDodges||0)+1;
        this.observe(s.lowProfile?'Slide':'Jump');
      }
    }
    if(a.path)this.canopy.step(a);
    if(a.vaultAt!=null&&p.grounded&&a.landedAt==null){
      a.landedAt=s.elapsed;a.landedX=p.x;a.landedHeight=s.terrain.anchorAt(p.x)-p.y;
    }
    if(!a.paired||a.burr||s.state!=='playing')return;
    const q=this.roller(a);
    if(a.action==='cut') {
      if(s.elapsed-a.time>=.46) {
        a.burr='broken';a.breakAt=s.elapsed;a.breakX=q.x;
        s.puff(q.x,q.y,0xfee48c,16);
        play('thorn-crush');
      }
    } else if(core.overlaps(box,{x:q.x-16,y:q.y-16,width:32,height:32})) {
      a.burr='hit';this.observe('Rolling seed contact');hurt('rolling seed');
    } else if(box.x>q.x+18) {
      a.burr='clear';this.observe('Cleared rolling seed');
      play('chasm-land');
    }
  }

  cue() {
    const s=this.s,p=s.player,a=p.thorn;
    if(p.wraithLoop&&p.wraithLoop.closed==null)return this.loop.cue();
    if(s.campaign.burrBilliards&&this.billiards.offered())return {text:'Cut again to catch both seeds',control:'attack'};
    if(s.campaign.shellFlip){
      const cue=this.flip.cue();
      if(cue)return cue;
    }
    if(s.campaign.shellSpike){
      const cue=this.spike.cue();
      if(cue)return cue;
    }
    if(s.campaign.owlFlight){
      const cue=this.owl.cue();
      if(cue)return cue;
    }
    if(s.campaign.wallKick){
      const cue=this.wall.cue();
      if(cue)return cue;
    }
    if(p.split)return {text:'Tap Slide to split the trunk',control:'slide'};
    if(p.thread)return threadCue(p.thread);
    if(p.shards)return shardCue(s);
    if(s.campaign.timeCast){
      const cue=this.cast.cue();
      if(cue)return cue;
    }
    if(s.campaign.rootBridge){
      const cue=this.bridge.cue();
      if(cue)return cue;
    }
    if(p.lash){
      const cue=this.lash.cue();
      if(cue)return cue;
    }
    if(p.heartCrow){
      const cue=this.heartReap.cue();
      if(cue)return cue;
    }
    if(s.campaign.diveSlide){
      const cue=this.dive.cue();
      if(cue)return cue;
    }
    if(s.campaign.branchSpring&&!p.reap){
      const cue=this.spring.cue();
      if(cue)return cue;
    }
    if(p.wraith){
      const cue=this.backcut.cue();
      if(cue||s.backSwing)return cue;
    }
    if(p.timber){
      // The second log rolls beneath the 683 m draft. Even a slowed
      // takeoff must show Jump before the log reaches kicking distance.
      if(s.campaign.sailFlare&&p.timber.pair){
        const flight=this.sail.cue();
        if(flight&&(flight.control||p.sail||p.sailHit))return flight;
      }
      const cue=this.timber.cue();
      if(cue)return cue;
    }
    if(s.campaign.boulderRush){
      const cue=this.boulder.cue();
      if(cue)return cue;
    }
    if(s.campaign.mossRun){
      const cue=this.moss.cue();
      if(cue)return cue;
    }
    if(s.campaign.leafSail){
      const cue=this.sail.cue();
      if(cue)return cue;
    }
    if(s.campaign.closeShave&&!p.reap){
      const cue=this.shave.cue();
      if(cue)return cue;
    }
    if(s.campaign.reapingWave){
      const cue=this.wave.cue();
      if(cue)return cue;
    }
    if(p.threadTried!=null&&p.threadTried===p.crossingGapEnd&&p.y>s.terrain.anchorAt(p.x))return;
    if(s.campaign.rootRush&&a&&!s.graveRush){
      const cue=this.roots.cue(a);
      if(cue&&this.guard.marked(a))return {text:'Keep sliding · Cut root or wait',control:'attack'};
      if(cue)return cue;
    }
    if(s.campaign.burrGuard){
      const cue=this.guard.cue(a);
      if(cue)return cue;
    }
    if(s.campaign.burrBounce){
      const cue=this.bounce.cue();
      if(cue)return cue;
    }
    if(s.campaign.vineSwing){
      const cue=this.vines.cue();
      if(cue)return cue;
    }
    if(p.race){
      const cue=this.stag.cue();
      // Let the rolling seed and the diving moth finish before calling for a swing.
      if(cue&&!(a?.paired&&!a.burr)&&(!p.moth||p.moth.done||p.moth.launch==null))return cue;
    }
    if(p.moth&&!s.graveRush){
      const cue=this.moths.cue(p.moth);
      if(cue||!s.campaign.hareStep)return cue;
    }
    if(p.gale&&!s.graveRush&&!a)return this.gale.cue(p.gale);
    if(s.campaign.hareStep){
      const cue=this.hare.cue();
      if(cue)return cue;
    }
    if(!a||s.graveRush)return;
    const dx=a.x-p.x;
    if(!a.action&&dx<s.speed*1.22) {
      if(s.lowProfile&&p.holdSlide)return {text:'Stay low'};
      if(p.attackMs>0)return {text:s.campaign.thornVault&&p.grounded?'Tap Jump to vault':'Thorn snare'};
      if(this.ready(a)){
        if(s.campaign.burrBilliards&&a.meters===294)
          return {text:'Cut now or hold Slide',option:'Cut again after the seeds hit',control:'attack',priority:true};
        if(this.braid.marked(a)&&!a.practice)return {text:'Hold Cut for 3 Gold',control:'attack'};
        return {text:'Cut now or hold Slide',control:'attack',
          ...(this.braid.marked(a)?{option:'Hold Cut for 3 Gold'}:{})};
      }
      if(dx<90)return {text:'Hold Slide',control:'slide'};
      if(s.campaign.manualFocus&&a.paired&&this.available()&&dx<=Math.min(s.speed*.88,s.width*.68-20)&&dx>s.speed*.58)
        return {text:'Slow Time · Cut to refill',control:'crossbow'};
      // Leave the knot cut and the stored Slow Time offer above the preview.
      if(this.guard.marked(a))return {text:'Shield seed · Get ready to slide'};
      if(this.braid.marked(a))return {text:p.grounded?'Hold Cut on gold':'Land, then hold Cut',
        option:'3 Gold or tap Jump to vault'};
      if(s.campaign.thornVault&&a.practice)return {text:'Cut then tap Jump to vault'};
      if(a.fork)return {text:'Cut to open the canopy'};
      if(s.campaign.rootRush&&(a.practice||a.paired)&&dx<=s.speed*.96)
        return {text:'Slide then Cut to rush',control:'slide'};
      return {text:a.paired?'Snare + rolling seed':'Gold knot · Cut or Slide'};
    }
    if(a.braiding||a.tied!=null){
      const cue=this.braid.cue(a);
      if(cue)return cue;
    }
    if(vaultReady(s,a)&&p.grounded)return {text:'Tap Jump to vault',control:'jump'};
    if(this.vaulting)return {text:a.fork?'Thorn Vault · '+(a.fork==='slide'?'Land, then Slide':'Land, then Cut'):'Thorn Vault'};
    if(a.path)return this.canopy.cue(a);
    if(a.action==='cut') {
      if(p.x<a.launch+94&&p.grounded)
        return {text:(p.focusMs>0?'Time slowed':'Clean cut')+' · Hold Jump for 2 Gold',control:'jump'};
      if(s.campaign.manualFocus&&p.focusReady&&s.elapsed-p.focusAt<1.28){
        if(p.focusReclaimed)return {text:'Time reclaimed'};
        if(!p.focusUses)return {text:'Tap Slow Time or save it'};
      }
      if(a.burr==='broken'&&s.elapsed-a.breakAt<.78)return {text:'Rolling seed shattered'};
      if(s.elapsed-a.time<.91)return {text:'Snare split'};
    } else if(a.paired&&!a.burr) {
      const d=this.roller(a).lead;
      if(!p.grounded)return {text:'Clear the seed'};
      const rate=p.slowMs>0?s.powerManager.slowEffect().multiplier:1;
      if(d<s.speed*.48*rate)return {text:'Hold Jump now',control:'jump'};
      return {text:'Rolling seed · Get ready'};
    } else if(a.practice&&a.action==='miss'&&dx>-130)return {text:'Practice snare · Safe'};
  }

  // The same clock follows the Reaper from the trail into the clearing.
  // Its hands and the button use simulation time so pause and Rewind agree.
  drawClock(g) {
    const s=this.s,p=s.player;
    if(!s.campaign.manualFocus||!(p.focusMs>0))return;
    const left=clamp(p.focusMs/storedDuration),x=p.x,y=p.y-44,r=52;
    const start=-Math.PI/2,end=start+2*Math.PI*left;
    g.lineStyle(4,0x102b36,.52).strokeCircle(x,y,r);
    g.lineStyle(2,ice,.92).beginPath().arc(x,y,r,start,end).strokePath();
    for(let i=0;i<12;i++){
      const angle=i*Math.PI/6,dx=Math.cos(angle),dy=Math.sin(angle),len=i%3===0?7:3;
      g.lineStyle(1.6,ice,.78).lineBetween(x+dx*(r+1),y+dy*(r+1),x+dx*(r+1+len),y+dy*(r+1+len));
    }
    if(!s.reducedMotion){
      g.fillStyle(light,1).fillCircle(x+Math.cos(end)*r,y+Math.sin(end)*r,3);
      for(let i=0;i<3;i++){
        const a=end+2*Math.PI*i/3;
        g.lineStyle(1.4,ice,.45).beginPath().arc(x,y,r+10,a,a+.53).strokePath();
      }
    }
  }

  hide(redraw=false) {
    if(!redraw)this.stag.hide();
    this.billiards.hide();
    this.wallInk?.clear();
    this.bite.hide();
    this.fall.hide();
    this.boulderInk?.clear();
    this.bridgeInk?.clear();
    this.split.hide();
    this.guard.hide();
    this.canopy.hide();
    this.timberInk?.clear();
    this.wraithInk?.clear();
    this.castInk?.clear();
    this.crowInk?.clear();
    this.mothInk?.clear();
    this.waveInk?.clear();
    this.shaveInk?.clear();
    if(!this.ink)return;
    this.ink.clear();
    for(const sprite of this.sprites.values())sprite.setVisible(false);
  }

  sprite(id,frame,x,y,size,angle=0,depth=13) {
    const s=this.s;
    if(!s.textures.exists(trailArt))return;
    if(!this.sprites.has(id))this.sprites.set(id,s.add.image(0,0,trailArt,frame).setDepth(depth));
    return this.sprites.get(id).setVisible(true).setPosition(x,y).setDisplaySize(size,size).setAngle(angle);
  }

  draw() {
    const s=this.s,p=s.player,a=p.thorn;
    this.hide(s.campaign.stag);
    if(!this.ink){this.ink=s.add.graphics().setDepth(15.15);this.sprites=new Map();}
    // Keep the tree rooted as the cut vine recoils, including at wide aspect ratios.
    const g=this.ink;
    this.drawClock(g);
    if(s.campaign.burrBilliards)this.billiards.draw();
    if(p.shellFlip||p.shellShot)this.flip.draw(g);
    if(s.campaign.shellSpike)this.spike.draw(g);
    if(s.campaign.owlFlight)this.owl.draw(g);
    if(s.campaign.rootBridge){
      this.bridgeInk??=s.add.graphics().setDepth(11.8);
      this.bridge.draw(this.bridgeInk);
    }
    if(p.fallingTree)this.fall.draw();
    if(p.split||p.splitHit)this.split.draw();
    if(p.timber){
      this.timberInk??=s.add.graphics().setDepth(15.45);
      this.timber.draw(this.timberInk);
    }
    if(p.wraith||p.wraithLoop){
      this.wraithInk??=s.add.graphics().setDepth(16.36);
      if(p.wraith)this.backcut.draw(this.wraithInk);
      if(p.wraithLoop)this.loop.draw(this.wraithInk);
    }
    if(s.campaign.burrGuard)this.guard.draw();
    if(s.campaign.burrBounce)this.bounce.draw(g);
    if(s.campaign.branchSpring)this.spring.draw(g);
    if(s.campaign.diveSlide)this.dive.draw(g);
    if(s.campaign.mossRun)this.moss.draw(g);
    if(s.campaign.boulderRush&&(p.boulder||this.boulder.rock())){
      this.boulderInk??=s.add.graphics().setDepth(16.32);
      this.boulder.draw(this.boulderInk);
    }
    if(s.campaign.hareStep&&!p.bounce&&!p.bounceHit)this.hare.draw(g);
    if(s.campaign.leafSail)this.sail.draw(g);
    if(s.campaign.stag)this.stag.draw();
    if(s.campaign.mothlight&&!p.split&&(p.moth||p.rescues)){
      // Keep the mark on the front of the tree, above the obstacle painting.
      this.mothInk??=s.add.graphics().setDepth(16.3);
      this.moths.draw(this.mothInk);
    }
    if(s.campaign.reapingWave&&(p.reap||this.wave.branch())){
      this.waveInk??=s.add.graphics().setDepth(16.35);
      this.wave.draw(this.waveInk);
    }
    if(s.campaign.closeShave){
      this.shaveInk??=s.add.graphics().setDepth(16.4);
      this.shave.draw(this.shaveInk);
    }
    if(p.heartCrow){
      this.crowInk??=s.add.graphics().setDepth(16.45);
      this.heartReap.draw(this.crowInk);
    }
    if(s.campaign.timeCast&&(p.cast||p.focusReady||p.focusMs>0)){
      this.castInk??=s.add.graphics().setDepth(16.5);
      this.cast.draw(this.castInk);
    }
    if(p.wall||p.kick){
      this.wallInk??=s.add.graphics().setDepth(16.55);
      this.wall.draw(this.wallInk);
    }
    if(p.bite)this.bite.draw();
    if(p.thread)drawThread(s,g);
    else {
      if(s.campaign.vineSwing)drawVines(this.vines,g);
      if(p.lash)this.lash.draw(g);
      if(p.gale&&!p.vine)this.gale.draw(p.gale);
    }
    for(const k of s.forestRoute.snares) {
      const dx=k.x-p.x;
      if(dx < -s.width*.32-260 || dx > s.width*.68+140)continue;
      const ground=s.terrain.anchorAt(k.x+141);
      this.sprite('post'+k.meters,'post',k.x+91,ground-117,258,0,7.2)
        ?.setFlipX(true).setTint(0xc3b69c).setAlpha(.83);
      if(dx>450){
        const ty=s.terrain.anchorAt(k.x)-167;
        g.lineStyle(3,gold,.8).lineBetween(k.x,ground-210,k.x,ty);
        this.sprite('far'+k.meters,'burr',k.x,ty,48);
        diamond(g,k.x,ty,31,false);
      }
    }
    if(!a)return;
    if(s.campaign.rootRush)this.roots.draw(a,g);
    if(a.fork)this.canopy.draw(a);
    const {x,y,drop}=this.knot(a);
    const t=s.elapsed-(a.time??s.elapsed),cut=a.action==='cut';
    const rest=s.reducedMotion;
    const top=s.terrain.anchorAt(x+141)-210;
    if(!a.action||a.action==='evade'||(a.time!=null&&t<.42)) {
      const recoil=a.action&&a.action!=='evade'?ease(t/.37):0;
      const bottom=y-(y-top)*.83*recoil;
      const height=Math.max(1,(bottom-top)/.84);
      this.sprite('vine','vine',x,top+height/2,height,0,7.85);
      g.lineStyle(4,deep,.9).lineBetween(x,top,x,bottom);
      g.lineStyle(1.6,gold,1).lineBetween(x,top,x,bottom);
      if(!a.action||a.action==='evade') {
        const ready=this.ready(a),rot=rest?0:drop*93;
        const radius=ready?25:31-9*drop;
        g.fillStyle(ready?gold:deep,.28).fillCircle(x,y,radius+4);
        this.sprite('knot','burr',x,y,48,rot);
        diamond(g,x,y,radius,ready);
        if(ready)g.lineStyle(2,light,1).lineBetween(x-33,y,x-22,y).lineBetween(x+22,y,x+33,y);
      }
    }
    if(cut&&s.campaign.thornVault)drawVault(s,a,g);
    if(cut)this.braid.draw(a,g);
    if(cut && t<.45) {
      const v=t/.45;
      if(!rest)for(const sign of [-1,1]) {
        const xx=x+sign*(8+v*51),yy=y-v*(sign===1?84:32)+92*v*v;
        this.sprite('shard'+sign,'leaves',xx,yy,32-18*v,sign*210*v,15)?.setAlpha(1-v);
      }
      g.lineStyle(3,light,1-v).lineBetween(x-23-v*14,y+28+v*16,x+24+v*14,y-28-v*16);
      if(!s.reducedFlashes)g.lineStyle(2,gold,1-v).strokeCircle(x,y,18+36*v);
    }
    if(a.action==='rush')return;
    if(a.paired&&!a.burr) {
      const q=this.roller(a);
      g.fillStyle(deep,.4).fillEllipse(q.x,s.terrain.anchorAt(q.x),43,7);
      if(!this.sprite('roll','burr',q.x,q.y,42,rest?0:3*(q.x-x),14.8))
        g.fillStyle(0x815438).fillCircle(q.x,q.y,18);
      g.lineStyle(1.5,0xff9a65,.95).strokeCircle(q.x,q.y,19);
      if(s.campaign.burrGuard&&!(s.campaign.burrBounce&&!p.grounded&&this.bounce.loose()))this.guard.mark(a,g,q);
      if(cut) {
        const v=clamp(t/.46),xx=x+(q.x-x)*v,yy=y+(q.y-y)*v-(rest?0:21*4*v*(1-v));
        g.lineStyle(3,gold,.75).lineBetween(xx-18,yy+4-16*v,xx,yy);
        this.sprite('thrown','burr',xx,yy,28,rest?0:v*320,15)?.setTint(0xffcf68);
        diamond(g,xx,yy,14,true);
      }
    }
    if(a.burr==='broken'&&s.elapsed-a.breakAt<.34) {
      const v=(s.elapsed-a.breakAt)/.34;
      g.lineStyle(3,gold,1-v).strokeCircle(a.breakX,s.terrain.anchorAt(a.breakX)-18,19+v*26);
    }
    if(!s.campaign.manualFocus&&p.focusMs>0) {
      const y=p.y-45;
      g.lineStyle(2,ice,.84).beginPath().arc(p.x,y,52,-Math.PI/2,Math.PI*(2*p.focusMs/focusDuration-.5)).strokePath();
    }
  }
}
