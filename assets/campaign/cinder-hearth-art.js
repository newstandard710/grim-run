import {drawVise,visePose} from './cinder-vise.js?v=295f8b7c58be';
import {drawLine} from './fireline.js?v=81a5b8b646d0';
import {drawRavens} from './raven-guard.js?v=0d6fb235758f';
import {drawSky} from './skyfire.js?v=a9235235ac27';
import {drawChain} from './cinder-skip.js?v=7508df876342';
import {drawSeam} from './ash-burrow.js?v=155c403f3bcb';
import {drawBank,bankCue} from './bank-shot.js?v=b746dc4607a6';
import {drawWild,wildCue,interval} from './wildfire.js?v=93a11e230674';
import {drawPin} from './furnace-pin.js?v=95d746f8f62e';
import {marked,snowflake,drawIce} from './frost-bolt.js?v=15a99760760d';
import {drawCrest,vent} from './backdraft.js?v=1a33a83f27fe';

const iron=0x20272b, soot=0x151318, brass=0xad764d, pale=0xffefd1;
const amber=0xffbb54, fire=0xf16b36, ice=0xb0f5ed;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const sheet='cinder-hearth', room='cinder-furnace', cell=384;
const frames=['idle','stoke','throw','blast','open','fall'];
// At the original 138-unit draw size, 212 of the old 256 source pixels were
// solid. The new standing frame has 321 solid rows in its 384-pixel cell.
const bodySize=138*212/256*1.5*cell/321;

export function keeperPose(fight,b,force) {
  const s=fight.scene, t=clamp(b.ms/fight.duration(b));
  const source=fight.hearth(b,b.source), land=fight.world(b,b.landing);
  const first=fight.hearth(b,b.via>=0?b.via:b.destination);
  let x=source,dir=Math.sign(first-source)||(b.source===2?-1:1),frame='idle',show=1,angle=0,squash=1;
  if (force==='throw') frame='throw';
  else switch (b.phase) {
    case 'arrival': show=ease(t/.62); break;
    case 'stoke':
      show=b.cycle?ease(t/.30):1; frame=t<.22?'idle':'stoke'; angle=-dir*6*ease(t/.74); break;
    case 'carry':
      frame='throw';angle=dir*7*(1-ease(t/.34));show=1-ease((t-.18)/.31);break;
    case 'vise': case 'viseImpact':
      x=visePose(fight,b);dir=b.vise.side;
      frame=b.phase==='vise'?'open':'blast';
      if(!s.reducedMotion&&b.phase==='viseImpact'&&b.hitValue){
        angle=-dir*11*Math.sin(Math.PI*t);squash=1-.09*Math.sin(Math.PI*t);
      }
      break;
    case 'fireline':
      x=land;show=ease(t);frame=s.player.fireline.won?'blast':'open';break;
    case 'ravens': {
      const a=s.player.ravens;
      show=ease(t);frame=a.paid&&a.hit?'blast':'open';
      if(frame==='blast'&&!s.reducedMotion)angle=dir*8;
      break;
    }
    case 'sky': case 'skip': frame='open';break;
    case 'burrow':
      frame=s.player.burrow.end!=null?'blast':'stoke';break;
    case 'bank':
      frame=s.player.bank.hits?'blast':'open';
      if(!s.reducedMotion&&s.player.bank.hits)angle=-dir*5*Math.sin((b.ms-s.player.bank.fired)*.038);
      break;
    case 'wildfire':
      x=land;frame=b.wildHits?'blast':'open';show=.43+.57*ease(b.ms/290);
      if(!s.reducedMotion&&b.wildHits)angle=dir*6*Math.sin((b.ms-b.wildBurn)*Math.PI/interval);
      break;
    case 'skate': case 'ricochet':
      x=land;frame='open';show=b.phase==='skate'?ease(b.ms/320):1;break;
    case 'juggle': case 'spike':
      x=land;frame='blast';show=b.phase==='spike'?ease(t):.36*ease((t-.68)/.32);break;
    case 'latch':
      x=land;frame='blast';show=.43*ease(t/.85);break;
    case 'blast':
      x=land;frame='blast';show=mix(.43,1,ease(t/.32));squash=1+.025*Math.sin(t*Math.PI*2);break;
    case 'lift':
      x=land;frame='blast';angle=-dir*9*Math.sin(t*Math.PI);break;
    case 'skid':
      dir=b.destination===2?1:-1;frame='open';
      x=mix(fight.world(b,b.pinStart),fight.hearth(b,b.destination),t*(1.5-.5*t));
      if(!s.reducedMotion)angle=-dir*13*Math.sin(Math.PI*t);
      break;
    case 'pin': case 'pinFlight':
      x=land;frame='open';dir=b.destination===2?1:-1;break;
    case 'surface':
      x=land;frame='open';show=ease(t);break;
    case 'open':
      x=land;frame='open';squash=1+.012*Math.sin(b.ms*.007);break;
    case 'struck':
      x=land;frame=t<.52?'blast':'open';angle=dir*9*Math.sin(Math.PI*t);
      squash=1+.05*Math.sin(Math.PI*t);break;
    case 'withdraw':
      x=land;frame='open';show=1-ease(t);break;
    case 'fall': case 'cleared':
      x=land;frame=t<.20?'open':'fall';angle=dir*4*Math.sin(Math.PI*clamp(t/.40));
      show=1-ease((t-.68)/.32);break;
  }
  // The outer grate opens toward the room. Plant the leading boot on its
  // inner lip so the shoulder and thrown coal stay clear of the touch columns.
  const u=fight.fraction(b,x);
  if(!b.pinPower&&!b.vise)x+=Math.max(-1,Math.min(1,(.5-u)*3))*19;
  const floor=s.terrain.anchorAt(x), size=bodySize;
  const bottom=floor+2+(1-show)*size*.87;
  // The bottom of the sprite passes behind the grate as the Keeper travels.
  return {x,floor,bottom,size,height:size*squash,frame,dir,angle,show};
}

