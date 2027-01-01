// The giant's returning punch follows the rider until the jaws close.
// Keep heights relative to the road so rotating never moves a strike.
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const sound=key=>window.GRIM_ACTION_AUDIO?.play(key);
const ink=0x211927,iron=0x50414e,copper=0xc37448,cream=0xfff0c8;
const gold=0xffcb46,mint=0x74ffe0,hot=0xff6747;
const lift=500,change=180,drive=205,kick=410,drop=520;
const high=128,low=70;
const height=up=>up?high:low;
const reach=up=>up?136:153;
const guard=d=>d.cross?!d.up:d.up;
const tracking=d=>d.hard?840:1050;
const limit=(b,d)=>!d.hits?2500:b.hinge?1320:d.hard?1480:1840;

export class TitanFeint {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  ready(b){
    const s=this.s,p=s.player;
    return this.f.campaign.titanFeint&&b?.phase==='bridge'&&b.causeway&&b.onArm&&
      p.grounded&&!p.sliding&&!p.attackMs&&!s.graveRush&&s.gunUnlocked&&s.gunCooldownMs<=0&&
      p.x<=b.shoulderX&&this.f.armY(p.x)!=null;
  }

  shoot(b){
    if(!this.ready(b))return false;
    const s=this.s,p=s.player;
    b.feint={stage:'lift',x:p.x,from:this.f.floor()-p.y,up:!(b.pass%2),hits:0,damage:0,
      hard:this.f.campaign.hard,shift:0};
    b.phase='feint';b.ms=0;b.scrollRate=0;b.onArm=false;
    p.visualFireMs=window.GRIM_COMBAT_ART?.FIRE_MS||180;
    p.visualShotMotion=s.combatArt?.shotReady===true;
    s.motionArt?.rising?.acceptBow();
    sound('bow-shot');
    return true;
  }

  // Rewind copies the guardian shallowly. Replace the nested ride on
  // every change, including between two inputs on the same frame.
  jump(b){
    const d=b.feint;
    if(!['track','open'].includes(d.stage)||d.queued||d.shift>0)return;
    b.feint={...d,up:!d.up,shift:change};
    sound('anvil-lift');
  }

  lock(b,d){
    d.block=guard(d);d.stage='open';b.ms=0;
    sound('fault-snap');
  }

  cut(b){
    const d=b.feint={...b.feint};
    if(d.stage==='track')return this.lock(b,d);
    if(d.stage!=='open')return;
    // Accept the second tap while the fist is still moving between heights.
    if(d.shift>0){d.queued=true;return;}
    this.punch(b,d);
  }

  punch(b,d){
    d.stage='punch';b.ms=0;
    const s=this.s,p=s.player;
    p.attackMs=p.previousAttackMs=window.GRIM_CONFIG.attackDurationMs;
    p.visualLandingMs=0;
    s.swingSequence++;
    sound('swing');
  }

  contact(b,d){
    const s=this.s,p=s.player;
    d.stage='impact';b.ms=0;
    d.blocked=d.up===d.block;
    const n=d.blocked?0:Math.min(b.hp,d.hits===2?2:1);
    d.last=n;
    if(n){
      b.hp-=n;d.hits++;d.damage+=n;
      p.titanDamage=(p.titanDamage||0)+n;
    }
    s.puff(d.x+reach(d.up),this.f.floor()-height(d.up),n?gold:hot,n?14:6);
    sound(!n?'guardian-basalt-knock':n===2?'anvil-smash':'anvil-strike');
  }

  step(b,dt){
    const d=b.feint={...b.feint};
    d.shift=Math.max(0,d.shift-dt);
    const ms=b.ms;
    switch(d.stage){
      case 'lift':
        if(ms>=lift){
          d.block=!d.up;d.stage='open';b.ms=0;sound('fault-open');
        }
        break;
      case 'track':
        if(ms>=tracking(d))this.lock(b,d);
        break;
      case 'open':
        if(d.queued){
          if(!d.shift){d.queued=false;this.punch(b,d);}
        }else if(ms>=limit(b,d)){
          d.late=true;d.stage='drop';b.ms=0;sound('anvil-glance');
        }
        break;
      case 'punch':
        if(ms>=drive)this.contact(b,d);
        break;
      case 'impact':
        if(ms>=kick){
          b.ms=0;
          if(!b.hp||d.blocked||d.hits===3)d.stage='drop';
          else{
            d.stage='track';
            // Hard's second counter anticipates the usual height switch.
            d.cross=d.hard&&d.hits===2;
            sound('guardian-basalt-wind');
          }
        }
        break;
      case 'drop':
        if(ms>=drop){
          const p=this.s.player;
          p.x=d.x;p.y=this.f.floor();
          b.phase=b.hp?'recover':'fall';b.ms=0;b.scrollRate=b.hp?.42:.31;
          b.hitPart='fist';b.missed=!d.damage;
          delete b.feint;
          if(!b.hp)sound('guardian-basalt-fall');
          else sound('slab-land');
          return;
        }
    }
    const pos=this.position(b);
    this.s.player.x=pos.x;this.s.player.y=pos.y;
  }

