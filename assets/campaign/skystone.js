// A single moving cap and rebound for the pass and the Guardian's cast.
// Distances use world pixels. Only the distant approach compresses in portrait.
const play=name=>window.GRIM_ACTION_AUDIO?.play('stone-'+name);
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
const ink=0x21192b,amber=0xffb444,light=0xfff1b1,jade=0x92ffdc;
const capHalf=32,thickness=32,sealRadius=52;
const castContact=282;
const point=(x,y)=>({x,y});

export class SkystonePass {
  constructor(encounter){
    this.owner=encounter;
    this.s=encounter.scene;
  }
  get a(){return this.s.player.stone;}
  reset(x){
    const p=this.s.player;
    p.nextStone=this.s.forestRoute.stones.filter(k=>k.x<=x).length;
    delete p.stone;delete p.bufferJumpMs;
  }

  launch(marker,boss=false){
    const p=this.s.player;
    p.stone={...marker,boss,phase:'glide',age:0,last:this.s.elapsed,previousHeight:this.height()};
    play('lift');
  }
  height(){const s=this.s;return s.terrain.anchorAt(s.player.x)-s.player.y;}

  // Feet reach the descending side of a full jump around 600 ms after takeoff.
  // Account for Death's Leap and the higher caps before lighting the control.
  takeoff(){
    const s=this.s,C=window.GRIM_CONFIG;
    // Movement integrates the old velocity before adding gravity. At 30 Hz
    // omitting that half step can put the trailing edge past the runner.
    const v=-window.GRIM_META.jumpVelocity(C.jumpVelocity,s.runLoadout)+C.gravity*(this.a.dt||1/60)/2;
    return (v+Math.sqrt(v*v-2*C.gravity*(this.top()-1)))/C.gravity*1000;
  }
  top(){return this.a.high?105:96;}
  speed(){return this.a.high?335:290;}
  remaining(){
    const s=this.s,b=s.campaign.guardian;
    if(this.a.boss)return castContact+(b.phase==='wind'?this.owner.duration(b)-b.ms:-b.ms);
    return (this.a.x-s.player.x)*1000/s.speed;
  }
  approachMs(){
    const s=this.s,ms=this.remaining();
    if(!s.player.slowMs||ms<0)return ms;
    const rate=s.powerManager.slowEffect().multiplier;
    return ms+(1-rate)*Math.min(s.player.slowMs,ms/rate);
  }
  dx(){
    const distance=this.remaining()*this.speed()/1000;
    const span=Math.max(42,Math.min(this.s.width*.43,338)-100);
    return distance<100?distance:100+span*(1-Math.exp((100-distance)/span));
  }
  cue(){
    const s=this.s,a=this.a,p=s.player;
    if(!a||s.graveRush)return;
    if(a.phase==='cliff')return this.owner.cliff.cue();
    const climb=s.campaign.cliffbound&&this.owner.cliff.marked(a);
    if(climb&&this.owner.cliff.ready())return {text:'Jump again · catch the wall',control:'jump',
      option:a.boss?'Or Cut to orbit · Slide to dive':a.paired?'Or Slide to dive':'Or Cut to orbit'};
    if(a.phase==='lode')return this.owner.lode.cue();
    if(s.campaign.lodestone&&this.owner.lode.ready())return {text:a.armed&&s.ui.cutting?'Keep holding both':'Stay low · hold Cut',control:'attack'};
    if(climb&&a.phase==='glide'&&!p.grounded&&!p.hovering&&this.approachMs()<=this.takeoff()+110&&
      !(p.jumpHeld&&p.hoverBudgetMs>0))return {text:'Land on gold · jump again'};
    if(s.campaign.orbitBreak&&this.owner.orbit.marked()){
      const cue=this.owner.orbit.cue();
      if(cue)return cue;
    }
    if(a.phase==='cairn')return this.owner.cairn.cue();
    if(a.sling)return this.owner.sling.cue();
    if(a.phase==='bounce'&&a.paired&&!p.grounded){
      if(a.diving)return {text:'Diving'};
      if(a.age<90)return {text:'Aim for the seal'};
      if(a.age<480)return {text:'Tap Slide · dive',control:'slide'};
      return;
    }
    if(a.phase!=='glide')return;
    const t=this.approachMs(),jump=this.takeoff();
    if(t< -175)return;
    if(!p.grounded){
      if(t>jump+125)return {text:'Land first · then jump or slide'};
      if(p.hovering||p.jumpHeld&&p.hoverBudgetMs>0&&p.jumpAgeMs>=170)return {text:'Release Jump to land'};
      if(s.campaign.orbitBreak&&this.owner.orbit.marked())return {text:'Land on gold · then Cut'};
      return {text:a.paired?'Land on the rim · then Slide':'Land on the gold rim'};
    }
    if(s.campaign.cairnBreak&&this.owner.cairn.marked()){
      if(this.owner.cairn.ready())return {text:'Cut now · split the stone',control:'attack'};
      if(t>jump+115)return {text:'On gold · Slide + Cut',option:'Or jump, hook or slide'};
    }
    if(p.sliding)return {text:s.campaign.lodestone&&this.owner.lode.marked()?'Stay low · Cut on mint':'Stay low'};
    const hook=s.campaign.stoneSling&&!s.lowProfile;
    if(hook&&t>jump+115)return {text:a.practice?'Practice · Cut on mint':'Cut on mint · jump or slide'};
    if(t>jump+115)return {text:a.practice?'Practice · land on gold or slide':a.boss?'Guardian cast · jump or slide':
      a.paired?'Jump then dive · or slide':'Land on gold or slide'};
    const ready=hook&&this.owner.sling.ready();
    if(t>=jump-95&&climb)return {text:'Hold Jump now · tap on rebound',control:'jump'};
    if(t>=jump-95&&s.campaign.orbitBreak&&this.owner.orbit.marked())
      return {text:'Hold Jump now · Cut on rebound',control:'jump'};
    if(t>=jump-95)return {text:ready?'Hold Jump now · or Cut':'Hold Jump now',control:'jump'};
    if(ready&&t>375){
      const cue={text:'Cut to hook · or Slide',control:'attack'};
      if(this.owner.sling.mill.marked())return {...cue,priority:true,
        option:a.boss?'Jump to ride · Slide to tilt':'Hook then Jump · Millstone'};
      if(this.owner.sling.tilt.marked())return {...cue,priority:true,option:'Hook then Slide · Shale Tilt'};
      return cue;
    }
    if(t>375)return {text:s.campaign.lodestone&&this.owner.lode.marked()?'Slide · hold Cut underneath':'Get ready to slide'};
    return {text:s.campaign.lodestone&&this.owner.lode.marked()?'Hold Slide now · then hold Cut':'Hold Slide now',control:'slide'};
  }

