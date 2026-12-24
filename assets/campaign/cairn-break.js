// The lower block is live. Removing it drops the whole stack one place.
// Keep the pattern immutable and all timing on the stone for Rewind and resume.
const ink=0x201b31,gold=0xffb83f,mint=0x80ffe1,ivory=0xfff4c6;
const clamp=x=>Math.max(0,Math.min(1,x));
const flight=230,settle=300,build=410;
// The long approaches at 112, 615 and 2,860 m leave a full runway afterward.
const road={0:'CS',2:'SCC',9:'CSSC'};
const volleys=['SCSC','CCSC','SCCS','CSCS'];
const point=(x,y)=>({x,y});

export class CairnBreak {
  constructor(owner){this.owner=owner;this.s=owner.scene;}
  get stone(){return this.s.player.stone;}

  marked(){
    const a=this.stone;
    return this.s.campaign.cairnBreak&&a?.phase==='glide'&&(a.boss||!!road[a.index]);
  }
  inReach(){
    const s=this.s,p=s.player,t=this.owner.pass.remaining();
    return p.grounded&&!p.attackCooldownMs&&!s.graveRush&&t<=505&&t>=240;
  }
  ready(){return this.s.player.sliding&&this.inReach();}
  tab(){
    const pass=this.owner.pass,p=this.s.player;
    return {x:p.x+pass.dx(),y:p.y-pass.top()+49};
  }
  open(hits){
    const s=this.s,p=s.player,a=this.stone,b=s.campaign.guardian;
    if(!this.marked()||!p.sliding||!p.grounded||s.graveRush||
      this.owner.pass.remaining()>525||this.owner.pass.dx()<=0)return false;
    const {x,y}=this.tab();
    if(!hits({x:x-22,y:y-17,width:44,height:34}))return false;
    if(a.boss){
      b.phase='cairn';b.ms=0;b.hit=true;
      // Alternate the order on successive casts without drawing shop randomness.
      a.blocks=volleys[((s.seed>>>0)+(b.cairns||0))%volleys.length];
      b.cairns=(b.cairns||0)+1;
    }else{
      const coin=s.coins.find(c=>c.kind==='low'&&c.x===a.x);
      // The two later shelves offer a low coin instead. Once it has
      // been collected, a trailing swing cannot also claim the stack.
      if(a.index!==0&&(!coin||coin.taken))return false;
      if(coin)coin.taken=true;
      a.blocks=road[a.index];
    }
    a.phase='cairn';a.start=s.elapsed;a.age=0;a.removed=0;a.dx=x-p.x;
    a.limit=a.boss?(s.campaign.hard?3000:3450):[0,0,2350,2770,3550][a.blocks.length];
    s.puff(x,y,gold,8);
    s.trailCounter('stone-spring','Read from the bottom');
    return true;
  }

  readyBlock(){
    const a=this.stone;
    if(!a?.blocks||a.pending||a.age>=a.limit||a.flying)return;
    if(a.age<(a.removed?a.sent+settle:build))return;
    return a.blocks[a.removed];
  }
  cue(){
    const p=this.s.player;
    if(p.holdSlide)return {text:'Release Slide'};
    const block=this.readyBlock();
    if(!block||p.attackCooldownMs&&block==='C')return {text:'Cairn Break'};
    return block==='C'?{text:'Crack · Cut',control:'attack'}:{text:'Arrows · tap Slide',control:'slide'};
  }
  // Only a fresh press counts. The opening low swing and a held Slide
  // cannot also take out a block, even on a slow frame.
  swing(){
    if(this.readyBlock())this.stone.pending=this.s.swingSequence;
  }
  cut(hits){
    const s=this.s,p=s.player,a=this.stone;
    if(a?.phase!=='cairn')return this.open(hits);
    if(a.pending&&a.pending===s.swingSequence&&hits({x:p.x+48,y:p.y-51,width:58,height:42}))
      this.strike('C');
    return true;
  }
  kick(){
    const p=this.s.player;
    if(!p.grounded||!this.readyBlock())return false;
    p.holdSlide=true;p.slideConsumed=true;p.sliding=true;p.slideMs=0;p.kickSlide=true;
    this.strike('S');
    return true;
  }
  strike(kind){
    const s=this.s,a=this.stone;
    delete a.pending;
    if(kind!==a.blocks[a.removed])return this.finish('Wrong block');
    a.flying=true;a.sent=a.age;a.removed++;
    s.puff(s.player.x+68,s.player.y-26,kind==='C'?gold:mint,7);
    window.GRIM_ACTION_AUDIO?.play('sling-cast');
  }
  step(){
    const s=this.s,p=s.player,a=this.stone,b=s.campaign.guardian;
    a.age=(s.elapsed-a.start)*1000;
    if(a.flying){
      if(a.age-a.sent<flight)return;
      a.flying=false;
      if(a.boss){
        b.hp--;b.flash=210;
        p.cairnDamage=(p.cairnDamage||0)+1;
        s.trailCounter('guardian-stone-crack','Cairn · '+a.removed+' damage');
      }else{
        s.coinCount++;s.goldCollected++;
        p.cairnGold=(p.cairnGold||0)+1;
        s.trailCounter('stone-seal','Cairn · +'+a.removed+' Gold');
      }
      if(a.removed===a.blocks.length||a.boss&&!b.hp)return this.finish();
    }
    if(!p.grounded||s.graveRush)return this.finish('Left the stack');
    // A blade started on the final lit frame can finish its sweep.
    if(a.pending&&(!p.attackMs||a.pending!==s.swingSequence))delete a.pending;
    if(!a.pending&&a.age>=a.limit)this.finish('Time up');
  }
  finish(reason){
    const s=this.s,p=s.player,a=this.stone,b=s.campaign.guardian;
    if(a.boss){
      b.cast=false;b.ms=0;b.cuts=0;b.lastSwing=s.swingSequence;
      if(!reason){b.phase='stagger';b.cairnHit=true;b.follow='';}
      else b.phase=b.follow?'link':'open';
    }
    delete p.stone;
    if(reason){
      s.puff(p.x+78,p.y-38,0xa1a3bd,12);
      s.trailCounter('stone-skim',reason+' · '+a.removed+' kept');
    }
  }

