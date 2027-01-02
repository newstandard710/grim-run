const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const between=(a,b,t)=>({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)});
const bodyKey='basalt-causeway', armKey='basalt-bridge-arm', roadKey='basalt-viaduct', riverKey='basalt-river';
const sources={
  [bodyKey]:'./basalt-causeway.webp?v=82d9f79698de', [armKey]:'./basalt-bridge-arm.webp?v=7e624574e939',
  [roadKey]:'./basalt-viaduct.webp?v=5facde170e3d', [riverKey]:'./basalt-river.webp?v=15d4be66e313'
};
const poses=['stride','wind','smash','brace','hurt','kneel'];
const socketHeights=[256.2,249.5,187.8,131.3,230.1,145.3];
const cell=384;
// The old standing torso reached 140.25 units above its grounded sole.
// 333 solid rows in the new stride frame produce a 210.4-unit silhouette.
const bodySize=140.25*1.5*cell/333;
const gold=0xffde88, amber=0xff9a4b, pale=0xffedc7, coal=0x302831;

function indicator(g,x,y,r,t,color) {
  g.lineStyle(1.6,color,.75).strokeCircle(x,y,r+3+Math.sin(t)*1.4);
  for (let i=0;i<4;i++) {
    const a=i*Math.PI/2+.13, dx=Math.cos(a), dy=Math.sin(a);
    g.lineStyle(2.2,pale,.95).lineBetween(x+dx*r,y+dy*r,x+dx*(r+4),y+dy*(r+4));
  }
}

export class CausewayArt {
  constructor(fight) {
    this.fight=fight; this.s=fight.scene; this.loading=new Set();
    this.views=new Map(); this.road=[]; this.used=0;
  }
  prepare() {
    const s=this.s;
    for (const [key,path] of Object.entries(sources)) {
      if (s.textures.exists(key)||this.loading.has(key)) continue;
      this.loading.add(key);
      const image=new Image();
      image.onload=()=>{
        this.loading.delete(key);
        if (!s.sys.isActive()||s.textures.exists(key)) return;
        const texture=s.textures.addImage(key,image);
        if (key===bodyKey) poses.forEach((name,i)=>texture.add(name,0,i%3*cell,Math.floor(i/3)*cell,cell,cell));
        if (key===armKey) texture.add('beam',0,238,27,258,91);
        if (key===roadKey) { texture.add('span',0,0,0,256,258); texture.add('bank',0,256,0,256,112); }
      };
      image.onerror=()=>this.loading.delete(key);
      image.src=new URL(path,import.meta.url).href;
    }
  }

  view(name,key,depth,frame) {
    if (!this.s.textures.exists(key)) return null;
    if (!this.views.has(name)) this.views.set(name,this.s.add.image(0,0,key).setDepth(depth));
    const v=this.views.get(name).setVisible(true);
    if (frame) v.setFrame(frame);
    return v;
  }

  hide() {
    if (!this.active) return;
    this.active=false; document.getElementById('game').classList.remove('basalt-causeway');
    for (const v of this.views.values()) v.setVisible(false);
    for (const v of this.road) v.setVisible(false);
    for (const v of [this.back,this.details,this.hud,this.label]) v?.setVisible(false);
  }

  backdrop(b,floor) {
    const s=this.s, g=this.back, left=s.cameraX, top=s.renderCameraY;
    const width=s.width, height=s.height;
    const fade=b.phase==='arrival'?ease(b.ms/520):1;
    // Two mirrored paintings meet along identical edge pixels. Camera travel
    // scrolls the distant columns more slowly than the stones underfoot.
    if (s.textures.exists(riverKey)) {
      const source=s.textures.get(riverKey).getSourceImage();
      const h=Math.max(height+4,width*source.height/source.width+4), w=h*source.width/source.height;
      const offset=w*.26+(s.reducedMotion?0:(left-b.origin)*.18), tile=Math.floor(offset/w);
      for (let i=0;i<2;i++) {
        const x=left+(tile+i)*w-offset, v=this.view('river'+i,riverKey,6.5);
        v.setOrigin(0,0).setDisplaySize(w+1,h).setPosition(x,top-(h-height)*.50-1)
          .setFlipX((tile+i)%2!==0).setAlpha(fade);
      }
    } else g.fillStyle(0x412c30,.88*fade).fillRect(left,top,width,height);
    // A low, separate bank carries the giant's weight on the far side.
    const bankWidth=154, start=left-((left-b.origin)%bankWidth)-bankWidth;
    let index=0;
    for (let x=start;x<left+width;x+=bankWidth) {
      const v=this.view('bank'+index++,roadKey,7.03,'bank');
      v?.setOrigin(0,0).setDisplaySize(bankWidth+.5,62).setPosition(x,floor-37).setAlpha(fade);
    }
    while (this.views.get('bank'+index)?.visible) this.views.get('bank'+index++).setVisible(false);
  }