export function corePoint(fight,b) {
  const p=keeperPose(fight,b);
  // In the kneeling pose the cracked grate sits just above its planted fist.
  return {x:p.x+p.dir*2,y:p.bottom-p.height*.183};
}

export function flameShape(fight,b) {
  const x=fight.hearth(b,b.hot),floor=fight.scene.terrain.anchorAt(x);
  return {x:x-16,y:floor-24,width:32,height:24};
}

export function blastShapes(fight,b) {
  const t=clamp(b.ms/fight.duration(b)), x=fight.hearth(b,b.destination);
  const s=fight.scene, floor=s.terrain.anchorAt(x), shapes=[];
  if(t<.48){
    const h=19+24*Math.sin(Math.PI*t/.48);
    shapes.push({x:x-19,y:floor-h,width:38,height:h});
  }
  if(t>=.16){
    const u=(t-.16)/.84,travel=Math.min(145,fight.bounds(b).span*.32);
    for(const side of [-1,1]){
      const cx=x+side*(12+travel*u),height=10+13*Math.sin(Math.PI*u);
      shapes.push({x:cx-8,y:s.terrain.anchorAt(cx)-height,width:16,height});
    }
  }
  return shapes;
}

function flames(g,r,time) {
  const base=r.y+r.height, mid=r.x+r.width/2;
  for(let i=0;i<5;i++){
    const x=r.x+r.width*(i+.5)/5,h=r.height*(i===2?1:.57+.20*Math.sin(time*15+i));
    const lean=i===2?0:(mid-x)*.11;
    g.fillStyle(0xb54431).fillTriangle(x-r.width*.19,base,x+lean,base-h,x+r.width*.19,base);
    g.fillStyle(amber).fillTriangle(x-r.width*.10,base,x+lean,base-h*.78,x+r.width*.11,base);
  }
  g.lineStyle(1.5,pale,.9).lineBetween(mid-2,base-2,mid,base-r.height+2);
}