  step(){
    const s=this.s,p=s.player,b=s.campaign.guardian;
    if(!this.a&&!b){
      const index=p.nextStone||0,k=s.forestRoute.stones[index];
      if(!k||(k.x-p.x)>s.speed*(s.campaign.hard?1.55:2.05))return;
      // The previous rock or overhang still owns the approach. In particular,
      // never suggest a slide while the runner needs to jump the opening rock.
      if(s.obstacles.some(o=>!o.destroyed&&o.x<k.x&&o.x+o.width>p.x-30))return;
      p.nextStone=index+1;
      this.launch(k);
    }
    const a=this.a;
    if(!a)return;
    if(a.phase==='cliff')return this.owner.cliff.step();
    if(a.phase==='lode')return this.owner.lode.step();
    if(a.phase==='orbit')return this.owner.orbit.step();
    if(a.phase==='cairn')return this.owner.cairn.step();
    if(a.sling){this.owner.sling.step();return;}
    if(a.phase!=='glide'){
      // The dive is a movement input. Measure its window on the player's clock.
      a.age=(s.elapsed-a.start)*1000;
      if(a.phase==='bounce'&&p.grounded){
        const hit=a.diving&&Math.abs(p.x-a.sealX)<=sealRadius+15;
        a.phase=hit?'seal':'landed';a.age=0;a.start=s.elapsed;
        if(hit){
          s.puff(a.sealX,s.terrain.anchorAt(a.sealX)-5,amber,14);
          this.award(true);
        }else if(a.diving)s.trailCounter('stone-skim','Missed the seal');
      }
      if(a.age>=(a.phase==='bounce'?1250:440))delete p.stone;
      return;
    }
    a.dt=Math.min(.034,s.elapsed-a.last);a.last=s.elapsed;
    const x=this.dx(),h=this.height(),top=this.top();
    if(this.approachMs()<=this.takeoff()+115&&!a.chimed){
      a.chimed=true;play('leap');
    }
    const box=window.GRIM_CORE.collisionBox(0,0,s.lowProfile);
    const overlap=x-capHalf<box.x+box.width&&x+capHalf>box.x;
    // Swept top-plane contact is distinct from colliding with the side.
    // A frame that crosses the rim receives the rebound before any side hit.
    const fraction=h<a.previousHeight?clamp((a.previousHeight-top)/(a.previousHeight-h)):1;
    const atRim=x+((a.previousX??x)-x)*(1-fraction);
    if(!s.graveRush&&!p.grounded&&p.velocityY>0&&a.previousHeight>=top-2&&h<=top&&Math.abs(atRim)<=capHalf+18){
      a.phase='bounce';a.start=s.elapsed;a.age=0;
      a.originX=p.x+x;a.originY=p.y+h-top;
      const lost=p.slowMs>0?Math.min(.495,p.slowMs/1000)*(1-s.powerManager.slowEffect().multiplier):0;
      a.sealX=p.x+s.speed*(.495-lost);
      p.y=a.originY;p.velocityY=-375;p.jumpAgeMs=220;
      p.hoverPressKind='none';p.visualLaunchVelocity=375;p.airTuck=false;
      p.bufferJumpMs=0;
      s.puff(p.x,p.y,amber,12);
      this.award(false);
      return;
    }
    a.previousHeight=h;a.previousX=x;
    if(overlap&&h<top&&h+box.height>top-thickness&&!s.clearingOverhead){
      a.phase='broken';a.start=s.elapsed;a.originX=p.x+x;a.originY=p.y+h-top;
      if(a.practice)s.trailCounter('stone-skim','Practice · jump when the rim glows');
      else if(!s.graveRush&&p.invulMs<=0){
        p.invulMs=window.GRIM_CONFIG.damageInvulnerabilityMs;
        s.takeDamage(1,'skystone');
      }
    }else if(x< -64){
      // A slow cast can outlast the slide animation. The same frame
      // that clears the rim can stand the runner up with both keys down.
      if(a.armed&&p.grounded&&p.holdSlide&&s.ui.cutting&&!s.graveRush)return this.owner.lode.begin();
      if(!s.graveRush)s.trailCounter('stone-skim',p.grounded?'Slipped under':'Cleared the stone');
      delete p.stone;
    }
  }