  paved(left,right,floor,origin) {
    if (!this.s.textures.exists(roadKey)) {
      this.back.fillStyle(0x51474a).fillRect(left,floor,right-left,22);
      this.back.lineStyle(2,0xd3b599).lineBetween(left,floor,right,floor);return;
    }
    const w=128;
    for (let x=origin+Math.floor((left-origin)/w)*w;x<right-.01;x+=w) {
      const lo=Math.max(0,left-x), hi=Math.min(w,right-x);
      if (hi<=lo) continue;
      if (this.used===this.road.length) this.road.push(this.s.add.image(0,0,roadKey,'span').setOrigin(0,0).setDepth(7.20));
      this.road[this.used++].setVisible(true).setPosition(x,floor).setScale(.5)
        .setCrop(Math.floor(lo*2),0,Math.ceil((hi-lo)*2),258);
    }
  }

  roadAndSlab(b,floor) {
    const s=this.s,g=this.details, left=s.cameraX-3, right=left+s.width+6;
    const gaps=[];
    if (b.oldLeft!=null) gaps.push([b.oldLeft,b.oldRight]);
    if (b.left!=null && b.phase!=='mark'&&!b.ramp) gaps.push([b.left,b.right]);
    this.used=0; let edge=left;
    for (const [a,z] of gaps) {
      if (z<=left || a>=right) continue;
      if (a>edge) this.paved(edge,a,floor,b.origin);
      edge=Math.max(edge,z);
      g.lineStyle(3,0xffce90).lineBetween(z+1,floor,z+11,floor);
    }
    if (edge<right) this.paved(edge,right,floor,b.origin);
    for (let i=this.used;i<this.road.length;i++) this.road[i].setVisible(false);
    if (b.left==null) return;
    const a=b.left,z=b.right;
    if(b.ramp){
      // Basalt teeth detach from the road as the shock runs up the plate.
      const f=this.fight, y=x=>f.deck(b,x);
      if(!b.lift)return;
      for(let x=a,i=0;x<right;x+=22,i++){
        const low=y(x),high=y(x+22);
        if(x+22<left)continue;
        g.fillStyle(i%2?0x392d38:0x453846).fillPoints([
          {x,y:low},{x:x+22,y:high},{x:x+22,y:floor+3},{x,y:floor+3}],true);
        const h=floor-low,bevel=4+i*7%11,tip=x+bevel,vein=low+h*(.38+i*13%5*.10);
        g.fillStyle(i%3?0x65555a:0x806864,.8).fillTriangle(x,low,tip,vein,x+21,high);
        g.fillStyle(0x231e2a,.85).fillTriangle(x+21,high,tip,vein,x+19,floor);
        g.lineStyle(2,0x241c2a).lineBetween(x+21,high,x+20,floor);
        if(h>8){
          g.lineStyle(2,0xff7a30,b.lift).lineBetween(x+21,high+3,tip,vein)
            .lineBetween(tip,vein,x+6+i%4,Math.min(floor,vein+9));
          if(i%3===0)g.lineStyle(1.4,amber).lineBetween(tip,vein,x,vein-4);
        }
        g.lineStyle(4,0x947e76).lineBetween(x,low+3,x+20,high+3);
        g.lineStyle(1.8,gold).lineBetween(x,low,x+20,high);
      }
      return;
    }
    if (b.phase==='mark') {
      const t=clamp((s.player.x-b.markX)/(a-64-b.markX));
      g.fillStyle(0xff823b,.30+.27*t).fillRect(a,floor-3,z-a,18);
      g.lineStyle(3,0xffcf83,.9).lineBetween(a,floor-2,z,floor-2);
      for (let i=0;i<6;i++) {
        const age=((s.steadyCues?0:s.elapsed*1.7)+i*.17)%1,x=mix(a+3,z-3,i/5);
        g.fillStyle(gold,(1-age)*.87).fillCircle(x+3*Math.sin(age*4+i),floor-4-age*(9+12*t),1.4);
      }
      for (let i=0;i<3;i++) {
        const x=mix(a+4,z-5,(i+.5)/3);
        g.lineStyle(2,amber).lineBetween(x-5,floor,x+2,floor+4).lineBetween(x+2,floor+4,x-2,floor+11);
      }
      for (const x of [a,z]) g.lineStyle(2.5,pale).lineBetween(x,floor+4,x,floor-6-5*t);
    } else if (b.phase==='break') {
      const t=clamp(b.ms/660);
      for (let i=0;i<5;i++) {
        const x=mix(a,z,(i+.50)/5), size=(z-a)/5-1, d=clamp(t*1.32-i*.066);
        const y=floor+1+d*d*99, dx=(i-2)*d*3, tilt=(i%2?1:-1)*d*8;
        g.fillStyle(0x51434a,1-d).fillPoints([{x:x-size/2+dx,y:y+tilt},{x:x+size/2+dx,y:y-tilt},
          {x:x+size*.3+dx,y:y+17},{x:x-size*.33+dx,y:y+21}],true);
        g.lineStyle(2,amber,1-d).lineBetween(x-size/2+dx,y+tilt,x+size/2+dx,y-tilt);
      }
    } else if (b.phase==='rescue') {
      const start=b.rescueX-26, end=b.rescueX+82;
      g.lineStyle(8,0x574a50).lineBetween(start,floor+29,b.rescueX,floor+28).lineBetween(b.rescueX,floor+28,end,floor);
      g.lineStyle(2,gold).lineBetween(start,floor+28,b.rescueX,floor+27).lineBetween(b.rescueX,floor+27,end,floor-1);
    }
  }