function hearth(g,x,floor,slot,open,hot,pulse) {
  const y=floor-3,spread=6+9*open;
  g.fillStyle(soot).fillEllipse(x,y+2,63,13);
  g.fillStyle(iron).fillRoundedRect(x-29,y-8,58,10,3);
  g.lineStyle(2,brass).lineBetween(x-27,y+1,x+27,y+1);
  g.fillStyle(0x100e12).fillEllipse(x,y-7,51,12);
  g.lineStyle(1.6,hot?fire:open?amber:brass).strokeEllipse(x,y-7,52,12);
  for(const side of [-1,1]){
    const at=x+side*spread;
    g.fillStyle(0x6d5750).fillTriangle(at,y-12,at+side*13,y-11,at+side*8,y-4);
    g.lineStyle(2,open?pale:brass).lineBetween(at,y-12,at+side*12,y-11);
  }
  if(open){
    g.fillStyle(fire,.19+.15*pulse).fillEllipse(x,y-9,50,20);
    g.fillStyle(amber,.58+.23*pulse).fillEllipse(x,y-7,25+10*open,6);
    for(let i=0;i<3;i++){
      const rise=(pulse*.78+i/3)%1;
      g.fillStyle(pale,.85*(1-rise)).fillCircle(x+(i-1)*7,y-12-22*rise,1.65);
    }
    for(const side of [-1,1]){
      const px=x+side*(22+6*(1-open));
      g.lineStyle(2.4,amber).beginPath().moveTo(px+side*6,y-33).lineTo(px,y-28).lineTo(px,y-18).strokePath();
    }
  }
  for(let i=0;i<=slot;i++)g.fillStyle(0xd6b08a).fillRect(x+(i-slot*.5)*5-1,y+3,2,3);
}

function coal(g,x,y,r,t,cold=false) {
  const glow=cold?ice:amber;
  g.fillStyle(glow,.12).fillCircle(x,y,r*1.7);
  g.fillStyle(soot).fillCircle(x,y,r+2);
  const points=[];
  for(let i=0;i<7;i++){
    const a=i*2*Math.PI/7+t*.75;
    points.push({x:x+Math.cos(a)*r,y:y+Math.sin(a)*r});
  }
  g.fillStyle(cold?0x5e9a96:0xf38338).fillPoints(points,true);
  g.lineStyle(1.8,glow).strokePoints(points,true);
  g.fillStyle(pale).fillTriangle(x-r*.54,y+r*.12,x+r*.04,y-r*.72,x+r*.44,y+r*.28);
}

function sparks(g,x,y,t,color,count,spread) {
  for(let i=0;i<count;i++){
    const angle=(i+.4)*2.39996, dist=spread*(.45+.55*((i*7)%11)/10)*t;
    const px=x+Math.cos(angle)*dist,py=y+Math.sin(angle)*dist-17*t+24*t*t;
    g.lineStyle(1.8,color,1-t).lineBetween(px,py,px+Math.cos(angle)*4,py+Math.sin(angle)*4);
  }
}

