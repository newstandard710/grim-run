// Steer the hooked shard in mirror space. The same bounds, gem sockets
// and moving saw drive collision and drawing in both orientations.
const ink=0x19132e,gold=0xffc453,ice=0x78ffeb,white=0xfff5d7,red=0xff6a63,lilac=0xbda6ff;
const width=1.2,height=.7,flight=330,recoil=300;
const clamp=(n,limit=1)=>Math.max(-limit,Math.min(n,limit));
const sound=id=>window.GRIM_ACTION_AUDIO?.play(id);

function gems(a){
  if(a.first)return [[0,0],[width,0]];
  return [[-a.side*width,-height],[0,-height],[a.side*width,-height],[a.side*width,height]].slice(0,a.count);
}
const sawX=a=>a.side*.57;
const sawY=a=>-height*Math.cos(2*Math.PI*a.ms/a.period);

export class Shardflight {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  offered(){
    const c=this.f.campaign,b=c.guardian,p=this.s.player;
    return c.shardflight&&!this.s.graveRush&&(b?b.phase:p.prismPhase)==='reel'&&
      (b||p).hookSwing===this.s.swingSequence&&(b?b.ms:p.prismMs)<1150;
  }

  // A quick double tap can arrive before the hook lands. Tie the second
  // press to that bolt so a missed hook cannot launch a later shard.
  shoot(){
    const bolt=this.s.bullets.find(v=>!v.dead&&v.kind==='prism'&&/^(hook|wick)-/.test(v.campaignTarget));
    if(!bolt)return this.launch();
    bolt.launchShard=true;
    return true;
  }

  launch(){
    const s=this.s,p=s.player,c=this.f.campaign,b=c.guardian;
    if(!this.offered())return false;
    const first=!b&&p.nextPrism===1,side=b&&b.cycle%2?-1:1;
    const count=b?Math.min(b.hp,c.hard?4:3):first?2:p.nextPrism===2?3:4;
    p.shard={first,side,count,x:-side*width,y:first?0:height,angle:side<0?Math.PI:0,
      ms:0,mask:0,hits:0,period:b||count===4?(c.hard?2200:2700):0,
      limit:first?5100:c.hard?4200:5200};
    if(b){b.phase='flight';b.ms=0;}
    else{p.prismPhase='flight';p.prismMs=0;}
    sound('prism-open');
    s.refreshTrailFeedback();
    return true;
  }

  recall(){
    const s=this.s,p=s.player,a=p.shard;
    if(a.closed!=null||!a.hits)return;
    p.shard={...a,closed:a.ms};
    sound('hook-cut');
    s.refreshTrailFeedback();
  }

  cue(){
    const a=this.s.player.shard;
    if(a.closed!=null)return {text:a.paid?'':a.hits?'Shardflight ×'+a.hits:'Lost shard · dodge'};
    if(a.first&&!a.hits)return {text:'Push the stick right',option:'Collect both gems',priority:true};
    const option=a.period?'Avoid the red saw':'Touch each gem';
    if(a.hits)return {text:'Cut to return ×'+a.hits,option,priority:true,control:'attack'};
    return {text:'Steer with the stick',option,priority:true};
  }

  step(dt){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    // No shared mutable points in suspended runs or the Rewind buffer.
    const a=p.shard={...p.shard};
    if(a.closed==null){
      const held=k=>Number(s.ui.holdSources[k].size>0);
      const dx=held('right')-held('left'),dy=held('slide')-held('jump');
      const speed=.002/(Math.hypot(dx,dy)||1),targets=gems(a);
      if(dx||dy)a.angle=Math.atan2(dy,dx);
      // Keep the blade and saw within a fraction of a hit radius per step.
      while(dt>0&&a.closed==null){
        const t=Math.min(10,dt,a.limit-a.ms);
        a.x=clamp(a.x+dx*speed*t,width);
        a.y=clamp(a.y+dy*speed*t,height);
        dt-=t;a.ms+=t;
        if(a.ms>=a.limit||a.period&&Math.hypot(a.x-sawX(a),a.y-sawY(a))<.225){
          a.closed=a.ms;a.hits=0;sound('flock-miss');
          break;
        }
        for(const [i,[x,y]] of targets.entries()){
          if(a.mask&(1<<i)||Math.hypot(a.x-x,a.y-y)>.235)continue;
          a.mask|=1<<i;a.hits++;
          if(a.hits===a.count){a.closed=a.ms;sound('glass-split');}
          else sound('light-catch');
        }
      }
    }
    if(a.closed==null)return;
    a.ms+=dt;
    const age=a.ms-a.closed;
    if(age<flight)return;
    if(!a.paid&&a.hits){
      a.paid=true;
      if(b){
        b.hp-=a.hits;
        p.flightDamage=(p.flightDamage||0)+a.hits;
        s.trailCounter(b.hp?'guardian-prism-crack':'guardian-prism-break','Shardflight · −'+a.hits+' HP');
      }else{
        s.coinCount+=a.hits;s.goldCollected+=a.hits;
        p.flightGold=(p.flightGold||0)+a.hits;
        s.trailCounter('prism-break','Shardflight · +'+a.hits+' Gold');
      }
    }
    if(age<flight+recoil)return;
    delete p.shard;
    if(b){
      b.ms=0;b.phase=!b.hp?'fall':a.hits?'struck':'align';
      if(!a.hits)sound(b.high?'guardian-prism-lift':'guardian-prism-lower');
    }else{
      p.prismMs=0;
      if(a.hits)p.prismPhase=null;
      else{
        p.shardRecovery=true;
        this.f.warnRoad(p.prismHigh);
        // Match the 900 ms recovery after a missed Soul Hook.
        p.prismMs=this.f.warningMs-900;
      }
    }
  }

