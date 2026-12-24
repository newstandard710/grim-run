// The sight and the flying shards use the same rays. Store the point of
// divergence in flight coordinates, never pixels or a precomputed reward.
const ink=0x17132b,mint=0x75ffe1,gold=0xffbf47,ivory=0xfff7da,violet=0xc29bff;
const burst=290;
const sound=id=>window.GRIM_ACTION_AUDIO?.play(id);
const travel=a=>Math.min(1,a.ms/a.span);
const spread=a=>a.second?40:78;
const offset=a=>a.second?(a.wide?25:17):a.wide?48:36;
const aligned=(a,t)=>Math.abs((1-t)*spread(a)-offset(a))<=(a.second?6:12);
const relay=a=>a.count>2&&!a.second;

export class ForkedLight {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  offered(){
    const s=this.s,p=s.player;
    // Share the rail's three long galleries, first volley and shot priority.
    return this.f.campaign.forkedLight&&!p.sliding&&!p.holdSlide&&
      s.gunCooldownMs<=0&&this.f.rail.offered();
  }

  begin(){
    if(!this.offered())return false;
    const c=this.f.campaign,b=c.guardian,p=this.s.player;
    const count=b?Math.min(b.hp,c.hard?4:3):Math.min(4,p.nextPrism+1);
    p.fork={count,ms:0,span:c.hard?1320:1500,wide:b?b.cycle%2===0:p.nextPrism!==2};
    (b||p).hookSpent=true;
    if(b){b.phase='fork';b.ms=0;}
    else{p.prismPhase='fork';p.prismMs=0;}
    sound('glass-link');
    return true;
  }

  shoot(){
    const p=this.s.player,a=p.fork;
    if(a.at!=null||a.hits!=null)return false;
    p.fork={...a,at:travel(a)};
    sound('prism-open');
    this.s.refreshTrailFeedback();
    return true;
  }

  cue(){
    const p=this.s.player,a=p.fork;
    if(!a){
      if(p.attackCooldownMs<=0&&this.offered())
        return {text:'Cut to fork · Slide + Cut to ride',option:'Shoot to hook',control:'crossbow',sweep:true};
      return;
    }
    if(a.hits!=null)return {text:a.hits?'Forked Light ×'+a.hits:'Miss · dodge the beam'};
    if(a.at!=null)return {text:aligned(a,a.at)?relay(a)?'Both prisms lit':'On target':
      (1-a.at)*spread(a)>offset(a)?'Too wide':'Too narrow'};
    if(aligned(a,travel(a)))return {text:a.second?'Shoot for '+a.count+' · wait for 2':'Shoot to split',control:'crossbow'};
    if((1-travel(a))*spread(a)<offset(a))return {text:a.second?'Hold fire for 2':'Too late'};
    return {text:a.second?'Keep 2 or split on gold':'Shoot when both rings turn gold'};
  }

  step(dt){
    const s=this.s,b=this.f.campaign.guardian,p=s.player,a={...p.fork};
    // Replace on write so a later hit cannot leak into an older Rewind frame.
    p.fork=a;
    a.ms+=dt;
    if(a.ms<a.span)return;
    if(a.hits==null){
      const hit=a.at!=null&&aligned(a,a.at);
      if(hit&&relay(a)){
        // Two lit prisms launch two rays. Leave them alone to keep both
        // hits, or risk the branching rays for extra hits at the next row.
        p.fork={...a,ms:a.ms-a.span,at:null,second:true,wide:!a.wide};
        sound('light-pair');
        return;
      }
      const n=hit?a.count:a.second?(a.at==null?2:4-a.count):0;
      a.hits=b?Math.min(n,b.hp):n;
      if(!a.hits)sound('flock-miss');
      else if(b){
        b.hp-=a.hits;
        p.forkDamage=(p.forkDamage||0)+a.hits;
        s.trailCounter(b.hp?'guardian-prism-crack':'guardian-prism-break','Forked Light · −'+a.hits+' HP');
      }else{
        p.forkGold=(p.forkGold||0)+n;
        s.coinCount+=n;s.goldCollected+=n;
        s.trailCounter('glass-split','Forked Light · +'+n+' Gold');
      }
    }
    if(a.ms<a.span+burst)return;
    delete p.fork;
    if(b){
      b.ms=0;
      b.phase=!b.hp?'fall':a.hits?'struck':'align';
      if(!a.hits)sound(b.high?'guardian-prism-lift':'guardian-prism-lower');
    }else{
      p.prismMs=0;
      if(a.hits)p.prismPhase=null;
      else this.f.warnRoad(p.prismHigh);
    }
  }