  mark(g,x,y){
    const active=this.inReach(),c=active?gold:mint;
    g.lineStyle(7,ink).lineBetween(x,y+27,x,y+47);
    g.lineStyle(3,c).lineBetween(x,y+27,x,y+47);
    block(g,x,y+49,'C',active,.82);
  }
  draw(g){
    const s=this.s,p=s.player,a=this.stone,floor=s.terrain.anchorAt(p.x);
    const grow=s.reducedMotion?1:clamp(a.age/270);
    const x=p.x+78+(a.dx-78)*(1-grow),y=floor-28;
    const fall=s.reducedMotion||!a.removed?1:clamp((a.age-a.sent)/210);
    const shift=34*(1-fall*fall);
    const active=this.readyBlock();
    g.fillStyle(ink,.55).fillEllipse(x,floor-2,82,11);
    for(let i=a.blocks.length-1;i>=a.removed;i--){
      const dy=shift+34*(i-a.removed);
      const cy=y-35*(1-grow)-dy*grow-26*Math.sin(Math.PI*grow);
      block(g,x,cy,a.blocks[i],i===a.removed&&active,1);
    }
    if(a.removed<a.blocks.length){
      const left=clamp(1-a.age/a.limit);
      g.fillStyle(ink).fillRoundedRect(x-37,floor-10,74,9,4);
      g.fillStyle(left<.25?0xff9873:ivory).fillRect(x-34,floor-8,68*left,5);
    }
    if(!a.flying)return;
    const t=clamp((a.age-a.sent)/flight),kind=a.blocks[a.removed-1];
    const target=a.boss?this.owner.art.pieces?.get('hand'):null;
    const tx=target?.x??x+Math.min(145,s.width*.27),ty=target?.y??y-68;
    const u=x+(tx-x)*t,v=y+(ty-y)*t-(s.reducedMotion?0:33*Math.sin(t*Math.PI));
    if(!s.reducedMotion){
      g.lineStyle(5,kind==='C'?gold:mint,.65).lineBetween(u-32,v+9,u,v);
      g.lineStyle(2,ivory,.9).lineBetween(u-38,v+2,u,v-4);
    }
    block(g,u,v,kind,false,.92-.55*t);
  }
}

function block(g,x,y,kind,active,scale){
  const c=kind==='C'?gold:mint;
  const pt=([u,v])=>point(x+u*scale,y+v*scale);
  const rim=[[-29,-15],[22,-15],[32,-7],[29,11],[22,15],[-25,15],[-32,6],[-33,-9]].map(pt);
  if(active)g.lineStyle(9,c,.35).strokePoints(rim,true);
  g.fillStyle(ink).fillPoints(rim,true).lineStyle(4,ink).strokePoints(rim,true);
  for(const side of [-1,1]){
    const face=[[14,-13],[24,-12],[30,-6],[27,9],[17,12],[21,1]].map(([u,v])=>pt([side*u,v]));
    g.fillStyle(active?c:0x777787).fillPoints(face,true);
    g.fillStyle(0x494457).fillPoints([face[2],face[3],face[4],face[5]],true);
    if(active)g.fillStyle(ivory).fillTriangle(x+side*34,y,x+side*43,y-6,x+side*43,y+6);
  }
  g.lineStyle(active?3:1.5,c).strokePoints(rim,true);
  const marks=kind==='C'?[[[6,-14],[-7,0],[5,0],[-6,14]]]:
    [[[-11,-10],[0,-3],[11,-10]],[[-11,0],[0,8],[11,0]]];
  for(const path of marks){
    const points=path.map(pt);
    g.lineStyle(5*scale,c).strokePoints(points,false);
    g.lineStyle(1.7*scale,ivory).strokePoints(points,false);
  }
}
