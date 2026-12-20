// Each updraft ends over solid ground. The first landing keeps the opening
// Soul in reach. The second leaves room to meet the Angel on foot.
// The last offers a choice between a wide bed and a narrower double.
const drafts=[
  {m:70, beds:[[87.5,4.5,1]]},
  {m:683,beds:[[704.5,4,1]]},
  {m:1523,beds:[[1539,4.5,1],[1554,3.75,2]]}
];
const gold=0xffc151,cream=0xfff6bd,mint=0x99ffdb,ink=0x19222a;
const unit=()=>window.GRIM_CONFIG.pxPerMeter;
const at=(s,m)=>s.startX+m*unit();
const clamp=t=>Math.min(1,Math.max(0,t));
const play=name=>window.GRIM_ACTION_AUDIO?.play('sail-'+name);
function bedAt(s,row,x){
  return row.beds.find(([m,r])=>Math.abs(x-at(s,m))<=r*unit());
}
// A very early fold must still clear the trailing edge of the rock.
function descent(s,row){
  return row.m===70?Math.max(s.player.x,at(s,row.m)+82):s.player.x;
}
function aim(s,row){
  return Math.max(s.player.x+84,at(s,row.m)+134);
}

// The new arc starts at the boots, even at the bottom of a dive. Its
// height is relative to the trail so a resize or a hill cannot move the bed.
function flareHeight(a,t){
  return a.height*(1-t*t)+4*a.lift*t*(1-t);
}

export class LeafSail {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  nearby(){
    const s=this.s;
    if(!s.campaign.leafSail||s.campaign.guardian||s.graveRush)return;
    return drafts.find(row=>s.distance>=row.m-36&&s.distance<=row.m+9);
  }

  ready(row){
    const s=this.s,p=s.player,dx=p.x-at(s,row.m);
    return !p.grounded&&!s.lowProfile&&!p.hovering&&!p.airJumpUsed&&p.jumpsUsed===1&&
      p.lastDraft!==row.m&&dx>=-76&&dx<=93&&s.terrain.anchorAt(p.x)-p.y>=62;
  }

  // Only a held swing in the leaf stream can catch it. A tap stays a normal Cut.
  cut(hits){
    const s=this.s,p=s.player,row=this.nearby();
    if(!row||p.sail||!s.ui.cutting||!this.ready(row))return;
    const x=at(s,row.m),y=s.terrain.anchorAt(x);
    if(!hits({x:x-38,y:y-250,width:242,height:168}))return;
    p.sail={m:row.m,from:p.x,height:s.terrain.anchorAt(p.x)-p.y};
    p.lastDraft=row.m;
    p.velocityY=0;p.hoverPressKind='none';p.bufferJumpMs=0;
    play('open');
    this.trail.observe('Caught the draft',row.m);
  }

  // Replace, never mutate, the flight stored in a Rewind frame. A release
  // between frames locks the very same point that the last frame displayed.
  fold(){
    const s=this.s,p=s.player,a=p.sail;
    if(!a||a.to!=null)return;
    const row=drafts.find(r=>r.m===a.m);
    // Keep the boots above the entire rock, even on an immediate release.
    const from=descent(s,row);
    p.sail={...a,from,height:s.terrain.anchorAt(p.x)-p.y,to:aim(s,row)};
    play('fold');
  }

  // Only a bed entirely beyond the old landing is reachable. On the last
  // draft this lets the player leave a safe single for the double.
  nextBed(){
    const s=this.s,p=s.player,a=p.sail;
    if(!s.campaign.sailFlare||a?.to==null||a.lift||p.grounded||p.hovering||
       p.airJumpUsed||p.x>=a.to||s.graveRush||s.campaign.guardian)return;
    return drafts.find(row=>row.m===a.m)?.beds.find(([m,r])=>a.to<at(s,m-r));
  }

  flare(){
    const s=this.s,p=s.player,bed=this.nextBed();
    if(!bed)return false;
    const height=s.terrain.anchorAt(p.x)-p.y;
    // Replace the folded flight. Earlier rewind frames still own that descent.
    const lift=clamp(1-height/170)*60+42;
    p.sail={m:p.sail.m,from:p.x,to:at(s,bed[0]),height,lift};
    p.velocityY=-4*lift*s.speed/(p.sail.to-p.x);
    p.bufferJumpMs=0;
    play('flare');
    this.trail.observe('Sail Flare',p.sail.m);
    return true;
  }

  ride(){
    const s=this.s,p=s.player,a=p.sail;
    const floor=s.terrain.anchorAt(p.x);
    if(a.to!=null){
      const length=a.to-a.from,t=clamp((p.x-a.from)/length);
      if(a.lift){
        p.y=floor-flareHeight(a,t);
        p.velocityY=(2*t*a.height+4*a.lift*(2*t-1))*s.speed/length;
        return;
      }
      p.y=floor-a.height*(1-t*t);
      p.velocityY=2*t*a.height*s.speed/length;
      return;
    }
    const row=drafts.find(r=>r.m===a.m);
    const t=clamp((p.x-a.from)/90);
    p.y=floor-a.height-(119-a.height)*t*(2-t);
    p.velocityY=0;
    const [m,r]=row.beds.at(-1);
    if(aim(s,row)>at(s,m+r+1))this.fold();
  }

