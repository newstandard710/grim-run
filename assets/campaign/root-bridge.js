// Keep the first ravine for Vine Swing. These three have flat banks and
// enough room after a missed Cut for a full jump or a Gale Cut.
const banks=[
  {m:1170,offset:132,low:false},
  {m:1630,offset:156,low:true},
  {m:1960,offset:88,low:false}
];
const ink=0x12292a,bark=0x935235,sap=0xffbc47,mint=0x83efb1,light=0xfff3c0;
const play=id=>window.GRIM_ACTION_AUDIO?.play(id);
const clamp=t=>Math.max(0,Math.min(1,t));

function leaf(g,x,y,d,c){
  for(const w of [2,0])g.fillStyle(w?ink:c,1)
    .fillTriangle(x,y,x+d*(13+w),y-3,x+d*(19+w),y-13-w)
    .fillTriangle(x,y,x+d*(4-w),y-10-w,x+d*(19+w),y-13-w);
}

export class RootBridge {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  bud(){
    const s=this.s,p=s.player;
    if(s.campaign.guardian||s.graveRush||p.rootBridge)return;
    const bank=banks.find(b=>b.m-s.distance>=0&&b.m-s.distance<48);
    if(!bank)return;
    const start=s.startX+bank.m*window.GRIM_CONFIG.pxPerMeter;
    const gap=s.terrain.sectionAt(start+1);
    if(gap?.kind!=='gap'||gap.start!==start)return; // Brittle Bones already filled it.
    const x=start-bank.offset;
    return {x,y:gap.y0-(bank.low?42:76),start,end:gap.end,low:bank.low,m:bank.m};
  }

  ready(b){
    const s=this.s,p=s.player,dx=b.x-p.x;
    if(!p.grounded||p.onSoulPlatform||p.attackCooldownMs>0||b.low!==p.sliding)return false;
    const travel=ms=>s.speed*this.trail.worldMs(ms)/1000;
    return dx>=50+travel(150)&&dx<=117+travel(155);
  }

  cut(hits){
    const s=this.s,p=s.player,b=this.bud();
    if(!b||!p.grounded||p.onSoulPlatform||b.low!==p.sliding||p.x>=b.x||
       !hits({x:b.x-22,y:b.y-24,width:44,height:48}))return;
    // Grow with distance, even during Slow Time. The braid locks before
    // the leading foot reaches the rim. Store no absolute screen heights.
    p.rootBridge={start:b.start,end:b.end,from:p.x,x:b.x,m:b.m,
      lock:p.x+Math.min(130,(b.start-p.x)*.78)};
    this.trail.bite.hit(b);
    this.trail.observe('Cut bridge bud',b.m);
    play('bridge-sprout');
  }

  // Use the same surface for running and swept landings without changing
  // terrain segments shared by earlier saves, Rewind and the rubble power.
  groundAt(x){
    const s=this.s,a=s.player.rootBridge;
    if(a&&x>=a.start&&x<a.end)return s.terrain.anchorAt(x);
    return s.terrain.groundAt(x);
  }

  tick(){
    const s=this.s,p=s.player,a=p.rootBridge;
    if(!a.locked&&p.x>=a.lock){
      p.rootBridge={...a,locked:true};
      p.rootBridges=(p.rootBridges||0)+1;
      this.trail.observe('Root Bridge',a.m);
      play('bridge-lock');
    }
    if(p.x>a.end+480||s.campaign.guardian)delete p.rootBridge;
  }