  // The boots, knuckles, pin and contact particles use the same trajectory.
  position(b){
    const d=b.feint,t=b.ms,floor=this.f.floor();
    const mount=d.stage==='lift'?ease(t/lift):1;
    const lower=d.stage==='drop'?ease(t/drop):0;
    const h=mix(height(d.up),height(!d.up),ease(d.shift/change));
    const thrust=d.stage==='punch'?ease(t/drive):d.stage==='impact'?1-ease((t-85)/(kick-85)):0;
    const end=reach(d.up)-(d.up===d.block?60:34);
    return {x:d.x+end*thrust,y:floor-mix(d.from,h+19,mount)*(1-lower),mount,lower,thrust};
  }

  cue(b){
    if(this.ready(b))return {text:'Shoot to ride · or Cut',control:'crossbow'};
    const d=b.feint;
    if(!d)return;
    switch(d.stage){
      case 'lift':return {text:'Titan Feint'};
      case 'track':return {text:d.cross?'Cross guard · Cut to bait':'Cut to bait the guard',control:'attack'};
      case 'open':
        if(d.up===d.block)return {text:'Jump · switch height',control:'jump'};
        if(d.queued)return {text:'Punch queued'};
        if(d.hits<2)return {text:'Cut to punch',control:'attack'};
        const finisher=b.hp===1?'Cut to finish':'Cut · 2 damage';
        return {text:d.cross?'Stay · '+finisher:finisher,control:'attack'};
      case 'punch':return {text:d.up?'High punch':'Low punch'};
      case 'impact':return {text:d.blocked?'Blocked · switch first':'Hit · '+d.damage+' damage'};
      case 'drop':return {text:d.late?'Too late · try again':d.blocked?'Guard held':'Titan Feint · '+d.damage+' damage'};
    }
  }

  // Fold the actual forearm back toward the torso. Lift from the same
  // bridge the player boarded, with a fixed lens during the lunge.
  pose(b){
    const d=b.feint,p=this.position(b),floor=this.f.floor(),t=p.mount;
    const {hand,elbow}=this.f.bridge(b),core=this.f.targetPart(b,'shoulder');
    const recoil=d.stage==='impact'&&!d.blocked&&!this.s.reducedMotion?Math.sin(Math.PI*clamp(b.ms/kick)):0;
    const socketX=mix(core.x,d.x+187,t)+13*recoil;
    const shoulder={x:socketX,y:mix(core.y,floor-117,t)};
    const palm={x:mix(hand.x,p.x-21,t),y:mix(hand.y,p.y+8,t)};
    return {frame:2,shoulder,sole:shoulder.y+118.7,lean:recoil*6,hand:palm,
      elbow:{x:mix(elbow.x,d.x+96-26*p.thrust,t),y:mix(elbow.y,floor-25-11*p.thrust,t)}};
  }

