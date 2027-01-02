import {drawHeart} from './heart-run.js?v=88bc2776d3bc';
import {drawLock,rhythm,settle} from './antler-lock.js?v=d0e8afbbd0c6';
import {drawBloom,strikeMs} from './bloom-trap.js?v=b14de983237e';
import {drawStep} from './time-step.js?v=194e14488b0b';
import {drawRam} from './burr-ram.js?v=ce0fabaab78f';
import {drawBark} from './barkfall.js?v=5d5f178b5adb';
import {drawPendulum} from './thorn-pendulum.js?v=915bff2c0848';
import {atLoop,paintSlam} from './snare-slam.js?v=92254ac18e11';
import {paintBow} from './briar-bow.js?v=03e66ced5bb7';
import {drawRoot,flare} from './root-rush.js?v=b08f04284e29';
import {drawSeed,drawGust,drawBurst} from './gale.js?v=d584f2851629';
const limit = t => Math.max(0, Math.min(1, t));
const ease = t => { t = limit(t); return t*t*(3-2*t); };
const mix = (a,b,t) => a + (b-a)*t;
const amber = 0xffc578, ivory = 0xffebba, moss = 0x829d73;
const hart = 'forest-hart', grove = 'forest-grove', glade = 'forest-glade';
const cellW = 320, cellH = 258;
const key = {idle:0, paw:1, stamp:2, coil:3, reach:4, tuck:5, snag:6, kneel:7, fall:8};
// The atlas contains four registered in-betweens per transition after the nine keys.
const motions = [[0,1],[1,2],[2,0],[0,3],[3,4],[4,5],[5,6],[6,7],[7,0],[7,8],[5,7]];
function anim(id, t) {
  const frame = Math.round(limit(t)*5);
  return frame === 0 ? motions[id][0] : frame === 5 ? motions[id][1] : 9 + id*4 + frame-1;
}

function windFrame(t){
  if(t<.40)return anim(0,Math.sin(Math.PI*t/.40));
  if(t<.78)return anim(3,ease((t-.40)/.38));
  return anim(4,ease((t-.78)/.22));
}

export const vineU = slot => slot ? .76 : .24;
const boundProgress = t => mix(t, ease(t), .18);
const chargeOffset = 33, chargeRadius = 15, chargeClearance = 77;

export function hartPose(fight, b) {
  const t = limit(b.ms / fight.duration(b)), dir = b.dir, scale = fight.scale();
  const start = dir > 0 ? 0 : 1, end = 1-start;
  let u = start, lift = 0, angle = 0, stretch = 1, frame = key.idle, alpha = 1;
  switch (b.phase) {
    case 'arrival':
      frame = anim(8, ease(t/.62));
      alpha = ease(t/.32); stretch = .98 + .02*ease(t); break;
    case 'hoof':
      frame = anim(0, ease(t/.70)); angle = -dir*3*ease(t);
      break;
    case 'burr':
      frame = t < .14 ? anim(1, t/.14) : anim(2, (t-.28)/.56);
      stretch = 1 - .04*Math.sin(Math.PI*limit(t/.24)); break;
    case 'bloom': {
      const kick=limit((b.ms-strikeMs)/380);
      frame=anim(0,Math.sin(kick*Math.PI));
      if(!fight.scene.reducedMotion){
        lift=36*4*kick*(1-kick);
        angle=-dir*13*Math.sin(kick*Math.PI);
      }
      break;
    }
    case 'timeStep':
      frame=anim(0,Math.sin(t*Math.PI));
      if(b.step.damage&&!fight.scene.reducedMotion)angle=-dir*10*b.flash/190;
      break;
    case 'reap':
    case 'return':
      frame=anim(0,Math.sin(t*Math.PI));
      angle=-dir*5*ease(t);
      break;
    case 'wind': {
      // A paw scrape, a gather through all four legs, then visible lift-off.
      frame=windFrame(t);
      lift = 78*ease((t-.81)/.19); break;
    }
    case 'lure': {
      // Finish the paw scrape from the pose at the call, gather, then
      // tuck the legs and drive the antlers into the marked patch.
      const gather=ease(t/.31),dive=limit((t-.31)/.69);
      const wind=mix(b.lureWind,1,gather);
      frame=dive===0?windFrame(wind):dive<.62?anim(5,dive/.62):anim(6,(dive-.62)/.38);
      u=mix(start,b.anchor,ease(dive));
      lift=78*ease((wind-.81)/.19)*(1-dive*dive)+43*Math.sin(Math.PI*dive);
      if(!fight.scene.reducedMotion)angle=dir*15*Math.sin(Math.PI*dive*dive);
      break;
    }
    case 'bound':
      u = mix(start, end, boundProgress(t));
      lift = 78 + 11*Math.sin(Math.PI*t);
      frame = anim(5, ease((t-.18)/.61)); break;
    case 'lock': {
      const r=rhythm(fight,b.ms),land=ease(b.ms/settle);
      const load=r.i===2?0:ease((b.ms-r.stop)/(r.kick-r.stop))*(1-ease((b.ms-r.kick)/200));
      u=b.anchor;lift=83*(1-land);
      frame=land<1?anim(6,land):anim(7,load*.83);
      if(!fight.scene.reducedMotion){
        const recoil=b.lock.hitAt==null?0:1-limit((b.ms-b.lock.hitAt)/230);
        angle=dir*(9*load-11*recoil);
        stretch=1-.08*load;
      }
      break;
    }
    case 'snag': {
      // A second strike drives the stag down from its current height.
      // Keep the landing pose clock independent of the shortened stun.
      const fall=b.rooted?limit(b.ms/860):t;
      u = b.anchor + dir*.035*Math.sin(Math.PI*fall);
      frame = anim(6, ease(fall/.78)); lift = 83*(1-ease(fall/.79));
      angle = dir*7*Math.sin(Math.PI*fall);
      if(b.liftAt!=null){
        const s=fight.scene,p=s.player;
        const tension=limit((s.terrain.anchorAt(p.x)-p.y)/123);
        lift=Math.max(lift,58*tension);
        if(!s.reducedMotion)angle-=dir*12*tension;
      }
      break;
    }
    case 'land':
      u = b.anchor; lift = 78*(1-ease(t));
      frame = anim(10, ease(t)); break;
    case 'heartRun':
      u=b.anchor;frame=key.kneel;
      if(!fight.scene.reducedMotion)angle=-dir*9*b.flash/190;
      break;
    case 'open':
      u = b.anchor; frame = b.caught ? anim(7, ease(t/.15)) : key.kneel;
      stretch = 1 + .012*Math.sin(b.ms*.009);
      break;
    case 'rise':
      u = mix(b.anchor,end,ease(t));
      frame = anim(8, ease(t/.72));
      lift = Math.abs(end-b.anchor) * 38 * Math.sin(Math.PI*t); break;
    case 'fall':
    case 'cleared':
      u = b.anchor; frame = anim(9, ease(t/.60));
      angle = dir*3*Math.sin(Math.PI*limit(t/.7));
      alpha = b.phase === 'cleared' ? 0 : 1-ease((t-.76)/.24); break;
  }
  if(b.ramDamage&&(b.phase==='snag'||b.phase==='fall')){
    // The plates leave the shoulder at contact. Ease the stag backwards
    // from there to a kneel, keeping the same heart target on rotation.
    const recoil=limit(b.ms/360);
    u=mix(b.ramFrom,b.anchor,1-(1-recoil)**3);
    if(b.phase==='fall')lift=83*(1-ease(recoil));
    if(!fight.scene.reducedMotion)angle-=dir*11*Math.sin(Math.PI*recoil);
  }
  const x = fight.world(b,u), floor = fight.scene.terrain.anchorAt(x);
  const recoil = b.flash/190;
  // Drive the shoulders back on the heavy hit, settling before the next attack.
  if(b.breakAt!=null&&!fight.scene.reducedMotion){
    const kick=1-limit((fight.scene.elapsed-b.breakAt)/.26);
    angle-=dir*8*kick*kick;
    lift+=7*kick*kick;
  }
  if(b.crossHit!=null && !fight.scene.reducedMotion){
    const kick=1-limit((fight.scene.elapsed-b.crossHit)/.31);
    angle-=dir*12*kick*kick;
    lift+=12*Math.sin(Math.PI*kick)*kick;
  }
  return {u,x:x-dir*recoil*4,y:floor+2-lift,floor,scale,stretch,
    dir,frame,alpha,angle:angle-dir*recoil*3};
}