  pose(b) {
    const f=this.fight,s=this.s, floor=f.floor(), x=s.player.x;
    if(b.phase==='hammer')return f.hammer.pose();
    if(b.feint)return f.titan.pose(b);
    const lead=Math.min(190,s.width*.39), pulse=Math.sin(s.elapsed*5.5);
    let frame=0, socketX=x+lead, sole=floor-31+2*Math.abs(pulse), lean=0;
    let elbow={x:socketX-35,y:sole-91}, hand={x:socketX-54,y:sole-14};
    const bridge=b.handX!=null?f.bridge(b):null;
    if (b.phase==='mark'||b.phase==='break') {
      const wind=b.phase==='mark', t=wind?ease((x-b.markX)/(b.left-64-b.markX)):ease(b.ms/190);
      frame=wind?1:2;
      const slab=(b.left+b.right)/2;
      const shoulderY=sole-socketHeights[frame]*bodySize/cell;
      const high={x:slab-6,y:floor-179}, low={x:slab-12,y:floor-2};
      elbow=wind?between(elbow,{x:socketX+31,y:shoulderY-47},t)
        :between({x:socketX+31,y:floor-190},{x:slab+49,y:floor-52},t);
      hand=wind?between(hand,high,t):between(high,low,t);
      lean=wind?-4*t:4*Math.sin(Math.PI*t);
    } else if (bridge && ['plant','bridge','anvil','struck','recover','fall'].includes(b.phase)) {
      const t=b.phase==='plant'?ease((x-b.plantX)/(b.handX-60-b.plantX)):1;
      const departing=b.phase==='recover'?ease(b.ms/700):0;
      const target=f.targetPart(b,'shoulder');
      frame=b.phase==='fall'?5:b.phase==='struck'?4:departing>.55?0:3;
      socketX=mix(x+lead,target.x,t);
      socketX=mix(socketX,x+lead,departing);
      sole=mix(sole,target.y+socketHeights[3]*bodySize/cell,t);
      sole=mix(sole,floor-31,departing);
      elbow=between({x:x+lead+8,y:floor-80},bridge.elbow,t);
      hand=between({x:x+lead-48,y:floor-79},bridge.hand,t);
      elbow=between(elbow,{x:socketX-35,y:sole-91},departing);
      hand=between(hand,{x:socketX-54,y:sole-14},departing);
      if(b.anvil){
        const lift=f.anvil.lift(b);
        const age=b.impactAt==null?1:s.elapsed-b.impactAt;
        const recoil=s.reducedMotion?0:Math.sin(Math.PI*clamp(age/.32));
        // The shoulder rises with the torso pose. Keep both feet planted
        // on the far bank throughout the lift and the recoil.
        if(b.phase==='anvil'&&lift>.35)frame=2;
        hand.y=mix(hand.y,floor-113,lift);
        elbow.y=mix(elbow.y,floor-138-15*recoil,lift);
        sole=mix(sole,floor-32,lift);
      }
      if (b.phase==='struck') lean=9*Math.sin(Math.PI*clamp(b.ms/520));
      if (b.phase==='fall') {
        const u=ease(b.ms/1150); sole+=u*51; lean=7*u;
        elbow.y+=u*95;hand.y+=u*53;
      }
    }
    if(b.ramp){
      const entering=b.phase==='ramp',fall=b.phase==='fall';
      const t=entering?ease(b.ms/170):1,leave=b.phase==='recover'?ease(b.ms/640):0;
      const core=f.heart(b),stop=core.x-14;
      const guard=f.guard(b),swing=entering?ease((x-b.left+28)/100):1;
      frame=fall?5:b.phase==='struck'?4:leave>.65?0:2;
      socketX=mix(x+lead,Math.min(stop,x+lead+10),swing*(1-leave));
      sole=mix(sole,floor-16,swing*(1-leave));
      const withdraw=ease((x-b.sweepX-18)/86);
      const open=between(guard,{x:socketX+44,y:floor-144},withdraw);
      const palm=entering?open:b.hitPart==='guard'?{x:b.impactX,y:b.impactY}:open;
      hand=between({x:(b.left+b.right)/2-6,y:floor-179},palm,t);
      elbow=between({x:socketX+31,y:floor-190},{x:hand.x+56,y:hand.y-45},t);
      if(b.slipped)elbow=between(elbow,{x:socketX+79,y:floor-115},withdraw);
      if(!entering){
        const hit=b.phase==='struck'||fall,u=ease(b.ms/(fall?1150:490));
        hand=between(hand,{x:socketX-57,y:floor-34},u);
        elbow=between(elbow,{x:socketX-30,y:floor-101},u);
        if(hit&&!s.reducedMotion)lean=11*Math.sin(Math.PI*u);
        if(fall)sole+=u*53;
      }
    }
    // Brace the fist against the exit lip, then pull the arm back on impact.
    const hit=s.player.knellWave?.boss?s.player.knellWave:s.player.slabImpact;
    const recoil=hit?.boss?clamp(1-(s.elapsed-hit.at)/.42):0;
    if(s.player.slab?.boss){
      const brace=ease((x-b.left)/((b.right-b.left)*.28));
      hand=between(hand,{x:b.right+11,y:floor-6},brace);
      elbow=between(elbow,{x:b.right+58,y:floor-75},brace);
    }
    if((b.hitPart==='fist'||b.hitPart==='knell'||b.hitPart==='hammer')&&b.phase==='fall'){
      const u=ease(b.ms/1150);
      frame=5;sole+=u*51;lean=7*u;
      hand={x:x+48,y:floor-35+53*u};elbow={x:x+92,y:floor-92+95*u};
    }
    if(recoil){
      hand=between(hand,{x:hit.x+20+(1-recoil)*70,y:floor-12-86*Math.sin(recoil*Math.PI)},recoil);
      if(!s.reducedMotion)lean+=recoil*7;
    }
    const shoulder={x:socketX,y:sole-socketHeights[frame]*bodySize/cell};
    return {frame,sole,shoulder,elbow,hand,lean,bridge};
  }

