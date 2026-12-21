/* Grim Run v0.15.3. Visual clocks never consume gameplay RNG or move colliders. */
(function(scope){
  'use strict';
  const BIOMES=['forest','foothills','tundra','caves','crystals','ashlands','lava','boss'];
  const ROOT='assets/world-polish/v0153/';
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
  const frac=v=>v-Math.floor(v);
  const hash=(n,s=0)=>frac(Math.sin(n*.073+s*31.13)*43758.5453);
  const COIN_HEIGHT=19*1.75,COIN_WIDTH=17*1.75,SOUL_HEIGHT=23*1.75*2,SOUL_WIDTH=16*1.75*2;
  const SHEETS=[['polish-coin','coin-spin.png',128,128,12],
    ['polish-soul','soul-light.png',192,192,8],
    ['polish-fragments','cut-fragments-v2.png',96,96,20],
    ['polish-respawn','reaper-respawn.png',384,384,12]];
  function preload(s){
    if(!s.load?.spritesheet)return;
    for(const [key,file,w,h,count]of SHEETS)s.load.spritesheet(key,ROOT+file+'?v=0.15.3',
      {frameWidth:w,frameHeight:h,endFrame:count-1});
    for(const id of BIOMES)s.load.image('soul-platform-'+id,ROOT+'soul-platform-'+id+'.png?v=0.15.3');
  }
  function coinMotion(time,x){
    const turn=frac(time/1.55+hash(x,4)),angle=turn*Math.PI*2;
    return {frame:Math.floor(turn*12),width:COIN_WIDTH*(.15+.85*Math.abs(Math.cos(angle))),height:COIN_HEIGHT};
  }
  function soulMotion(time,x){
    const phase=time*Math.PI*2/2.6+hash(x,5)*Math.PI*2,light=(Math.sin(phase)+1)/2;
    return {frame:Math.floor(time*8+hash(x,7)*8)%8,breath:1+(light-.5)*.07,light};
  }
  function materialFor(skin,biome){
    const name=skin?.name||'';
    if(biome==='crystals')return 2;
    if(biome==='ashlands'||biome==='lava')return 3;
    if(biome==='boss'||/(?:bone|antler|fossil)/.test(name))return 1;
    return 0;
  }
  const FROST_SKINS=new Set([
    'tundra_cut_frostthorn-bush','tundra_cut_winter-reeds',
    'tundra_air-bramble_frostthorn-knot','tundra_snapping-bramble_frost-snap-vine'
  ]);
  function cutMaterialFor(skin,type){
    if(!skin)return type==='snappingBramble'?4:0;
    if(FROST_SKINS.has(skin.id))return 4;
    if(skin.id==='boss_cut_castle-creeper')return 0;
    return materialFor(skin,skin.biome);
  }
  class WorldPolish{
    constructor(scene){
      this.scene=scene;this.pickups=new Map();this.platforms=new Map();this.effects=[];this.sequence=0;
      this.fragments=[];this.ghosts=[];this.respawn=[];this.ready={};
      this.visibleFragments=0;
      this.reducedMotion=scope.GRIM_VISUAL_SETTINGS?.motion ?? scope.matchMedia?.('(prefers-reduced-motion: reduce)');
      if(!scene.add?.image||!scene.textures?.exists)return;
      for(const [key,,,,count]of SHEETS)this.ready[key]=Boolean(scene.textures.exists(key)&&
        Array.from({length:count},(_,i)=>scene.textures.get(key).has(i)).every(Boolean));
      if(this.ready['polish-fragments'])for(let i=0;i<64;i++)this.fragments.push(
        scene.add.image(0,0,'polish-fragments',0).setDepth(16.2).setVisible(false));
      if(this.ready['polish-respawn'])for(let i=0;i<2;i++)this.respawn.push(
        scene.add.image(0,0,'polish-respawn',0).setOrigin(224/384,360/384).setDepth(14.9).setVisible(false));
      this.light=scene.add.graphics().setDepth(15.2);
      this.veil=scene.add.graphics().setScrollFactor(0).setDepth(21);
      this.rootMaskGraphics=scene.make?.graphics?.({x:0,y:0,add:false});
      this.rootMask=this.rootMaskGraphics?.createGeometryMask();
      scene.events?.once?.('shutdown',()=>this.destroy());
    }
    beginFrame(){
      (this.activePickups||(this.activePickups=new Set())).clear();
      (this.activePlatforms||(this.activePlatforms=new Set())).clear();this.light?.clear();
      const s=this.scene,g=this.rootMaskGraphics;if(!g)return;
      // Five skins need a root mask. Do no contour work when none is visible.
      if(!(s.obstacles||[]).some(ob=>!ob.destroyed&&ob.type==='bramble'&&this.visible(ob.x,ob.width)&&s.obstacleSkinFor(ob)?.buryRoots))return;
      g.clear();g.fillStyle(0xffffff,1);
      // Only the five lowered, long-rooted skins use this mask. Buried paint
      // disappears under the exact physical surface, including on hills.
      const cameraY=s.renderCameraY??s.cameraY;
      const top=cameraY-s.height*3,left=s.cameraX-300,right=s.cameraX+s.width+300;
      // Canvas GeometryMask clips the current path once. Keep every terrain
      // section in that path so later sections cannot hide an earlier root.
      g.beginPath();
      for(const section of s.terrain.visibleSections(left,right)){
        const from=Math.max(left,section.start),to=Math.min(right,section.end);if(to<=from)continue;
        const edge=section.kind==='gap'?[{x:from,y:cameraY+s.height*3},{x:to,y:cameraY+s.height*3}]
          :s.terrainContour(section,from,to).map(p=>({x:p.x,y:p.y+2}));
        g.moveTo(from,top);
        g.lineTo(to,top);
        for(let i=edge.length-1;i>=0;i--)g.lineTo(edge[i].x,edge[i].y);
        g.closePath();
      }
      g.fillPath();
    }
    maskRoots(image,ob,skin){
      if(ob.type==='bramble'&&skin.buryRoots&&this.rootMask)image.setMask(this.rootMask);
      else if(image.mask===this.rootMask)image.clearMask();
    }
    visible(x,width=0){const s=this.scene;return x+width>=s.cameraX-100&&x<=s.cameraX+s.width+100;}
    drawPickup(item,kind){
      const key='polish-'+kind,s=this.scene;
      if(!this.ready[key])return false;
      if(!this.visible(item.x))return true;
      let image=this.pickups.get(item);
      if(!image){image=s.add.image(0,0,key,0).setDepth(15.3);this.pickups.set(item,image);}
      this.activePickups.add(item);
      const x=item.x,y=item.baseY+item.offset,time=s.elapsed||0;
      image.setPosition(x,y).setVisible(true);
      if(kind==='coin'){
        const motion=coinMotion(time,x),widths=scope.GRIM_POLISH_DATA.coinWidths;
        image.setFrame(motion.frame).setDisplaySize(motion.width*128/widths[motion.frame],motion.height*128/108);
        this.light.fillStyle(0xffd47b,.065).fillCircle(x,y,22);
      }else{
        const motion=soulMotion(time,x);
        image.setFrame(motion.frame).setDisplaySize(SOUL_WIDTH*192/124*motion.breath,
          SOUL_HEIGHT*192/168*motion.breath).setAlpha(.92+motion.light*.08);
        // Soft layered falloff avoids a hard halo ring and preserves legibility.
        for(let i=3;i>=1;i--){
          this.light.fillStyle(i===1?0xfff3d0:0x96fff0,(.012+motion.light*.012)*(4-i));
          this.light.fillEllipse(x,y,(25+i*17)*2,(30+i*18)*2);
        }
        for(let i=0;i<3;i++){
          const phase=frac(time*.33+hash(x,i+11));
          this.light.fillStyle(0xe7fff2,Math.sin(phase*Math.PI)*.38);
          this.light.fillCircle(x+Math.sin(time*.8+i*2.1)*38,y+48-phase*102,1.1);
        }
      }
      return true;
    }
    drawPlatform(plat,forcedBiome){
      const s=this.scene,meters=(plat.x+plat.width/2-s.startX)/12;
      const weights=s.terrainBiomeWeights(meters);
      const biome=forcedBiome||Object.entries(weights).sort((a,b)=>b[1]-a[1])[0]?.[0]||'tundra';
      const key='soul-platform-'+biome;
      if(!s.textures?.exists?.(key))return false;
      let image=this.platforms.get(plat);
      if(!image){image=s.add.image(0,0,key).setDepth(1.6);this.platforms.set(plat,image);}
      image.setTexture(key).setOrigin(0,12/192).setPosition(plat.x,plat.y)
        .setDisplaySize(plat.width,plat.width*192/768).setVisible(true);
      this.activePlatforms.add(plat);return true;
    }
    destroyObstacle(ob,cutBox){
      const s=this.scene;
      if(!this.ready['polish-fragments']||!this.visible(ob.x,ob.width))return;
      const cut=Boolean(cutBox),snap=ob.type==='snappingBramble',reduced=cut&&this.reducedMotion?.matches;
      const skin=s.obstacleSkinFor(ob),material=cut?cutMaterialFor(skin,ob.type):materialFor(skin,s.obstacleBiomeFor(ob));
      const x=cut&&snap?cutBox.x+cutBox.width/2:ob.x+ob.width/2;
      const y=ob.type==='airBramble'?ob.y+ob.height*.55:cut&&snap?cutBox.y+cutBox.height/2:
        (snap?s.terrain.anchorAt(ob.x):ob.y+ob.height)-38;
      const seed=++this.sequence;
      if(cut&&!this.cutBurstVisible(x,y))return;
      const effect={x,y,age:0,material,cut,duration:reduced?220:cut?360:650,parts:[]};
      // At most eight small effects / sixty-four fragments, including mass clears.
      if(this.effects.length>=8)this.effects.shift();
      const count=reduced?3:cut?6:8,spread=cut?16:24;
      const travel=reduced?.5:1;
      for(let i=0;i<count;i++){
        const n=seed*17+i;
        const angle=cut?-Math.PI*(.91-.82*(i+.25+hash(n,1)*.5)/count):-Math.PI*.85+hash(n,1)*Math.PI*.85;
        const speed=cut?65+hash(n,2)*45:50+hash(n,2)*105;
        effect.parts.push({frame:material*4+i%4,x:(hash(n,3)-.5)*spread,y:(hash(n,4)-.5)*spread,
          vx:(Math.cos(angle)*speed+(cut?0:25))*travel,vy:(Math.sin(angle)*speed-(cut?0:15))*travel,
          gravity:210*travel,spin:(hash(n,5)-.5)*8*travel,
          size:cut?4+hash(n,6)*(reduced?3:6):6+hash(n,6)*9,
          life:reduced?.16+hash(n,7)*.06:cut?.24+hash(n,7)*.12:.38+hash(n,7)*.23});
      }
      this.effects.push(effect);
      // Timberfall already draws the separated halves of this Forest tree.
      if(cut&&s.player?.fallingTree?.x===ob.x)return;
      const source=s.obstacleSpriteObjects?.get(ob);
      if(source&&this.ghosts.length<4&&!reduced&&!(cut&&snap)){
        // The cut crown gives a short lean/sink; the collider is already gone.
        const alpha=cut?.40:.8;
        const image=s.add.image(source.x,source.y,source.texture.key,source.frame.name)
          .setOrigin(source.originX,source.originY).setScale(source.scaleX,source.scaleY)
          .setRotation(source.rotation).setDepth(16.1).setAlpha(alpha);
        if(source.mask)image.setMask(source.mask);
        this.ghosts.push({image,x:source.x,y:source.y,rotation:source.rotation,age:0,material,cut,
          duration:cut?120:260,alpha});
      }
    }
    cutBurstVisible(x,y){
      const s=this.scene,top=s.renderCameraY??s.cameraY,pad=72;
      return x+pad>=s.cameraX&&x-pad<=s.cameraX+s.width&&y+pad>=top&&y-pad<=top+s.height;
    }
    resizeCutEffects(dy){
      for(const effect of this.effects)if(effect.cut)effect.y+=dy;
      // The copied crowns still point at the old terrain mask until redraw.
      this.clearCutCrowns();
    }
    clearCutCrowns(){
      for(let i=this.ghosts.length-1;i>=0;i--){
        const ghost=this.ghosts[i];
        if(ghost.cut){ghost.image.destroy();this.ghosts.splice(i,1);}
      }
    }
    tick(ms){
      for(let i=this.effects.length-1;i>=0;i--){
        const effect=this.effects[i];effect.age+=ms;
        if(effect.age>=effect.duration)this.effects.splice(i,1);
      }
      for(let i=this.ghosts.length-1;i>=0;i--){
        const ghost=this.ghosts[i];ghost.age+=ms;
        if(ghost.age>=ghost.duration){ghost.image.destroy();this.ghosts.splice(i,1);}
      }
    }
    renderEffects(){
      const state=this.scene.state;
      if((this.effects.length||this.ghosts.length)&&(state==='portal'||state==='vendorIntro'||state==='upgrade')){
        for(let i=this.effects.length-1;i>=0;i--)if(this.effects[i].cut)this.effects.splice(i,1);
        this.clearCutCrowns();
      }
      let used=0;
      for(const effect of this.effects){
        if(effect.cut&&!this.cutBurstVisible(effect.x,effect.y))continue;
        const t=effect.age/1000;
        for(const p of effect.parts){
          if(t>=p.life||used>=this.fragments.length)continue;
          // About a quarter of a fragment cel is transparent padding.
          const size=p.size*(effect.cut?1.28:1);
          this.fragments[used++].setFrame(p.frame).setPosition(effect.x+p.x+p.vx*t,
            effect.y+p.y+p.vy*t+p.gravity*t*t).setRotation(p.spin*t)
            .setDisplaySize(size,size).setAlpha(1-ease((t/p.life-.45)/.55)).setVisible(true);
        }
      }
      for(let i=used;i<this.visibleFragments;i++)this.fragments[i].setVisible(false);
      this.visibleFragments=used;
      for(const g of this.ghosts){const t=g.age/g.duration;
        g.image.setPosition(g.x+8*t,g.y+16*t*t).setRotation(g.rotation+(g.material===2?.06:.12)*t)
          .setAlpha(g.alpha*(1-ease(t)));
      }
    }
    renderRespawn(){
      const s=this.scene,p=s.player;
      this.veil?.clear();for(const image of this.respawn)image.setVisible(false);
      if(s.state!=='respawning')return;
      const time=1500-s.respawnMs,t=time/1500;
      // A brief dip conceals the old location while the camera eases to safety.
      if(!s.reducedFlashes)this.veil?.fillStyle(0x090e1b,.38*(1-ease(t/.42))).fillRect(0,0,s.width,s.height);
      if(s.reaperFormation?.ownsFall())return;
      if(!this.respawn.length){
        // Missing optional art still gets a visible smoke gather and exact timing.
        s.powerArt?.hideBase();const g=this.light;
        for(let i=0;i<9;i++){const a=i*2.4+t*2,r=48*(1-ease(t));
          g.fillStyle(0x8ca9ba,.12+Math.sin(t*Math.PI)*.15).fillEllipse(p.x+Math.cos(a)*r,p.y-42+Math.sin(a)*r,18+25*t,14+30*t);}
        return;
      }
      const reveal=ease((t-.87)/.13);
      const visibleBase=Object.values(s.visuals?.reaperPoseSprites||{}).filter(v=>v.visible);
      if(reveal<1){
        s.powerArt?.hideBase();s.actor?.clear();
        for(const sprite of visibleBase)sprite.setVisible(reveal>0).setAlpha(reveal);
      }
      const position=clamp((time-140)/1190)*11,frame=Math.floor(position),mix=position-frame;
      const alpha=ease(time/200)*(1-reveal),data=scope.GRIM_POLISH_DATA;
      const scale=data.respawnWorldScale,x=p.x+data.respawnWorldEyeX;
      this.respawn[0].setFrame(frame).setScale(scale).setPosition(x,p.y).setAlpha(alpha*(1-mix)).setVisible(true);
      this.respawn[1].setFrame(Math.min(11,frame+1)).setScale(scale).setPosition(x,p.y).setAlpha(alpha*mix).setVisible(true);
    }
    endFrame(){
      for(const [item,image]of this.pickups)if(!this.activePickups.has(item)){image.destroy();this.pickups.delete(item);}
      for(const [item,image]of this.platforms)if(!this.activePlatforms.has(item)){image.destroy();this.platforms.delete(item);}
      this.renderEffects();this.renderRespawn();
    }
    reset(){
      this.effects=[];this.sequence=0;
      this.visibleFragments=0;
      for(const ghost of this.ghosts)ghost.image.destroy();this.ghosts=[];
      for(const image of [...this.fragments,...this.respawn])image.setVisible(false);
      this.veil?.clear();this.light?.clear();
    }
    destroy(){this.reset();for(const image of [...this.pickups.values(),...this.platforms.values(),...this.fragments,...this.respawn])image.destroy();this.pickups.clear();this.platforms.clear();this.light?.destroy();this.veil?.destroy();this.rootMask?.destroy();this.rootMaskGraphics?.destroy();}
  }
  scope.GRIM_WORLD_POLISH={WorldPolish,preload,coinMotion,soulMotion,materialFor,cutMaterialFor,BIOMES,COIN_HEIGHT,COIN_WIDTH,SOUL_HEIGHT,SOUL_WIDTH,RESPAWN_MS:1500};
})(typeof window!=='undefined'?window:globalThis);