// A barbed seed drags from the hart's chest during its leap. Its lower edge
// maintains the game's full 77-unit slide clearance at every screen size.
export function chargeBurr(fight, p) {
  const radius = chargeRadius;
  const x = p.x + p.dir*chargeOffset*p.scale;
  return {x, y:fight.scene.terrain.anchorAt(x)-chargeClearance-radius, radius};
}

function burrPath(fight,b) {
  const {left,right} = fight.bounds(b);
  const from = fight.world(b,b.dir>0?0:1)+b.dir*40*fight.scale();
  const to = b.dir>0 ? right+24 : left-24;
  return {from,to,radius:b.second ? 18 : 22};
}

export function rollingBurr(fight,b) {
  const t = limit(b.ms/fight.duration(b)), {from,to,radius} = burrPath(fight,b);
  const x = mix(from,to,t);
  return {x,y:fight.scene.terrain.anchorAt(x)-radius-Math.abs(Math.sin(t*Math.PI*5))*3,radius};
}

function rope(g, points, width, color, alpha=1) {
  g.lineStyle(width,color,alpha).beginPath().moveTo(points[0],points[1]);
  for(let i=2;i<points.length;i+=2) g.lineTo(points[i],points[i+1]);
  g.strokePath();
}

function leaves(g,x,y,t,count,color,spread) {
  for(let i=0;i<count;i++) {
    const a=(i+.5)*2.39996,dist=spread*(.5+(i%5)/7)*t;
    const px=x+Math.cos(a)*dist, py=y+Math.sin(a)*dist-32*t+44*t*t;
    const dx=2+Math.sin(i+t*8)*2;
    g.fillStyle(i%3?color:ivory,1-t).fillTriangle(px-dx,py+2,px+dx,py-3,px+2,py+1);
  }
}

const dodgePrompts = {
  'Hold Up · Lift the vine':'jump', 'Flick Down · Snare Slam':'slide',
  'Wait for pulse or slide down-left':'slide-left', 'Wait for pulse or slide down-right':'slide-right',
  'Tap Slide now':'slide', 'Hold Jump now':'jump', 'Hold Slide now':'slide',
  'Jump up-left now':'jump-left', 'Jump up-right now':'jump-right',
  'Slide down-left now':'slide-left', 'Slide down-right now':'slide-right'
};

// Measure the seed along its path, relative to the standing Reaper. Before
// release and after a catch the seed cannot touch either edge of the body.
export function crossing(fight, boss, jump) {
  const scene = fight.scene, player = scene.player, dir = boss.dir;
  const phase = jump ? 'burr' : 'bound', live = boss.phase === phase;
  const duration = fight.duration({...boss, phase});
  const age = live ? boss.ms : boss.ms - fight.duration(boss);
  const offset = dir * chargeOffset * fight.scale();
  const {from, to, radius} = jump ? burrPath(fight, boss) : {
    from: fight.world(boss, dir > 0 ? 0 : 1) + offset,
    to: fight.world(boss, dir > 0 ? 1 : 0) + offset,
    radius: chargeRadius
  };
  const stop = !jump && boss.armed >= 0 ? fight.world(boss, fight.catchU(boss, boss.armed)) + offset : to;
  const body = window.GRIM_CORE.collisionBox(0, 0, false);
  // Only the bottom of the hanging thorn overlaps a standing hood.
  const aboveHead = Math.max(0, chargeClearance + radius - body.height);
  const reach = jump ? radius : Math.sqrt(Math.max(0, radius * radius - aboveHead * aboveHead));
  const near = (dir > 0 ? body.x : -body.x - body.width) - reach;
  const far = (dir > 0 ? body.x + body.width : -body.x) + reach;
  const origin = (from - player.x) * dir, end = (stop - player.x) * dir;
  if ((live && boss.hit) || origin >= far || end <= near) return null;

  const slow = scene.powerManager.slowEffect();
  function position(actionMs, waitMs = 0) {
    // A charged slide starts Death's Delay on input. Before input, only an
    // already-active slow changes how far the Guardian travels.
    const active = player.slowMs || 0;
    const triggers = !jump && !player.holdSlide && player.slowCooldownMs <= waitMs;
    const remaining = triggers ? slow.durationMs : Math.max(0, active - waitMs);
    const slowed = Math.min(waitMs, active) + Math.min(actionMs, remaining);
    // A dodge releases stored time on input. Only the waiting period
    // is slowed by it. Death's Delay still owns the actual slide.
    const waitLoss = fight.campaign.manualFocus && player.focusMs>0 ? waitMs-fight.trail.worldMs(waitMs) : 0;
    const t = (age + waitMs + actionMs - waitLoss - (1 - slow.multiplier) * slowed) / duration;
    if (t < 0) return -Infinity;
    const x = origin + (to - from) * dir * (jump ? t : boundProgress(t));
    return t >= 1 || x >= end ? Infinity : x;
  }
  return {position, live, near, far, radius};
}