  draw(g,target){
    const s=this.s,p=s.player,a=p.fork,t=travel(a),at=a.at??t;
    const split=a.at!=null,lit=aligned(a,at),done=a.hits!=null;
    const x=p.x+29,end=target.x,tip=x+(end-x)*t,joint=x+(end-x)*at;
    const y=s.terrain.anchorAt(p.x)-101;
    const pop=done?(a.ms-a.span)/burst:0;
    // Silver dots mark the straight-through option. A three-way fork
    // branches only the upper ray. Its lower shard always flies straight.
    for(const centre of a.second?[-42,42]:[0]){
      const cy=y+centre,branches=centre<=0||a.count===4;
      const tint=branches&&lit?gold:mint;
      if(a.second&&!split){
        g.fillStyle(ink).fillCircle(end,cy,7);
        g.fillStyle(ivory).fillCircle(end,cy,4);
      }
      beam(g,x,cy,branches?joint:tip,cy,tint);
      if(branches)for(const sign of [-1,1]){
        const dest=cy+sign*offset(a),dy=sign*spread(a);
        if(!done||!split||!lit)socket(g,end,dest,lit,relay(a));
        if(done&&split&&lit)impact(g,s,end,dest,target,pop);
        if(!done){
          const reach=cy+dy*(1-at);
          const from=split?tip:joint,fy=cy+dy*(t-at);
          const dots=Math.ceil(Math.hypot(end-from,reach-fy)/9);
          for(let i=1;i<dots;i++){
            const u=i/dots,dx=from+(end-from)*u,yy=fy+(reach-fy)*u;
            g.fillStyle(ink).fillCircle(dx,yy,2.5);
            g.fillStyle(tint).fillCircle(dx,yy,1.6);
          }
          if(split){
            beam(g,joint,cy,tip,fy,tint);
            shard(g,tip,fy,tint);
          }else g.lineStyle(2,tint).strokeCircle(end,reach,4);
        }
      }
      if(!branches||!split){
        if(!done)shard(g,tip,cy,tint);
        else if(a.second)impact(g,s,end,cy,target,pop);
      }
    }
  }
}

function beam(g,x,y,ex,ey,color){
  for(const [w,c] of [[7,ink],[4,color],[1,ivory]])g.lineStyle(w,c,.95).lineBetween(x,y,ex,ey);
}

function shard(g,x,y,color){
  g.fillStyle(ink).fillTriangle(x-9,y-8,x+12,y,x-9,y+8);
  g.fillStyle(color).fillTriangle(x-6,y-5,x+9,y,x-6,y+5);
  g.fillStyle(ivory).fillTriangle(x-6,y-5,x+9,y,x-4,y+1);
}

function socket(g,x,y,lit,relay){
  g.fillStyle(ink,.94).fillCircle(x,y,13);
  g.lineStyle(lit?3:2,lit?gold:violet).strokeCircle(x,y,11);
  g.fillStyle(lit?gold:violet).fillTriangle(x-6,y,x,y-9,x+6,y).fillTriangle(x-6,y,x,y+9,x+6,y);
  g.fillStyle(ivory).fillTriangle(x-6,y,x,y-9,x,y+2);
  if(relay)g.lineStyle(2,ivory).beginPath().moveTo(x+14,y-5).lineTo(x+19,y).lineTo(x+14,y+5).strokePath();
  if(lit)g.lineStyle(2,ivory).strokeCircle(x,y,15);
}

function impact(g,s,x,y,target,t){
  g.lineStyle(s.reducedFlashes?2:4,gold,1-t).lineBetween(x,y,target.x,target.y);
  g.lineStyle(3,ivory,1-t).strokeCircle(x,y,s.reducedMotion?14:11+19*t);
  if(!s.reducedMotion)for(let i=0;i<7;i++){
    const u=i*Math.PI*2/7,dx=x+Math.cos(u)*(9+26*t),dy=y+Math.sin(u)*(9+26*t)+12*t*t;
    g.fillStyle(i%2?gold:mint,1-t).fillTriangle(dx-3,dy,dx+4,dy-4,dx+2,dy+5);
  }
}