  dive(){
    const a=this.a,p=this.s.player;
    if(!a.paired||a.diving||a.age>500||p.grounded)return false;
    a.diving=true;p.velocityY=460;p.hovering=false;p.airTuck=true;
    p.slideConsumed=true;p.bufferJumpMs=0;
    play('plunge');
    return true;
  }
  award(dive){
    const s=this.s,a=this.a,p=s.player;
    if(a.boss){
      this.owner.rebound(dive);
      return;
    }
    // Taking the upper path spends the alternative low pickup even on
    // an immediate plunge. Rewind restores the coin and the choice together.
    if(!dive){
      const low=s.coins.find(coin=>coin.kind==='low'&&coin.x===a.x);
      if(low)low.taken=true;
    }
    const field=dive?'dives':'skips';
    p[field]=(p[field]||0)+1;
    s.coinCount++;s.goldCollected++;
    s.trailCounter(dive?'stone-seal':'stone-spring',dive?'Seal broken · +1 Gold':'Rebound · +1 Gold');
  }
  hide(){this.g?.setVisible(false);}
  draw(){
    const s=this.s,a=this.a,p=s.player;
    if(!a)return this.hide();
    const g=this.g??=s.add.graphics().setDepth(8.1);
    g.setVisible(true).clear();
    if(a.phase==='cliff')return this.owner.cliff.draw(g);
    if(a.phase==='lode')return this.owner.lode.draw(g);
    if(a.phase==='orbit')return this.owner.orbit.draw(g);
    if(a.phase==='cairn')return this.owner.cairn.draw(g);
    if(a.sling)return this.owner.sling.draw(g);
    if(a.phase==='glide'){
      const t=this.remaining(),x=p.x+this.dx(),floor=s.terrain.anchorAt(p.x);
      const rise=smooth((t-800)/750);
      const y=floor-this.top()+rise*(a.boss?-38:36);
      const cue=this.cue()?.control;
      const lead=clamp((this.approachMs()-this.takeoff()-115)/820);
      drawCap(g,x,y,floor,cue,a.paired,t,lead,s.reducedMotion);
      if(s.campaign.orbitBreak&&this.owner.orbit.marked())this.owner.orbit.mark(g,x,y);
      if(s.campaign.stoneSling)this.owner.sling.mark(g,x,y);
      if(s.campaign.lodestone&&this.owner.lode.marked())this.owner.lode.mark(g,x,y);
      if(s.campaign.cairnBreak&&this.owner.cairn.marked())this.owner.cairn.mark(g,x,y);
      return;
    }
    if(a.phase==='bounce'&&a.paired){
      const x=a.sealX,y=s.terrain.anchorAt(x);
      drawSeal(g,x,y,a.age,s.reducedMotion);
      if(a.diving){
        for(const side of [-1,1])g.lineStyle(3,light,.8)
          .lineBetween(p.x+side*15,p.y-18,p.x+side*22-10,p.y-71);
      }
    }
    if(a.phase==='landed')return;
    const seal=a.phase==='seal',x=seal?a.sealX:a.originX,y=seal?s.terrain.anchorAt(x):a.originY;
    const t=clamp(a.age/430);
    if(!s.reducedMotion)shatter(g,x,y,t,seal);
    if(a.boss&&a.phase!=='broken'){
      const target=this.owner.art.pieces?.get('torso');
      if(target&&t<.84){
        const k=clamp(t/.67),tx=x+(target.x-x)*k,ty=y+(target.y-y)*k-55*Math.sin(Math.PI*k);
        g.lineStyle(4,amber,.7).lineBetween(tx-17,ty+7,tx,ty);
        g.fillStyle(light,1).fillTriangle(tx-8,ty-4,tx+10,ty-7,tx,ty+6);
      }
    }
  }
}