// The ring follows the hittable coal. Chevrons mark where to stand, and
// the shortening trail shows the approach even with particle motion off.
function volley(g,fight,b,t,time,floor) {
  const s=fight.scene, spike=b.phase==='spike', a=fight.flight(b), hot=b.bats>1;
  const dest=fight.hearth(b,b.destination),dir=b.destination===2?1:-1;
  const close=fight.nearGrate(b),lit=fight.canBat(b),color=hot?0xffdc72:ice;
  if(!spike){
    const at=fight.stance(b);
    for(let i=0;i<2;i++){
      const x=at+dir*(i*9-6),y=floor+12;
      g.lineStyle(3,close?color:pale).beginPath().moveTo(x-dir*5,y-5).lineTo(x,y).lineTo(x-dir*5,y+5).strokePath();
    }
    for(let i=1;i<=9;i++){
      const dot=fight.flight(b,t+(1-t)*i/9);
      g.fillStyle(soot,.8).fillCircle(dot.x,dot.y,2.8);
      g.fillStyle(color,.95).fillCircle(dot.x,dot.y,1.5);
    }
    if(!hot&&t>.69)g.lineStyle(2,fire).strokeEllipse(dest,floor-5,34,9);
  }
  if(!s.reducedMotion)for(let i=5;i>0;i--){
    const tail=fight.flight(b,Math.max(0,t-i*(spike ? .055 : .013)));
    g.fillStyle(color,.6-i*.09).fillCircle(tail.x,tail.y,14-i*2);
  }
  coal(g,a.x,a.y,hot?13:11,time,!hot);
  if(hot)g.lineStyle(2,pale).beginPath().moveTo(a.x+3,a.y-11).lineTo(a.x-3,a.y)
    .lineTo(a.x+4,a.y+2).lineTo(a.x-2,a.y+11).strokePath();
  if(spike)return 'COAL JUGGLE';
  if(t>.90)return hot?'CRACKED  ·  −1 HP':'JUMP THE BLAST';
  if(!close)return dir>0?'RUN RIGHT  →':'←  RUN LEFT';
  if((dest-s.player.x)*dir<54)return dir>0?'←  STEP BACK':'STEP BACK  →';
  if(!lit||s.player.attackCooldownMs>0)return 'WAIT FOR THE DROP';
  g.lineStyle(2.6,color).strokeCircle(a.x,a.y,19);
  return hot?'CUT  ·  SMASH':t>.76?'CUT OR JUMP':'CUT  ·  KEEP IT UP';
}

export class FurnaceArt {
  constructor(scene) { this.scene=scene; this.pending=new Set(); }

  prepare() {
    const s=this.scene;
    for(const [key,file] of [[sheet,'./cinder-hearth.webp?v=422bafce1d6a'],[room,'./cinder-furnace.webp?v=0192829d6f90']]){
      if(s.textures.exists(key)||this.pending.has(key))continue;
      this.pending.add(key);
      const image=new Image();
      image.onerror=()=>this.pending.delete(key);
      image.onload=()=>{
        this.pending.delete(key);
        if(!s.sys.isActive()||s.textures.exists(key))return;
        const texture=s.textures.addImage(key,image);
        if(key===sheet)frames.forEach((name,i)=>texture.add(name,0,i%3*cell,Math.floor(i/3)*cell,cell,cell));
      };
      image.src=new URL(file,import.meta.url).href;
    }
  }

  hide() {
    if(!this.deck?.visible)return;
    document.getElementById('game').classList.remove('cinder-hearth');
    for(const item of [this.back,this.deck,this.body,this.fx,this.hud,this.caption])item?.setVisible(false);
  }

