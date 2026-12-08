/* Grim Run v0.15.2 — illustrated actions, articulated wings and restrained power FX.
 * This layer never advances physics, changes hitboxes or consumes gameplay RNG.
 * Timers live on the player so the existing rewind snapshots register poses too.
 */
(function(scope){
  'use strict';
  const TUCK_RELEASE_MS=85,CROSSBOW_FLASH_SECONDS=.075;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const ORDER=['soulCleave','ravenWings','deathsDelay','brittleBones','deathsReversal',
    'skeletalWings','infernalBoots','rapidFire','powerShot','chainShot','vitalEssence','soulMend','gravewingAscension'];
  const COLORS=[0xa5fbef,0xc5b5ff,0x9bdcff,0xe7efff,0xc7aaff,0xffb08e,
    0xffb65f,0xb2ecff,0xffca84,0xd9c0ff,0xffc2c9,0xe0c9ff,0xc5b5ff];
  const SHEETS=[['power-reaper','reaper-actions.png',512,512,15],
    ['power-wings','wings.png',512,384,12],['power-effects','power-effects.png',256,256,12],
    ['power-bones','revision-v2/bone-fragments.png',128,128,12],
    ['power-cloak','revision-v2/cloak-roots.png',128,128,3],
    ['power-relic-motion','revision-v2/relic-motion.png',512,512,24],
    ['revision-plant','../encounters/v0190/plant-attack.png',384,400,16],
    ['gravewing-wings','../encounters/v0190/gravewing.png',512,384,12]];
  const SHRINE_METERS=4900,SHRINE_MS=4000,MAX_BURSTS=20;
  function preload(scene){
    if(!scene.load?.spritesheet)return;
    scope.GRIM_CUTSCENES?.preload(scene);
    for(const [key,file,w,h,count] of SHEETS)
      scene.load.spritesheet(key,'assets/powers/'+file+'?v=0.19.0',
        {frameWidth:w,frameHeight:h,endFrame:count-1});
    for(const name of ['summit-shrine','summit-shrine-open','bone-crossbow'])
      scene.load.image('power-'+name,'assets/powers/'+name+'.png?v=0.15.0');
  }
  function relicMotionAt(t){
    return scope.GRIM_CUTSCENES.relicMotionAt(t);
  }

  function soulCleaveActivePhase(s){
    const {attackDurationMs,attackActiveStart,attackActiveEnd}=scope.GRIM_CONFIG;
    const remaining=s.player.attackMs;
    if(!scope.GRIM_CORE.attackActive(remaining,attackDurationMs,attackActiveStart,attackActiveEnd))return null;
    return clamp((1-remaining/attackDurationMs-attackActiveStart)/(attackActiveEnd-attackActiveStart),0,1);
  }

  function actionFrame(s){
    const p=s.player;
    if(!p||['dead','revive','won','menu'].includes(s.state)||p.grounded||p.onSoulPlatform!==false)return null;
    const tucked=p.airTuck||p.holdSlide;
    if(p.attackMs>0){
      const progress=clamp(1-p.attackMs/scope.GRIM_CONFIG.attackDurationMs,0,.99999);
      return (tucked?8:4)+Math.floor(progress*4);
    }
    if(tucked){
      const age=p.visualTuckMs||0;
      return age<75?0:age<140?1:1+Math.floor(age/125)%2;
    }
    if(p.visualTuckMs>0||p.visualTuckReleaseMs>0)return 3;
    return null;
  }
  class PowerAnimations{
    constructor(scene){
      this.scene=scene;this.bursts=[];this.sequence=0;this.pool=[];this.wingSprites=[];
      this.nearWings=[];this.bonePool=[];
      this.ready={};this.disposed=false;
      if(!scene.add?.image||!scene.textures?.exists)return;
      for(const [key,,, ,count] of SHEETS){
        const texture=scene.textures.exists(key)&&scene.textures.get(key);
        this.ready[key]=Boolean(texture&&Array.from({length:count},(_,i)=>i).every(i=>texture.has(i)));
      }
      const image=(key,depth,frame)=>scene.textures.exists(key)?
        scene.add.image(0,0,key,frame).setDepth(depth).setVisible(false):null;
      if(this.ready['power-reaper'])this.action=image('power-reaper',12,0)?.setOrigin(288/512,400/512).setScale(.375);
      if(this.ready['power-wings']){
        for(let i=0;i<2;i++)this.wingSprites.push(image('power-wings',11.5,0)?.setOrigin(.5,260/384));
        for(let i=0;i<2;i++)this.nearWings.push(image('power-wings',12.08,0)?.setOrigin(.5,260/384)
          .setCrop(256,220,42,120));
      }
      if(this.ready['power-cloak'])this.cloakRoot=image('power-cloak',12.16,0);
      if(this.ready['power-bones'])for(let i=0;i<64;i++)this.bonePool.push(image('power-bones',14.75,0));
      if(this.ready['power-effects']){
        for(let i=0;i<MAX_BURSTS;i++)this.pool.push(image('power-effects',14.7,0));
      }
      this.fx=scene.add.graphics().setDepth(14.6);
      this.shrine=image('power-summit-shrine',8);
      this.cinema=scene.add.graphics().setScrollFactor(0).setDepth(22);
      this.cinemaShrine=image('power-summit-shrine',23)?.setScrollFactor(0);
      this.cinemaShrineOpen=image('power-summit-shrine-open',23.1)?.setScrollFactor(0);
      if(this.cinemaShrineOpen){
        // Use only the edited chest region. The authoritative closed shrine
        // supplies the architecture and clean outer alpha in both states.
        const source=scene.textures.get('power-summit-shrine-open').getSourceImage();
        this.cinemaShrineOpen.setCrop(source.width*.36,source.height*.48,source.width*.28,source.height*.37);
      }
      this.cutsceneReady=scene.textures.exists('cutscene-bow');
      this.cinemaReaper=image(this.cutsceneReady?'cutscene-bow':'power-relic-motion',24,0)?.setScrollFactor(0)
        .setOrigin(this.cutsceneReady?136/224:.5,this.cutsceneReady?214/224:456/512);
      this.cinemaBow=image('power-bone-crossbow',25)?.setScrollFactor(0);
      this.cinemaBowMask=scene.add.graphics().setScrollFactor(0).setVisible(false);
      this.cinemaBowClip=this.cinemaBowMask.createGeometryMask();
      this.cinemaBow?.setMask(this.cinemaBowClip);
      this.cinemaChestFront=image('power-summit-shrine',25.3)?.setScrollFactor(0);
      if(this.cinemaChestFront){const im=scene.textures.get('power-summit-shrine').getSourceImage();
        this.cinemaChestFront.setCrop(im.width*.37,im.height*.705,im.width*.26,im.height*.125);}
      this.cinemaHands=image(this.cutsceneReady?'cutscene-hands':'relic-grip-overlay',25.2,0)?.setScrollFactor(0).setOrigin(0,0);
      this.cinemaFX=scene.add.graphics().setScrollFactor(0).setDepth(25.5);
      this.weapon=image('power-bone-crossbow',14.3);
      this.enabled=true;
      scene.events?.once?.('shutdown',()=>this.destroy());
    }
    get wingsReady(){return Boolean(this.ready['power-wings']);}
    level(id){return this.scene.powerManager?.level(id)||0;}
    reset(){
      this.bursts=[];this.sequence=0;this.tuckLanding=false;
      this.crossbowFlash=null;
      for(const sprite of this.pool)sprite?.setVisible(false);
      for(const sprite of this.bonePool)sprite?.setVisible(false);
      this.fx?.clear();
    }
    flashCrossbow(x,y){
      this.crossbowFlash={x,y,started:this.scene.elapsed};
    }
    renderCrossbowFlash(){
      const s=this.scene,flash=this.crossbowFlash;
      if(s.reducedFlashes||!flash||s.state!=='playing')return;
      const age=(s.elapsed-flash.started)/CROSSBOW_FLASH_SECONDS;
      if(age<0||age>=1)return;
      const {x,y}=flash,g=this.fx,alpha=1-age;
      g.fillStyle(0x86eddb,.29*alpha);g.fillEllipse(x,y,26+age*10,13+age*5);
      g.fillStyle(0xd8fff0,.92*alpha);g.fillEllipse(x,y,15+age*9,4);
      g.lineStyle(1.5,0xd8fff0,.8*alpha);
      g.lineBetween(x-4,y-7-age*4,x+6,y-2);
      g.lineBetween(x-4,y+7+age*4,x+6,y+2);
    }
    trigger(id,x,y,kind='use',level){
      if(!this.enabled||this.scene.state==='rewinding')return;
      const index=ORDER.indexOf(id);if(index<0)return;
      const p=this.scene.player;
      const item={id,index:id==='gravewingAscension'?1:index,x:x??p.x,y:y??(p.y-55),age:0,
        level:level??this.level(id),kind,seed:++this.sequence,
        duration:id==='gravewingAscension'?1300:kind==='purchase'?780:kind==='blast'?600:id==='brittleBones'?780:420};
      if(id==='brittleBones'&&kind==='blast'){
        item.duration=1900;item.bones=[];
        const count=28+Math.min(4,Math.max(1,item.level))*4;
        for(let i=0;i<count;i++){
          const angle=i<4?i*Math.PI/2:i*2.399963+item.seed*.73;
          const reach=Math.hypot(this.scene.width,this.scene.height)*1.45;
          const speed=reach*(1+(i%7)*.035)*.5;
          item.bones.push({frame:i%12,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,
            spin:(i%2?-1:1)*(3+(i%5))*.5,size:3*(15+(i*7%21)),phase:i*.47});
        }
      }
      if(this.bursts.length>=MAX_BURSTS)this.bursts.shift();
      this.bursts.push(item);
    }
    purchase(id,level){
      this.trigger(id,undefined,undefined,'purchase',level);
      if(['vitalEssence','soulMend'].includes(id)){
        const stats=scope.document?.getElementById?.('vendor-stats');
        if(stats){stats.classList.remove('healing');void stats.offsetWidth;stats.classList.add('healing');}
      }
    }
    tick(ms){
      const s=this.scene,p=s.player;if(!p)return;
      const tuck=!p.grounded&&(p.airTuck||p.holdSlide);
      if(!p.grounded||!p.visualLandingMs)this.tuckLanding=false;
      else if(p.visualTuckMs>0)this.tuckLanding=true;
      if(tuck){p.visualTuckMs=(p.visualTuckMs||0)+ms;p.visualTuckReleaseMs=0;}
      else{
        if(p.visualTuckMs>0&&!p.grounded)p.visualTuckReleaseMs=TUCK_RELEASE_MS;
        p.visualTuckMs=0;p.visualTuckReleaseMs=Math.max(0,(p.visualTuckReleaseMs||0)-ms);
      }
      if(!s.motionArt?.ready){
        if(p.grounded&&p.visualWasAirborne)p.visualLandingMs=115;
        else p.visualLandingMs=Math.max(0,(p.visualLandingMs||0)-ms);
      }
      p.visualWasAirborne=!p.grounded;
      for(const b of this.bursts)b.age+=ms;
      this.bursts=this.bursts.filter(b=>b.age<b.duration);
    }
    hideBase(){
      const v=this.scene.visuals;
      for(const sprite of Object.values(v?.reaperPoseSprites||{}))sprite.setVisible(false);
      v?.reaper?.setVisible(false);
      this.scene.actor?.clear();
    }
    renderAction(){
      const s=this.scene,p=s.player,frame=actionFrame(s);
      this.action?.setVisible(false);
      if(frame!==null&&this.action&&s.visuals?.reaperReady){
        this.hideBase();
        this.action.setFrame(frame).setScale(frame<4?.375*1.24:.375).setPosition(p.x,s.feetY).setVisible(true)
          .setAlpha(s.protectionAlpha?.(Math.floor(s.frame/5)) ?? 1)
          .setTint(p.slowMs>0?0xb9ecff:0xffffff);
        // Keep the attack trail even when the normal procedural actor is suppressed.
        if(p.attackMs>0&&!s.motionArt?.handlesCut()&&!s.motionArt?.rising?.compactFrame()&&
           scope.GRIM_CORE.attackActive(p.attackMs,260,.20,.79)){
          const t=1-p.attackMs/260,cy=s.feetY-(s.lowProfile?30:65);
          const facing=s.playerFacing??1,angle=3.8+t*2.4;
          this.fx.lineStyle(2,0xa5fbef,.58).beginPath();
          const start=facing===1?angle:Math.PI-angle;
          this.fx.arc(p.x+15*facing,cy,94*(1+s.powerManager.attackBonus()),start,start+.7*facing,facing<0).strokePath();
        }
      }else if(p.visualLandingMs>0&&p.grounded&&!p.sliding){
        // A small visual weight shift; collision and ground contact stay fixed.
        const sprite=Object.values(s.visuals?.reaperPoseSprites||{}).find(v=>v.visible);
        if(sprite)sprite.y+=Math.sin(p.visualLandingMs/115*Math.PI)*2;
      }
      if(this.weapon){
        // The accepted firing drawing already contains its crossbow. Add the
        // separate weapon only when a compact action pose is replacing it.
        const visible=s.gunUnlocked&&p.visualFireMs>0&&this.action?.visible&&p.attackMs<=0&&
          ['playing','paused','rewinding'].includes(s.state)&&!p.sliding;
        this.weapon.setVisible(visible);
        if(visible){
          const recoil=3*Math.sin(clamp(p.visualFireMs/180,0,1)*Math.PI);
          this.weapon.setPosition(p.x+22-recoil,s.feetY-(s.lowProfile?30:61))
            .setDisplaySize(49,49).setRotation(-.05-recoil*.01);
        }
      }
      if(p.visualFireMs>0&&!this.action?.visible){
        const sprite=Object.values(s.visuals?.reaperPoseSprites||{}).find(v=>v.visible);
        if(sprite)sprite.x-=2*Math.sin(clamp(p.visualFireMs/180,0,1)*Math.PI);
      }
    }
    renderWings(){
      const s=this.scene,p=s.player,air=!p.grounded&&['playing','paused','rewinding','countdown'].includes(s.state);
      for(const sprite of this.wingSprites)sprite?.setVisible(false);
      for(const sprite of this.nearWings)sprite?.setVisible(false);
      this.cloakRoot?.setVisible(false);
      if(!air||!this.wingsReady)return;
      const raven=this.level('ravenWings'),bone=this.level('skeletalWings');
      if(!raven&&!bone)return;
      const hoverCapacity=s.powerManager.hoverBudgetMs();
      const coasting=raven&&!p.hovering&&p.hoverBudgetMs<hoverCapacity&&(!p.jumpHeld||p.hoverBudgetMs===0);
      const steady=s.steadyCues;
      const phase=steady?(p.hovering?2:0):Math.floor(s.elapsed*(p.hovering?8:7))%4;
      const tucked=Boolean(p.airTuck||p.holdSlide),rootY=s.feetY-(tucked?41:70);
      let used=0;
      const attach=(frame,x,y,scale,rotation,alpha)=>{
        const n=used++;
        for(const sprite of [this.wingSprites[n],this.nearWings[n]])sprite?.setFrame(frame)
          .setPosition(x,y).setScale(scale*1.5).setRotation(rotation).setAlpha(alpha).setVisible(true);
      };
      const combined=raven>0&&bone>0&&this.ready['gravewing-wings'];
      if(combined){
        const kickMs=scope.GRIM_CONFIG.hoverPressDelayMs;
        const kicking=p.airJumpUsed&&p.jumpHeld&&!p.hovering&&p.hoverPressKind==='air'&&p.jumpAgeMs<kickMs;
        let f;
        if(tucked)f=steady?8:8+((s.elapsed*4)%4);
        else if(kicking)f=steady?6:2*p.jumpAgeMs/kickMs;
        else if(coasting)f=9;
        else if(steady)f=p.hovering?2:p.airJumpUsed?6:0;
        else f=(s.elapsed*(p.hovering?1.25:1)*8/.96)%8;
        const a=Math.floor(f),b=tucked?8+(a-8+1)%4:(a+1)%8,mix=f-a;
        for(let i=0;i<2;i++){
          const n=used++,alpha=i?mix:1-mix;
          for(const sprite of [this.wingSprites[n],this.nearWings[n]])sprite?.setTexture('gravewing-wings',i?b:a)
            .setPosition(p.x-15,rootY-3).setScale(tucked?.42:.51).setRotation(tucked?-.08:0).setAlpha(alpha).setVisible(alpha>.001);
        }
      }else{
        for(const sprite of [...this.wingSprites,...this.nearWings])sprite?.setTexture('power-wings');
        if(raven)attach(coasting?0:phase,p.x-15,rootY-3,(tucked||coasting) ? .25 : .34,tucked?-.12:0,.95);
        if(bone){
          const jumpStroke=steady?(p.airJumpUsed?2:0):
            p.airJumpUsed&&p.jumpAgeMs<280?Math.min(3,Math.floor(p.jumpAgeMs/70)):phase;
          attach(4+jumpStroke,p.x-15,rootY,tucked?.24:.34,tucked?.1:0,p.hovering?1:.8);
        }
      }
      s.drawFlightMeter(this.fx,rootY-126,hoverCapacity,bone);
      if(used&&this.cloakRoot)this.cloakRoot.setFrame(tucked?1:p.attackMs>0?2:0)
        .setPosition(p.x-13,rootY+9).setDisplaySize(tucked?29:32,tucked?27:34)
        .setRotation(tucked?-.12:0).setVisible(true);
    }
    motes(x,y,id,count,spread,phase,alpha){
      if(this.scene.reducedMotion)return;
      const g=this.fx,index=ORDER.indexOf(id);if(index<0)return;
      g.fillStyle(COLORS[index],alpha);
      for(let i=0;i<count;i++){
        const a=i*2.399963+phase*.7,r=(.3+.7*((i*.618+phase*.15)%1))*spread;
        const px=x+Math.cos(a)*r,py=y+Math.sin(a)*r*.7;
        if(id==='brittleBones')g.fillTriangle(px-2,py+2,px+3,py,px,py-3);
        else if(id==='ravenWings')g.fillEllipse(px,py,2,5);
        else g.fillCircle(px,py,1+(i%2)*.45);
      }
    }
    renderEffects(){
      const s=this.scene,p=s.player,g=this.fx;
      for(const sprite of this.pool)sprite?.setVisible(false);
      for(const sprite of this.bonePool)sprite?.setVisible(false);
      if(!['playing','paused','rewinding','countdown','upgrade'].includes(s.state))return;
      let used=0;
      let boneUsed=0;
      if(s.state!=='rewinding')for(const b of this.bursts){
        if(b.bones){
          if(s.reducedMotion)continue;
          const seconds=b.age/1000,alpha=clamp((b.duration-b.age)/660,0,1);
          for(const piece of b.bones){
            const x=b.x+piece.vx*seconds,y=b.y+piece.vy*seconds+47.5*seconds*seconds;
            const sprite=this.bonePool[boneUsed++];
            if(sprite)sprite.setFrame(piece.frame).setPosition(x,y)
              .setDisplaySize(piece.size,piece.size).setRotation(piece.phase+piece.spin*seconds)
              .setAlpha(alpha).setVisible(true);
            else if(!this.bonePool.length){g.lineStyle(2,0xe7dfcf,alpha);g.lineBetween(x-3,y-2,x+3,y+2);g.fillStyle(0xe7dfcf,alpha);g.fillCircle(x-3,y-2,2);g.fillCircle(x+3,y+2,2);}
          }
          continue;
        }
        if(b.id==='gravewingAscension'&&this.ready['gravewing-wings']){
          const sprite=this.pool[used++],t=b.age/b.duration;
          sprite?.setTexture('gravewing-wings',Math.floor(t*8)%8).setDepth(11.5).setOrigin(.5,260/384)
            .setPosition(s.player.x-15,s.feetY-70).setScale(.51*(.85+.15*Math.sin(Math.min(1,t*2)*Math.PI/2)))
            .setAlpha(Math.min(1,t*8,(1-t)*5)).setVisible(true);
          this.motes(s.player.x-15,s.feetY-70,'ravenWings',4,70,t,.75);
          continue;
        }
        if(s.combatArt?.handlesEffect(b))continue;
        const cleave=b.id==='soulCleave'&&b.kind==='use';
        const t=cleave?soulCleaveActivePhase(s):b.age/b.duration;
        if(t===null)continue;
        const a=Math.sin(Math.PI*t)*.7;
        const purchase=b.kind==='purchase',blast=b.kind==='blast';
        const x=purchase?p.x:cleave?p.x+35*(s.playerFacing??1):b.x;
        const y=purchase?s.feetY-60-t*20:cleave?s.feetY-(s.lowProfile?30:65):b.y;
        const size=purchase?42:blast?115:b.id==='brittleBones'?82:30;
        const sprite=this.pool[used++];
        if(sprite)sprite.setTexture('power-effects',b.index).setDepth(14.7).setOrigin(.5).setPosition(x,y).setDisplaySize(size*(.75+t*.5),size*(.75+t*.5))
          .setRotation((b.id==='deathsReversal'?-1:1)*t*.6).setAlpha(a).setVisible(true);
        this.motes(x,y,b.id,Math.min(10,3+b.level+(purchase?2:0)),(purchase?45:24)+t*23,b.seed+t*3,a);
        if(blast){g.lineStyle(2,COLORS[b.index],(1-t)*.28);g.strokeEllipse(x,y,70+t*270,35+t*130);}
      }
      // Upgraded abilities add action-local accents; never ten simultaneous auras.
      const t=s.elapsed;
      if(p.attackMs>0&&this.level('soulCleave')>=2)this.motes(p.x+40*(s.playerFacing??1),s.feetY-(s.lowProfile?30:70),'soulCleave',this.level('soulCleave')+1,25,t,.55);
      const {extraJump,hover}=scope.GRIM_POWERS.WING_EFFECT_IDS;
      if(!p.grounded&&p.airJumpUsed&&this.level(extraJump)>=2)this.motes(p.x-30,s.feetY-70,extraJump,this.level(extraJump),24,t,.35);
      if(p.hovering&&this.level(hover)>=2)this.motes(p.x-15,s.feetY-66,hover,this.level(hover),36,t,.4);
      if(p.slowMs>0){
        for(let i=0;i<3;i++){g.lineStyle(1,0x9bdcff,.12-i*.025);g.strokeEllipse(p.x-i*15,s.feetY-27,35+i*6,22);}
        if(this.level('deathsDelay')>=2)this.motes(p.x-30,s.feetY-28,'deathsDelay',this.level('deathsDelay'),30,t,.38);
      }
      if(this.level('infernalBoots')>0&&p.grounded){
        this.motes(p.x-12,s.feetY-5,'infernalBoots',this.level('infernalBoots')>=2?4:2,13,t,
          p.fireproofCooldownMs<=0?.45:.13);
      }
      if(s.state==='rewinding'){
        // Pure functions of the restored clock: no particles from the future.
        for(let i=0;i<3;i++){g.lineStyle(1,0xc7aaff,.2-i*.04);g.strokeEllipse(p.x-20-i*13,s.feetY-54,35+i*13,70);}
        this.motes(p.x,s.feetY-55,'deathsReversal',3+Math.max(1,s.rewindLevel()),42,-t,.4);
      }
      if(this.level('powerShot')>0)for(const b of s.bullets||[]){
        g.lineStyle(2,0xffca84,.48);g.lineBetween(b.x,b.y,b.x-19*(b.direction??1),b.y);
        if(this.level('powerShot')>=2){g.fillStyle(0xffe0a6,.3);g.fillCircle(b.x,b.y,6);}
      }
      // Jagged, short-lived arcs preserve every actual chain target.
      for(const a of s.chainArcs||[]){
        g.lineStyle(1,0xf0dcff,clamp(a.lifeMs/250,0,1)*.8);g.beginPath();g.moveTo(a.x1,a.y1);
        for(let i=1;i<6;i++){const f=i/6;g.lineTo(a.x1+(a.x2-a.x1)*f,a.y1+(a.y2-a.y1)*f+Math.sin(i*13.7+t*11)*5);}
        g.lineTo(a.x2,a.y2);g.strokePath();
      }
    }
    renderShrine(){
      const s=this.scene,p=s.player;
      if(this.shrine){
        const x=s.startX+SHRINE_METERS*scope.GRIM_CONFIG.pxPerMeter;
        const visible=!s.forestRoute&&Boolean(s.startX)&&Math.abs(p.x-x)<s.width+300&&!s.hasTeleported&&s.state!=='chest'&&s.state!=='menu';
        this.shrine.setVisible(visible);
        if(visible)this.shrine.setPosition(x,s.terrain.groundAt(x)+12).setOrigin(.5,1).setDisplaySize(315,210);
      }
      const active=s.state==='chest';
      this.cinema?.clear();this.cinemaFX?.clear();
      for(const sprite of [this.cinemaShrine,this.cinemaShrineOpen,this.cinemaReaper,this.cinemaBow,this.cinemaHands,this.cinemaChestFront])sprite?.setVisible(false);
      if(!active)return;
      const w=s.width,h=s.height,t=s.reducedMotion?4:clamp((SHRINE_MS-s.chestMs)/1000,0,4),motion=relicMotionAt(t),reveal=motion.glow;
      this.cinema.fillStyle(0x030914,.76);this.cinema.fillRect(0,0,w,h);
      this.cinema.fillStyle(0x03101c,.65);this.cinema.fillRect(0,0,w,h*.115);this.cinema.fillRect(0,h*.88,w,h*.12);
      const shrineX=w*.55,ground=h*.82,reaperX=shrineX-h*.135,reaperY=ground-h*.05;
      // The relic is inside the chest until it rises through the rim. Keep
      // its lower crescent from drawing through the front or below the floor.
      this.cinemaBowMask.clear().fillStyle(0xffffff).fillRect(0,0,w,ground+15-h*.177);
      if(this.cinemaShrine){
        const open=this.cinemaShrineOpen?clamp((t-.12)/.45,0,1):0;
        this.cinemaShrine.setOrigin(.5,1).setPosition(shrineX,ground+13)
          .setDisplaySize(h*.90,h*.60).setAlpha(1).setVisible(true);
        this.cinemaShrineOpen?.setOrigin(.5,1).setPosition(shrineX,ground+13)
          .setDisplaySize(h*.90,h*.60).setAlpha(open).setVisible(open>0);
        this.cinemaChestFront?.setOrigin(.5,1).setPosition(shrineX,ground+13)
          .setDisplaySize(h*.90,h*.60).setVisible(true);
      }
      const dense=this.cutsceneReady,cinemaScale=h/(dense?370:760);
      if(this.cinemaReaper){
        const frame=dense?motion.frame:Math.min(15,Math.round(motion.pose/168*15));
        this.cinemaReaper.setFrame(frame).setPosition(reaperX,reaperY).setScale(cinemaScale).setVisible(true);
        this.hideBase();this.action?.setVisible(false);this.weapon?.setVisible(false);
        for(const sprite of this.wingSprites)sprite?.setVisible(false);
        for(const sprite of this.nearWings)sprite?.setVisible(false);
        this.cloakRoot?.setVisible(false);
      }
      const data=scope.GRIM_CUTSCENE_DATA,anchor=dense?[136,214]:[256,456];
      const grips=dense?data?.bow.hands[motion.frame]:scope.GRIM_VENDOR_DATA?.relicGrips[Math.min(15,Math.round(motion.pose/168*15))];
      const hand=grips?.[0]||[156,130],front=grips?.[1]||[173,130];
      const bx=reaperX+(hand[0]-anchor[0])*cinemaScale,by=reaperY+(hand[1]-anchor[1])*cinemaScale;
      const angle=Math.atan2(front[1]-hand[1],front[0]-hand[0])-Math.atan2(28,272);
      if(this.cinemaBow&&motion.grabbed){
        this.cinemaBow.setOrigin(128/512,235/512).setPosition(bx,by).setDisplaySize(h*.19,h*.19)
          .setRotation(angle).setAlpha(1).setVisible(true);
        const offset=dense?data?.bow.handOffsets[motion.frame]:scope.GRIM_VENDOR_DATA?.relicGripOffsets[15];
        if(offset)this.cinemaHands?.setFrame(dense?motion.frame:15)
          .setPosition(reaperX+(offset[0]-anchor[0])*cinemaScale,reaperY+(offset[1]-anchor[1])*cinemaScale)
          .setScale(cinemaScale).setVisible(true);
      }
      const g=this.cinemaFX;
      // The lower rim stays registered while the opening light tracks its seam.
      if(t>.12&&t<.57){
        const seam=(t-.12)/.45,light=Math.sin(seam*Math.PI);
        const rimY=ground+15-h*.177;
        g.lineStyle(1.5,0xa4fff1,light*.32);
        g.lineBetween(shrineX-h*.084,rimY-1,shrineX+h*.084,rimY-1);
      }
      if(reveal>0){
        const dx=h*.19*.25,dy=h*.19*(.5-235/512);
        const centerX=bx+Math.cos(angle)*dx-Math.sin(angle)*dy,centerY=by+Math.sin(angle)*dx+Math.cos(angle)*dy;
        for(let i=3;i>=1;i--){g.fillStyle(i%2?0xa8f8e4:0xffe1a5,reveal*.035);g.fillEllipse(centerX,centerY,h*(.12+i*.045),h*(.09+i*.04));}
        for(let i=0;i<7;i++){
          const a=i*Math.PI*2/7,r=h*.14;
          g.lineStyle(2,0xbaf8e5,.14*reveal);g.lineBetween(centerX+Math.cos(a)*r*.35,centerY+Math.sin(a)*r*.35,centerX+Math.cos(a)*r,centerY+Math.sin(a)*r);
        }
        for(let i=0;i<16;i++){
          const phase=(t*.22+i*.618)%1,a=i*2.399;
          g.fillStyle(i%3?0xc0fff0:0xffdba5,.35*reveal*(1-phase));
          g.fillCircle(bx+Math.cos(a)*(18+phase*60),by+Math.sin(a)*25-phase*25,1.5);
        }
      }
      const title=scope.document?.getElementById?.('relic-title'),button=scope.document?.getElementById?.('chest-continue-btn');
      if(title)title.textContent=t<3?'THE SUMMIT RELIQUARY':'BONE CROSSBOW ACQUIRED';
      if(button)button.textContent=t<3?'SKIP ▶':'CONTINUE ▶';
    }
    render(){
      if(!this.enabled||this.disposed)return;
      this.fx.clear();this.renderAction();this.renderWings();this.renderEffects();this.renderCrossbowFlash();this.renderShrine();
    }
    destroy(){
      if(this.disposed)return;this.disposed=true;
      this.cinemaBowClip?.destroy();
      for(const sprite of [this.action,this.weapon,this.shrine,this.cinemaShrine,this.cinemaShrineOpen,this.cinemaReaper,this.cinemaBow,this.cinemaHands,this.cinemaChestFront,
        this.fx,this.cinema,this.cinemaFX,this.cinemaBowMask,this.cloakRoot,...this.wingSprites,...this.nearWings,...this.bonePool,...this.pool])sprite?.destroy();
      this.bursts=[];this.pool=[];this.wingSprites=[];
    }
  }
  scope.GRIM_POWER_ART={preload,PowerAnimations,actionFrame,soulCleaveActivePhase,relicMotionAt,ORDER,COLORS,SHRINE_METERS,SHRINE_MS,MAX_BURSTS,SHEETS,TUCK_RELEASE_MS};
})(typeof window!=='undefined'?window:globalThis);