  bone(name,from,to,height,frame,tint=0xffffff) {
    const v=this.view(name,armKey,name==='forearm'?7.62:7.58,frame||'__BASE');
    if (!v) {
      this.back.lineStyle(height*.7,0x76696c).lineBetween(from.x,from.y,to.x,to.y);return;
    }
    const dx=to.x-from.x,dy=to.y-from.y;
    // Register the top flagstones of the hand at their actual contact height.
    v.setOrigin(0,frame==='beam'?.08:.20).setPosition(from.x,from.y)
      .setDisplaySize(Math.max(1,Math.hypot(dx,dy)),height).setRotation(Math.atan2(dy,dx)).setTint(tint);
  }

  giant(b) {
    const s=this.s,g=this.details,f=this.fight, p=this.pose(b);
    const body=this.view('body',bodyKey,7.52,poses[p.frame]);
    if (body) body.setOrigin(159/cell,369/cell).setPosition(p.shoulder.x,p.sole)
      .setDisplaySize(bodySize,bodySize).setAngle(p.lean).setAlpha(b.phase==='fall'?1-ease((b.ms-970)/450):1);
    else {
      this.back.fillStyle(0x55505a).fillEllipse(p.shoulder.x+15,p.sole-83,111,147);
      this.back.fillStyle(0x8a7372).fillRoundedRect(p.shoulder.x-23,p.sole-171,40,39,5);
    }
    const planted=b.phase==='bridge'||!b.anvil&&!b.ramp&&b.phase==='struck'&&b.ms<260;
    const top=planted?p.bridge.shoulder:p.shoulder;
    if (planted && b.hinge) {
      this.bone('upper',p.elbow,between(p.elbow,top,8/97),15,'beam',0xa99b96);
      this.bone('ledge',between(p.elbow,top,48/97),{x:top.x+38,y:top.y},28,'beam');
      g.lineStyle(2.4,gold).lineBetween(p.elbow.x+1,p.elbow.y-3,p.elbow.x+8,p.elbow.y-3);
    } else {
      this.bone('upper',p.elbow,top,planted?29:37,'beam',planted?0xd3c4b8:0xa99b96);
      if (planted) this.bone('ledge',top,{x:top.x+38,y:top.y},23,'beam');
      else this.views.get('ledge')?.setVisible(false);
    }
    this.bone('forearm',p.hand,p.elbow,planted?30:38);
    if (b.phase==='bridge') {
      const feet=s.player.y, surface=f.armY(s.player.x);
      if (surface!=null && feet<=surface+2) {
        const height=clamp((surface-feet)/110);
        g.fillStyle(0x1b1720,.34*(1-height)).fillEllipse(s.player.x,surface+2,31-14*height,4);
      }
      const hinge=f.targetPart(b,'elbow'), core=f.targetPart(b,'shoulder'), pulse=s.steadyCues?0:s.elapsed*8;
      // A small removable cotter pin rises out of the elbow bearing.
      g.lineStyle(4,0x715644).lineBetween(hinge.x,hinge.y+17,hinge.x,hinge.y+4);
      g.fillStyle(0xe5aa6d).fillCircle(hinge.x,hinge.y,5.4);
      g.lineStyle(1.4,pale).strokeCircle(hinge.x,hinge.y,5.4);
      if (s.player.x<b.elbowX+3) indicator(g,hinge.x,hinge.y,8,pulse,amber);
      if (b.boarded) indicator(g,core.x,core.y,12,pulse,gold);
      if (b.hinge) {
        const land=between(p.elbow,top,48/97);
        g.lineStyle(2.5,pale).lineBetween(land.x,land.y-2,land.x+9,land.y-3);
      }
    }
    if(b.phase==='mark'&&b.brace){
      const t=f.latch(b),x=t.x,y=t.y,dx=b.left-s.player.x,lit=dx<=161&&dx>86;
      for(const side of [-1,1]){
        const dx=x+side*15;
        g.lineStyle(6,coal).lineBetween(dx,f.floor(),x+side*4,y+5);
        g.lineStyle(2.5,b.brace==='cut'?amber:pale).lineBetween(dx,f.floor(),x+side*4,y+5);
      }
      if(b.brace==='intact'){
        this.gem(t,lit?0x89ffde:amber,10);
      }else{
        g.lineStyle(2,gold).lineBetween(x-8,y-8,x-16,y-16).lineBetween(x+8,y-8,x+16,y-16);
      }
    }
    if(b.phase==='ramp'){
      const dx=b.sweepX-s.player.x;
      if(!b.slipped&&dx<=102){
        const palm=f.guard(b);
        if(dx>50)this.gem(palm,0x89ffde,8);
        // Two downward chevrons mark the moving clearance under the fist.
        for(const h of [24,31]){
          const y=palm.y+h;
          g.lineStyle(3,pale).lineBetween(palm.x-9,y,palm.x,y+5).lineBetween(palm.x,y+5,palm.x+9,y);
        }
      }
      if(b.slipped){
        const t=f.heart(b);
        this.gem(t,t.x-s.player.x<=132?gold:amber,13);
      }
    }
    if (!s.reducedMotion&&!b.anvil&&b.hitPart!=='fist'&&b.hitPart!=='knell'&&(b.phase==='struck'||b.phase==='fall')) {
      const t=clamp(b.ms/440),point=b.ramp?{x:b.impactX,y:b.impactY}:f.targetPart(b,b.hitPart);
      for (let i=0;i<8;i++) {
        const a=i*Math.PI/4,x=point.x+Math.cos(a)*(12+t*27),y=point.y+Math.sin(a)*(12+t*27)+20*t*t;
        g.lineStyle(2,gold,1-t).lineBetween(x,y,x+Math.cos(a)*5,y+Math.sin(a)*5);
      }
    }
  }