  draw(fight,b) {
    const s=this.scene,left=s.cameraX,top=s.renderCameraY;
    const floor=s.terrain.anchorAt(b.standX),t=clamp(b.ms/fight.duration(b));
    const time=s.steadyCues?0:s.elapsed-b.musicStart, pulse=(1+Math.sin(time*9))*.5, p=keeperPose(fight,b);
    if(!this.deck){
      this.deck=s.add.graphics().setDepth(7.40).setVisible(false);
      this.fx=s.add.graphics().setDepth(15.35);
      this.hud=s.add.graphics().setDepth(15).setScrollFactor(0);
      this.caption=s.add.text(0,0,'',{fontFamily:'Georgia, serif',fontSize:'14px',fontStyle:'bold',
        color:'#ffe5b7',stroke:'#21171a',strokeThickness:4}).setOrigin(.5,0).setScrollFactor(0).setDepth(15.1);
    }
    if(!this.deck.visible)document.getElementById('game').classList.add('cinder-hearth');
    const g=this.deck.clear().setVisible(true),fg=this.fx.clear().setVisible(true);
    const fade=b.phase==='arrival'?ease(t/.38):1;
    if(s.textures.exists(room)){
      if(!this.back)this.back=s.add.image(0,0,room).setOrigin(.5,0).setDepth(7.38);
      const h=Math.max((floor-top+2)/.938,s.width/2);
      this.back.setDisplaySize(h*2,h).setPosition(left+s.width/2,floor-.938*h).setVisible(true).setAlpha(fade);
    }
    g.setAlpha(fade);
    if(!this.back)g.fillStyle(0x242228).fillRect(left,top,s.width,floor-top);
    const bottom=top+s.height;
    g.fillStyle(0x1b1b20).fillRect(left,floor+3,s.width,Math.max(0,bottom-floor));
    g.fillStyle(0x303139).fillRect(left,floor+3,s.width,13);
    g.lineStyle(2,0x845e4b).lineBetween(left,floor+5,left+s.width,floor+5);
    g.lineStyle(2,0x464047).lineBetween(left,floor+19,left+s.width,floor+19);
    for(let x=left-((left-b.standX)%48)-48;x<left+s.width+48;x+=48){
      g.lineStyle(1,0x1c2026).lineBetween(x,floor+5,x-5,floor+15);
      g.fillStyle(0x946e52).fillCircle(x+6,floor+10,1.6);
      g.lineStyle(1,0x2c2b32).lineBetween(x+12,floor+21,x+32,floor+47);
    }
    const lit=['stoke','carry','latch','juggle','spike'].includes(b.phase),dest=fight.hearth(b,b.destination);
    for(let i=0;i<3;i++){
      const x=fight.hearth(b,i),y=s.terrain.anchorAt(x);
      hearth(g,x,y,i,Number(i===b.destination && lit),i===b.hot,pulse);
    }
    if(b.via>=0 && (b.phase==='stoke'||b.phase==='carry')){
      // A tipped copper plate at the intermediate grate shows which way
      // the second hop leaves, even before the thrown coal reaches it.
      const at=fight.hearth(b,b.via),dir=Math.sign(dest-at),y=s.terrain.anchorAt(at)-12;
      g.lineStyle(5,soot).lineBetween(at-dir*11,y,at+dir*13,y-12);
      g.lineStyle(2.3,pale).lineBetween(at-dir*11,y,at+dir*13,y-12);
    }
    let overHotGrate=false;
    if(b.hot>=0 && ['withdraw','stoke','carry','latch'].includes(b.phase)){
      const r=flameShape(fight,b),cx=r.x+r.width/2,ground=r.y+r.height;
      overHotGrate=fight.overHotGrate(b);
      if(b.phase==='carry'||b.phase==='latch')flames(fg,r,time);
      else{
        g.lineStyle(2,fire,.50+.35*pulse).strokeEllipse(cx,ground-8,r.width+4,9);
        for(let i=0;i<3;i++)g.fillStyle(amber,.65).fillCircle(cx-10+i*10,ground-13-(time*19+i*8)%17,1.55);
      }
      if(overHotGrate){
        // The outer grates point back into the arena. Either side of the middle grate is safe.
        for(const dir of [-1,1]){
          if((b.hot===0&&dir<0)||(b.hot===2&&dir>0))continue;
          const x=cx+dir*(18+4*pulse),y=ground-18-5*pulse;
          fg.lineStyle(2.5,pale,.95).beginPath().moveTo(x-dir*5,y-4)
            .lineTo(x,y).lineTo(x-dir*5,y+4).strokePath();
        }
      }
    }
    if(s.textures.exists(sheet)){
      if(!this.body)this.body=s.add.image(0,0,sheet,'idle').setOrigin(.5,1).setDepth(7.8);
      if(this.body.frame.name!==p.frame)this.body.setFrame(p.frame);
      const crop=clamp((p.floor+2-p.bottom+p.height)/p.height);
      this.body.setPosition(p.x,p.bottom).setDisplaySize(p.size,p.height).setFlipX(p.dir>0)
        .setAngle(p.angle).setCrop(0,0,cell,Math.max(1,Math.round(cell*crop))).setVisible(p.show>.01);
    }else if(p.show>.04){
      const h=bodySize*.83*p.show,w=bodySize*.51;
      g.fillStyle(iron).fillRoundedRect(p.x-w/2,p.floor-h,w,h,12);
      g.lineStyle(3,brass).strokeRoundedRect(p.x-w/2,p.floor-h,w,h,12);
      g.fillStyle(brass).fillTriangle(p.x-17,p.floor-h+24,p.x+4,p.floor-h-5,p.x+13,p.floor-h+24);
      coal(g,p.x,p.floor-h*.25,10,time);
    }
    let volleyCue='';
    if(b.phase==='juggle'||b.phase==='spike')volleyCue=volley(fg,fight,b,t,time,floor);
    if(b.phase==='carry'){
      const a=fight.coal(b);
      const prior=fight.coal({...b,ms:Math.max(0,b.ms-48)});
      for(let i=3;i>0;i--){
        const u=i/3;
        fg.fillStyle(fire,(1-u*.68)*.76).fillCircle(mix(a.x,prior.x,u),mix(a.y,prior.y,u),7-i);
      }
      coal(fg,a.x,a.y,10,time);
      if(fight.canBat(b)){
        const dx=Math.abs(a.x-s.player.x),ready=dx>=40&&dx<=106&&s.player.attackCooldownMs<=0;
        fg.lineStyle(ready?2.6:1.5,ready?ice:pale).strokeCircle(a.x,a.y,ready?16:21);
        volleyCue=ready?'CUT  ·  JUGGLE':'CHASE OR SHOOT';
      }
      if(!s.reducedMotion&&b.via>=0&&t>.50&&t<.71)sparks(fg,fight.hearth(b,b.via),floor-20,(t-.50)/.21,pale,8,32);
    }
    if(b.phase==='latch'){
      const y=s.terrain.anchorAt(dest)-44;
      fg.lineStyle(2,brass,.9).lineBetween(dest,y+8,dest,floor-9);
      fg.lineStyle(2.4,pale).strokeCircle(dest,y,13+(1-t)*17);
      coal(fg,dest,y,10+2*t,time);
    }
    if(b.phase==='blast')for(const r of blastShapes(fight,b))flames(fg,r,time);
    const draft=fight.campaign.backdraft;
    const aim=draft&&b.phase==='blast'&&s.gunCooldownMs<=0&&fight.target();
    if(draft&&(b.phase==='latch'||b.phase==='blast'))vent(fg,dest,floor-2,aim);
    if(b.phase==='lift')drawCrest(fg,fight,b);
    if(b.crestDamage>1&&(b.phase==='struck'||b.phase==='fall')&&b.ms<320)drawCrest(fg,fight,b,true);
    if(b.phase==='open'){
      const c=corePoint(fight,b),color=b.quenched?ice:amber;
      fg.lineStyle(1.6,color,.65+.30*pulse).strokeEllipse(c.x,c.y,25+3*pulse,15+2*pulse);
      fg.fillStyle(pale,.72+.23*pulse).fillCircle(c.x,c.y,2.6);
    }
    if(!s.reducedMotion&&['surface','struck','fall'].includes(b.phase))
      sparks(fg,p.x,p.floor-37,t,b.quenched?ice:amber,b.phase==='fall'?23:15,b.phase==='fall'?112:70);
    const hud=this.hud.clear().setVisible(true),cx=s.width*.5,hy=s.height<=450?27:43;
    const width=b.maxHp*12;
    hud.fillStyle(soot,.88).fillRoundedRect(cx-width/2-4,hy-1,width+8,10,4);
    for(let i=0;i<b.maxHp;i++){
      const x=cx-width/2+i*12;
      hud.fillStyle(i<b.hp?brass:0x554342).fillRoundedRect(x,hy+1,10,6,2);
      if(i<b.hp)hud.fillStyle(i>=b.hp-2&&(b.phase==='latch'||b.phase==='lift')?pale:amber).fillRect(x+2,hy+2,6,2);
    }
    let cue='';
    if(overHotGrate)cue='MOVE OFF THE HOT GRATE';
    else if(b.phase==='arrival')cue='CINDER KEEPER';
    else if(b.cycle<2||b.hot>=0){
      if(b.phase==='stoke')cue='WATCH THE THROW';
      if(b.phase==='carry')cue='RACE THE COAL  ·  OR SHOOT';
      if(b.phase==='latch')cue='CUT THE COAL  ·  OR JUMP';
      if(b.cycle<2&&b.phase==='open')cue='CUT THE OPEN FURNACE';
      if(b.cycle<2&&b.phase==='surface')cue='QUENCHED';
    }
    if(draft){
      if(b.phase==='latch'&&!overHotGrate)cue=s.player.grounded?'CUT THE COAL · OR JUMP':'SHOOT ON ERUPTION';
      if(aim)cue='SHOOT ↓';
      if(b.phase==='lift')cue=s.player.grounded?'':'CUT THE CROWN';
      if(b.crestDamage>1&&(b.phase==='struck'||b.phase==='fall'))
        cue='BACKDRAFT  ·  −'+b.crestDamage+' HP';
    }
    if(fight.campaign.coalJuggle){
      if(!overHotGrate&&b.phase==='stoke')cue='CUT OR SHOOT';
      if(!overHotGrate&&volleyCue)cue=volleyCue;
      if(b.bats&&(b.phase==='struck'||b.phase==='fall')){
        cue='COAL JUGGLE  ·  −'+b.hitValue+' HP';
        if(t<.75){
          const u=t/.75;
          fg.lineStyle(3,amber,1-u).strokeEllipse(dest,floor-9,48+(s.reducedMotion?0:115*u),16+10*u);
          if(!s.reducedMotion)sparks(fg,dest,floor-18,u,pale,20,76);
        }
      }
      if(b.bats)for(let i=0;i<3;i++){
        const x=cx+16*(i-1),y=hy+42;
        hud.fillStyle(soot,.9).fillCircle(x,y,6);
        hud.fillStyle(i<b.bats?(b.bats>1?amber:ice):brass).fillCircle(x,y,i<b.bats?4:2);
      }
    }
    if(marked(fight,b)){
      const a=fight.coal(b);
      if(s.player.grounded||!fight.campaign.skyfire)snowflake(fg,a.x,a.y-31);
      if(!overHotGrate&&s.player.grounded&&s.gunCooldownMs<=0&&!s.graveRush){
        if(s.player.sliding)cue='SHOOT  ·  FREEZE';
        else if(t<.16)cue='SLIDE + SHOOT';
      }
    }
    if(b.phase==='skate'||b.phase==='ricochet')cue=drawIce(fg,fight,b);
    if(b.icePass&&(b.phase==='struck'||b.phase==='fall')){
      cue='FROST BOLT  ·  −'+b.hitValue+' HP';
      if(!s.reducedMotion&&b.ms<300)sparks(fg,p.x,floor-65,b.ms/300,ice,15,52);
    }
    if(b.phase==='bank')drawBank(fg,fight,b);
    if(b.phase==='fireline'){drawLine(fg,fight);cue='';}
    else if(b.phase==='ravens'){drawRavens(fg,fight,b);cue='';}
    else if(fight.campaign.skyfire&&drawSky(fg,fight,b))cue='';
    else if(fight.campaign.cinderSkip&&drawChain(fg,fight,b))cue='';
    else if(fight.campaign.ashBurrow&&drawSeam(g,fight,b,fg))cue='';
    else if(b.phase==='stoke'&&bankCue(fight,b,4)){
      const x=s.player.x+61*b.facing;
      fg.lineStyle(2,amber).strokeCircle(x,floor-28,14);
      coal(fg,x,floor-28,9,time);
      cue='';
    }
    if(b.phase==='wildfire')drawWild(fg,fight,b);
    // Keep the grate warning above both grounded options until takeoff.
    if(b.phase==='latch'&&fight.campaign.fireline&&fight.line.cue()){
      if(!s.player.grounded)cue='';
    }else if(fight.campaign.wildfire&&wildCue(fight)&&!overHotGrate)cue='';
    if(b.pinReady)cue=drawPin(fg,fight,b,p,t)||cue;
    if(fight.campaign.cinderVise&&(b.vise||b.phase==='open'))cue=drawVise(fg,fight,b,p)||cue;
    // Keep the instruction close to the fight and clear of Pause on tall phones.
    const cueY=(b.pinReady||b.vise)&&s.height>520?Math.max(hy+28,floor-top-p.size-22):hy+10;
    this.caption.setPosition(cx,cueY).setVisible(!!cue).setText(cue);
  }
}
