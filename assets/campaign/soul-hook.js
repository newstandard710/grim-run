import {startSweep, sweepCue} from './prism-sweep.js?v=f95bacd77646';

// On a miss the emitter needs room to wind up again. Only the two long
// opening galleries and the last lantern before the Sentinel have that space
// on every seed. The next beam of a pair is always a dodge or a parry.
export const reelMs=1390;
const ink=0x21182d, jade=0x80ffdb, gold=0xffbf58, pearl=0xfff7d6;
const mix=(a,b,t)=>a+(b-a)*t;
function ease(t){
  t=Math.min(1,Math.max(0,t));
  return t*t*(3-2*t);
}

export function hookId(fight,locked){
  const s=fight.scene,b=fight.campaign.guardian,p=s.player;
  if(!fight.campaign.soulHook||s.graveRush||(b||p).hookSpent)return;
  if(b){
    if(!b.mirrorDuel||b.phase!=='align'||b.twin)return;
  }else if(p.prismPhase!=='warning'||p.prismRepeat||p.prismSecond||
    (p.nextPrism>2&&p.nextPrism!==s.forestRoute.prisms.length))return;
  // Lock the choice on launch. Standing up or sliding under a bolt in
  // flight must not turn one kind of shot into the other.
  const base=b?'wick-'+b.cycle:'hook-'+p.nextPrism;
  const sweep=fight.campaign.prismSweep&&(locked?locked==='sweep-'+base:p.grounded&&p.sliding&&p.holdSlide);
  const id=sweep?'sweep-'+base:base;
  // Give the last indicated shot time to reach the moving socket. A free
  // shot or a bolt from a previous warning can never acquire this extension.
  const remaining=b?fight.duration(b)-b.ms:fight.warningMs-p.prismMs;
  if(remaining>=(locked===id?360:610))return id;
}

export function latch(fight,aim){
  const s=fight.scene,b=fight.campaign.guardian,p=s.player,h=b||p;
  if(!aim?.id||aim.id!==hookId(fight,aim.id))return false;
  h.hookSpent=true;
  if(aim.id.startsWith('sweep-')){
    startSweep(fight,h);
    return true;
  }
  h.hookSwing=s.swingSequence;
  h.hookReach=aim.x-p.x;
  h.hookHeight=s.terrain.anchorAt(p.x)-aim.y;
  if(b){b.phase='reel';b.ms=0;}
  else{p.prismPhase='reel';p.prismMs=0;}
  s.puff(aim.x,aim.y,jade,7);
  window.GRIM_ACTION_AUDIO?.play('hook-catch');
  return true;
}

// The same point drives the painting, the chain and Scythe contact. Store
// only relative coordinates so rotation and Rewind don't detach the hook.
export function hookPoint(s){
  const b=s.campaign.guardian,p=s.player,h=b||p;
  const ms=b?b.ms:p.prismMs,high=b?b.high:p.prismHigh;
  const pull=ease(ms/285),lift=high?1:ease((ms-575)/305);
  const air=high||ms>=735;
  const x=p.x+mix(h.hookReach,72,pull)+lift*13-10*Math.sin(pull*Math.PI);
  const height=mix(h.hookHeight,mix(60,161,lift),pull)+12*Math.sin(Math.PI*lift);
  const stance=air?!p.grounded&&s.terrain.anchorAt(p.x)-s.feetY>=38:p.grounded;
  const ready=ms>=175&&ms<reelMs&&stance&&!s.graveRush;
  return {x,y:s.terrain.anchorAt(p.x)-height,ms,air,ready};
}

export function hookCue(fight){
  const s=fight.scene,p=s.player,b=fight.campaign.guardian;
  if((b?b.phase:p.prismPhase)==='sweep')return sweepCue(fight);
  if(fight.campaign.prismSweep&&s.bullets.some(v=>!v.dead&&v.kind==='prism'&&v.campaignTarget?.startsWith('sweep-')))
    return {sweep:true,text:'Prism Sweep'};
  const id=hookId(fight);
  if(fight.campaign.prismSweep&&id&&s.gunCooldownMs<=0)
    return {sweep:true,text:id.startsWith('sweep-')?'Shoot · Prism Sweep':'Shoot to hook · Slide + Shoot to sweep',control:'crossbow'};
  if(id&&s.gunCooldownMs<=0)return {text:b?'Shoot to hook the wick':'Shoot to hook the lantern',control:'crossbow'};
  if((b?b.phase:p.prismPhase)!=='reel')return;
  const {ms,air,ready}=hookPoint(s);
  const reward=b?'2 damage':'2 Gold';
  if(ready&&p.attackCooldownMs<=0&&ms<reelMs-115&&(air||ms<490))
    return {text:air?'Cut · '+reward:'Cut for 1 or wait for 2',control:'attack'};
  if((air||ms>=490)&&p.grounded&&ms<reelMs-255)
    return {text:'Jump then Cut · '+reward,control:'jump'};
  return {text:ms>reelMs-115?'Hook slipping':'Soul Hook'};
}