  cue(){
    const s=this.s,p=s.player,a=p.rootBridge;
    if(s.graveRush||!p.grounded)return;
    if(a){
      if(p.x<a.end)return {text:a.locked?'Root Bridge · Run across':'Roots growing'};
      return;
    }
    const b=this.bud();
    if(!b||p.attackCooldownMs>0)return;
    const dx=b.x-p.x;
    if(this.ready(b))return {text:b.low?'Cut the low bud':'Cut for a bridge',control:'attack'};
    if(dx<112||dx>320)return;
    if(b.low&&!p.sliding){
      // Slide starts Death's Delay. Wait until even the slowest road
      // leaves a full blade swing before the slide expires.
      const rate=p.slowCooldownMs>0&&!p.slowMs?1:s.powerManager.slowEffect().multiplier;
      if(dx>110+s.speed*.39*rate)return {text:'Low bud · Slide, then Cut'};
      if(p.holdSlide)return {text:'Release Slide and slide again'};
      return {text:'Hold Slide, then Cut',control:'slide'};
    }
    return {text:b.low?'Stay low · Cut on gold':'Cut on gold for a bridge'};
  }

  draw(g){
    const s=this.s,p=s.player,a=p.rootBridge,b=a||this.bud();
    if(!b)return;
    const {x,start,end}=b,y=s.terrain.anchorAt(start),lit=!a&&this.ready(b);
    // A winding runner connects the flower to both anchor points.
    for(const [w,c] of [[8,ink],[5,bark],[2,a?mint:sap]]){
      g.lineStyle(w,c,1).beginPath().moveTo(x-8,y+3);
      for(let i=0;i<=12;i++)g.lineTo(x+(start-x)*i/12,y-3+3*Math.sin(i*1.3));
      g.strokePath();
    }
    for(const [edge,d] of [[start,-1],[end,1]]){
      g.fillStyle(ink,1).fillCircle(edge,y+4,10).fillStyle(bark,1).fillCircle(edge,y+4,7);
      leaf(g,edge,y,d,a?mint:0x70ab63);
    }
    if(!a){
      for(const [w,c] of [[8,ink],[4,0x73c473]])g.lineStyle(w,c,1).beginPath()
        .moveTo(x,y).lineTo(x-5,b.y+14).lineTo(x,b.y).strokePath();
      leaf(g,x-3,b.y+13,-1,mint);
      const r=lit?26:23;
      g.fillStyle(ink,1).fillCircle(x,b.y,r).lineStyle(lit?4:2,lit?sap:mint,1).strokeCircle(x,b.y,r);
      for(let i=0;i<6;i++){
        const angle=i*Math.PI/3;
        g.fillStyle(lit?light:i%2?0xf48752:0xf75846,1)
          .fillCircle(x+11*Math.cos(angle),b.y+11*Math.sin(angle),8);
      }
      g.fillStyle(ink,1).fillCircle(x,b.y,9).fillStyle(sap,1).fillCircle(x,b.y,6);
      if(lit)for(const [w,c] of [[7,ink],[3,light]])
        g.lineStyle(w,c,1).lineBetween(x-16,b.y+(b.low?0:16),x+16,b.y-(b.low?0:16));
      return;
    }

    const t=s.reducedMotion?1:clamp((p.x-a.from)/(a.lock-a.from));
    const span=(end-start)*t,tip=start+span;
    // Interlace three woody strands beneath a level, walkable green edge.
    for(let i=0;i<3;i++){
      for(const [w,c] of [[10,ink],[7,i===1?0xc7783e:bark],[2,0xf6b35b]]){
        g.lineStyle(w,c,1).beginPath();
        for(let j=0;j<=24;j++){
          const u=j/24,dx=span*u,h=y+11+6*Math.sin(dx*.105+i*2.094)+(w===2?-2:0);
          if(j)g.lineTo(start+dx,h);else g.moveTo(start,h);
        }
        g.strokePath();
      }
    }
    for(const [w,c] of [[7,ink],[4,mint]])g.lineStyle(w,c,1).lineBetween(start,y,tip,y);
    for(let dx=12;dx<span;dx+=23)leaf(g,start+dx,y+4,1,dx%2?mint:0x5eba67);
    if(t<1)g.fillStyle(light,1).fillCircle(tip,y,7);
    else for(const dx of [14,37,60])for(const [w,c] of [[6,ink],[3,light]])
      g.lineStyle(w,c,1).beginPath().moveTo(start+dx,y-27)
        .lineTo(start+dx+8,y-20).lineTo(start+dx,y-13).strokePath();
  }
}