  gem({x,y},color,r){
    const g=this.details;
    g.fillStyle(coal,.94).fillCircle(x,y,r+4);
    g.fillStyle(color).fillTriangle(x,y-r,x-r*.82,y,x,y+r).fillTriangle(x,y-r,x+r*.82,y,x,y+r);
    g.fillStyle(pale).fillTriangle(x,y-r,x-r*.82,y,x,y);
    indicator(g,x,y,r+4,this.s.steadyCues?0:this.s.elapsed*7,color);
  }

  caption(b) {
    if(this.fight.campaign.meteorHammer){
      if(b.phase==='fall'&&b.hitPart==='hammer')return 'METEOR HAMMER';
      const cue=this.fight.hammer.cue();
      if(cue)return cue.text.toUpperCase();
    }
    if(this.fight.campaign.titanFeint){
      const cue=this.fight.titan.cue(b);
      if(cue)return cue.text.toUpperCase();
      if(b.phase==='bridge'&&!b.boarded&&!this.s.player.grounded)return 'LAND AND SHOOT TO RIDE';
    }
    if(this.s.player.volleyEdge!=null)return 'VOLLEY READY';
    if(this.fight.campaign.anvilRun){
      const cue=this.fight.anvil.cue(b);
      if(cue)return cue.text.toUpperCase();
      if(b.anvil){
        if(b.phase==='recover')return b.missed?'JUMP BENEATH THE RIVETS':'';
        return 'ANVIL RUN · '+b.anvilHits+' DAMAGE';
      }
    }
    if(this.fight.campaign.deathKnell){
      if(b.hitPart==='knell'&&b.phase==='fall')return 'DEATH KNELL';
      const cue=this.fight.knell.cue();
      if(cue)return cue.text.toUpperCase();
    }
    if(b.phase==='mark'&&b.brace){
      if(b.brace==='cut')return 'BRACE CUT · RAMP';
      if(b.left-this.s.player.x<=86)return 'JUMP OR HOLD SLIDE';
      return b.left-this.s.player.x>161?'WATCH THE BRACE':'CUT BRACE FOR RAMP';
    }
    if(b.ramp){
      const dx=b.sweepX-this.s.player.x;
      if(b.phase==='ramp'){
        if(b.slipped)return dx+190>132?'HEART EXPOSED':'CUT THE HEART';
        if(dx>98)return 'WATCH THE FIST';
        if(dx>50)return 'CUT FIST OR HOLD SLIDE';
        return 'HOLD SLIDE';
      }
      if(b.phase==='recover')return b.missed?(b.slipped?'HEART CLOSED':'SLIDE UNDER THE FIST'):'';
      return (b.hitPart==='heart'?'HEART SPLIT':'FIST CRACKED')+' · '+b.lastHit+' DAMAGE';
    }
    if(this.fight.campaign.slabRide){
      const cue=this.fight.ride.cue();
      if(cue)return cue;
      if(b.phase==='break'&&this.s.player.grounded&&this.s.player.x<b.left){
        if(b.left-this.s.player.x>this.s.speed*b.scrollRate*.34)return 'STRIPED SLAB';
        return 'JUMP OR HOLD SLIDE';
      }
      if(b.phase==='fall'&&b.hitPart==='fist')return 'FIST SHATTERED';
    }
    switch (b.phase) {
      case 'arrival': return 'BASALT COLOSSUS';
      case 'mark': return b.slab?'THE SECOND SLAB':'WATCH THE SLAB';
      case 'break': return 'JUMP THE BREAK';
      case 'plant': return b.hinge?'HIGH HAND · JUMP':'JUMP ONTO THE HAND';
      case 'bridge':
        if (!b.boarded) return 'JUMP ONTO THE HAND';
        if (b.hinge && this.s.player.x<b.elbowX+40) return 'CUT THE PIN OR JUMP THE HINGE';
        return this.s.player.x<b.elbowX?'CUT THE PIN OR CLIMB':'CUT THE KEYSTONE';
      case 'struck': return b.hitPart==='shoulder'?'KEYSTONE CRACKED':'ELBOW PIN BROKEN';
      case 'rescue': return 'THE LOWER LEDGE HOLDS';
      case 'recover': return b.missed?'SOLID GROUND':'';
      default: return '';
    }
  }

