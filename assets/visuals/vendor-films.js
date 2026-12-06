/* Two first-encounter films. Positions are in stage units, independent of run physics. */
(function(scope){
  'use strict';
  const ROOT='assets/cutscenes/wayfarers/';
  const HOLD=3.72;
  const films={
    angel:{plate:'chapel',title:'The Lantern Crossing',role:'Heavenly Merchant',
      cues:[[.65,'wick'],[1.04,'water'],[1.77,'step'],[2.58,'step'],[3.25,'star']]},
    devil:{plate:'mint',title:'The Devil’s Mint',role:'Infernal Merchant',
      cues:[[.78,'chain'],[1.54,'strike'],[2.02,'bounce'],[2.29,'bounce'],[2.95,'catch']]}
  };
  const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
  const mix=(a,b,u)=>a+(b-a)*u;
  const ramp=(t,a,b)=>clamp((t-a)/(b-a));
  const smooth=u=>u*u*(3-2*u);
  const ease=(t,a,b)=>smooth(ramp(t,a,b));
  const arc=u=>4*u*(1-u);
  const pulse=(t,at,duration)=>t<at?0:Math.max(0,1-(t-at)/duration)**2;
  const prefix=id=>'vendor-film-'+id;

  function preload(s){
    const poses=scope.GRIM_VENDOR_POSES;
    for(const [name,frames] of Object.entries(poses.marks)){
      s.load.spritesheet(prefix(name),ROOT+name+'.webp',{
        frameWidth:poses.cell[0],frameHeight:poses.cell[1],endFrame:frames.length-1
      });
    }
    for(const name of ['chapel','mint','chapel-tall','mint-tall','waystone','anvil','coin'])s.load.image(prefix(name),ROOT+name+'.webp');
  }

  // Each strip joins two registered painted poses. A repeated landing can
  // feed back into the launch pose without reversing the running direction.
  const angelGesture=[[.16,.62,0],[.62,1.00,1],[1.00,1.34,2],[1.70,2.33,3],[2.40,2.93,4]];
  const devilGesture=[[.12,.70,0],[.71,1.14,1],[1.34,1.54,2],[1.64,2.12,3],[2.20,2.67,4]];
  const cross=[[.59,.98,0],[.98,1.22,1],[1.54,1.78,2],[1.78,1.94,4],
    [1.94,2.17,1],[2.36,2.58,2],[2.64,3.06,3]];
  const brace=[[.91,1.40,0],[2.12,2.88,5]];
  function frameAt(track,t){
    const count=scope.GRIM_VENDOR_POSES.exposures;
    let frame=track[0][2]*count;
    for(const [from,to,strip] of track){
      if(t<from)break;
      frame=strip*count+Math.round((count-1)*ease(t,from,to));
    }
    return frame;
  }
  function layout(w,h){
    const unit=Math.min(w/610,h/409),span=Math.min(w,920*unit);
    const left=(w-span)/2;
    return {w,h,unit,span,left,ground:h*(w<h?.645:.764),at:f=>left+span*f};
  }
  function acting(kind,t,L){
    const angel=kind==='angel',u=L.unit,first=ramp(t,.98,1.78),second=ramp(t,1.94,2.58);
    const bounce=angel?0:pulse(t,1.54,.26);
    const floor=L.ground;
    const travel=angel?.155+.161*smooth(first)+.15*smooth(second):.244-.010*ease(t,1.43,1.63);
    const jump=angel?67*arc(first)+57*arc(second):0;
    const landing=angel?pulse(t,1.78,.15)+pulse(t,2.58,.20):0;
    return {
      merchant:{frame:frameAt(angel?angelGesture:devilGesture,t),x:L.at(angel?.755:.738),y:floor,
        scale:u*(angel?1.01:1.02),stretch:1,angle:0},
      hero:{frame:frameAt(angel?cross:brace,t),x:L.at(travel),y:floor-u*jump,
        scale:u*(angel?.73:.76),stretch:1-.042*landing,
        angle:angel?-.045*arc(first)-.038*arc(second):-.045*bounce},
      pan:angel?4*(1-ease(t,0,3.35)):-5*ease(t,.36,1.3)+4*ease(t,1.7,3.1),
      kick:angel?0:u*3*bounce*Math.sin((t-1.54)*78)
    };
  }
  function contact(actor,name,which=0){
    const [dx,dy]=scope.GRIM_VENDOR_POSES.marks[name][actor.frame][which];
    const x=dx*actor.scale,y=dy*actor.scale*actor.stretch,c=Math.cos(actor.angle),s=Math.sin(actor.angle);
    return {x:actor.x+x*c-y*s,y:actor.y+x*s+y*c};
  }
  function star(g,x,y,r,color,alpha=1){
    if(r<.4||alpha<.004)return;
    g.fillStyle(color,alpha*.16);g.fillCircle(x,y,r*1.9);
    g.fillStyle(color,alpha);
    g.beginPath();g.moveTo(x,y-r);g.lineTo(x+r*.22,y-r*.21);g.lineTo(x+r*.75,y);
    g.lineTo(x+r*.19,y+r*.18);g.lineTo(x,y+r);g.lineTo(x-r*.18,y+r*.2);
    g.lineTo(x-r*.78,y);g.lineTo(x-r*.20,y-r*.19);g.closePath();g.fillPath();
  }

  class VendorFilm{
    constructor(scene){
      this.scene=scene;
      this.motion=scope.GRIM_VISUAL_SETTINGS?.motion ?? scope.matchMedia?.('(prefers-reduced-motion: reduce)');
      this.objects=[];
      const layer=(obj,z)=>{
        obj.setDepth(z).setScrollFactor(0).setVisible(false);
        this.objects.push(obj);return obj;
      };
      const sprite=z=>layer(scene.add.image(0,0,'__WHITE'),z);
      this.wash=layer(scene.add.graphics(),100);
      this.plate=sprite(101);
      this.air=layer(scene.add.graphics(),102);
      this.stones=Array.from({length:4},()=>sprite(103));
      this.merchant=sprite(104);this.reaper=sprite(106);
      this.anvil=sprite(105);this.coin=sprite(107);
      this.light=layer(scene.add.graphics(),108);
    }
    pick(name,backup){
      const s=this.scene,key=prefix(name);
      return s.textures.exists(key)?key:backup&&s.textures.exists(backup)?backup:null;
    }
    start(kind,elapsed){
      const film=films[kind],has=name=>this.pick(name);
      this.presentation={kind,plate:has(film.plate),portraitPlate:has(film.plate+'-tall'),merchant:this.pick(kind,kind==='angel'?'vendor-angel':'vendor-demon'),
        hero:this.pick('reaper','cutscene-bow'),stone:has('waystone'),anvil:has('anvil'),coin:has('coin'),
        lastTime:elapsed,reduced:Boolean(this.motion?.matches)};
      const doc=scope.document;
      const title=doc?.getElementById('vendor-intro-title'),role=doc?.getElementById('vendor-intro-caption');
      if(title)title.textContent=film.title;
      if(role)role.textContent=film.role;
      doc?.getElementById('vendor-intro-screen')?.setAttribute('data-kind',kind);
    }
    end(){
      if(!this.presentation)return;
      this.objects.forEach(v=>v.setVisible(false));
      this.presentation=null;
    }
    destroy(){this.objects.forEach(v=>v.destroy());this.objects=[];}
    holdingFrame(){
      const p=this.presentation,s=this.scene;
      return Boolean(p?.held&&s.state==='vendorIntro'&&p.kind===s.vendorType&&p.w===s.width&&p.h===s.height);
    }
    placeActor(sprite,key,name,pose){
      if(!key){sprite.setVisible(false);return;}
      const full=key===prefix(name),P=scope.GRIM_VENDOR_POSES;
      sprite.setTexture(key,full?pose.frame:undefined).setRotation(full?pose.angle:0).setPosition(pose.x,pose.y).setVisible(true);
      if(full){
        sprite.setOrigin(P.foot[0]/P.cell[0],P.foot[1]/P.cell[1])
          .setScale(pose.scale/P.unit,pose.scale*pose.stretch/P.unit);
      }else if(name==='reaper'){
        sprite.setFrame(0).setOrigin(136/224,214/224).setScale(pose.scale*1.35);
      }else{
        sprite.setOrigin(.5,1).setScale(pose.scale*220/sprite.frame.realHeight);
      }
    }
    prop(sprite,key,x,y,width,originY=1){
      if(!key){sprite.setVisible(false);return;}
      sprite.setTexture(key).setOrigin(.5,originY).setPosition(x,y).setScale(width/sprite.frame.realWidth).setVisible(true);
    }
    backdrop(L,p,A,t){
      const angel=p.kind==='angel',g=this.wash;
      g.clear().setVisible(true).fillStyle(angel?0x091a22:0x1c1016).fillRect(0,0,L.w,L.h);
      const portrait=L.w<L.h&&p.portraitPlate;
      const plate=portrait||p.plate;
      if(plate){
        this.plate.setTexture(plate);
        const f=this.plate.frame;
        const scale=Math.max(L.w/f.realWidth,L.h/f.realHeight)*(1.025+(angel?.025*ease(t,0,3.16):.043*ease(t,.3,1.48)));
        const height=f.realHeight*scale,width=f.realWidth*scale;
        const floorLine=portrait?(angel?.59:.636):(angel?.67:.79);
        const top=clamp(L.ground-height*floorLine,L.h-height,0);
        this.plate.setOrigin(.5,0).setPosition(L.w/2+clamp(A.pan*L.unit,(L.w-width)/2,(width-L.w)/2),top+A.kick*.3)
          .setScale(scale).setVisible(true);
      }
      this.air.clear().setVisible(true).fillStyle(angel?0x07161f:0x18080e,angel?.17:.23).fillRect(0,0,L.w,L.h);
      this.light.clear().setVisible(true);
    }
    chapel(L,p,A,t){
      const u=L.unit,g=this.air,fx=this.light,lamp=contact(A.merchant,'angel');
      const pads=[.155,.316,.466,.755],widths=[147,101,118,216],birth=[-1,.77,1.04,-1];
      const stoneScale=Math.min(u,L.span/790);
      pads.forEach((f,i)=>{
        const raised=ease(t,birth[i],birth[i]+.45),x=L.at(f),water=L.ground+16*u;
        const width=widths[i]*stoneScale,y=L.ground+.25*width+21*(1-raised)*u;
        g.fillStyle(0x071418,.22*raised);g.fillEllipse(x,y-2*u,width*1.11,width*.13);
        this.prop(this.stones[i],p.stone,x,y,width);
        this.stones[i].setAlpha(raised);
        if(i!==1&&i!==2)return;
        const wave=ramp(t,birth[i],birth[i]+.84);
        if(wave>0&&wave<1){
          g.lineStyle(1.8*u,0x98e8e1,.55*(1-wave));
          g.strokeEllipse(x,water,(28+117*wave)*u,(5+15*wave)*u);
        }
        const lit=raised*(.55+.45*Math.sin(t*2+i)**2);
        fx.lineStyle(1.2*u,0x94eee6,.40*lit);
        fx.lineBetween(x-29*u,L.ground+6*u,x+29*u,L.ground+6*u);
      });
      const flare=.53+.38*ease(t,.6,1.24);
      star(fx,lamp.x,lamp.y,(4.8+1.7*Math.sin(t*3.4))*u,0xffe69c,flare);
      // Light leaves the lantern, curves over the water and comes to rest on the open palm.
      const travel=ease(t,2.48,3.35),palm=contact(A.hero,'reaper');
      const point=v=>({x:mix(lamp.x,palm.x,v),y:mix(lamp.y,palm.y-8*u,v)-62*u*arc(v)});
      if(t>=2.48){
        for(let i=5;i>=0;i--){
          const tail=point(clamp(travel-i*.036*(1-travel)));
          star(fx,tail.x,tail.y,(i?2.5:7)*u, i?0xb0efea:0xfff4b5, i?.25:1);
        }
      }
      for(let i=0;i<9;i++){
        const drift=t*.27+i*.87,x=L.at(.10+((i*.137)% .81))+u*4*Math.sin(drift);
        const y=L.ground-u*(20+(i*29)%147+7*Math.cos(drift));
        star(g,x,y,(1.2+.65*Math.sin(drift))*u,0xbbf5ef,.48);
      }
    }
    mint(L,p,A,t){
      const u=L.unit,g=this.air,fx=this.light;
      // Register the die and coin to the struck face of the painted hammer.
      const impactPose={...A.merchant,frame:3*scope.GRIM_VENDOR_POSES.exposures-1};
      const impact=contact(impactPose,'devil'),dieY=impact.y+14*u;
      const stockWidth=(L.ground-dieY)*1.93;
      for(const actor of [A.hero,A.merchant]){
        g.fillStyle(0x100c13,.37);g.fillEllipse(actor.x,L.ground+1.5*u,actor.scale*96,actor.scale*11);
      }
      g.fillStyle(0x100c13,.42);g.fillEllipse(impact.x,L.ground+4*u,stockWidth,7*u);
      // A short amber arc follows the hammer through its fastest exposures.
      if(t>1.35&&t<1.55){
        const raised=contact({...A.merchant,frame:15},'devil');
        const f=ramp(t,1.35,1.54),len=.26*Math.sin(f*Math.PI);
        fx.lineStyle(2.4*u,0xffbd71,.55*Math.sin(f*Math.PI));fx.beginPath();
        for(let j=0;j<=8;j++){
          const v=clamp(f-len+j*len/8),x=mix(raised.x,impact.x,v)-arc(v)*60*u;
          const y=mix(raised.y,impact.y,v)-arc(v)*37*u;
          if(j)fx.lineTo(x,y);else fx.moveTo(x,y);
        }
        fx.strokePath();
      }
      this.prop(this.anvil,p.anvil,impact.x, L.ground+4*u,stockWidth);
      const flash=pulse(t,1.54,.31);
      if(flash&&!this.scene.reducedFlashes){
        fx.fillStyle(0xffbe70,.11*flash);fx.fillCircle(impact.x,dieY,44*u*flash);
        const age=t-1.54;
        for(let i=0;i<14;i++){
          const angle=Math.PI*(1.07+i*.067),speed=(86+i*31%125)*u;
          const dx=Math.cos(angle)*speed,dy=Math.sin(angle)*speed;
          const x=impact.x+dx*age,y=dieY+dy*age+u*77*age*age;
          fx.lineStyle((1+i%2)*u,i%3?0xffa541:0xffe9ad,Math.sqrt(flash));
          fx.lineBetween(x,y,x+dx*.038,y+dy*.038);
        }
      }
      const toe=contact({...A.hero,frame:6*scope.GRIM_VENDOR_POSES.exposures-1,angle:0},'reaper',1);
      const radius=(L.ground-toe.y)*.49;
      const toss=ramp(t,1.54,2.02),roll=ramp(t,2.02,2.95);
      const landingX=mix(impact.x,toe.x,.39);
      const x=t<2.02?mix(impact.x,landingX,toss):mix(landingX,toe.x,1-(1-roll)**1.22);
      const hop=t<2.29?arc(ramp(t,2.02,2.29))*12:arc(ramp(t,2.29,2.46))*4;
      const y=t<2.02?mix(dieY-radius*.30,L.ground-radius,toss)-arc(toss)*51*u:L.ground-radius-hop*u;
      if(t>=1.54){
        const squash=1-.62*(1-ease(t,1.54,1.68));
        this.prop(this.coin,p.coin,x,y,2*radius*squash,.5);
        if(p.coin)this.coin.setScale(this.coin.scaleX,this.coin.scaleX/squash)
          .setRotation(-toss*4.15-roll*7.17+.12*Math.sin((t-2.95)*28)*pulse(t,2.95,.43));
        if(!p.coin){fx.fillStyle(0xf4bb55);fx.fillCircle(x,y,radius);}
        const glint=pulse(t,2.96,.4);
        if(glint)star(fx,x+radius*.45,y-radius*.8,8*u*glint,0xffeac0,glint);
      }else{
        g.fillStyle(0xeea44e,.95);g.fillEllipse(impact.x,dieY,23*u,5*u);
      }
      for(let i=0;i<9;i++){
        const a=(t*.43+i*.16)%1,x=L.at(.06+i*.109)+u*8*Math.sin(a*4+i);
        const y=L.ground-u*(18+a*(51+i%4*17));
        g.fillStyle(i%2?0xf98b47:0xffc56f,.45*Math.sin(a*Math.PI));g.fillCircle(x,y,(i%3*.45+1)*u);
      }
    }
    render(){
      const s=this.scene,kind=s.vendorType==='devil'?'devil':'angel';
      const elapsed=Math.max(0,(scope.GRIM_CONFIG.vendorIntroDurationMs-s.vendorIntroMs)/1000);
      if(!this.presentation||this.presentation.kind!==kind||elapsed+.001<this.presentation.lastTime){
        this.end();this.start(kind,elapsed);
      }
      const p=this.presentation;
      for(const [at,cue] of films[kind].cues){
        if(p.lastTime<at&&at<=elapsed&&elapsed-at<.20)scope.GRIM_ACTION_AUDIO?.play('vendor-'+cue);
      }
      p.lastTime=elapsed;
      const reduced=Boolean(this.motion?.matches);
      if(p.reduced===reduced&&this.holdingFrame()&&(reduced||elapsed>=HOLD))return;
      p.reduced=reduced;
      const t=reduced?HOLD:Math.min(HOLD,elapsed),L=layout(s.width,s.height),A=acting(kind,t,L);
      this.backdrop(L,p,A,t);
      this.placeActor(this.merchant,p.merchant,kind,A.merchant);
      this.placeActor(this.reaper,p.hero,'reaper',A.hero);
      if(kind==='angel')this.chapel(L,p,A,t);else this.mint(L,p,A,t);
      p.held=t===HOLD;p.w=s.width;p.h=s.height;
    }
  }
  scope.GRIM_VENDOR_FILMS={preload,VendorFilm,films,layout,acting,contact,HOLD};
})(typeof window!=='undefined'?window:globalThis);
