/* Grim Run World-space merchant sanctuaries and their first-encounter films. */
(function(scope){
  'use strict';
  const HALF_METERS=25,VENDOR_SCALE=1.75;
  function preload(s){
    for(const kind of ['angel','devil']){
      s.load.image('sanctuary-'+kind+'-floor','assets/vendors/v0152/'+kind+'-floor.png?v=0.15.2');
      s.load.spritesheet('sanctuary-'+kind+'-architecture','assets/vendors/v0152/'+kind+'-architecture.png?v=0.15.2',
        {frameWidth:384,frameHeight:768,endFrame:1});
    }
    if(scope.GRIM_VENDOR_POSES)scope.GRIM_VENDOR_FILMS?.preload(s);
    s.load.spritesheet('relic-grip-overlay','assets/vendors/v0152/relic-grip-overlay.png?v=0.15.2',
      {frameWidth:128,frameHeight:96,endFrame:23});
  }
  function drawAura(g,x,y,devil,t,scale=1){
    if(!g)return;
    const pulse=1+Math.sin(t*2.1)*.075,s=scale;
    if(devil){
      g.fillStyle(0x270820,.17);g.fillEllipse(x,y-78*s,192*pulse*s,181*pulse*s);
      g.fillStyle(0x7a1944,.14);g.fillEllipse(x,y-76*s,148*pulse*s,153*pulse*s);
      g.lineStyle(5*s,0xad2947,.28);g.strokeEllipse(x,y-80*s,130*pulse*s,141*pulse*s);
      for(let n=0;n<8;n++){
        const a=n*2.4+t*.68;g.fillStyle(n%2?0xe84f37:0xb73572,.32);
        g.fillCircle(x+Math.sin(a)*66*s,y-(38+n*17%105-Math.sin(a*2)*7)*s,(n%3+2)*pulse*s);
      }
    }else{
      g.fillStyle(0xf7e5ab,.10);g.fillEllipse(x,y-83*s,207*pulse*s,188*pulse*s);
      g.fillStyle(0xb5d9ee,.13);g.fillEllipse(x,y-80*s,166*pulse*s,163*pulse*s);
      g.lineStyle(3*s,0xffe9a8,.31);g.strokeEllipse(x,y-84*s,146*pulse*s,155*pulse*s);
      for(let n=0;n<9;n++){
        const a=n*Math.PI*2/9+t*.11;g.lineStyle((n%2?2:3)*s,0xffeac0,.19);
        g.lineBetween(x+Math.cos(a)*73*s,y-88*s+Math.sin(a)*73*s,
          x+Math.cos(a)*104*pulse*s,y-88*s+Math.sin(a)*101*pulse*s);
      }
    }
  }
  class VendorSanctuaries{
    constructor(scene){
      this.scene=scene;
      this.views=new Map();
      this.film=scope.GRIM_VENDOR_FILMS&&scope.GRIM_VENDOR_POSES
        ?new scope.GRIM_VENDOR_FILMS.VendorFilm(scene):null;
      scene.events.once('shutdown',()=>this.destroy());
    }
    renderWorld(){
      const s=this.scene,active=new Set();
      if(Number.isFinite(s.startX)&&s.state!=='menu')for(let k=1;k<=(s.vendorCount??14);k++){
        const meters=k*(s.vendorInterval??scope.GRIM_CONFIG.vendorEveryMeters);
        const x=s.startX+meters*scope.GRIM_CONFIG.pxPerMeter;
        if(Math.abs(x-s.player.x)>s.width*1.5+300)continue;
        const kind=meters>=5000?'devil':'angel',key='sanctuary-'+kind,y=s.terrain.groundAt(x)??s.terrain.anchorAt(x);
        if(!s.textures.exists(key+'-floor'))continue;
        let view=this.views.get(k);
        if(!view){
          view={floor:s.add.image(x,y,key+'-floor').setOrigin(.5,0).setDepth(2.1),
            columns:s.textures.exists(key+'-architecture')?[0,1].map(frame=>s.add.image(0,0,key+'-architecture',frame)
              .setOrigin(.5,740/768).setDepth(.53)):[]};
          this.views.set(k,view);
        }
        view.floor.setPosition(x,y-3).setDisplaySize(HALF_METERS*2*scope.GRIM_CONFIG.pxPerMeter,85).setVisible(true);
        view.columns.forEach((v,i)=>v.setPosition(x+(i?220:-220),y+12).setDisplaySize(180,350).setVisible(true));
        active.add(k);
      }
      for(const [k,view] of this.views)if(!active.has(k)){view.floor.destroy();view.columns.forEach(v=>v.destroy());this.views.delete(k);}
    }
    holdingFrame(){return this.film?.holdingFrame()??false;}
    renderCinema(){
      if(this.scene.state==='vendorIntro')this.film?.render();
      else this.film?.end();
    }
    destroy(){
      for(const view of this.views.values()){view.floor.destroy();view.columns.forEach(v=>v.destroy());}
      this.views.clear();
      this.film?.destroy();
    }
  }
  scope.GRIM_VENDOR_ART={preload,VendorSanctuaries,drawAura,HALF_METERS,VENDOR_SCALE};
})(typeof window!=='undefined'?window:globalThis);
