import {touchesOutline} from './overhead.js?v=c7e144cc81b0';
// A Forest-only encounter. All coordinates that survive a save are world X
// positions; Y is sampled from the seeded terrain after a rotation or restore.
const legacySounds = {roots:'roots-wind', eruption:'roots-strike', bough:'sweep-wind', sweep:'sweep-strike'};
const duration={arrival:1300,roots:900,eruption:230,breath:950,bough:900,sweep:240,
  exposed:1550,recover:700,struck:700,fall:950};
const next={arrival:'roots',roots:'eruption',eruption:'breath',breath:'bough',bough:'sweep',
  sweep:'exposed',exposed:'recover',recover:'roots',struck:'roots',fall:'cleared'};
const cues={arrival:'FOREST GUARDIAN',roots:'ROOTS STIR',eruption:'',breath:'',
  bough:'BOUGH RISES',sweep:'',exposed:'EXPOSED · CUT',recover:'',struck:'',fall:'',cleared:''};
const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>clamp(t)**2*(3-2*clamp(t));
const arenaWidth=244, trunkOffset=164;
const arenaTiming={arrival:1900,roots:1150,eruption:310,breath:500,bough:950,sweep:580,
  exposed:2050,recover:580,struck:650,fall:950};
const artKey='forest-guardian-trunk';