function dodgeCue(fight, boss, jump) {
  const path = crossing(fight, boss, jump);
  if (!path) return '';
  const {position, live, near, far, radius} = path;
  const scene = fight.scene, player = scene.player, dir = boss.dir;
  if (position(0) >= far) return live ? (jump ? 'Burr passed' : 'Charge passed') : '';
  const leadMs = 350;
  if (position(0, leadMs) < near) return '';

  const cfg = window.GRIM_CONFIG, meta = window.GRIM_META;
  const movingToward = scene.ui.arenaDirection === -dir;
  if (!player.grounded) {
    if (!jump || !player.jumpHeld) return '';
    if (movingToward) return dir > 0 ? 'Keep holding up-left' : 'Keep holding up-right';
    return player.jumpAgeMs < cfg.jumpCutWindowMs ? 'Keep Jump held' : '';
  }

  let riseMs = 0, finishMs;
  if (jump) {
    const launch = -meta.jumpVelocity(cfg.jumpVelocity, scene.runLoadout);
    const atClearance = Math.sqrt(Math.max(0, launch * launch - 2 * cfg.gravity * (2 * radius + 4)));
    riseMs = 1000 * (launch - atClearance) / cfg.gravity;
    finishMs = 1000 * (launch + atClearance) / cfg.gravity - 34;
  } else {
    finishMs = meta.slideDuration(cfg.slideMaxMs, scene.runLoadout) - 34;
    if (player.holdSlide) {
      if (player.sliding && movingToward) return dir > 0 ? 'Keep holding down-left' : 'Keep holding down-right';
      if (player.sliding && position(Math.max(0, finishMs - player.slideMs)) >= far) return 'Stay low';
      return 'Release to slide again';
    }
  }
  if (position(finishMs) >= far) {
    if (jump && position(riseMs) >= near) return '';
    return jump ? 'Hold Jump now' : 'Hold Slide now';
  }

  // Prefer a straight dodge if waiting still leaves 150 ms to respond. A
  // slow crossing on a narrow screen can require a diagonal toward the seed.
  for (let wait = 32; wait <= leadMs && position(riseMs, wait + 150) < near; wait += 32) {
    if (position(finishMs, wait) >= far) return '';
  }
  const bounds = fight.bounds(boss);
  const room = dir > 0 ? player.x - bounds.left : bounds.right - player.x;
  const travel = ms => Math.min(room, fight.moveSpeed() * ms / 1000);
  if (position(finishMs) + travel(finishMs) < far || (jump && position(riseMs) + travel(riseMs) >= near)) return '';
  if (jump) return dir > 0 ? 'Jump up-left now' : 'Jump up-right now';
  return dir > 0 ? 'Slide down-left now' : 'Slide down-right now';
}

function scytheGuide(fight, b) {
  const scene = fight.scene, player = scene.player;
  const heart = b.phase === 'open', name = heart ? 'heartwood' : 'vine';
  const target = fight.target();
  if (!target) return;
  // Leave time for the blade to arrive before the heart closes or the stag takes off.
  if (fight.duration(b) - b.ms < window.GRIM_CONFIG.attackDurationMs + 50)
    return {text:heart?'Heartwood closing':fight.campaign.antlerLock?'Hold Cut on the diamond':'Stag about to charge'};

  if(b.runIn&&fight.brakeTarget(b,target))return {target,control:'cut',brake:true,
    text:heart?'Tap Cut · Brake at heart':'Tap Cut · Brake at vine'};
  const offset = target.x - player.x, distance = Math.abs(offset);
  const toward = distance > 4 ? Math.sign(offset) : b.facing;
  if (!player.grounded || scene.graveRush) return {target, text:heart ? 'Heartwood exposed' : 'Golden vine'};
  if (scene.lowProfile || player.holdSlide) return {target, text:'Stand to cut the '+name};
  if (b.brake) return {text:'Brake Cut'};
  if (player.attackCooldownMs > 0) return {target, text:heart && b.cuts ? 'Heartwood struck' : 'Scythe recovering'};
  if (distance < 12 || !fight.canReachWithScythe(b,target,toward)) {
    const back = distance < 50, direction = back ? -toward : toward;
    const side = direction < 0 ? 'left' : 'right';
    return {target, control:side, text:back ? 'Step '+side+' from '+name : 'Move '+side+' to '+name};
  }
  if (scene.ui.arenaDirection) return {target, text:'Stop to cut the '+name};
  if (b.facing !== toward) return {target, text:'Face the '+name};
  return {target, control:'cut', text:heart ? 'Tap Cut · heartwood' : 'Tap Cut · golden vine'};
}

function cue(fight,b) {
  switch(b.phase) {
    case 'arrival': if(fight.scene.player.rescues && b.ms<1150)
      return fight.campaign.mothLure?'When it paws, jump then Cut':'Moths echo heartwood cuts';
      return fight.scene.player.focusReady ? 'Slow Time saved for the charge' : 'The grove wakes';
    case 'return': return 'Thorn returned';
    case 'wind': if(b.burrU!=null&&b.ms<400)return 'Gale Cut · −1';
      return dodgeCue(fight,b,false) || (b.armed>=0 ? 'Snare set' : b.returning && b.ms<220 ? 'It turns back' : '');
    case 'hoof': return dodgeCue(fight,b,true) || (b.second ? 'Another stomp' : 'Watch the forehoof');
    case 'burr': return dodgeCue(fight,b,true) || 'Thorn burr rolling';
    case 'bound': return dodgeCue(fight,b,false) || (atLoop(fight,b) ? 'Jump when the antlers catch' : b.armed>=0 ? 'Antlers to the snare' :
      fight.focusGuide(b) ? 'Slow Time to line up a cut' : 'Incoming charge');
    case 'snag': return b.countered ? (fight.scene.player.focusReady&&fight.scene.player.focusMs>0?
      'Charge broken · Time reclaimed':'Charge broken · Strike the heart') : 'Antlers caught';
    case 'rise': return b.countered ? 'The stag recovers' : b.caught ? 'The vine tears free' : '';
    default: return '';
  }
}