  draw(b) {
    const s=this.s;
    if (!this.back) {
      this.back=s.add.graphics().setDepth(7.05);
      this.details=s.add.graphics().setDepth(7.72);
      this.hud=s.add.graphics().setScrollFactor(0).setDepth(11.9);
      this.label=s.add.text(0,0,'',{fontFamily:'Georgia, serif',fontSize:'13px',fontStyle:'bold',
        color:'#fff0cf',stroke:'#221922',strokeThickness:4}).setOrigin(.5,1).setScrollFactor(0).setDepth(12);
    }
    if (!this.active) { document.getElementById('game').classList.add('basalt-causeway'); this.active=true; }
    this.back.clear().setVisible(true); this.details.clear().setVisible(true); this.hud.clear().setVisible(true);
    this.backdrop(b,this.fight.floor()); this.roadAndSlab(b,this.fight.floor()); this.giant(b);
    if(this.fight.campaign.anvilRun)this.fight.anvil.draw(this.details,b);
    if(this.fight.campaign.slabRide)this.fight.ride.draw(this.details,b);
    if(this.fight.campaign.deathKnell)this.fight.knell.draw(this.details,b);
    if(this.fight.campaign.meteorHammer)this.fight.hammer.draw(this.details);
    if(this.fight.campaign.titanFeint)this.fight.titan.draw(this.details,b);
    const x=s.width*.50, floorY=this.fight.floor()-s.renderCameraY;
    // Keep release instructions and health below the pickup and hit notices.
    const y=b.feint?(s.height>s.width?Math.max(135,floorY-300):Math.min(s.height-14,floorY-7)):
      s.height>s.width?Math.max(this.fight.campaign.slabRide?145:102,floorY-246):this.fight.campaign.slabRide?112:
      Math.max(64,Math.min(75,floorY-225));
    const cue=this.caption(b);
    this.label.setText(cue).setPosition(x,y).setVisible(Boolean(cue));
    for (let i=0;i<b.maxHp;i++) {
      const left=x-b.maxHp*6+i*12;
      this.hud.fillStyle(coal,.95).fillRoundedRect(left,y+3,10,5,2);
      if (i<b.hp) this.hud.fillStyle(gold).fillRoundedRect(left+1,y+4,8,3,1);
    }
  }
}