  land(){
    const s=this.s,p=s.player,a=p.sail;
    delete p.sail;
    if(a.to==null)return;
    const row=drafts.find(r=>r.m===a.m);
    // The terrain sweep can end a frame a few pixels beyond the crossing.
    const prize=bedAt(s,row,a.to)?.[2]||0;
    this.trail.observe(prize?'Leaf Sail · '+prize+' Gold':'Missed the leaves',a.m);
    if(!prize)return;
    if(a.lift)p.sailFlares=(p.sailFlares||0)+1;
    p.sailGold=(p.sailGold||0)+prize;
    for(let i=0;i<prize;i++)s.coins.push({x:p.x,baseY:p.y,offset:-38,kind:'sail',taken:false});
    p.sailHit={x:p.x,at:s.elapsed,prize,...(a.lift?{flare:true}:{})};
    s.puff(p.x,p.y-8,gold,12);
    play('land');
  }

  cue(){
    const s=this.s,p=s.player,a=p.sail;
    if(p.sailHit&&s.elapsed-p.sailHit.at<.45)
      return {text:(p.sailHit.flare?'Sail Flare':'Leaf Sail')+' · +'+p.sailHit.prize+' Gold'};
    if(a){
      if(a.lift)return {text:'Sail Flare'};
      const next=this.nextBed();
      if(next)return {text:next[2]===2?'Tap Cut for 2 Gold':'Tap Cut to flare',control:'attack'};
      if(a.to!=null)return {text:'Leaf Sail'};
      const row=drafts.find(r=>r.m===a.m),bed=bedAt(s,row,aim(s,row));
      if(!s.ui.cutting)return {text:bed?'Tap Cut · '+bed[2]+' Gold':'Tap Cut to land',control:'attack'};
      if(bed)return {text:bed[2]===2?'Release · 2 Gold':row.beds.length===2?'Release or hold for 2':'Release Cut now'};
      return {text:'Hold to glide',control:'attack',
        ...(s.campaign.sailFlare?{option:'Short? Tap Cut again'}:{})};
    }
    const row=this.nearby();
    if(!row||p.lastDraft===row.m)return;
    if(this.ready(row)&&p.attackCooldownMs<=0)return {text:'Hold Cut to sail',control:'attack'};
    if(!p.grounded)return;
    const lead=at(s,row.m)-p.x;
    // A slowed road travels less during the rise. At the rock the ordinary
    // full-jump cue can disappear entirely at the highest Death's Delay rank.
    const lost=p.slowMs>0?s.speed*(1-s.powerManager.slowEffect().multiplier)*Math.min(.35,p.slowMs/1000):0;
    const launch=160-lost;
    if(row.m===70){
      if(lost>28&&lead<=launch&&lead>54)return {text:'Jump then hold Cut',control:'jump'};
      return;
    }
    if(lead>launch&&lead<=350)return {text:'Leaf Sail · Jump then hold Cut'};
    if(lead>45&&lead<=launch)return {text:'Jump into the leaves',control:'jump'};
  }

  draw(g){
    const s=this.s,p=s.player,a=p.sail,hit=p.sailHit;
    if(hit&&s.elapsed-hit.at<.4){
      const t=(s.elapsed-hit.at)/.4,y=s.terrain.anchorAt(hit.x);
      for(let i=-3;i<=3;i++){
        const u=s.reducedMotion ? .55 : t;
        leaf(g,hit.x+25*i*u,y-12-(90-12*Math.abs(i))*u+35*u*u,10,i*.74+u,gold,1-t);
      }
    }
    const row=a?drafts.find(r=>r.m===a.m):this.nearby();
    if(!row||(!a&&p.lastDraft===row.m))return;
    if(!a){
      const x=at(s,row.m),y=s.terrain.anchorAt(x);
      for(let i=0;i<11;i++){
        const t=(i*.382+(s.reducedMotion?0:s.elapsed*.74))%1;
        const dx=i*16-14+Math.sin(t*6+i)*17;
        leaf(g,x+dx,y-71-132*t,9+i%3,t*3-.9,i%3?mint:gold,.4+.6*Math.sin(t*Math.PI));
      }
      return;
    }
    const q=a.to??aim(s,row),ready=bedAt(s,row,q);
    const next=this.nextBed();
    for(const bed of row.beds)drawBed(s,g,bed,bed===(next||ready));
    if(next){
      // A gold upstroke stays beside the runner on narrow screens.
      const x=p.x+44,y=p.y-49;
      for(const [w,color] of [[7,ink],[3,gold]])for(const dy of [0,11])
        g.lineStyle(w,color,1).beginPath().moveTo(x-9,y+dy).lineTo(x,y+dy-8).lineTo(x+9,y+dy).strokePath();
      leaf(g,x,y-22,9,-1.2,mint,1);
    }
    const y=s.terrain.anchorAt(q),c=ready?cream:mint;
    const from=a.to!=null?a.from:descent(s,row);
    for(let i=1;i<6;i++){
      const dx=p.x+(q-p.x)*i/6,t=clamp((dx-from)/(q-from));
      const dy=a.lift?s.terrain.anchorAt(dx)-flareHeight(a,t):p.y-4+(y-p.y)*t*t;
      g.fillStyle(ink,.86).fillCircle(dx,dy,4).fillStyle(c,1).fillCircle(dx,dy,2);
    }
    for(const [w,color] of [[7,ink],[3,c]])g.lineStyle(w,color,1).beginPath()
      .moveTo(q-10,y-28).lineTo(q,y-17).lineTo(q+10,y-28).strokePath();
    if(a.to==null)drawSail(s,g,s.reducedMotion?1:clamp((p.x-a.from)/44));
    if(a.lift){
      const t=clamp((p.x-a.from)/(q-a.from));
      drawSail(s,g,s.reducedMotion?1:Math.min(1,7*t,5*(1-t)));
      if(!s.reducedMotion)for(let i=1;i<=7;i++){
        const u=t-i*.052;
        if(u<0)break;
        const x=a.from+(q-a.from)*u;
        leaf(g,x,s.terrain.anchorAt(x)-flareHeight(a,u)-15+5*Math.sin(i*2),9,
          u*6+i,i%2?mint:gold,1-i*.11);
      }
    }
  }
}

