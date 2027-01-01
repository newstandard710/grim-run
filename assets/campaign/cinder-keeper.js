import {Fireline,drawLine} from './fireline.js?v=81a5b8b646d0';
import {RavenGuard,drawRavens} from './raven-guard.js?v=0d6fb235758f';
import {emberId,ignite,skyCue,drawSky,landSky,flySky,shootSky} from './skyfire.js?v=a9235235ac27';
import {unhook,swingChain,skipCue,drawChain} from './cinder-skip.js?v=7508df876342';
import {dig,burrowCue,tunnel,drawSeam} from './ash-burrow.js?v=155c403f3bcb';
import {advanceBank,bankCue,catchBank,drawBank,fireBank,tilt} from './bank-shot.js?v=b746dc4607a6';
import {pots,wick,light,burn,clearWild,wildTarget,wildCue,drawWick,drawWild} from './wildfire.js?v=93a11e230674';
import {marked,freeze,skate,clearIce,snowflake,drawIce} from './frost-bolt.js?v=15a99760760d';
import {roadValue,draftTarget,launch,cutCrest,vent,drawCrest,liftMs} from './backdraft.js?v=1a33a83f27fe';

// Timers use simulation time. The approach stores its marker and phase on the
// player, and the arena stores its source and destination in the guardian frame.
const TRAVEL=1380, ERUPT=340, SHORT_OPEN=1050, LONG_OPEN=2150;
const lengths={arrival:1450,relay:700,travel:TRAVEL,erupt:ERUPT,open:SHORT_OPEN,stunned:LONG_OPEN,recover:600,struck:700,fall:1400};
const clamp=n=>Math.max(0,Math.min(1,n));
const mix=(a,b,t)=>a+(b-a)*clamp(t);
const coal=0x302633,iron=0x66515a,copper=0xba7750,amber=0xffb05c,white=0xffedd0;

function brazier(g,x,y,lit){
  g.fillStyle(coal).fillRoundedRect(x-15,y-5,30,5,2);
  g.fillStyle(iron).fillRect(x-4,y-21,8,17);
  g.fillStyle(coal).fillTriangle(x-20,y-27,x+20,y-27,x,y-10);
  g.fillStyle(copper).fillTriangle(x-16,y-25,x+15,y-25,x-2,y-16);
  g.fillStyle(coal).fillEllipse(x,y-27,41,9);
  g.lineStyle(2,lit?amber:copper).strokeEllipse(x,y-27,40,9);
  if(lit)g.fillStyle(amber).fillEllipse(x,y-28,19,5);
}

function wraith(g,x,y,size,time,boss){
  g.save().translateCanvas(x,y).scaleCanvas(size,size);
  // Torn mantle, porcelain face and a hollow furnace under the ribs.
  for(const side of [-1,1]){
    const drift=Math.sin(time*5+side)*4;
    g.fillStyle(0x493742).fillTriangle(side*12,-17,side*28,4,side*(19+drift),34);
    g.fillStyle(coal).fillTriangle(side*16,-8,side*19,13,side*(9+drift),40);
    g.lineStyle(2,copper,.8).lineBetween(side*14,-6,side*20,9);
    if(boss){
      g.fillStyle(iron).fillTriangle(side*8,-19,side*27,-43,side*19,-12);
      g.lineStyle(2,amber).lineBetween(side*12,-23,side*26,-40);
    }
  }
  g.fillStyle(coal).fillEllipse(0,-5,35,47);
  g.fillStyle(0x978781).fillTriangle(-12,-17,11,-20,2,1);
  g.fillStyle(0xd9c3a2).fillTriangle(-10,-18,0,-22,2,-2);
  g.lineStyle(3,coal).lineBetween(-8,-13,6,-13);
  g.fillStyle(white).fillCircle(4,-13,2);
  g.fillStyle(amber).fillEllipse(0,11,10,13);
  for(let i=0;i<3;i++)g.lineStyle(2,iron).lineBetween(-9,4+i*5,7,8+i*4);
  g.restore();
}

