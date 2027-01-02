// A shard freezes at contact. Its neighbours keep moving while the fuse burns.
// All coordinates and times are in the gallery, independent of the camera.
const gap=52, radius=60, travel=360, fuse=720, hold=3400, aim=5000;
const ink=0x140f29, gold=0xffbc45, mint=0x79ffe8, pearl=0xfff6d9, violet=0xc29bff;
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);
const clamp=t=>Math.max(0,Math.min(1,t));

const reach=(a,i)=>i===1||i===a.split?59:31;

export function height(a,i,ms){
  // The second pair trails the first by a quarter turn. The damaged
  // Sentinel moves that gap forward, between its first two crystals.
  const late=i>=a.split;
  return a.side*reach(a,i)*Math.cos(2*Math.PI*(ms-240-(i-1)*1040)/a.period+(late?Math.PI/2:0));
}

// The wave outruns the fastest crystal (60/360 > 59*2π/2800). There is
// at most one crossing before it fades, even across a very long frame.
export function contact(a,i,y,start){
  const inside=t=>Math.hypot(gap,height(a,i,start+t)-y)<=radius*t/travel;
  if(!inside(travel))return null;
  let lo=0,hi=travel;
  for(let k=0;k<16;k++){
    const mid=(lo+hi)/2;
    if(inside(mid))hi=mid;else lo=mid;
  }
  return {ms:start+hi,y:height(a,i,start+hi)};
}

export function forecast(a){
  const path=[];
  let y=a.y,start=a.stage==='wave'?a.sent:a.stage==='fuse'?a.end:a.ms;
  for(let i=a.hits+1;i<=a.count;i++){
    const hit=contact(a,i,y,start);
    if(!hit)break;
    path.push(hit);
    y=hit.y;
    start=hit.ms+fuse;
  }
  return path;
}

function launch(a,at){
  a.stage='wave';
  a.sent=at;
  a.hit=contact(a,a.hits+1,a.y,at);
  a.end=a.hit?.ms??at+travel;
  sound('glass-link');
}

export class ChainReaction {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  // A normal bolt through the open mirror after a clean dodge. Never
  // consume a parry, an earlier hook, a repeat beam or a missed shot.
  eligible(){
    const c=this.f.campaign,s=this.s,p=s.player,b=c.guardian,h=b||p;
    if(!c.chainReaction||!h.glassCount||h.stolenLight||h.hookSpent||s.graveRush)return false;
    if(b)return b.mirrorDuel&&b.phase==='facet'&&!b.hit&&b.hp>0;
    return p.prismPhase==='open'&&!p.prismRepeat&&
      (p.nextPrism<=2||p.nextPrism===s.forestRoute.prisms.length);
  }

  bolt(){
    if(!this.eligible())return;
    const id=this.f.target()?.id;
    return id&&this.s.bullets.find(v=>!v.dead&&v.kind==='prism'&&v.campaignTarget===id);
  }

  arm(){
    if(this.eligible())this.s.player.facetSpark=800;
  }

  fade(dt){
    const p=this.s.player;
    if(p.facetSpark!=null&&(this.s.graveRush||(p.facetSpark-=dt)<=0))delete p.facetSpark;
  }

  offered(){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    return p.facetSpark>0&&!s.graveRush&&(b?b.phase==='turn'||b.phase==='return':!p.prismPhase);
  }

  ready(){
    return !!this.s.player.reaction||this.offered()||!!this.bolt();
  }

  shoot(){
    const s=this.s,p=s.player,a=p.reaction,c=this.f.campaign,b=c.guardian;
    if(a){
      // The one catch can be buffered during the incoming wave, or used
      // once the shard lights up. It never rescues a wave that fell short.
      if(a.catchAt)return false;
      if(a.stage==='wave'&&a.hit&&a.hits+1<a.count){
        p.reaction={...a,catchAt:a.hits+1};
      }else if(a.stage==='fuse'){
        p.reaction={...a,catchAt:a.hits,stage:'held',end:a.ms+hold};
      }else return false;
      sound('light-catch');
    }else if(this.offered()){
      delete p.facetSpark;
      const count=b?Math.min(b.hp,c.hard?4:3):Math.min(3,p.nextPrism);
      p.reaction={count,side:(b?b.high:p.prismHigh)?-1:1,split:b&&b.hp<=2?2:3,
        period:c.hard?2800:3200,stage:'aim',ms:0,end:aim,hits:0,y:0};
      if(b){b.phase='reaction';b.ms=0;}
      else{p.prismPhase='reaction';p.prismMs=0;}
      sound('prism-open');
    }else{
      const bolt=this.bolt();
      if(!bolt)return false;
      bolt.ignite=true;
    }
    s.refreshTrailFeedback();
    return true;
  }