  draw(g,b){
    const d=b.feint;
    if(!d){
      if(this.ready(b)){
        const {x,y}=this.f.targetPart(b,b.elbowX-this.s.player.x>25?'elbow':'shoulder');
        brackets(g,x,y,18,mint);
      }
      return;
    }
    const floor=this.f.floor(),p=this.position(b),stage=d.stage;
    const aim=stage==='track',open=stage==='open';
    const block=aim?guard(d):d.block;
    if(stage==='lift'){
      const x=p.x+48,y=p.y-26,t=clamp(b.ms/230);
      g.lineStyle(3,mint).lineBetween(p.x+15,p.y-38,p.x+15+33*t,p.y-38+12*t);
      brackets(g,x,y,17-9*t,cream);
    }
    if(open||aim||stage==='punch'){
      for(const up of [false,true]){
        const x=d.x+reach(up),y=floor-height(up);
        if(up===block){
          // A shield with crossed bars and teeth identifies the unsafe
          // height even when the player can't distinguish the colours.
          const a=x-24;
          if(aim){
            brackets(g,a,y,27-12*clamp(b.ms/tracking(d)),hot);
            g.lineStyle(3,cream).strokeCircle(a,y,6);
          }else{
            for(let i=0;i<3;i++){
              const x=a-i*23-15;
              g.lineStyle(3,hot,.72).lineBetween(x,y-5,x-6,y).lineBetween(x-6,y,x,y+5);
            }
            g.fillStyle(ink).fillRoundedRect(a-14,y-27,29,54,6);
            g.fillStyle(iron).fillRoundedRect(a-11,y-24,23,48,4);
            g.lineStyle(3,hot).lineBetween(a-11,y-20,a-11,y+20);
            for(const sign of [-1,1]){
              g.lineStyle(3,cream).lineBetween(a-6,y+sign*10,a+7,y-sign*10);
              g.fillStyle(hot).fillTriangle(a-10,y+sign*21,a-19,y+sign*13,a-10,y+sign*8);
            }
          }
        }else if(!aim){
          const lit=d.up===up,double=d.hits===2&&b.hp>1,r=double?18:15;
          if(lit)for(let a=p.x+43;a<x-r-4;a+=12)
            g.fillStyle(cream).fillCircle(a,y,2);
          g.fillStyle(ink,.9).fillCircle(x,y,r+3);
          g.lineStyle(3,iron).strokeCircle(x,y,r);
          const part=open?1-clamp(b.ms/limit(b,d)):1;
          g.lineStyle(3,lit?gold:mint).beginPath().arc(x,y,r,-Math.PI/2,part*Math.PI*2-Math.PI/2).strokePath();
          if(double)g.lineStyle(2,cream).strokeCircle(x,y,12);
          g.fillStyle(lit?gold:mint).fillTriangle(x-6,y-8,x+7,y,x-6,y+8);
          if(lit)brackets(g,x,y,r+7,cream);
        }
      }
    }
    if(stage==='impact'){
      const t=clamp(b.ms/kick),x=d.x+reach(d.up)-(d.blocked?26:0),y=floor-height(d.up);
      const scale=this.s.reducedMotion?.55:t;
      g.lineStyle(4,d.blocked?hot:gold,1-t).strokeCircle(x,y,18+34*scale);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6,dx=Math.cos(a),dy=Math.sin(a),r=11+(i%2?28:48)*scale;
        g.lineStyle(i%2?3:5,d.blocked?hot:cream,1-t).lineBetween(x+r*dx,y+r*dy,x+(r+12)*dx,y+(r+12)*dy);
      }
    }
    gauntlet(g,p.x,p.y,p.mount*(1-p.lower),d.hits===2?gold:mint);
  }
}

function brackets(g,x,y,r,color){
  for(const side of [-1,1])for(const dir of [-1,1]){
    const a=x+side*r,z=y+dir*r;
    for(const [width,c] of [[6,ink],[3,color]])
      g.lineStyle(width,c).lineBetween(a-side*7,z,a,z).lineBetween(a,z,a,z-dir*7);
  }
}

function gauntlet(g,x,y,t,color){
  if(t<=0)return;
  // Split flagstones, four bronze knuckles and a glowing fault through the cuff.
  const plate=(shade,...pairs)=>g.fillStyle(shade,t).fillPoints(pairs.map(([a,b])=>({x:x+a,y:y+b})),true);
  plate(ink,[-35,3],[-26,-2],[24,-2],[34,6],[33,31],[21,42],[-20,40],[-34,32]);
  plate(iron,[-31,5],[-14,1],[16,2],[17,34],[-12,37],[-28,30]);
  plate(0x837674,[-28,6],[-16,2],[15,3],[5,20],[-14,24]);
  plate(0x433b44,[-17,27],[6,19],[21,36],[-7,37]);
  plate(copper,[-29,5],[-21,2],[-17,36],[-24,32]);
  g.lineStyle(2,cream,t).lineBetween(x-23,y+3,x-20,y+33);
  g.lineStyle(3,color,t).lineBetween(x-24,y+1,x+19,y+1);
  for(let i=0;i<4;i++){
    const a=x+10-Math.abs(1-i)*3,h=y+i*9+1;
    g.fillStyle(ink,t).fillRoundedRect(a-2,h-1,25,13,4);
    g.fillStyle(0x7b483c,t).fillRoundedRect(a,h+1,21,9,3);
    g.fillStyle(copper,t).fillRoundedRect(a+3,h+1,17,6,2);
    g.lineStyle(1.6,cream,t).lineBetween(a+4,h+2,a+17,h+2).lineBetween(a+17,h+2,a+20,h+4);
    g.lineStyle(2,color,t).lineBetween(a+21,h+4,a+21,h+8);
  }
  for(const [c,w] of [[ink,6],[color,2.5]])
    g.lineStyle(w,c,t).lineBetween(x+1,y+4,x-10,y+18).lineBetween(x-10,y+18,x,y+16).lineBetween(x,y+16,x-8,y+31);
}