export class GroveArt {
  constructor(scene) { this.scene=scene; this.loading=new Set(); }

  prepare() {
    const s=this.scene;
    for(const [id,file] of [[hart,'./forest-hart.webp?v=34288d58d9ea'],[glade,'./forest-glade.webp?v=b3c19272d4be'],[grove,'./forest-grove.webp?v=da346390e8a4']]) {
      if(s.textures.exists(id)||this.loading.has(id)) continue;
      this.loading.add(id);
      const im=new Image();
      im.onerror=()=>this.loading.delete(id);
      im.onload=()=>{
        this.loading.delete(id);
        if(!s.sys.isActive()||s.textures.exists(id)) return;
        const texture=s.textures.addImage(id,im);
        if(id===hart) {
          for(let i=0;i<53;i++) texture.add(i,0,i%8*cellW,Math.floor(i/8)*cellH,cellW,cellH);
        } else if(id===glade) {
          const floor=Math.round(im.height*.85);
          texture.add('canopy',0,0,0,im.width,floor);
          texture.add('floor',0,0,floor,im.width,im.height-floor);
        } else {
          ['post','vine','burr','leaves'].forEach((name,i)=>texture.add(name,0,i%2*384,Math.floor(i/2)*384,384,384));
        }
      };
      im.src=new URL(file,import.meta.url).href;
    }
  }

  init() {
    const s=this.scene;
    this.ground=s.add.graphics().setDepth(7.25);
    this.ink=s.add.graphics().setDepth(7.85);
    this.glow=s.add.graphics().setDepth(15.2);
    this.hud=s.add.graphics().setScrollFactor(0).setDepth(17);
    this.caption=s.add.text(0,0,'',{fontFamily:'Georgia, serif',fontStyle:'bold',fontSize:'14px',
      color:'#fff2cf',stroke:'#21201e',strokeThickness:3}).setScrollFactor(0).setOrigin(.5,0).setDepth(17.1);
    this.prompt=s.add.text(0,0,'',{fontFamily:'Georgia, serif',fontSize:'14px',color:'#ffe5ab',
      stroke:'#201e21',strokeThickness:3}).setScrollFactor(0).setOrigin(.5,0).setDepth(17.1);
    this.images=new Map();
    this.galeSprite=(id,frame,x,y,size,angle)=>this.image('gale'+id,grove,frame,14.9)
      ?.setPosition(x,y).setDisplaySize(size,size).setAngle(angle).setAlpha(1);
  }

  image(id,texture,frame,depth) {
    let sprite=this.images.get(id);
    if(!sprite&&this.scene.textures.exists(texture)) {
      sprite=this.scene.add.image(0,0,texture,frame).setDepth(depth);
      this.images.set(id,sprite);
    }
    if(sprite) sprite.setFrame(frame).setVisible(true);
    return sprite;
  }

  hide() {
    if(!this.active) return;
    this.active=false;
    document.getElementById('game').classList.remove('forest-hunt');
    this.setPrompt('');
    for(const v of [this.ground,this.ink,this.glow,this.hud,this.caption,this.prompt,...this.images.values()]) v.setVisible(false);
  }

  setPrompt(text, control='') {
    if (this.promptText===text && this.promptControl===control) return;
    this.promptText=text; this.promptControl=control;
    document.getElementById('arena-cue').textContent=text;
    const controls=document.getElementById('controls');
    if (control) controls.dataset.forestAim=control;
    else controls.removeAttribute('data-forest-aim');
    const action=dodgePrompts[text.split(' · or ')[0]];
    const pad=this.scene.ui.joystick.pad;
    if (action) pad.dataset.dodge=action;
    else pad.removeAttribute('data-dodge');
  }

  post(fight,b,slot,p,pulse) {
    const g=this.ink, s=this.scene, knot=fight.vinePoint(b,slot);
    const d=slot?-1:1, y=s.terrain.anchorAt(knot.x);
    const size=Math.min(242,Math.max(148,202*p.scale));
    const top=y-size*.80, bright=fight.vineReady(b,slot);
    const set=b.armed===slot, caught=set&&b.caught;
    const tree=this.image('post'+slot,grove,'post',7.22);
    tree?.setPosition(knot.x-d*size*.36,y-size*.49+4).setDisplaySize(size,size).setFlipX(slot===1).setAlpha(.75).setTint(0xb5b1a0);
    if(!tree) rope(this.ground,[knot.x-d*size*.65,y,knot.x-d*size*.57,top+18,knot.x,top],9,0x695b48);
    if(caught && (b.phase==='snag'||b.phase==='open'||b.phase==='rise')) {
      const yank=b.phase==='snag'?Math.sin(Math.PI*limit(b.ms/480)):0;
      const strain=b.phase==='rise'?1-ease(b.ms/470):1;
      const hx=p.x+p.dir*(b.phase==='snag'?48:34)*p.scale,hy=p.y-(b.phase==='snag'?100:157)*p.scale;
      const cords=[knot.x,top,knot.x-d*3,top+10,hx-d*(9+4*yank),hy+9,hx,hy+15,hx+d*8,hy+3];
      rope(g,cords,5,0x4b4031,strain);rope(g,cords,2,amber,strain);
      if(b.phase==='snag'&&!s.reducedMotion) leaves(this.glow,hx,hy,limit(b.ms/480),16,amber,53);
      return;
    }
    if(set && !b.caught) {
      // When its retaining knot is cut, the formerly narrow vine opens into a
      // loop at antler height. Both sides stay tied to the painted overhang.
      const bottom=top+Math.min(89,size*.42),w=20+2*pulse;
      const loop=[knot.x,top,knot.x-w*.8,top+13,knot.x-w,top+37,knot.x-w*.62,bottom-9,
        knot.x,bottom,knot.x+w*.7,bottom-8,knot.x+w,top+32,knot.x+w*.5,top+10,knot.x,top];
      rope(g,loop,5,0x514533);rope(g,loop,2.4,amber);
      return;
    }
    const hanging=bright||b.phase==='arrival';
    const height=hanging?(knot.y-top)/.84:Math.max(23,(knot.y-top)*.52);
    const swaying=s.reducedMotion?0:Math.sin(s.elapsed*2.8+slot*2)*(hanging?1.5:3);
    const vine=this.image('vine'+slot,grove,'vine',7.72);
    vine?.setOrigin(.5,0).setPosition(knot.x,top).setDisplaySize(height*1.17,height)
      .setAngle(swaying).setAlpha(hanging?1:.65).setTint(hanging?0xffffff:0x9e9b7d);
    if(!vine) rope(g,[knot.x,top,knot.x+2,top+height*.61,knot.x,top+height*.84],3,hanging?amber:moss);
    if(hanging) {
      this.glow.fillStyle(amber,.12+.07*pulse).fillCircle(knot.x,knot.y,12+pulse*3);
      this.glow.fillStyle(0xb77935).fillTriangle(knot.x-5,knot.y-4,knot.x+5,knot.y-4,knot.x,knot.y+7);
      this.glow.fillStyle(ivory).fillTriangle(knot.x-4,knot.y-3,knot.x,knot.y-7,knot.x+3,knot.y-3);
    }
  }