// Gold marks the load-bearing rim. A second inset diamond previews a seal.
function drawCap(g,x,y,floor,control,paired,ms,lead,reduced){
  const ready=control==='jump',low=control==='slide';
  const edge=ready?jade:amber,glow=ready?.92:.56;
  g.fillStyle(ink,.4).fillEllipse(x,floor-1,78,9);
  if(!reduced)for(let i=0;i<5;i++){
    const t=((3200-ms+127*i)%490)/490;
    const px=x+26+t*(42+i*6),py=y+7+(i*5)%24;
    g.lineStyle(1.8,i%2?light:0xb6cddb,(1-t)*.85).lineBetween(px,py,px+15,py+2);
  }
  const shell=[[-32,0],[32,0],[34,10],[23,25],[9,32],[-16,29],[-31,19],[-35,8]];
  const outline=shell.map(([dx,dy])=>point(x+dx,y+dy));
  g.fillStyle(0x313349).fillPoints(outline,true);
  g.lineStyle(4,ink,.98).strokePoints(outline,true);
  for(const [i,j,c] of [[0,1,0x868599],[1,2,0xb9b0a2],[2,3,0x575873],[3,4,0x403b50],
    [4,5,0x242639],[5,6,0x665869],[6,7,0x9d8e89],[7,0,0xe4c18b]]){
    const a=outline[i],b=outline[j];
    g.fillStyle(c).fillTriangle(a.x,a.y,b.x,b.y,x-3,y+18);
  }
  // Thin fault lines and broken brass inlay follow the same seams as
  // the Guardian's plates. The level, luminous top remains uninterrupted.
  for(const side of [-1,1]){
    const line=(c,w,alpha,...pts)=>g.lineStyle(w,c,alpha)
      .strokePoints(pts.map(([u,v])=>point(x+side*u,y+v)),false);
    line(ink,2,.7,[32,8],[20,10],[16,14],[8,14]);
    line(light,1,.8,[32,7],[19,9],[16,13]);
    line(ink,2,.9,[25,3],[21,9],[23,13],[17,17],[20,23],[13,28]);
    line(0xc59862,1,.93,[26,3],[22,9],[24,13],[18,17]);
    line(0x1a1624,2,.8,[29,15],[22,17],[18,23],[8,24]);
    line(0xe6c599,1,.67,[29,14],[23,16],[20,19]);
    for(let i=0;i<5;i++){
      const u=x+side*(11+i*4),v=y+5+i%3;
      g.fillStyle(ink,.64).fillTriangle(u-1,v,u+2,v,u,v+2);
    }
    if(lead>0){
      const start=x+side*(5+lead*30);
      g.lineStyle(2,light,.9).lineBetween(start,y-6,start+side*6,y-10);
      g.fillStyle(amber,.6).fillCircle(start,y-6,2);
    }
  }
  g.lineStyle(10,edge,glow*.38).lineBetween(x-31,y+2,x+31,y+2);
  g.lineStyle(5,edge).lineBetween(x-32,y+1,x+32,y+1);
  g.lineStyle(2,light).lineBetween(x-30,y,x+30,y);
  const rune=[point(x-11,y+17),point(x,y+7),point(x+11,y+17),point(x,y+29)];
  g.fillStyle(ink).fillPoints(rune,true).lineStyle(2,edge).strokePoints(rune,true);
  g.lineStyle(1,light,.95).strokePoints(rune.slice(0,3),false);
  if(!paired)g.fillStyle(edge,.85).fillTriangle(x-4,y+19,x+4,y+19,x,y+13);
  if(paired)g.fillStyle(light).fillTriangle(x-5,y+15,x+5,y+15,x,y+22);
  if(low){
    g.lineStyle(3,jade).lineBetween(x-20,y+34,x+18,y+34);
    chevron(g,x,floor-15,1,jade);
  }else if(ms>130){
    chevron(g,x,y-13,1,ready?jade:light);
    if(ready)chevron(g,x,y-23,1,jade);
  }
}
function chevron(g,x,y,sign,c){
  for(const [w,color] of [[6,ink],[3,c]])g.lineStyle(w,color,1)
    .lineBetween(x-9,y-6*sign,x,y+sign).lineBetween(x,y+sign,x+9,y-6*sign);
}
function drawSeal(g,x,y,age,reduced){
  const r=sealRadius,t=reduced?1:smooth(age/115),c=age<85?amber:jade;
  g.fillStyle(ink,.94).fillEllipse(x,y,r*2,15);
  g.lineStyle(2.4,c).strokeEllipse(x,y-1,r*2,14);
  g.lineStyle(2,light).strokeEllipse(x,y-2,r*1.54,8);
  for(const side of [-1,1]){
    g.fillStyle(0x534451).fillTriangle(x+side*r,y,x+side*(r-7),y-15*t,x+side*(r-17),y);
    g.lineStyle(2,amber).lineBetween(x+side*r,y,x+side*(r-7),y-15*t);
  }
  g.fillStyle(ink).fillTriangle(x-15,y,x,y-19*t,x+15,y);
  g.fillStyle(amber).fillTriangle(x-12,y,x,y-15*t,x+12,y);
  g.fillStyle(light).fillTriangle(x-12,y,x,y-15*t,x,y-3*t);
  g.lineStyle(2,c).lineBetween(x-30,y-3,x-18,y-4).lineBetween(x+30,y-3,x+18,y-4);
  chevron(g,x,y-25*t,1,c);
}
function shatter(g,x,y,t,seal){
  const width=seal?101:63;
  g.lineStyle(3,light,1-t).strokeEllipse(x,y,20+width*t*2,7+24*t);
  for(let i=0;i<13;i++){
    const px=x+((i*7%13)-6)/6*width*t;
    const py=y-t*(45+i%5*19)+t*t*(seal?135:190);
    const r=(1-t)*(i%3+4);
    g.fillStyle([amber,0x757992,light,0x413a52][i%4],1-t)
      .fillTriangle(px-r,py+r,px+r*1.7,py,px,py-r*1.9);
  }
}