  cut(){
    const s=this.s,p=s.player,a=p.reaction;
    if(a.stage!=='aim'&&a.stage!=='held')return false;
    launch(p.reaction={...a},a.ms);
    s.swing();
    s.refreshTrailFeedback();
    return true;
  }

  step(dt){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    // Replace on write. The Rewind buffer may still own the old state.
    const a=p.reaction={...p.reaction,ms:p.reaction.ms+dt};
    while(a.ms>=a.end){
      const at=a.end;
      if(a.stage==='done'){
        delete p.reaction;
        if(b){b.phase=!b.hp?'fall':a.hits?'struck':'recover';b.ms=0;}
        else{p.prismPhase=null;p.prismMs=0;}
        return;
      }
      if(a.stage==='fuse'||a.stage==='held'){launch(a,at);continue;}
      if(a.stage==='aim'||!a.hit){
        sound('flock-miss');
        a.stage='done';a.end=at+480;
        continue;
      }
      a.y=a.hit.y;a.impact=at;
      a.hits++;
      if(a.hits===a.count){a.stage='done';a.end=at+480;}
      else if(a.catchAt===a.hits){a.stage='held';a.end=at+hold;}
      else{a.stage='fuse';a.end=at+fuse;}
      if(b){
        b.hp--;p.reactionDamage=(p.reactionDamage||0)+1;
        s.trailCounter(b.hp?'guardian-prism-crack':'guardian-prism-break','Chain Reaction · −'+a.hits+' HP');
      }else{
        p.reactionGold=(p.reactionGold||0)+1;
        s.coinCount++;s.goldCollected++;
        s.trailCounter('glass-split','Chain Reaction · +'+a.hits+' Gold');
      }
    }
  }

  cue(){
    const s=this.s,p=s.player,a=p.reaction;
    if(!a){
      if(this.offered()||this.bolt())return {text:'Shoot again · Chain Reaction',control:'crossbow',sweep:true};
      if(this.eligible()&&s.gunCooldownMs<=0){
        const b=this.f.campaign.guardian;
        if((b?this.f.duration(b)-b.ms:1500-p.prismMs)>=300)
          return {text:'Shoot twice · Chain Reaction',option:'Stand and Cut for Glassfall',priority:true,sweep:true};
      }
      return;
    }
    if(a.stage==='done')return {text:a.hits===a.count?'Chain complete':a.hits?'Chain broken':'Miss · try the next beam'};
    const n=forecast(a).length;
    if(a.stage==='aim'||a.stage==='held'){
      const held=a.stage==='held';
      if(n)return {text:(held?'Cut to release':'Cut now')+' · ×'+n,control:'attack'};
      return {text:held?'Held · Cut on gold':'Cut when the link turns gold'};
    }
    if(a.stage==='wave'&&!a.hit)return {text:'Out of reach'};
    if(!a.catchAt&&n===(a.stage==='wave'?1:0)&&a.hits+n<a.count)
      return {text:'Shoot to hold the blast',control:'crossbow'};
    return {text:a.catchAt>a.hits?'Catching the blast':'Chain ×'+(a.hits+n)};
  }

  spark(g,target){
    const s=this.s,p=s.player,t=1-p.facetSpark/800;
    const x=p.x+52+(target.x-p.x-52)*(1-t),y=target.y-32*Math.sin(Math.PI*t);
    g.lineStyle(2,mint,.8).lineBetween(x,y,p.x+42,s.feetY-58);
    gem(g,x,y,gold);
    timer(g,x,y,1-t,mint);
  }