  burr(q,angle) {
    const v=this.image('thorn',grove,'burr',14.8);
    v?.setPosition(q.x,q.y).setOrigin(.5).setDisplaySize(q.radius*2.18,q.radius*2.18).setAngle(angle);
    if(!v) {
      this.glow.fillStyle(0x6b5137).fillCircle(q.x,q.y,q.radius);
      this.glow.lineStyle(3,amber,1).strokeCircle(q.x,q.y,q.radius-2);
    }
  }

  gale(fight,b,t){
    const s=this.scene,g=this.glow,q=fight.windSeed(b);
    if(q){
      const burr=rollingBurr(fight,{...b,phase:'burr',ms:b.phase==='hoof'?0:b.ms});
      const points=[burr.x,burr.y,mix(burr.x,q.x,.55),q.y+68,q.x,q.y+20];
      rope(this.ink,points,4,0x112829,.75);
      rope(this.ink,points,1.8,0x83ffdf,.86);
      const ready=fight.canReturn(b)&&b.facing===q.dir;
      drawSeed(s,g,this.galeSprite,q,ready,q.dir);
      return ready;
    }
    if(b.phase==='return'){
      const x=fight.world(b,b.burrU),y=s.terrain.anchorAt(x)-22;
      if(t<.29){
        const u=ease(t/.29);
        this.burr({x,y,radius:22},b.dir*270*u);
        drawGust(s,g,this.galeSprite,{x:mix(fight.world(b,b.seedU),x,u),y:y-153*(1-u)},-b.dir,t);
      }else{
        const k=fight.heart(b),u=(t-.29)/.71;
        drawGust(s,g,this.galeSprite,{x:mix(x,k.x,u),y:mix(y,k.y,u)-79*4*u*(1-u)},-b.dir,t);
      }
    }
    if(b.burrU!=null&&b.flash>0&&(b.phase==='wind'||b.phase==='fall')&&b.ms<190)
      drawBurst(s,g,this.galeSprite,fight.heart(b),b.ms/190);
  }

  // Two mint chevrons point into the heart. Their ring runs down on the
  // Guardian's clock. The foot trail and impact use the player's clock.
  chase(fight,b,barX,barY,w) {
    const s=this.scene,g=this.glow,dir=b.dir,mint=0x8ffff0;
    const ready=fight.chaseReady(b),moving=fight.chasing(b);
    if(ready||moving){
      const {x,y}=fight.heart(b);
      if(ready){
        const time=fight.chaseWindow(b);
        g.lineStyle(5,0x172c30,.92).strokeCircle(x,y,22);
        g.lineStyle(2.5,mint,1).beginPath().arc(x,y,22,-Math.PI/2,Math.PI*(2*time-.5)).strokePath();
        for(const d of [30,39]){
          const cx=x-dir*d,mark=[cx-dir*5,y-7,cx+dir*2,y,cx-dir*5,y+7];
          rope(g,mark,5,0x142627);
          rope(g,mark,2,mint);
        }
      }else if(!s.reducedMotion){
        const from=fight.world(b,b.chaseFrom),to=s.player.x,feet=s.player.y;
        for(let i=0;i<3;i++){
          const h=feet-13-i*10;
          const start=mix(from,to,i*.19);
          g.fillStyle(mint,.58-i*.12).fillTriangle(start,h,to,h-4,to,h+1);
        }
      }
      return ready?'Tap Cut · Chase the stag':'Chase Cut';
    }
    // An echo has its own impact and removes a different health segment.
    if(b.chaseDamage && !(b.echoAt>=b.chaseHitAt)){
      const t=limit((s.elapsed-b.chaseHitAt)/.48);
      if(t<1){
        const {x,y}=fight.heart(b);
        const alpha=s.reducedFlashes ? .67 : 1-t;
        this.hud.fillStyle(mint,alpha).fillRect(barX+w*b.hp/b.maxHp,barY,w*b.chaseDamage/b.maxHp,5);
        const r=s.reducedMotion?24:16+22*t;
        g.lineStyle(2,mint,alpha).strokeCircle(x,y,r);
        g.lineStyle(3,ivory,alpha).lineBetween(x-dir*r,y+r,x+dir*r,y-r);
        if(!s.reducedMotion)leaves(g,x,y,t,12,mint,61);
        return 'Chase Cut · −'+b.chaseDamage;
      }
    }
    if(b.slipped&&b.phase==='land')return 'Clean slide · Watch the heart';
  }