class LegacyForestGuardian {
  constructor(campaign){
    this.campaign=campaign;
    this.scene=campaign.scene;
    const scene=this.scene;
    const art=new Image();
    art.onload=()=>{
      if(scene.sys.isActive()&&!scene.textures.exists(artKey))scene.textures.addImage(artKey,art);
    };
    // Mirror only while Phaser paints. Simulation, animation poses and save
    // snapshots continue to use the same registered right-facing geometry.
    const reflected=[];
    scene.events.on('prerender',()=>{
      if(!campaign.active||campaign.guardian?.arena!==true||campaign.guardian.facing!==-1)return;
      const m=scene.motionArt,p=scene.powerArt,r=scene.reactionArt;
      const views=[scene.actor,...Object.values(scene.visuals?.reaperPoseSprites||{}),
        ...(m?.body||[]),m?.weapon,m?.trail,m?.rising?.sprite,m?.rising?.ink,scene.slideArt?.sprite,
        ...(scene.combatArt?.reaper||[]),...(scene.combatArt?.echoes||[]).flat(),
        p?.action,p?.weapon,p?.cloakRoot,...(p?.wingSprites||[]),
        ...(p?.nearWings||[]),r?.body,r?.weapon];
      for(const view of views){
        if(!view?.visible)continue;
        reflected.push([view,view.x,view.scaleX,view.rotation]);
        view.x=2*scene.player.x-view.x;view.scaleX=-view.scaleX;view.rotation=-view.rotation;
      }
    });
    scene.events.on('render',()=>{
      for(const [v,x,scale,angle] of reflected){v.x=x;v.scaleX=scale;v.rotation=angle;}
      reflected.length=0;
    });
    art.src=new URL('./guardian.webp',import.meta.url).href;
  }
  enter(){
    const s=this.scene,p=s.player;
    // Reserve continuous ground beneath both actors, including the guardian's
    // widest root spread. An airborne arrival finishes its jump in the clearing.
    const rootMargin=270;
    let edge=p.x-32;
    const limit=p.x+88+rootMargin;
    while(edge<limit){
      const section=s.terrain.sectionAt(edge);
      if(!section||section.kind==='gap')break;
      edge=section.end;
    }
    if(edge<p.x+rootMargin)return;
    const standX=p.x;
    this.campaign.guardian={standX,arena:true,facing:1,rootX:standX,rootHit:false,phase:'arrival',musicStart:s.elapsed,ms:0,hp:3,hit:false,round:0};
    s.ui.setArena(true);
    s.cameraX=this.cameraX();s.syncWorldScroll();
    s.enemies=[];s.obstacles=[];s.fireballs=[];s.bullets=[];
    s.coins=[];s.souls=[];
    for(const tip of s.tips)tip.label.destroy();
    s.tips=[];
  }
  cameraX(b=this.campaign.guardian,width=this.scene.width){
    // On compact landscape screens the two right-hand action columns take
    // more space than the left travel column. Center play in the clear lane.
    const compact=width>this.scene.height&&width<840;
    const laneShift=compact?Math.min(60,Math.max(0,(width-arenaWidth)/2-118)):0;
    const target=b.standX+(arenaWidth-width)/2+laneShift;
    if(b.phase!=='arrival')return target;
    const entry=b.standX-width*window.GRIM_CONFIG.reaperXRatio;
    return entry+(target-entry)*smooth(b.ms/520);
  }
  move(dt){
    const b=this.campaign.guardian,s=this.scene,p=s.player;
    if(b.phase==='fall'||b.phase==='cleared')return;
    const direction=s.ui.arenaDirection;
    if(direction)b.facing=direction;
    p.x=Math.max(b.standX,Math.min(b.standX+arenaWidth,p.x+direction*216*dt));
  }
  nextPhase(b){
    if(b.arena)return next[b.phase];
    if(!this.campaign.hard)return next[b.phase];
    // Alternate the lead attack after each successful Cut. A missed opening
    // repeats the same pair so the player can learn it on the next cycle.
    const reversed=b.round%2===1;
    switch(b.phase){
      case 'arrival': case 'recover': case 'struck': return reversed?'bough':'roots';
      case 'sweep': return reversed?'breath':'exposed';
      case 'eruption': return reversed?'exposed':'breath';
      case 'breath': return reversed?'roots':'bough';
      default:return next[b.phase];
    }
  }
  phaseLength(b){
    if(b.arena){
      if(b.phase==='roots'&&!b.round)return 1500;
      if(this.campaign.hard){
        if(b.phase==='breath')return 160;
        if(b.phase==='bough')return 660;
        if(b.phase==='exposed')return 1530;
      }
      return arenaTiming[b.phase]||1;
    }
    if(this.campaign.hard){
      if(b.phase==='breath')return b.round===0?620:320;
      if(b.phase==='exposed')return 1120;
    }
    if(b.phase==='breath'&&b.round>0)return b.round===1?540:300;
    return duration[b.phase]||1;
  }
  step(dt){
    const b=this.campaign.guardian,s=this.scene,p=s.player;
    if(b.phase==='cleared')return;
    const previousMs=b.ms;
    b.ms+=dt;
    const knotOpens=b.arena?180:120;
    if(b.phase==='exposed'&&previousMs<knotOpens&&b.ms>=knotOpens)window.GRIM_ACTION_AUDIO?.play('guardian-hart-twang');
    const phase=b.phase;
    if(b.arena&&this.rootsActive(b)&&!b.rootHit&&p.invulMs<=0){
      const floor=s.terrain.anchorAt(b.rootX),height=this.rootHeight(b);
      const root={x:b.rootX-24,y:floor-height,width:48,height};
      if(window.GRIM_CORE.overlaps(window.GRIM_CORE.collisionBox(p.x,p.y,s.lowProfile),root)){
        b.rootHit=true;p.invulMs=window.GRIM_CONFIG.damageInvulnerabilityMs;
        s.takeDamage(1,'guardian roots');
        if(s.state!=='playing')return;
      }
    }
    const strike=(!b.arena&&phase==='eruption')||phase==='sweep';
    if(strike&&!b.hit&&p.invulMs<=0){
      const floor=s.terrain.groundAt(p.x);
      const box=window.GRIM_CORE.collisionBox(p.x,p.y,s.lowProfile);
      const contact=phase==='eruption'
        ? window.GRIM_CORE.overlaps(box,{x:b.standX-24,y:floor-this.rootHeight(b),width:48,height:this.rootHeight(b)})
        : !s.clearingOverhead&&touchesOutline(box,this.boughOutline(this.boughTip(b)));
      if(contact){
        b.hit=true;p.invulMs=window.GRIM_CONFIG.damageInvulnerabilityMs;
        s.takeDamage(1,phase==='eruption'?'guardian roots':'guardian bough');
        if(s.state!=='playing')return;
      }
    }
    const length=this.phaseLength(b);
    if(b.ms>=length){
      b.ms-=length;b.phase=this.nextPhase(b);b.hit=false;
      if (legacySounds[b.phase]) window.GRIM_ACTION_AUDIO?.play('guardian-'+legacySounds[b.phase]);
      if(b.arena&&b.phase==='roots'){b.rootX=p.x;b.rootHit=false;}
    }
  }
  rootsActive(b){
    return b.phase==='eruption'||(b.arena&&this.campaign.hard&&['breath','bough','sweep'].includes(b.phase));
  }
  rootHeight(b){return b.phase==='eruption'?9+35*smooth(b.ms/65):44;}
  arenaTip(b){
    const s=this.scene,start=b.standX,trunk=start+trunkOffset;
    const ground=x=>s.terrain.anchorAt(x);
    const baseX=trunk-16,restX=trunk-58,windX=start+arenaWidth+4;
    const high=ground(baseX)-this.bodyHeight(b)*.50;
    const lane=x=>ground(x)-83;
    let x=restX,y=high+18,baseY=high;
    const wind=(t)=>{
      x=restX+(windX-restX)*t;y=high+18+(lane(windX)-56-high-18)*t;
    };
    const hard=this.campaign.hard;
    if(hard&&b.phase==='roots')wind(.55*smooth(b.ms/this.phaseLength(b)));
    if(hard&&['eruption','breath'].includes(b.phase))wind(.55);
    if(b.phase==='bough')wind((hard ? .55 : 0)+(hard ? .45 : 1)*smooth(b.ms/this.phaseLength(b)));
    if(b.phase==='sweep'){
      const drop=smooth(b.ms/90),travel=smooth((b.ms-90)/360);
      x=windX+(start-14-windX)*travel;
      y=lane(x)-56*(1-drop);
      baseY=high+(Math.min(ground(baseX)-96,high+80)-high)*drop;
    }
    if(b.phase==='exposed'||b.phase==='struck'||b.phase==='recover'){
      const knot=this.knot(),kx=knot.x+knot.width/2,ky=knot.y+knot.height/2;
      if(b.phase==='exposed'){
        const t=smooth(b.ms/180);
        x=start-14+(kx-start+14)*t;y=lane(start-14)+(ky-lane(start-14))*t;
        baseY=high+(Math.min(ground(baseX)-96,high+80)-high)*(1-t);
      }else{
        const t=smooth(b.ms/360);x=kx+(restX-kx)*t;y=ky+(high+18-ky)*t;
      }
    }
    return {x,y,baseX,baseY};
  }
  bodyHeight(b){return 192*(b.arena?1.5:1)*Math.min(1,Math.max(.7,this.scene.height/350));}
  boughTip(b){
    if(b.arena)return this.arenaTip(b);
    const s=this.scene,span=Math.min(198,Math.max(110,s.width*.40));
    const x=b.standX+span,y=s.terrain.anchorAt(x),floor=s.terrain.anchorAt(b.standX);
    const h=192*Math.min(1,Math.max(.7,s.height/350));
    const baseX=x-22,baseY=Math.min(y-h*.42,floor-90);
    const restX=x-54,restY=baseY+25;
    const windX=x-45,windY=baseY-36;
    const sweepX=b.standX-12,sweepY=floor-82;
    const k=this.knot(),knotX=k.x+k.width/2,knotY=k.y+k.height/2;
    let fromX=restX,fromY=restY,toX=restX,toY=restY,t=0;
    switch(b.phase){
      case 'bough': toX=windX;toY=windY;t=smooth(b.ms/duration.bough);break;
      case 'sweep': fromX=windX;fromY=windY;toX=sweepX;toY=sweepY;t=smooth(b.ms/105);break;
      case 'exposed': fromX=this.campaign.hard&&b.round%2?restX:sweepX;fromY=this.campaign.hard&&b.round%2?restY:sweepY;toX=knotX;toY=knotY;t=smooth(b.ms/120);break;
      case 'struck': case 'recover': fromX=knotX;fromY=knotY;t=smooth(b.ms/360);break;
    }
    return {x:fromX+(toX-fromX)*t,y:fromY+(toY-fromY)*t,baseX,baseY};
  }
  boughOutline({baseX:bx,baseY:by,x:tx,y:ty}){
    const ex=bx+(tx-bx)*.48+4,ey=by+(ty-by)*.42-12;
    return [bx+6,by-12,ex+5,ey-9,ex-5,ey-25,ex-2,ey-5,tx+7,ty-6,
      tx-10,ty-18,tx-7,ty-4,tx-17,ty+1,tx-3,ty+5,ex,ey+8,bx+8,by+13];
  }
  knot(){
    const b=this.campaign.guardian;
    if(b.arena){
      const x=b.standX+trunkOffset-12;
      return {x:x-18,y:this.scene.terrain.anchorAt(x)-74,width:36,height:44};
    }
    return {x:b.standX+54,y:this.scene.terrain.anchorAt(b.standX)-63,width:36,height:48};
  }
  cut(hits){
    const b=this.campaign.guardian;
    if(b.phase!=='exposed'||b.ms<(b.arena?180:120))return;
    const k=this.knot(),x=this.scene.player.x;
    const target=b.arena&&b.facing===-1?{...k,x:2*x-k.x-k.width}:k;
    if(!hits(target))return;
    b.hp--;b.round++;b.phase=b.hp?'struck':'fall';b.ms=0;
    this.scene.puff(k.x+17,k.y+17,0xe5bd70,9);
    window.GRIM_ACTION_AUDIO?.play(b.hp ? 'guardian-bark' : 'guardian-fall');
  }
  hide(){
    this.limbs?.setVisible(false);this.body?.setVisible(false);this.label?.setVisible(false);
  }
  render(){
    const b=this.campaign.guardian;
    if(!b){if(this.limbs?.visible)this.hide();return;}
    const s=this.scene;
    if(!this.limbs){
      this.limbs=s.add.graphics().setDepth(7.5);
      this.label=s.add.text(0,0,'',{fontFamily:'Georgia, serif',fontStyle:'bold',fontSize:'15px',
        color:'#fff1c4',stroke:'#111e23',strokeThickness:4,align:'center'}).setOrigin(.5,1).setDepth(12);
    }
    const g=this.limbs;g.setVisible(true).clear();
    const phase=b.phase,t=clamp(b.ms/this.phaseLength(b));
    const span=b.arena?trunkOffset:Math.min(198,Math.max(110,s.width*.40));
    const x=b.standX+span,y=s.terrain.anchorAt(x);
    const falling=phase==='fall'?smooth(t):0;
    const recoil=phase==='struck'?Math.sin(t*Math.PI)*8:0;
    const h=this.bodyHeight(b);
    if(!this.body&&s.textures.exists(artKey))
      this.body=s.add.image(0,0,artKey).setOrigin(.5,.95).setDepth(7);
    if(this.body){
      const body=this.body;
      const lean=phase==='bough'?-4*smooth(t):phase==='exposed'?3:0;
      body.setVisible(true).setPosition(x+recoil,y+6+12*falling)
        .setScale(h/body.height).setAngle(lean+falling*17).setAlpha(1-falling);
    }else{
      // A slow or unavailable art download still leaves a rooted silhouette.
      g.fillStyle(0x243b3b,1).fillTriangle(x-48,y,x-24,y-h,x+40,y);
      g.fillStyle(0xdeb978,1).fillEllipse(x-9,y-h*.72,17,5);
    }
    const alpha=1-falling;
    const tip=this.boughTip(b),bx=tip.baseX,by=tip.baseY,tx=tip.x,ty=tip.y;
    const ex=bx+(tx-bx)*.48+4,ey=by+(ty-by)*.42-12;
    // Taper the bough from the trunk out to its forked fingers. The same
    // animated tip drives impact, including its travel across the clearing.
    const shape=(color,points)=>{
      g.fillStyle(color,alpha).beginPath().moveTo(points[0],points[1]);
      for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
      g.closePath().fillPath();
    };
    shape(0x243432,this.boughOutline(tip));
    shape(0x665c48,[bx,by-7,ex,ey-7,tx+5,ty-4,tx-10,ty+1,tx,ty+2,ex+1,ey+3,bx+4,by+4]);
    shape(0xb8a278,[bx-4,by-7,ex+4,ey-7,ex-1,ey-4,tx+4,ty-3,ex,ey-1]);
    shape(0x3c4a3b,[bx+3,by-12,bx-12,by-8,bx-6,by-3,bx-18,by+1,bx-5,by+6,bx+7,by-1]);
    const knot=this.knot(),kx=knot.x+knot.width/2,ky=knot.y+knot.height/2;
    if(phase==='roots'||this.rootsActive(b)){
      const rootX=b.arena?b.rootX:b.standX,floor=s.terrain.anchorAt(rootX);
      const rise=phase==='roots'?4+6*t:this.rootHeight(b);
      for(const dx of [-23,-7,12,25]){
        const at=rootX+dx,top=floor-rise*(dx===-7?1:.83);
        g.fillStyle(0x233936,1).fillTriangle(at-8,floor+3,at+3,top,at+9,floor+3);
        g.fillStyle(0xc3aa7a,1).fillTriangle(at-5,floor,at+3,top,at+1,floor);
      }
      if(phase==='roots')g.lineStyle(2,0xfde0a3,.7).lineBetween(rootX-31,floor-1,rootX+31,floor-1);
    }
    if(phase==='exposed'&&b.ms>=(b.arena?180:120)){
      g.fillStyle(0x372a22,1).fillEllipse(kx,ky,34,33);
      g.lineStyle(3,0xf0c17c,1).strokeEllipse(kx,ky,29,28);
      g.fillStyle(0xffdd8f,1).fillTriangle(kx-5,ky-5,kx+6,ky-6,kx-2,ky+9);
    }
    const labelX=Math.max(s.cameraX+86,Math.min(x-7,s.cameraX+s.width-80));
    const labelY=Math.max(s.renderCameraY+76,y-h-2);
    let cue=cues[phase];
    if(this.campaign.hard&&phase==='arrival')cue='FOREST GUARDIAN · HARD';
    if(phase==='roots'&&b.ms>=600)cue='HOLD JUMP';
    if(phase==='bough'&&b.ms>=600)cue='HOLD SLIDE';
    if(b.arena){
      if(phase==='arrival')cue='HOLD LEFT OR RIGHT';
      if(phase==='roots')cue=this.campaign.hard?'ROOTS LOCKED · BOUGH RISING':'ROOTS LOCKED · MOVE';
      if(phase==='bough')cue=b.ms<this.phaseLength(b)-220?'BOUGH RISES':'SLIDE NOW';
      if(phase==='exposed')cue='STEP IN · CUT KNOT';
    }
    if(this.label.text!==cue)this.label.setText(cue);
    this.label.setPosition(labelX,labelY).setVisible(Boolean(cue));
    for(let i=0;i<3;i++){
      g.fillStyle(i<b.hp?0xf3c984:0x555649,alpha).fillRoundedRect(labelX-24+i*17,labelY+4,13,4,2);
    }
  }
}