  draw(g,target){
    const s=this.s,p=s.player,a=p.shard;
    const scale=Math.min(92,s.width*.29,s.height*.248);
    const cx=s.cameraX+s.width*.5,cy=Math.max(s.renderCameraY+108+height*scale,
      s.terrain.anchorAt(p.x)-height*scale-(s.height>500?238:28));
    const w=width*scale,h=height*scale;
    const closed=a.closed!=null,age=closed?a.ms-a.closed:0,t=clamp(age/flight);
    const x=cx+a.x*scale,y=cy+a.y*scale;
    if(!closed){
      // Leave the Sentinel visible through the cut glass.
      const l=cx-w-17,r=cx+w+17,top=cy-h-17,base=cy+h+17;
      const rim=[{x:l+16,y:top},{x:r-16,y:top},{x:r,y:top+16},{x:r,y:base-16},
        {x:r-16,y:base},{x:l+16,y:base},{x:l,y:base-16},{x:l,y:top+16}];
      g.fillStyle(ink,.55).fillPoints(rim,true);
      g.lineStyle(1.5,lilac,.76).strokePoints(rim,true);
      for(const sign of [-1,1]){
        const edge=sign===1?r:l;
        g.fillStyle(ice,.22).fillTriangle(edge,top+16,edge-sign*16,top,cx,cy);
        g.fillStyle(lilac,.22).fillTriangle(edge,base-16,edge-sign*16,base,cx,cy);
      }
      const left=1-a.ms/a.limit;
      g.lineStyle(4,left<.25?red:ice).lineBetween(cx-w,cy-h-17,cx-w+2*w*left,cy-h-17);
      for(const [i,[u,v]] of gems(a).entries()){
        const gx=cx+u*scale,gy=cy+v*scale;
        if(a.mask&(1<<i)){
          g.lineStyle(2,ice,.6).strokeCircle(gx,gy,5);
          continue;
        }
        g.fillStyle(ink,.88).fillCircle(gx,gy,14);
        g.lineStyle(1.5,gold,.85).strokeCircle(gx,gy,14);
        g.fillStyle(0x985537).fillTriangle(gx,gy-11,gx-9,gy,gx,gy+12);
        g.fillStyle(gold).fillTriangle(gx,gy-11,gx+9,gy,gx,gy+12);
        g.fillStyle(white).fillTriangle(gx,gy-11,gx-9,gy,gx+6,gy);
      }
      if(a.period){
        const sx=cx+scale*sawX(a),sy=cy+scale*sawY(a);
        g.lineStyle(2,red,.58).lineBetween(sx,cy-h,sx,cy+h);
        g.save().translateCanvas(sx,sy);
        if(!s.reducedMotion)g.rotateCanvas(a.ms*.004);
        g.fillStyle(ink).fillCircle(0,0,13);
        for(let i=0;i<8;i++){
          g.fillStyle(red).fillTriangle(-5,-6,5,-5,5,-14);
          g.rotateCanvas(Math.PI/4);
        }
        g.lineStyle(2.5,white).lineBetween(-4,-4,4,4).lineBetween(4,-4,-4,4);
        g.restore();
      }
    }
    if(closed&&(!a.hits||a.paid)){
      const fade=clamp((age-(a.hits?flight:0))/recoil);
      g.lineStyle(s.reducedFlashes?2:4,a.hits?gold:red,1-fade)
        .strokeCircle(a.hits?target.x:x,a.hits?target.y:y,s.reducedMotion?22:13+43*fade);
      return;
    }
    const u=x+(target.x-x)*t*t,v=y+(target.y-y)*t*t;
    const blade=a.hits?gold:ice;
    const tether=p.x+22,grip=s.terrain.anchorAt(p.x)-62;
    g.lineStyle(4,ink,.75).lineBetween(tether,grip,u,v);
    g.lineStyle(1.5,blade,.95).lineBetween(tether,grip,u,v);
    if(closed&&!s.reducedMotion)g.lineStyle(4,gold,.8).lineBetween(x,y,u,v);
    g.save().translateCanvas(u,v).rotateCanvas(closed?Math.atan2(target.y-y,target.x-x):a.angle);
    g.fillStyle(ink).fillTriangle(-13,-12,19,0,-13,12);
    g.fillStyle(blade).fillTriangle(-10,-9,16,0,-10,9);
    g.fillStyle(white).fillTriangle(-10,-9,16,0,-3,0);
    g.fillStyle(ink).fillTriangle(-10,-8,-4,0,-10,8);
    for(let i=0;i<a.hits;i++)g.fillStyle(gold).fillCircle(-14-i*6,0,2.5);
    g.restore();
  }
}