  draw(g,target){
    const s=this.s,a=s.player.reaction,n=a.hits;
    const scale=Math.max(.5,Math.min(1.45,(s.width-26)/(a.count*gap+94),(s.height-136)/170));
    const ox=s.cameraX+Math.min(s.width*.32+60,s.width*.52-a.count*gap*scale/2);
    const oy=s.renderCameraY+Math.min(s.height-56-80*scale,Math.max(96+80*scale,s.feetY-s.renderCameraY-110*scale));
    const x=n*gap,y=a.y,done=a.stage==='done',wave=a.stage==='wave',held=a.stage==='held';
    const path=done?[]:forecast(a);
    const color=path.length?gold:mint;
    g.save().translateCanvas(ox,oy).scaleCanvas(scale,scale);
    if(!done){
      const r=wave?radius*(a.ms-a.sent)/travel:radius;
      g.fillStyle(ink,.46).fillCircle(x,y,r);
      g.lineStyle(4,ink,.88).strokeCircle(x,y,r);
      g.lineStyle(wave?3.5:1.6,color,wave?1:.76).strokeCircle(x,y,r);
      if(wave)g.lineStyle(2,pearl,.8).strokeCircle(x,y,r*.84);
    }
    // Towers show the actual rails. The small hollow diamonds mark where
    // the travelling fronts will meet the moving targets if left alone.
    for(let i=n+1;i<=a.count;i++){
      const u=i*gap,h=reach(a,i);
      g.lineStyle(6,ink,.8).lineBetween(u,-h,u,h);
      g.lineStyle(1.5,violet,.8).lineBetween(u,-h,u,h);
      for(const d of [-h,h])g.lineStyle(2,pearl,.8).lineBetween(u-4,d,u+4,d);
    }
    let from=y;
    for(let j=0;j<path.length;j++){
      const u=x+gap*j,v=path[j].y;
      g.lineStyle(6,ink,.9).lineBetween(u,from,u+gap,v);
      g.lineStyle(3,gold).lineBetween(u,from,u+gap,v);
      g.lineStyle(1.2,pearl).lineBetween(u,from,u+gap,v);
      g.lineStyle(2,pearl).strokePoints([{x:u+gap-8,y:v},{x:u+gap,y:v-11},
        {x:u+gap+8,y:v},{x:u+gap,y:v+11}],true);
      from=v;
    }
    if(!done&&path.length+n<a.count){
      const u=x+gap*path.length;
      for(let j=1;j<=3;j++)g.fillStyle(mint,.9).fillCircle(u+8*j,from,1.7);
      g.lineStyle(2.5,pearl).lineBetween(u+30,from-4,u+25,from+4);
    }
    if(!done&&!wave){
      gem(g,x,y,held?mint:gold);
      timer(g,x,y,(a.end-a.ms)/(held?hold:n?fuse:aim),held?mint:pearl);
      if(held){
        for(const d of [-1,1])g.fillStyle(ink).fillRoundedRect(x+d*4-2,y-7,4,14,1);
      }else{
        g.lineStyle(2,ink).beginPath().moveTo(x+3,y-11).lineTo(x-3,y-1).lineTo(x+3,y+1).lineTo(x-2,y+11).strokePath();
      }
    }
    for(let i=n+1;i<=a.count;i++){
      const u=i*gap,v=height(a,i,a.ms);
      gem(g,u,v,i-n<=path.length?gold:violet);
      if(i===a.catchAt)timer(g,u,v,1,mint);
    }
    g.restore();
    if(a.impact!=null&&a.ms-a.impact<400){
      const t=(a.ms-a.impact)/400,u=ox+x*scale,v=oy+y*scale;
      const end=this.f.campaign.guardian?target:{x:s.player.x,y:s.feetY-47};
      g.lineStyle(s.reducedFlashes?1.5:3,gold,1-t).lineBetween(u,v,end.x,end.y);
      g.lineStyle(2.5,pearl,1-t).strokeCircle(end.x,end.y,s.reducedMotion?17:9+30*t);
      if(!s.reducedMotion)for(let i=0;i<10;i++){
        const d=i*.628+n,r=(18+39*t)*(1-i%3*.14),px=u+r*Math.cos(d),py=v+r*Math.sin(d)+t*t*17;
        g.fillStyle(i%2?gold:mint,1-t).fillTriangle(px-5,py,px+4,py-6,px+1,py+5);
      }
    }
  }
}

function gem(g,x,y,c){
  g.fillStyle(ink,.93).fillCircle(x,y,15);
  g.fillStyle(c).fillTriangle(x-10,y,x,y-14,x+10,y).fillTriangle(x-10,y,x,y+14,x+10,y);
  g.fillStyle(ink,.42).fillTriangle(x-10,y,x+3,y-2,x,y+14);
  g.fillStyle(pearl).fillTriangle(x-10,y,x,y-14,x+3,y-2);
  g.lineStyle(1.5,pearl).lineBetween(x+10,y,x,y+14);
}

function timer(g,x,y,fraction,c){
  g.lineStyle(5,ink,.97).strokeCircle(x,y,19);
  g.lineStyle(3,c).beginPath().arc(x,y,19,-Math.PI/2,2*Math.PI*(fraction-.25)).strokePath();
}