export function sever(fight,hits){
  const s=fight.scene,p=s.player,b=fight.campaign.guardian,h=b||p;
  if(s.swingSequence<=h.hookSwing)return;
  const q=hookPoint(s);
  if(!q.ready||!hits({x:q.x-24,y:q.y-28,width:48,height:56}))return;
  const n=q.air?2:1,amount=b?Math.min(n,b.hp):n;
  if(b){
    b.hp-=amount;p.hookDamage=(p.hookDamage||0)+amount;
    b.phase=b.hp?'struck':'fall';b.ms=0;
    window.GRIM_ACTION_AUDIO?.play(b.hp?'guardian-prism-crack':'guardian-prism-break');
  }else{
    p.prismPhase=null;
    p.hookGold=(p.hookGold||0)+amount;
    s.coinCount+=amount;s.goldCollected+=amount;
  }
  h.hookBreak={at:s.elapsed,x:q.x,height:s.terrain.anchorAt(q.x)-q.y,air:q.air};
  s.puff(q.x,q.y,q.air?gold:jade,8);
  s.trailCounter(q.air?'hook-rise':'hook-cut','Soul Hook · '+(b?'−'+amount+' HP':'+'+amount+' Gold'));
}

// Each link follows a bowed chain, taut on the way in and slack as the
// lantern rises. The ring shows remaining time. Two barbs mark the air hit.
export function drawHook(g,s,q){
  const {x,y,ms,air,ready}=q,color=air?gold:jade;
  const ax=s.player.x+22,ay=s.feetY-(s.lowProfile?25:56);
  const bow=5+18*ease(ms/540);
  const count=Math.max(3,Math.ceil(Math.hypot(x-ax,y-ay)/12));
  for(let i=0;i<count;i++){
    const t=(i+.5)/count;
    g.save().translateCanvas(mix(ax,x,t),mix(ay,y,t)+bow*4*t*(1-t))
      .rotateCanvas(Math.atan2(y-ay+bow*4*(1-2*t),x-ax));
    g.lineStyle(5,ink).strokeEllipse(0,0,12,i%2?3:7);
    g.lineStyle(2,i%2?pearl:color).strokeEllipse(0,0,12,i%2?3:7);
    g.restore();
  }
  const r=s.campaign.guardian?24:31,start=-Math.PI/2;
  g.lineStyle(5,ink,.96).strokeCircle(x,y,r);
  g.lineStyle(2.5,ready?color:0xb9a4cf).beginPath().arc(x,y,r,start,start+Math.PI*2*(1-ms/reelMs)).strokePath();
  for(const sign of [-1,1]){
    for(const [width,tint] of [[6,ink],[3,ready?pearl:color]]){
      const dx=sign*(r+(ready?0:6));
      g.lineStyle(width,tint).beginPath().moveTo(x+dx+sign*6,y-9).lineTo(x+dx-sign*2,y)
        .lineTo(x+dx+sign*6,y+9).strokePath();
    }
  }
  for(const i of air?[-1,1]:[0]){
    const cx=x+i*6,cy=y-r;
    g.fillStyle(ink).fillCircle(cx,cy,6);
    g.fillStyle(color).fillCircle(cx,cy,4);
  }
}

// Break at the actual contact point, even on a high finishing blow. Use
// the run clock so pausing or replaying the strike keeps the same shards.
export function drawBreak(g,s,hit){
  const t=(s.elapsed-hit.at)/.32;
  if(t<0||t>=1)return;
  const x=hit.x,y=s.terrain.anchorAt(x)-hit.height,color=hit.air?gold:jade;
  const radius=s.reducedMotion?22:14+38*(1-(1-t)**3);
  g.lineStyle(3,color,(1-t)*.85).strokeCircle(x,y,radius);
  if(s.reducedMotion)return;
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5+.17,d=radius*(.75+.22*(i%3));
    g.save().translateCanvas(x+Math.cos(a)*d,y+Math.sin(a)*d+24*t*t).rotateCanvas(a+t*2);
    g.fillStyle(i%2?color:0xb6a6ff,1-t).fillTriangle(-5,-4,12,0,-6,5);
    g.fillStyle(s.reducedFlashes?color:pearl,1-t).fillTriangle(-5,-4,12,0,-2,0);
    g.restore();
  }
}