  crosscut(fight,b,barX,barY,w) {
    const s=this.scene,g=this.glow,mint=0x8dffdc,ink=0x142322,gold=0xffc750;
    const {x,y}=fight.heart(b);
    if(b.crossHit!=null){
      const t=limit((s.elapsed-b.crossHit)/.56);
      if(t===1)return;
      const fade=s.reducedFlashes ? .72 : 1-t;
      const length=s.reducedMotion?24:15+28*(1-(1-t)**3);
      this.hud.fillStyle(gold,fade).fillRect(barX+w*b.hp/b.maxHp,barY,w*b.crossDamage/b.maxHp,5);
      for(const side of [-1,1]){
        const dx=side*length;
        rope(g,[x-dx,y-length,x+dx,y+length],8,ink,fade);
        g.fillStyle(side>0?mint:gold,fade).fillTriangle(x-dx,y-length,x+dx,y+length,x+side*6,y-3);
        g.lineStyle(2,ivory,fade).lineBetween(x-dx,y-length,x+dx,y+length);
      }
      if(!s.reducedMotion)leaves(g,x,y,t,18,mint,92);
      return {text:'Crosscut · −'+b.crossDamage};
    }
    if(b.phase!=='open'||!b.crossDir)return;
    const d=b.crossDir,line=fight.crossLine(b),end=line+d*fight.crossReach(b);
    const floor=s.terrain.anchorAt(line)-4;
    if(b.crossTravel==null){
      if(fight.pulse(b)==null||!s.player.grounded)return;
      // The first notch is the line the boots must cross. The chevrons
      // show which way to slide, even with motion and flashes reduced.
      for(const [width,color] of [[6,ink],[2.5,mint]]){
        rope(g,[line,floor-16,line,floor,end,floor,end,floor-6],width,color);
        for(const offset of [14,27,40]){
          const a=line+d*offset;
          rope(g,[a,floor-19,a+d*7,floor-13,a,floor-7],width,color);
        }
      }
      if(fight.pulse(b)<0 || s.player.sliding)
        return {text:d>0?'Wait for pulse or slide down-right':'Wait for pulse or slide down-left'};
      return;
    }
    if(b.crossTravel<1){
      rope(g,[line-d*28,floor,s.player.x,floor],5,ink);
      rope(g,[line-d*28,floor,s.player.x,floor],2,mint);
      return {text:'Crosscut · Turning'};
    }
    const time=fight.crossTime(b);
    if(!time && b.crossSwing==null)return;
    const ready=s.player.attackCooldownMs<=0;
    const points=[x-d*16,y-16,x+d*16,y+16];
    rope(g,points,6,ink);rope(g,points,3,mint);
    g.lineStyle(6,ink).strokeCircle(x,y,24);
    if(time)g.lineStyle(3,gold).beginPath().arc(x,y,24,-Math.PI/2,Math.PI*(2*time-.5)).strokePath();
    return ready?{text:'Tap Cut · Crosscut',control:'cut'}:{text:'Crosscut'};
  }

  heartwood(fight,b,guide,barX,barY,w) {
    const cross=fight.campaign.crosscut && (b.crossDir||b.crossHit!=null) && this.crosscut(fight,b,barX,barY,w);
    if(cross && (b.crossTravel!=null||b.crossHit!=null))return cross;
    const s=this.scene,g=this.glow,red=0xff7958,ink=0x311919;
    const beat=fight.pulse(b);
    if(beat!=null){
      const {x,y}=fight.heart(b),ready=beat>=0;
      const gap=ready?0:s.reducedMotion?10:-17*beat;
      // Split chevrons close around the actual hitbox. Keep direction and
      // stance instructions when another swing would miss.
      for(const side of [-1,1]){
        const a=x+side*gap;
        const half=[a,y-18,a+side*18,y,a,y+18];
        rope(g,half,6,ink);
        rope(g,half,3,ready?ivory:red);
      }
      rope(g,[x+3,y-12,x-4,y,x+4,y-2,x-3,y+12],3,red);
      if(ready){
        g.lineStyle(5,ink,.95).strokeCircle(x,y,24);
        g.lineStyle(3,red,1).beginPath().arc(x,y,24,-Math.PI/2,Math.PI*(1.5-2*beat)).strokePath();
      }
      if(cross)return cross;
      if(guide?.control==='cut'){
        if(ready)return {text:'Tap Cut · Break heartwood',control:'cut'};
        return {text:'Wait for the pulse'};
      }
      if(!ready&&s.player.attackCooldownMs>0)return {text:'Wait for the pulse'};
      return guide;
    }
    if(b.breakAt==null || b.echoAt>=b.breakAt)return;
    const t=limit((s.elapsed-b.breakAt)/.52);
    if(t>=1)return;
    const {x,y}=fight.heart(b),fade=s.reducedFlashes ? .66 : 1-t;
    this.hud.fillStyle(red,fade).fillRect(barX+w*b.hp/b.maxHp,barY,w*b.breakDamage/b.maxHp,5);
    const spread=s.reducedMotion?23:14+34*(1-(1-t)**3);
    for(const side of [-1,1]){
      const a=x+side*spread;
      rope(g,[a,y-spread,x+side*5,y+4,a,y+spread],6,ink,fade);
      rope(g,[a,y-spread,x+side*5,y+4,a,y+spread],3,ivory,fade);
    }
    if(!s.reducedMotion)leaves(g,x,y,t,18,red,82);
    return {text:'Heartwood Break · −'+b.breakDamage};
  }

