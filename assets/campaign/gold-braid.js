// Travel from the strike drives the two threads, the release window and
// the falling Gold. The blade and pickup tests keep their normal clocks.
const marks=new Map([[111,74],[853,82],[1657,88]]);
const close=132,ink=0x21182a,mint=0x89ffdc,gold=0xffbf39,ivory=0xfff8de;
const clamp=t=>Math.min(1,Math.max(0,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const upright=s=>s.player.grounded&&!s.lowProfile&&!s.graveRush&&
  !s.campaign.guardian&&s.player.hp>0;

export class GoldBraid {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  marked(a){return this.s.campaign.goldBraid&&!a.fork&&marks.has(a.meters);}

  catch(a){
    const s=this.s;
    if(this.marked(a)&&a.standingHit&&s.ui.cutting&&upright(s))a.braiding=true;
  }

  ready(a){
    const dx=this.s.player.x-a.launch;
    return a.braiding&&upright(this.s)&&dx>=marks.get(a.meters)&&dx<=close;
  }

  release(){
    const s=this.s,p=s.player,a=p.thorn;
    const ready=this.ready(a);
    delete a.braiding;
    if(!ready)return;
    const coins=s.coins.filter(c=>!c.taken&&c.kind==='thorn'&&c.knot===a.x);
    const high=coins.filter(c=>c.lane==='high');
    if(coins.length!==3||high.length!==2)return;
    // Commit the original pickups to a single lane. Never credit the wallet
    // here. Jumping out of the row can still leave coins behind.
    a.tied=p.x;
    // The last jump can leave an ordinary trail coin at 1,665 m.
    // Fit the row behind it without moving or claiming that pickup.
    const low=coins.find(c=>c.lane==='low');
    const loose=s.coins.find(c=>c.interval!=null&&!c.taken&&Math.abs(c.x-low.x)<108);
    const first=loose?Math.max(low.x,loose.x+36):low.x;
    for(const [i,c] of [low,...high].entries()){
      c.lane='low';
      c.fromX=c.x;
      c.fromOffset=c.offset;
      c.toX=first+36*i;
    }
    this.trail.observe('Gold Braid tied',a.meters);
    this.step(a);
  }

  step(a){
    const s=this.s,p=s.player;
    if(a.braiding){
      if(!upright(s)||p.x-a.launch>close){delete a.braiding;return;}
      if(!a.chimed&&this.ready(a)){
        a.chimed=true;
        window.GRIM_ACTION_AUDIO?.play('braid-cross');
      }
    }
    if(a.tied==null||a.swept)return;
    for(const c of s.coins){
      if(c.knot!==a.x||c.toX==null||c.taken)continue;
      // Each coin reaches the running lane before its leading pickup edge.
      const u=clamp((p.x-a.tied)/(c.toX-36-a.tied));
      c.x=c.fromX+(c.toX-c.fromX)*(1-(1-u)**3);
      c.baseY=s.terrain.anchorAt(c.x);
      c.offset=c.fromOffset+(-36-c.fromOffset)*ease(u);
    }
  }

  collect(a){
    const s=this.s,p=s.player;
    if(a.tied==null||a.swept||s.coins.some(c=>c.knot===a.x&&!c.taken))return;
    a.swept=s.elapsed;
    p.goldBraids=(p.goldBraids||0)+1;
    s.trailCounter('braid-tie','Gold Braid · 3 Gold');
    this.trail.observe('Gold Braid · 3 Gold',a.meters);
  }

  cue(a){
    const s=this.s;
    if(a.braiding&&upright(s)){
      if(this.ready(a))return {text:s.ui.cutting?'Release Cut now':'Tap Cut now',control:'attack'};
      return {text:'Hold Cut until the threads cross',control:'attack'};
    }
    if(a.tied!=null&&a.swept==null&&s.player.x-a.launch<210)return {text:'Run through all three'};
  }

  draw(a,g){
    if(!a.braiding&&a.tied==null)return;
    const s=this.s,p=s.player,dx=p.x-a.launch;
    if(dx>266)return;
    const x=a.launch+170,y=s.terrain.anchorAt(x)-87;
    const ready=this.ready(a),crossed=ready||a.tied!=null;
    const spread=clamp(1-dx/marks.get(a.meters));
    const color=crossed?gold:mint;
    // Trace the overhead pair down to a pair of moving needles. An X and a
    // shrinking rim mark the whole release interval, even with motion reduced.
    if(a.braiding){
      for(const d of [-1,1]){
        const tip=x+d*(spread*27-(ready?10:0));
        for(const [w,c] of [[6,ink],[2.5,color]]){
          g.lineStyle(w,c,1).beginPath().moveTo(x+d*21,y-39)
            .lineTo(x+d*(14+spread*14),y-16).lineTo(tip,y+10).strokePath();
        }
        g.fillStyle(ink,1).fillCircle(tip,y+10,5);
        g.fillStyle(ivory,1).fillCircle(tip,y+10,3);
      }
      if(ready){
        const left=(close-dx)/(close-marks.get(a.meters));
        g.lineStyle(6,ink,1).strokeCircle(x,y,23);
        g.lineStyle(3,gold,1).beginPath().arc(x,y,23,-Math.PI/2,(2*left-.5)*Math.PI).strokePath();
        g.fillStyle(ivory,1).fillCircle(x,y,5);
      }
      return;
    }
    if(a.swept!=null||s.reducedMotion)return;
    for(const c of s.coins){
      if(c.knot!==a.x||c.taken||c.toX==null||c.fromOffset===-36)continue;
      const u=clamp((c.offset-c.fromOffset)/(-36-c.fromOffset));
      for(const [w,col] of [[5,ink],[2,c.fromX>x?mint:gold]]){
        g.lineStyle(w,col,1-u).beginPath().moveTo(c.fromX,y-48)
          .lineTo(x,y).lineTo(c.x,c.baseY+c.offset).strokePath();
      }
    }
  }
}