// New encounters use the responsive combat controller. Legacy saved encounters
// retain their original phase machine and rewards.
const cap=(v,a,z)=>Math.max(a,Math.min(z,v));
const mix=(a,z,t)=>a+(z-a)*t;
const moves={
  sweep:{wind:850,live:480,rest:1450},
  roots:{wind:1000,live:1250,rest:1100},
  slam:{wind:1050,live:700,rest:1550},
  canopy:{wind:1100,live:1050,rest:1300},
  advance:{wind:550,live:850,rest:850},
  lash:{wind:790,live:390,rest:1300}
};
export class ForestGuardian extends LegacyForestGuardian {
  bounds(b,width=this.scene.width){
    return {left:b.standX-24,right:b.standX+Math.max(120,width-72)};
  }
  enter(){
    super.enter();
    const b=this.campaign.guardian;
    // The original 900 m route guarantees only the old clearing's ground.
    // Finish those saved runs inside that clearing before the replay upgrades.
    if(!b||this.campaign.routeVersion===1)return;
    const {left,right}=this.bounds(b);
    Object.assign(b,{overhaul:1,hp:24,maxHp:24,bossX:mix(left,right,.68),
      bossFacing:-1,phase:'arrival',ms:0,attack:'',lastAttack:'',serial:0,
      seed:((b.standX*1000)|0)^0x235813,stagger:0,lastSwing:-1,vx:0,
      impact:0,damageFlash:0,lockX:b.standX,originX:b.standX,attackDir:-1,
      chainLeft:0,linked:false,lastStep:-1,guardMs:0,
      hit:false,hit2:false,round:0});
    this.scene.cameraX=this.cameraX();this.scene.syncWorldScroll();
  }
  cameraX(b=this.campaign.guardian,width=this.scene.width){
    if(!b.overhaul)return super.cameraX(b,width);
    const target=b.standX-48;
    const entry=b.standX-width*window.GRIM_CONFIG.reaperXRatio;
    return b.phase==='arrival'?mix(entry,target,smooth(b.ms/500)):target;
  }
  move(dt){
    const b=this.campaign.guardian;
    if(!b.overhaul)return super.move(dt);
    if(['fall','cleared'].includes(b.phase))return;
    const s=this.scene,p=s.player,{left,right}=this.bounds(b);
    const d=s.ui.arenaDirection;
    if(d)b.facing=d;
    const target=d*cap(s.width*.68,245,500);
    b.vx=d?mix(b.vx,target,Math.min(1,dt*22)):0;
    p.x=cap(p.x+b.vx*dt,left,right);
    if(p.x===left||p.x===right)b.vx=0;
    b.bossX=cap(b.bossX,left+35,right-35);
  }
  tier(b){return b.hp/b.maxHp>.65?0:b.hp/b.maxHp>.30?1:2;}
  resizeArena(b,p,previousWidth,width){
    if(!b?.overhaul||previousWidth===width)return;
    const old=this.bounds(b,previousWidth),next=this.bounds(b,width);
    const mapped=x=>mix(next.left,next.right,clamp((x-old.left)/(old.right-old.left)));
    p.x=mapped(p.x);b.bossX=cap(mapped(b.bossX),next.left+35,next.right-35);
    b.originX=mapped(b.originX);b.lockX=mapped(b.lockX);b.vx=0;
    // A rotation must never move an already-active hazard onto the player.
    if(b.phase==='live'){b.phase='wind';b.ms=0;b.hit=false;b.hit2=false;b.originX=b.bossX;}
  }
  random(b){
    b.seed=(Math.imul(b.seed,1664525)+1013904223)|0;
    return (b.seed>>>0)/4294967296;
  }
  choose(b,follow=false){
    const s=this.scene,p=s.player,tier=this.tier(b),distance=Math.abs(p.x-b.bossX);
    if(!follow){
      b.chainLeft=tier===2?(this.campaign.hard?2:1):tier===1&&this.campaign.hard?1:0;
      b.linked=false;
    }else{b.chainLeft=Math.max(0,(b.chainLeft||0)-1);b.linked=true;}
    const weights={sweep:distance<180?6:1,roots:distance>160?6:3,
      slam:distance<125?5:2,canopy:tier?4:0,
      advance:distance>Math.min(220,s.width*.48)?7:0,
      lash:tier?distance<190?4:1:0};
    if(this.campaign.hard)weights.lash+=2;
    if(follow){
      weights.advance=0;
      // Follow a jump/space attack with a low-profile attack, or the
      // reverse. The new windup always starts after the prior threat ends.
      if(['roots','slam','canopy'].includes(b.lastAttack)){
        weights.sweep+=5;weights.lash+=5;
      }else{weights.roots+=5;weights.slam+=4;}
    }
    weights[b.lastAttack]=0;
    const entries=Object.entries(weights).filter(([,w])=>w>0);
    let pick=this.random(b)*entries.reduce((sum,[,w])=>sum+w,0);
    const name=(entries.find(([,w])=>(pick-=w)<0)||entries.at(-1))[0];
    b.attack=name;b.lastAttack=name;b.phase='wind';b.ms=0;b.serial++;
    b.originX=b.bossX;b.lockX=p.x;b.attackDir=Math.sign(p.x-b.bossX)||b.bossFacing;
    b.bossFacing=b.attackDir;b.hit=false;b.hit2=false;
    window.GRIM_ACTION_AUDIO?.play('guardian-'+name+'-wind');
  }
  length(b){
    if(b.phase==='arrival')return 1500;
    if(b.phase==='stagger')return this.campaign.hard?1700:2300;
    if(b.phase==='fall')return 1050;
    if(b.phase==='intro')return 1150;
    if(b.phase==='link')return this.campaign.hard?430:620;
    const base=moves[b.attack]?.[b.phase]||600;
    const tier=this.tier(b),hard=this.campaign.hard;
    return Math.max(b.phase==='wind'?680:350,base*(b.phase==='live'?1:1-tier*.08-(hard?.12:0)));
  }
  // Every hazard is expressed in ground-relative geometry. The same records
  // are used by the renderer and by contact detection.
  hazards(b,preview=false){
    const s=this.scene,{left,right}=this.bounds(b);
    const t=preview?0:clamp(b.ms/this.length(b));
    const floor=x=>s.terrain.anchorAt(x);
    const rect=(x,w,h,offset=0,kind='root')=>{
      w=Math.min(w,right-left);
      x=cap(x,left+w/2,right-w/2);
      return {x:x-w/2,y:floor(x)-offset-h,width:w,height:h,kind};
    };
    const origin=cap(b.originX,left+35,right-35),locked=cap(b.lockX,left,right),d=b.attackDir;
    if(b.attack==='sweep'||b.attack==='lash'){
      const range=b.attack==='lash'?145:180;
      const reach=preview?range:mix(36,range,Math.sin(Math.PI*t*.83));
      const x=origin+d*reach*.5;
      // Overhead edge stays above the full-size slide pose.
      return [rect(x,reach,23,77,'branch')];
    }
    if(b.attack==='roots'){
      const span=Math.min(280,right-left),start=cap(locked-d*span*.32,left,right);
      return Array.from({length:5},(_,i)=>({x:cap(start+d*i*span/4,left,right),at:i*.14}))
        .filter(q=>preview||(t>=q.at&&t<=q.at+.29))
        .map(q=>rect(q.x,33,44,0,'root'));
    }
    if(b.attack==='slam'){
      const x=cap(origin+d*85,left,right),wave=x+d*(t*210);
      return preview?[rect(x,90,74,0,'slam')]:
        [...(t<.29?[rect(x,90,74,0,'slam')]:[]),...(wave>=left&&wave<=right?[rect(wave,35,27,0,'wave')]:[])];
    }
    if(b.attack==='canopy'){
      const centers=[locked,cap(locked-d*110,left,right),cap(locked+d*110,left,right)];
      return centers.map((x,i)=>({x,at:i*.16})).filter(q=>preview||(t>=q.at&&t<=q.at+.55))
        .map(q=>{const u=clamp((t-q.at)/.55);return rect(q.x,38,42,preview?0:mix(180,0,u*u),'debris');});
    }
    return [];
  }
  step(dt){
    const b=this.campaign.guardian;
    if(!b.overhaul)return super.step(dt);
    if(b.phase==='cleared')return;
    const s=this.scene,p=s.player,{left,right}=this.bounds(b);
    b.damageFlash=Math.max(0,b.damageFlash-dt);
    b.impact=Math.max(0,b.impact-dt);
    b.guardMs=Math.max(0,(b.guardMs||0)-dt);
    b.bossX=cap(b.bossX,left+35,right-35);
    b.ms+=dt;
    if(b.phase==='live'){
      if(b.attack==='advance'){
        const target=cap(b.lockX-b.attackDir*75,left+35,right-35);
        b.bossX=mix(cap(b.originX,left+35,right-35),target,smooth(b.ms/this.length(b)));
        const foot=Math.floor(b.ms/210);
        if(foot!==b.lastStep){
          b.lastStep=foot;s.puff(b.bossX,s.terrain.anchorAt(b.bossX)-3,0xb39a68,6);
          window.GRIM_ACTION_AUDIO?.play('guardian-step');
        }
      }else if(!b.hit&&p.invulMs<=0){
        const body=window.GRIM_CORE.collisionBox(p.x,p.y,s.lowProfile);
        const contact=this.hazards(b).find(h=>!(h.kind==='branch'&&s.clearingOverhead)&&window.GRIM_CORE.overlaps(body,h));
        if(contact){
          b.hit=true;p.invulMs=window.GRIM_CONFIG.damageInvulnerabilityMs;
          s.takeDamage(1,'guardian '+b.attack);
          if(s.state!=='playing')return;
        }
      }
    }
    if(b.ms<this.length(b))return;
    b.ms=0;
    switch(b.phase){
      case 'arrival': case 'intro': case 'rest': case 'stagger': this.choose(b);break;
      case 'link': this.choose(b,true);break;
      case 'wind':
        b.phase='live';b.impact=180;b.lastStep=-1;
        if(b.attack==='slam')s.puff(cap(b.originX+b.attackDir*85,left,right),s.terrain.anchorAt(b.bossX)-8,0xbaa17a,16);
        window.GRIM_ACTION_AUDIO?.play('guardian-'+b.attack+'-strike');
        break;
      case 'live': b.phase=b.chainLeft>0&&b.attack!=='advance'?'link':'rest';break;
      case 'fall': b.phase='cleared';break;
    }
  }
  knot(){
    const b=this.campaign.guardian;
    if(!b.overhaul)return super.knot();
    const x=b.bossX,y=this.scene.terrain.anchorAt(x);
    return {x:x-25,y:y-76,width:50,height:62};
  }
  damage(amount){
    const b=this.campaign.guardian,s=this.scene;
    if(!b.overhaul||['arrival','intro','fall','cleared'].includes(b.phase))return false;
    const oldTier=this.tier(b);
    const guarded=!['rest','stagger'].includes(b.phase);
    if(guarded&&(b.guardMs||0)>0)return false;
    if(guarded)b.guardMs=550;
    b.hp=Math.max(0,b.hp-amount);b.stagger+=amount;b.damageFlash=170;
    const k=this.knot();
    s.puff(k.x+k.width/2,k.y+k.height/2,0xe5bd70,8);
    window.GRIM_ACTION_AUDIO?.play(b.hp?'guardian-bark':'guardian-fall');
    if(!b.hp){b.phase='fall';b.ms=0;return true;}
    if(this.tier(b)!==oldTier){b.phase='intro';b.ms=0;b.stagger=0;b.chainLeft=0;
      s.puff(b.bossX,s.terrain.anchorAt(b.bossX)-65,0xd2aa68,20);
      window.GRIM_ACTION_AUDIO?.play('guardian-phase');return true;}
    if(b.stagger>= (this.campaign.hard?9:7)&&b.phase!=='stagger'){
      b.phase='stagger';b.ms=0;b.stagger=0;b.chainLeft=0;
      window.GRIM_ACTION_AUDIO?.play('guardian-stagger');
    }
    return true;
  }
  cut(hits){
    const b=this.campaign.guardian,s=this.scene;
    if(!b.overhaul)return super.cut(hits);
    if(b.lastSwing===s.swingSequence||['arrival','intro','fall','cleared'].includes(b.phase))return;
    const k=this.knot(),x=s.player.x;
    const target=b.facing===-1?{...k,x:2*x-k.x-k.width}:k;
    if(!hits(target))return;
    b.lastSwing=s.swingSequence;
    this.damage(['rest','stagger'].includes(b.phase)?2:1);
  }
  target(){
    const b=this.campaign.guardian;
    if(!b?.overhaul||['arrival','intro','fall','cleared'].includes(b.phase))return null;
    const k=this.knot();
    return {id:'forest-guardian',kind:'brood',x:k.x+k.width/2,y:k.y+k.height/2};
  }
  strike(aim){
    if(aim?.id==='forest-guardian')this.damage(1);
  }
  render(){
    const b=this.campaign.guardian;
    if(!b?.overhaul){if(this.body){this.body.clearTint();this.body.setFlipX(false);}return super.render();}
    const s=this.scene;
    if(!this.limbs){
      this.limbs=s.add.graphics().setDepth(7.5);
      this.label=s.add.text(0,0,'',{fontFamily:'Georgia, serif',fontStyle:'bold',fontSize:'15px',
        color:'#fff1c4',stroke:'#111e23',strokeThickness:4,align:'center'}).setOrigin(.5,1).setDepth(12);
    }
    const g=this.limbs;g.setVisible(true).clear();
    const x=b.bossX,y=s.terrain.anchorAt(x),t=clamp(b.ms/this.length(b)),tier=this.tier(b);
    const fall=b.phase==='fall'?smooth(t):b.phase==='cleared'?1:0;
    const h=this.bodyHeight(b),d=b.bossFacing,wind=b.phase==='wind'?smooth(t):0;
    const moving=b.phase==='live'&&b.attack==='advance';
    const bob=moving?Math.sin(t*Math.PI*5)*5:Math.sin((s.elapsed||0)*2.4)*2;
    const recoil=(b.damageFlash||0)/170*5,stagger=b.phase==='stagger'?Math.sin(t*Math.PI*5)*3:0;
    if(!this.body&&s.textures.exists(artKey))this.body=s.add.image(0,0,artKey).setOrigin(.5,.95).setDepth(7);
    if(this.body){
      this.body.setVisible(true).setPosition(x,y+6+bob+fall*24)
        .setScale(h/this.body.height).setAngle(d*(moving?7:wind*-5)-d*recoil+stagger+fall*d*25)
        .setAlpha(1-fall).setFlipX(d>0);
      if(b.damageFlash>0&&!s.reducedFlashes)this.body.setTint(0xffd2a1);else this.body.clearTint();
    }else g.fillStyle(0x243b3b,1-fall).fillTriangle(x-48,y,x,y-h,x+48,y);
    const alpha=1-fall;
    // Articulated roots and boughs layer over the original painted trunk.
    // No new collision is attached to these ornamental limbs.
    for(const side of [-1,1]){
      const stride=moving?Math.sin(t*Math.PI*5+side*Math.PI/2):0;
      const foot=x+side*36+stride*21,fy=y-Math.max(0,stride)*10;
      const kneeX=x+side*26+stride*8,kneeY=y-28;
      g.lineStyle(14,0x403d2c,alpha).lineBetween(x+side*15,y-52,kneeX,kneeY);
      g.lineStyle(10,0x62553a,alpha).lineBetween(kneeX,kneeY,foot,fy);
      g.lineStyle(4,0x9d855a,alpha).lineBetween(kneeX+2,kneeY,foot,fy);
      for(const toe of [-1,1])g.lineStyle(5,0x514a34,alpha).lineBetween(foot,fy,foot+toe*15,fy+2);
    }
    const rearX=x-d*(51+wind*18),rearY=y-h*.42+Math.sin((s.elapsed||0)*2)*6;
    g.lineStyle(17,0x3c3d2c,alpha).lineBetween(x-d*10,y-h*.58,rearX,rearY);
    g.lineStyle(7,0x7c6b49,alpha).lineBetween(x-d*10,y-h*.58,rearX,rearY);
    g.lineStyle(5,0x726344,alpha).lineBetween(rearX,rearY,rearX-d*16,rearY-19);
    const bx=x+d*12,by=y-h*.48,restX=x+d*49,restY=by+26;
    let tx=restX,ty=restY;
    if(b.phase==='wind'){
      const lift=b.attack==='slam'?105:b.attack==='canopy'?74:60;
      tx=mix(restX,x-d*62,wind);ty=mix(restY,by-lift,wind);
    }
    if(b.phase==='live'&&['sweep','lash','slam'].includes(b.attack)){
      const h=this.hazards(b)[0];
      if(h){tx=h.x+(d>0?h.width:0);ty=h.y+h.height/2;}
    }
    if(b.phase==='rest'){tx=mix(x+d*100,restX,smooth(t));ty=mix(y-65,restY,smooth(t));}
    const tip={x:tx,y:ty,baseX:bx,baseY:by};
    const points=this.boughOutline(tip);
    if(b.phase==='live'&&['sweep','lash'].includes(b.attack)){
      const h=this.hazards(b)[0];
      if(h){const elbowX=x+d*19,elbowY=h.y-21;
        g.lineStyle(14,0x4d4732,alpha).lineBetween(bx,by,elbowX,elbowY);
        g.lineStyle(10,0x736447,alpha).lineBetween(elbowX,elbowY,x+d*18,h.y+3);
      }
    }else{
    g.fillStyle(0x524b35,alpha).beginPath().moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
    g.closePath().fillPath();
    g.lineStyle(3,0xa08b62,alpha).lineBetween(bx,by,tx,ty);
    }
    if(b.phase==='wind'){
      for(const h of this.hazards(b,true)){
        const floor=s.terrain.anchorAt(h.x+h.width/2);
        g.fillStyle(0xe6aa52,.12+wind*.20).fillRect(h.x,floor-5,h.width,5);
        g.lineStyle(2,0xf5c778,.55+wind*.4).lineBetween(h.x,floor-2,h.x+h.width,floor-2);
        if(h.kind==='branch')g.lineStyle(2,0xf5c778,.45).strokeRect(h.x,h.y,h.width,h.height);
      }
    }
    if(b.phase==='live'){
      for(const h of this.hazards(b)){
        if(h.kind==='root'){
          g.fillStyle(0x524b35,1).fillRect(h.x,h.y,h.width,h.height);
          for(let i=0;i<3;i++){
            const xx=h.x+i*h.width/3;
            g.fillStyle(i%2?0x84704b:0x665637,1).fillTriangle(xx,h.y+h.height,xx+h.width/6,h.y,xx+h.width/3,h.y+h.height);
            g.lineStyle(2,0xbfa375,1).lineBetween(xx+h.width/6,h.y,xx+h.width/3,h.y+h.height-3);
          }
        }else if(h.kind==='branch') {
          g.fillStyle(0x544a33,1).fillRect(h.x,h.y,h.width,h.height);
          for(let i=0;i<4;i++)g.lineStyle(i===0?3:2,i%2?0xa58c61:0x7e6d48,1)
            .lineBetween(h.x+2,h.y+4+i*4,h.x+h.width-2,h.y+6+i*4);
          for(let i=1;i<4;i++)g.lineStyle(2,0x3d3a29,1)
            .lineBetween(h.x+h.width*i/4,h.y+1,h.x+h.width*i/4+5,h.y+h.height-2);
        }else{
          g.fillStyle(h.kind==='wave'?0xc8aa72:0x806846,.9).fillRoundedRect(h.x,h.y,h.width,h.height,5);
          g.lineStyle(2,0xe0c48f,1).strokeRoundedRect(h.x,h.y,h.width,h.height,5);
        }
      }
    }
    const k=this.knot(),open=['rest','stagger'].includes(b.phase);
    g.fillStyle(open?0xffce76:0x8d6944,alpha).fillEllipse(k.x+k.width/2,k.y+k.height/2,open?29:17,open?33:22);
    if(tier>0)for(let i=0;i<tier+1;i++)g.lineStyle(3,0xc9975f,alpha).lineBetween(x-14+i*13,y-h*.6,x-4+i*13,y-h*.32);
    const width=Math.max(20,Math.min(260,s.width-44)),left=s.cameraX+(s.width-width)/2,top=s.renderCameraY+80;
    g.fillStyle(0x1b2220,.94).fillRoundedRect(left-2,top-2,width+4,14,5);
    g.fillStyle(tier===2?0xb75542:0xc5a565,1).fillRoundedRect(left,top,width*clamp(b.hp/b.maxHp),10,4);
    for(const mark of [.30,.65])g.lineStyle(1,0x292a24,1).lineBetween(left+width*mark,top,left+width*mark,top+10);
    const cue=b.phase==='intro'?['AWAKENING','WRATH','ANCIENT FURY'][tier]:
      b.phase==='stagger'?'STAGGERED':b.phase==='link'?'FOLLOW-UP':this.campaign.hard?'FOREST GUARDIAN · HARD':'FOREST GUARDIAN';
    if(this.label.text!==cue)this.label.setText(cue);
    this.label.setPosition(s.cameraX+s.width/2,top-4).setVisible(b.phase!=='cleared');
  }
}