function leaf(g,x,y,r,a,color,alpha){
  const u=Math.cos(a)*r,v=Math.sin(a)*r;
  g.fillStyle(ink,alpha).fillTriangle(x-u,y-v,x+v*.54,y-u*.54,x+u,y+v)
    .fillTriangle(x-u,y-v,x-v*.54,y+u*.54,x+u,y+v);
  g.fillStyle(color,alpha).fillTriangle(x-u*.85,y-v*.85,x+v*.41,y-u*.41,x+u*.85,y+v*.85)
    .fillTriangle(x-u*.85,y-v*.85,x-v*.36,y+u*.36,x+u*.85,y+v*.85);
  g.lineStyle(1,ink,alpha).lineBetween(x-u,y-v,x+u*.4,y+v*.4);
}

function drawBed(s,g,[m,r,value],lit){
  const x=at(s,m),width=r*unit(),y=s.terrain.anchorAt(x),color=lit?cream:gold;
  for(const [w,c] of [[10,ink],[6,color]])g.lineStyle(w,c,1)
    .lineBetween(x-width,y-4,x+width,y-4);
  for(let i=-4;i<=4;i++)leaf(g,x+i*width/4.5,y-9,10,i*.55-1.5,i%2?color:gold,1);
  for(let i=0;i<value;i++){
    const dx=x+(i-(value-1)*.5)*18;
    g.fillStyle(ink,1).fillCircle(dx,y-36,9).fillStyle(gold,1).fillCircle(dx,y-36,6)
      .fillStyle(cream,1).fillRect(dx-1,y-40,2,7);
  }
}

// Two ribs pull a fan of overlapping blades taut above the hood.
function drawSail(s,g,t){
  const p=s.player,x=p.x-7,y=p.y-105,span=20+48*t;
  for(const side of [-1,1]){
    for(const [w,c] of [[4,ink],[1.6,cream]])g.lineStyle(w,c,1)
      .lineBetween(x+side*span,y+5,p.x+side*12,p.y-63);
  }
  // Veins radiate from a single stem. Each vane has a lit and a shaded half.
  for(const side of [-1,1]){
    const tip=x+side*span;
    g.fillStyle(ink,1).fillTriangle(x,y-7,tip+side*9,y+8,x,y-38);
    g.fillStyle(0x216554,1).fillTriangle(x,y-9,tip,y+4,x,y-34);
    if(!s.reducedMotion&&side<0){
      for(let i=0;i<3;i++){
        const u=(s.elapsed*2+i/3)%1;
        leaf(g,tip-48*u,y+8+32*u,7-3*u,2.5*u,mint,1-u);
      }
    }
  }
  for(let i=4;i>=0;i--)for(const side of i?[-1,1]:[1]){
    const sx=x+side*i*span*.095,sy=y-9+i*2;
    const tx=x+side*i*span*.285,ty=y-39+i*i*2.25;
    const dx=tx-sx,dy=ty-sy,w=13/Math.hypot(dx,dy);
    for(const d of [-1,1]){
      const mx=sx+.53*dx-d*w*dy,my=sy+.53*dy+d*w*dx;
      g.fillStyle(ink,1).fillTriangle(sx,sy,mx,my,tx,ty);
      g.fillStyle(d===side?0x47bb89:0x91edaf,1).fillTriangle(sx+dx*.06,sy+dy*.06,
        mx+d*w*dy*.19,my-d*w*dx*.19,tx-dx*.09,ty-dy*.09);
    }
    g.lineStyle(1.5,cream,.92).lineBetween(sx,sy,tx-dx*.16,ty-dy*.16);
  }
  g.fillStyle(ink,1).fillCircle(x,y-8,6).fillStyle(gold,1).fillCircle(x,y-8,4);
}