  draw(fight,b) {
    if(!this.ink) this.init();
    if(!this.active) {
      this.active=true; document.getElementById('game').classList.add('forest-hunt');
    }
    const s=this.scene, p=hartPose(fight,b), t=limit(b.ms/fight.duration(b));
    const pulse=s.steadyCues ? .5 : .5+.5*Math.sin((s.elapsed-b.musicStart)*6.1), fade=p.alpha;
    for(const g of [this.ground,this.ink,this.glow,this.hud]) g.setVisible(true).clear();
    for(const v of this.images.values()) v.setVisible(false);
    const ground=this.ground,fx=this.glow;
    const floor=s.terrain.anchorAt(b.standX), top=s.renderCameraY, center=s.cameraX+s.width/2;
    const height=Math.max((floor-top+2)/.85,s.width/2), width=height*2;
    const reveal=b.phase==='arrival'?ease(t/.46):1;
    this.image('canopy',glade,'canopy',7.05)?.setOrigin(.5,1).setPosition(center,floor+.5)
      .setDisplaySize(width,height*.85+1).setAlpha(reveal);
    this.image('soil',glade,'floor',7.05)?.setOrigin(.5,0).setPosition(center,floor)
      .setDisplaySize(width,Math.max(height*.15,top+s.height-floor+1)).setAlpha(reveal);
    // The glade's contact shadow separates the animal's lift from its body animation.
    ground.fillStyle(0x201b1b,.26*fade).fillEllipse(p.x,p.floor+2,101*p.scale,11*p.scale);
    for(let slot=0;slot<2;slot++) this.post(fight,b,slot,p,pulse);
    const body=this.image('body',hart,p.frame,7.65);
    if(body) {
      body.setOrigin(.5,247/cellH).setPosition(p.x,p.y).setScale(p.scale,p.scale*p.stretch)
        .setAngle(p.angle).setFlipX(p.dir>0).setAlpha(fade);
      if(b.flash>0&&!s.reducedFlashes) body.setTint(0xffd89c); else body.clearTint();
    } else {
      // A slow texture download still shows the animal and the active targets.
      const g=this.ink, h=152*p.scale, x=p.x, y=p.y;
      g.fillStyle(0x615947,fade).fillEllipse(x,y-h*.52,h*.91,h*.42);
      g.fillStyle(0x959074,fade).fillEllipse(x+p.dir*h*.39,y-h*.68,h*.30,h*.24);
      for(const d of [-1,1]) {
        rope(g,[x+d*h*.28,y-h*.45,x+d*h*.32,y-h*.16,x+d*h*.35,y],5,0x71664f,fade);
        rope(g,[x+p.dir*h*.37,y-h*.74,x+p.dir*h*.42+d*9,y-h*.90,x+p.dir*h*.35+d*16,y-h],3,ivory,fade);
      }
    }
    if(b.bark)drawBark(fight,b,p,this.ink);
    if(b.phase==='hoof') {
      // Show the same burr forming at the raised hoof before it gains contact.
      // On a narrow screen a player close to that hoof needs the whole tell.
      const q=rollingBurr(fight,{...b,phase:'burr',ms:0});
      const grow=ease((t-.08)/.67),floor=q.y+q.radius;
      q.radius*=grow;q.y=floor-q.radius;
      ground.fillStyle(0x302a26,.30*grow).fillEllipse(q.x,floor+1,39*grow,6);
      if(grow>.02)this.burr(q,-b.dir*32*(1-grow));
    }
    if(b.phase==='burr') {
      const q=rollingBurr(fight,b); this.burr(q,b.dir*t*545);
      ground.fillStyle(0x251e20,.38).fillEllipse(q.x,q.y+q.radius,34,6);
      if(t<.32&&!s.reducedMotion) leaves(fx,fight.world(b,b.dir>0?0:1)+b.dir*36*p.scale,p.floor-6,t/.32,8,moss,34);
    }
    if(b.phase==='bound'||(b.phase==='wind'&&t>.80)) {
      const q=chargeBurr(fight,p), show=b.phase==='wind'?ease((t-.8)/.2):1;
      const attachX=p.x+p.dir*46*p.scale, attachY=p.y-82*p.scale;
      q.y=mix(attachY,q.y,show);
      rope(this.ink,[attachX,attachY,q.x+5, mix(attachY,q.y,.52),q.x,q.y],3.3,0x8d8054);
      this.burr(q,p.dir*(25+Math.sin(t*Math.PI)*22));
    }
    if(!s.reducedMotion&&(b.phase==='snag'||b.phase==='fall')) {
      for(let i=0;i<5;i++) {
        const u=limit((t-i*.05)/.76),a=i*2.39996;
        const x=p.x+Math.cos(a)*(22+i*6)*u, y=p.floor-69*p.scale+Math.sin(a)*24*u-39*u+73*u*u;
        const size=7+(i%3)*3;
        this.image('leaf'+i,grove,'leaves',14.85)?.setPosition(x,y).setDisplaySize(size,size)
          .setAngle(i*60+u*172).setAlpha(1-u);
      }
    }
    if(b.phase==='open'||(b.phase==='timeStep'&&!b.step.damage)) {
      const k=fight.heart(b);
      fx.fillStyle(amber,.19+.12*pulse).fillEllipse(k.x,k.y,31,35);
      fx.lineStyle(1.6,ivory,.87).strokeEllipse(k.x,k.y,12+pulse*5,17+pulse*5);
      fx.fillStyle(0xffe09a,.95).fillTriangle(k.x-4,k.y-4,k.x+5,k.y-5,k.x,k.y+7);
    }
    if(b.phase==='fall'&&!s.reducedMotion) {
      leaves(fx,p.x,p.floor-58*p.scale,limit(t/.88),21,amber,86);
      for(let i=0;i<8;i++) {
        const u=limit((t-i*.045)/.68),x=p.x+(i-3.5)*8+Math.sin(u*6+i)*10,y=p.floor-27-u*(68+i*7);
        fx.fillStyle(0xc1edc4,Math.sin(Math.PI*u)*.9).fillEllipse(x,y,4,7);
      }
    }
    const compact=s.width>s.height&&s.height<480;
    const y=compact?34:71, cx=s.width/2, w=Math.min(223,s.width*.53);
    const title='FOREST GUARDIAN'+(fight.campaign.hard?' · HARD':'');
    const slam=fight.campaign.snareSlam&&paintSlam(fight,b,p,fx);
    const lure=fight.campaign.mothLure&&fight.trail.moths.drawLure(fight,b,fx);
    const landed=b.lureAt!=null&&s.elapsed-b.lureAt<.48;
    const impact=b.slamHit!=null&&s.elapsed-b.slamHit<.43;
    this.caption.setVisible(true).setPosition(cx,y).setText(landed?
      (b.lureDamage?'MOTH LURE · −'+b.lureDamage:'STILL IN THE RING'):impact?'SNARE SLAM · −1':title);
    const barY=y+19;
    this.hud.fillStyle(0x302d29,.95).fillRoundedRect(cx-w/2-2,barY-2,w+4,9,3);
    this.hud.fillStyle(0xdfb477,.98).fillRoundedRect(cx-w/2,barY,w*limit(b.hp/b.maxHp),5,2);
    if(impact)this.hud.fillStyle(amber,1-(s.elapsed-b.slamHit)/.43)
      .fillRect(cx-w/2+w*(b.slamHp/b.maxHp),barY,w/b.maxHp,5);
    for(let i=1;i<b.maxHp;i++) this.hud.lineStyle(1,0x473d32,.75)
      .lineBetween(cx-w/2+w*i/b.maxHp,barY,cx-w/2+w*i/b.maxHp,barY+5);
    fight.trail.drawClock(fx);
    if(s.player.rescues)fight.trail.moths.drawEcho(fight,b,fx);
    if(b.phase==='heartRun'||b.phase==='lock'){
      const hint=b.carry?drawHeart(fight,b,this):drawLock(fight,b,fx,p);
      this.caption.setText(b.carry?'HEART RUN · '+b.carry.hits+'/'+(fight.campaign.hard?3:2):'ANTLER LOCK');
      this.prompt.setPosition(cx,barY+8).setText(hint.text).setVisible(true);
      if(s.state==='playing')this.setPrompt(hint.text,hint.control);
      else this.setPrompt('');
      return;
    }
    const root=fight.rootTarget(b);
    const low=root&&fight.rootReady(b,root);
    if(root)drawRoot(fx,root,root.thorn,low,-b.dir);
    const follow=b.phase==='snag'&&b.rooted&&!b.followed;
    let again=false;
    if(follow){
      const q=fight.rootSeed(b);
      again=s.player.grounded&&s.player.attackCooldownMs<=0&&b.facing===q.dir&&b.ms<825;
      drawRoot(fx,q,{x:p.x,y:p.y-49*p.scale},again,q.dir);
    }
    if(b.rooted&&(b.phase==='snag'||b.phase==='fall'))
      flare(s,fx,p.x,p.y-45*p.scale,(b.followed&&b.phase==='snag'?b.ms-b.finishAt+430:b.ms)/310);
    const ram=fight.campaign.burrRam&&drawRam(fight,b,fx);
    const counter=!ram&&fight.chargeGuide(b);
    if(counter) {
      const {x,y}=counter;
      const points=[x,y-22,x+22,y,x,y+22,x-22,y,x,y-22];
      rope(fx,points,5,0x30211e);
      rope(fx,points,2,ivory);
    }
    if(b.countered&&b.phase==='snag') {
      const x=p.x+p.dir*33*p.scale,y=p.floor-92;
      fx.lineStyle(3,ivory,1-t).lineBetween(x-24,y+22,x+24,y-22);
      fx.lineStyle(2,0xa8f9ee,1-t).strokeCircle(x,y,18+31*t);
    }
    const pendulum=fight.campaign.thornPendulum&&b.countered&&drawPendulum(fight,b,fx,cx-w/2,barY,w);
    if(pendulum?.caption)this.caption.setText(pendulum.caption);
    const gale=fight.campaign.gale&&this.gale(fight,b,t);
    const chase=fight.campaign.chaseCut&&this.chase(fight,b,cx-w/2,barY,w);
    if(fight.campaign.heartRun&&b.hp>2&&b.slipped){
      if(b.phase==='bound')this.caption.setText('HOLD CUT ON LANDING');
      if(b.phase==='land'||fight.chaseReady(b))this.caption.setText('HOLD CUT · HEART RUN');
    }
    const shave=fight.campaign.closeShave?fight.trail.shave:null;
    shave?.draw(fx);
    const warning=shave?.cue()?.text || (gale?(s.player.jumpAgeMs<window.GRIM_CONFIG.jumpCutWindowMs?
      'Keep Jump held · Cut':'Cut to return the thorn'):cue(fight,b));
    const bow=b.bow&&paintBow(fight,b,fx,cx-w/2,barY,w);
    const guide=!lure && !chase && !warning && (b.phase==='wind' || b.phase==='open') ? scytheGuide(fight,b) : null;
    const heart=fight.campaign.heartwoodBreak&&this.heartwood(fight,b,guide,cx-w/2,barY,w);
    if(guide?.brake||b.brake){
      // The gold heel marks the plant. A pair of short skid trails follows
      // the boots during windup, even if the player has let go of the stick.
      const a=b.brake,d=a?.dir??s.ui.arenaDirection;
      const target=a?(a.slot==null?fight.heart(b):fight.vinePoint(b,a.slot)):guide.target;
      const {left,right}=fight.bounds(b);
      const x=Math.max(left,Math.min(right,target.x-d*68)),y=s.terrain.anchorAt(x)-3;
      const mark=[x-d*10,y-12,x-d*10,y,x+d*12,y];
      rope(fx,mark,7,0x271d18);
      rope(fx,mark,3,amber);
      if(a&&!s.reducedMotion){
        const from=fight.world(b,a.from),to=s.player.x;
        for(const dy of [4,12]){
          fx.fillStyle(dy===4?ivory:amber,.83).fillTriangle(from,y-dy,to,y-dy-3,to,y-dy+2);
        }
      }
    }
    if (guide?.target&&!heart) {
      const {x,y}=guide.target, radius=guide.control==='cut'?17:14;
      const diamond=[x,y-radius,x+radius,y,x,y+radius,x-radius,y,x,y-radius];
      rope(fx,diamond,4,0x30251d);
      rope(fx,diamond,2,ivory);
    }
    // An urgent dodge or a Gale Cut retains priority. Sliding commits the
    // player to the low approach and lights Cut instead of the joystick.
    const wave=fight.campaign.reapingWave&&fight.trail.wave;
    const hint=wave&&wave.cue(fight,b);
    const show=hint&&(hint.control||b.phase==='reap'||!dodgePrompts[warning]&&!gale);
    if(b.phase==='reap'){
      const a=s.player.reap;
      if(!a.hits)this.burr({...wave.point(a,0,0,fight,b),radius:b.second?18:22},0);
      wave.draw(fx,fight,b);
    }
    const bloom=fight.campaign.bloomTrap&&drawBloom(fight,b,fx);
    const step=!bloom&&fight.campaign.timeStep&&(b.phase==='hoof'||b.phase==='burr'||b.step)&&drawStep(fight,b,fx);
    // Planting is optional. Keep the incoming jump warning if the player
    // has not started a hold. A planted flower already owns the roll.
    const trap=bloom&&(bloom.control==='plant'?b.bloomMs||!dodgePrompts[warning]:!heart?.text||!bloom.control);
    const counterCue=fight.campaign.antlerLock?'Hold Cut to lock':'Cut the charging thorn';
    const text=trap?bloom.text:step?.text || ram?.text || pendulum?.text || lure?.text || (show?hint.text:slam || bow?.text || chase || heart?.text || (low?'Stay low · Cut the root':again?'Cut again · Double hit':
      follow?'Root Rush · −1':b.rooted&&b.phase==='snag'?'Double hit · −2':counter ? (dodgePrompts[warning]?warning+(fight.campaign.antlerLock?' · or hold Cut':' · or Cut'):counterCue)
      : b.echoMs>0?'Mothlight · Echo':!guide?.control&&b.echoAt!=null&&s.elapsed-b.echoAt<.32?'Echo hit · −1'
      : warning || guide?.text || ''));
    this.prompt.setPosition(cx,barY+8).setText(text).setVisible(Boolean(text));
    if (s.state==='playing') this.setPrompt(text,trap?(bloom.control||''):step?(step.control||''):ram?(ram.control||''):pendulum?.text?pendulum.control:lure?lure.control:show?(hint.control?'cut':''):low||again||counter||gale||fight.chaseReady(b)?'cut':(bow||heart||guide)?.control);
    else this.setPrompt('');
  }
}