export class CinderKeeper {
  constructor(campaign){this.campaign=campaign;this.scene=campaign.scene;this.ravens=new RavenGuard(this);this.line=new Fireline(this);}
  prepare(){
    const s=this.scene,key='ashlands-keeper';
    if(this.loading||s.textures.exists(key))return;
    const image=new Image();this.loading=true;
    image.onload=()=>{
      this.loading=false;
      if(s.sys.isActive()&&!s.textures.exists(key))s.textures.addImage(key,image);
    };
    image.onerror=()=>{this.loading=false;};
    image.src=new URL('./cinder-keeper.webp',import.meta.url).href;
  }
  drawWraith(g,x,y,scale,boss){
    const s=this.scene;
    if(!s.textures.exists('ashlands-keeper')){wraith(g,x,y,scale,s.elapsed,boss);return;}
    if(!this.body)this.body=s.add.image(0,0,'ashlands-keeper').setDepth(7.85);
    const size=(boss?138:103)*scale;
    this.body.setVisible(true).setDisplaySize(size,size).setPosition(x,y+Math.sin(s.elapsed*4)*2);
  }
  resetWildfire(){clearWild(this.scene.player);}
  wildfireCue(){
    const b=this.campaign.guardian;
    // Keep the slide counter in reach. Jumping changes the offer to Fireline.
    if(b?.phase==='latch'&&this.campaign.fireline){
      if(this.overHotGrate(b))return;
      if(this.scene.player.grounded)return wildCue(this)||this.line.cue();
    }
    return (this.campaign.fireline&&this.line.cue())||(this.campaign.ravenGuard&&this.ravens.cue())||skyCue(this,b)||skipCue(this,b)||burrowCue(this,b)||(this.campaign.bankShot&&bankCue(this,b,b?4:pots(this)))||wildCue(this);
  }
  shootSky(){return shootSky(this);}
  flySky(dt){flySky(this,dt);}
  tiltBank(){tilt(this.scene.player);}
  fireBank(){return fireBank(this);}
  lockWildfire(){
    const b=this.campaign.guardian,p=this.scene.player;
    (b||p).wildLock=b?b.ms:p.ashMs;
  }
  crossing(dt){
    const s=this.scene,p=s.player,index=p.nextEmber??0;
    if(p.ravenUntil<=s.elapsed)delete p.ravenUntil;
    if(!p.ashPhase){
      if(!(p.x>=s.forestRoute.embers[index]))return;
      if(this.campaign.backdraft)p.ashVent=roadValue(s,index);
      p.nextEmber=index+1;p.ashPhase='travel';p.ashMs=0;
      window.GRIM_ACTION_AUDIO?.play('fire-warn');
    }
    p.ashMs+=dt;
    if(p.ashPhase==='fireline')return this.line.step(dt);
    if(p.ashPhase==='ravens')return this.ravens.step(dt);
    if(p.ashPhase==='sky')return landSky(this,null);
    if(p.ashPhase==='skip')return swingChain(this,null,dt);
    if(p.ashPhase==='burrow')return tunnel(this,null,dt);
    if(p.ashPhase==='bank')return advanceBank(this,null);
    if(p.ashPhase==='wildfire')return burn(this,null);
    if(p.ashPhase==='skate')return skate(this,null);
    if(p.ashPhase==='thaw'&&p.ashMs>=350){
      clearIce(p);p.ashPhase=null;return;
    }
    if(p.ashPhase==='travel'&&p.ashMs>=TRAVEL){
      p.ashPhase='erupt';p.ashMs-=TRAVEL;this.erupt();
    }else if(p.ashPhase==='erupt'&&p.ashMs>=ERUPT){
      // Close the prompt on time, but let a committed bolt reach the flame.
      if(!p.ashVent||p.ashMs>=540||!s.bullets.some(v=>!v.dead&&v.campaignTarget==='draft-'+p.nextEmber))
        p.ashPhase=null;
    }else if(p.ashPhase==='lift'&&(p.ashMs>=liftMs||p.grounded))p.ashPhase=null;
    else if(p.ashPhase==='split'&&p.ashMs>=320){
      delete p.crestBreakMs;p.ashPhase=null;
    }
  }
  erupt(){
    const s=this.scene,p=s.player,floor=s.terrain.anchorAt(p.x);
    s.puff(p.x,floor-6,amber,7);
    if(p.ashVent&&(s.feetY>floor-31||s.graveRush))p.ashVent=0;
    if(this.campaign.guardian)window.GRIM_ACTION_AUDIO?.play('guardian-cinder-vent');
    else if(s.feetY<=floor-31&&!s.graveRush)s.trailCounter('fire-clear','Eruption cleared');
    if(s.feetY>floor-31&&p.invulMs<=0&&!s.graveRush&&!s.blockFireHit()){
      p.invulMs=window.GRIM_CONFIG.damageInvulnerabilityMs;s.takeDamage(1,'wraith eruption');
    }
  }
  enter(){
    const s=this.scene;
    this.campaign.guardian={phase:'arrival',ms:0,hp:3,cycle:0,standX:s.player.x+62,musicStart:s.elapsed};
    delete s.player.fireline;delete s.player.ravens;delete s.player.ravenUntil;delete s.player.sky;delete s.player.skipChain;delete s.player.burrow;delete s.player.bank;delete s.player.ashVent;clearIce(s.player);clearWild(s.player);
    s.player.ashPhase=null;s.obstacles=[];s.enemies=[];s.bullets=[];s.fireballs=[];
    for(const tip of s.tips)tip.label.destroy();
    s.tips=[];
  }
  step(dt){
    const b=this.campaign.guardian;
    if(b.phase==='cleared')return;
    b.ms+=dt;
    if(b.ms<lengths[b.phase])return;
    b.ms-=lengths[b.phase];
    switch(b.phase){
      case 'arrival':case 'recover':case 'struck':b.second=false;b.phase='travel';break;
      case 'relay':b.phase='travel';break;
      case 'travel':b.phase='erupt';this.erupt();break;
      case 'erupt':this.resolveEmber(b,false);break;
      case 'stunned':case 'open':b.cycle++;b.phase='recover';break;
      case 'fall':b.phase='cleared';break;
    }
    if (b.phase==='travel') window.GRIM_ACTION_AUDIO?.play('guardian-cinder-cast');
    if (b.phase==='relay') window.GRIM_ACTION_AUDIO?.play('guardian-cinder-bell');
  }
  resolveEmber(b,intercepted){
    if(this.campaign.hard&&b.hp<3&&!b.second){
      b.second=true;b.phase='relay';
    }else b.phase=intercepted?'stunned':'open';
  }
  vessel(slot){
    const s=this.scene,b=this.campaign.guardian;
    return b.standX+[-Math.min(63,s.width*.14),55,Math.min(174,s.width*.38)][slot];
  }
  brazierAt(offset){
    const b=this.campaign.guardian;
    return this.vessel((b.cycle+(b.second?1:0)+offset)%3);
  }
  ember(){
    const s=this.scene,b=this.campaign.guardian,p=s.player;
    const t=(b?b.ms:p.ashMs)/TRAVEL;
    const x=b?mix(this.brazierAt(0),this.brazierAt(1),t):
      p.x+mix(Math.min(192,s.width*.44),0,t);
    return {x,y:s.terrain.anchorAt(x)-10-5*Math.sin(Math.PI*clamp(t))};
  }
  target(lock){
    const b=this.campaign.guardian,p=this.scene.player;
    if(!b&&p.ashPhase==='wildfire')return wildTarget(this,null,lock);
    if(!b&&p.ashPhase==='erupt')return draftTarget(this,lock);
    if((b?.phase??p.ashPhase)!=='travel')return null;
    const id=b?'brazier-'+b.cycle+(b.second?'-second':''):'wraith-'+p.nextEmber;
    return {...this.ember(),kind:'ember',id:emberId(this,b,id,lock)};
  }
  strike(aim){
    if(!aim||aim.id!==this.target(aim.id)?.id)return;
    const p=this.scene.player;
    if(aim.id.startsWith('wild-')){p.wildBurn=p.ashMs;return;}
    if(aim.id.startsWith('sky-'))return ignite(this,null,aim);
    if(aim.id.startsWith('ice-'))return freeze(this,null,aim);
    if(!this.campaign.guardian&&p.ashPhase==='erupt'){
      p.ashPhase='lift';p.ashMs=0;
      launch(this.scene,aim);
      return;
    }
    this.scene.puff(aim.x,aim.y,white,10);
    const b=this.campaign.guardian;
    if(b){
      window.GRIM_ACTION_AUDIO?.play('guardian-cinder-quench');
      b.emergeX=aim.x;this.resolveEmber(b,true);b.ms=0;
    }else{
      this.scene.player.ashPhase=null;this.scene.trailCounter('ember-quench','Ember quenched');
    }
  }
  keeper(){
    const b=this.campaign.guardian,source=this.brazierAt(1);
    const x=mix(b.phase==='stunned'?b.emergeX:source,b.standX+59,b.ms/220);
    return {x,y:this.scene.terrain.anchorAt(x)-48};
  }
  cut(hits){
    const b=this.campaign.guardian,s=this.scene,p=s.player;
    if(!b&&(unhook(this,null,hits)||dig(this,null,hits)))return;
    const count=!b&&pots(this);
    if(count&&catchBank(this,null,count,hits))return;
    if(count&&p.grounded&&!p.sliding&&!s.graveRush&&p.ashMs>=480&&p.ashMs<=1100){
      const {x,y}=wick(this);
      if(hits({x:x-16,y:y-16,width:32,height:32}))light(this,null,count);
      return;
    }
    if(!b&&this.campaign.backdraft&&p.ashPhase==='lift'&&cutCrest(this,null,hits)){
      const n=p.ashVent;
      p.ashPhase='split';p.ashMs=0;
      p.ashGold=(p.ashGold||0)+n;
      s.coinCount+=n;s.goldCollected+=n;
      s.trailCounter('draft-split','Backdraft · +'+n+' Gold');
      return;
    }
    if(!b||!['stunned','open'].includes(b.phase))return;
    const {x,y}=this.keeper();
    if(!hits({x:x-16,y:y-23,width:32,height:46}))return;
    this.scene.puff(x,y,amber,14);window.GRIM_ACTION_AUDIO?.play(b.hp>1 ? 'guardian-cinder-break' : 'guardian-cinder-fall');
    b.hp--;b.cycle++;b.ms=0;b.phase=b.hp?'struck':'fall';
  }
  hide(){this.body?.setVisible(false);this.ink?.setVisible(false);this.label?.setVisible(false);}
  render(){
    const s=this.scene,b=this.campaign.guardian,p=s.player,phase=b?.phase??p?.ashPhase;
    if(!this.campaign.active||!phase){this.hide();return;}
    if(!this.ink){
      this.ink=s.add.graphics().setDepth(7.8);
      this.label=s.add.text(0,0,'',{fontFamily:'Georgia, serif',fontSize:'14px',fontStyle:'bold',
        color:'#ffead1',stroke:'#261b25',strokeThickness:4}).setOrigin(.5,1).setDepth(12);
    }
    const g=this.ink.clear().setVisible(true),ms=b?.ms??p.ashMs;
    const fuse=!b&&pots(this)&&ms>=400&&ms<=1100&&!p.sliding&&p.grounded;
    const depth=phase==='fireline'||phase==='ravens'||phase==='sky'||phase==='skip'||phase==='bank'||phase==='skate'||phase==='wildfire'||fuse?15.35:!b&&p.ashVent?7.95:7.8;
    if(g.depth!==depth)g.setDepth(depth);
    this.body?.setVisible(false);
    const floor=s.terrain.anchorAt(p.x),destination=b?this.brazierAt(1):p.x;
    if(b)for(let i=0;i<3;i++){
      const x=this.vessel(i);
      brazier(g,x,s.terrain.anchorAt(x),x===destination&&['relay','travel','erupt'].includes(phase));
    }
    if(phase==='travel'){
      const {x,y}=this.ember(),dir=b?Math.sign(destination-this.brazierAt(0)):-1;
      for(let i=3;i>0;i--)g.fillStyle(copper,.72-i*.13).fillEllipse(x-dir*i*6,y-i%2,12-i,5);
      g.fillStyle(coal).fillCircle(x,y,9);g.fillStyle(amber).fillCircle(x,y,6);
      g.fillStyle(white).fillCircle(x,y-1,3);
      const ring=1-clamp(ms/TRAVEL);
      g.lineStyle(2,white,.92).strokeEllipse(p.x,floor-2,19+37*ring,7+7*ring);
    }else if(phase==='erupt'){
      g.lineStyle(4,amber,.96).beginPath().moveTo(p.x-26,floor-3).lineTo(p.x-13,floor-22)
        .lineTo(p.x-7,floor-8).lineTo(p.x+1,floor-30).lineTo(p.x+12,floor-9).lineTo(p.x+24,floor-2).strokePath();
      this.drawWraith(g,destination,s.terrain.anchorAt(destination)-mix(11,41,ms/150),b?1:.71,!!b);
    }else if(b&&['stunned','open','struck','fall'].includes(phase)){
      const pos=this.keeper();
      this.drawWraith(g,pos.x,pos.y+(phase==='fall'?40*clamp(ms/1400):0),1,true);
    }
    let cue=phase==='arrival'?'THE CINDER KEEPER':phase==='relay'?'NEXT BRAZIER':phase==='travel'?'SHOOT EMBER · OR JUMP':
      phase==='stunned'?'INTERCEPTED · CUT':phase==='open'?'EXPOSED · CUT':'';
    if(!b&&phase==='travel'){
      if(TRAVEL-ms<=340)cue=p.grounded?'JUMP THE ERUPTION':'ERUPTION BELOW';
      else cue=s.gunUnlocked&&s.gunCooldownMs<=0?'SHOOT THE EMBER':'EMBER APPROACHING';
    }
    if(!b&&p.ashVent){
      if(phase==='travel'){
        vent(g,p.x,floor-2,false);
        if(ms>=370&&ms<TRAVEL-340)cue='OR WAIT FOR FIRE';
        if(!p.grounded&&ms>=TRAVEL-340)cue='WAIT FOR FIRE';
      }else if(phase==='erupt'){
        const ready=s.gunCooldownMs<=0&&this.target();
        vent(g,p.x,floor-2,ready);
        if(ready)cue='SHOOT ↓';
      }else if(phase==='lift'||phase==='split'){
        drawCrest(g,this,null,phase==='split');
        if(phase==='lift'&&!p.attackMs&&p.attackCooldownMs<=0)
          cue=p.ashVent===2&&ms<140?'WAIT':'CUT · +'+p.ashVent+' GOLD';
      }
    }
    if(!b&&marked(this,b)){
      const a=this.ember();
      if(!fuse&&(p.grounded||!this.campaign.skyfire))snowflake(g,a.x,a.y-31);
      if(p.grounded&&s.gunCooldownMs<=0&&!s.graveRush){
        if(p.sliding)cue='SHOOT  ·  FREEZE';
        else if(ms>=170)cue='SLIDE + SHOOT';
      }
    }
    if(fuse){
      const ready=!!wildCue(this);
      drawWick(g,this,ready);
      if(ready)cue='';
    }
    if(!b&&this.campaign.ashBurrow&&drawSeam(g,this,null))cue='';
    if(!b&&this.campaign.cinderSkip&&drawChain(g,this,null))cue='';
    if(!b&&this.campaign.skyfire&&drawSky(g,this,null))cue='';
    if(!b&&phase==='fireline')drawLine(g,this);
    if(!b&&phase==='ravens')drawRavens(g,this,null);
    if(!b&&phase==='bank')drawBank(g,this,null);
    if(!b&&phase==='travel'&&this.campaign.bankShot&&bankCue(this,null,pots(this))){
      const a=this.ember();
      if(p.sliding)g.lineStyle(2,amber).strokeCircle(a.x,a.y,14);
      cue='';
    }
    if(!b&&phase==='wildfire')drawWild(g,this,null);
    if(!b&&(phase==='skate'||phase==='thaw'))cue=drawIce(g,this,b);
    if(!b&&this.campaign.fireline&&this.line.cue())cue='';
    const x=Math.min(s.cameraX+s.width-91,Math.max(s.cameraX+90,p.x+62));
    const y=Math.max(s.renderCameraY+72,floor-(!b&&p.ashVent?251:111));
    this.label.setText(cue).setPosition(x,y).setVisible(!!cue);
    if(b)for(let i=0;i<3;i++)g.fillStyle(i<b.hp?amber:coal).fillRoundedRect(x-23+16*i,y+4,12,4,2);
  }
}
