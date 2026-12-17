import {drawShotBrackets, dodgeTiming} from './road-cues.js?v=d4452cbbda33';

const ink=0x231932, ivory=0xfff6db, gold=0xffbf64, mint=0x93ffdf;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>{t=clamp(t);return t*t*(3-2*t);};

// Crossbow bolts own their target from launch. Releasing Slide, rotating the
// screen or reopening a save must not turn a standing shot into a low one.
export class SilkDraw {
  constructor(fight){this.fight=fight;this.s=fight.scene;}

  roadTarget(lock){
    const s=this.s,p=s.player,x=p.spiderX;
    if(x==null||p.spiderHit||s.graveRush)return null;
    const id='silk-'+p.nextSpider,dx=x-p.x;
    if(lock!=null?lock!==id:!p.sliding||!p.grounded||dx<0||dx>s.speed*.68)return null;
    return {...this.fight.spider(),id};
  }

  cue(){
    const s=this.s,p=s.player;
    if(!p.grounded||p.spiderX==null||p.spiderHit||s.graveRush||s.gunCooldownMs>0||!s.gunUnlocked)return;
    const dx=p.spiderX-p.x;
    if(p.sliding){
      if(this.roadTarget())return {text:'Shoot · wrap the spider',control:'crossbow'};
      return;
    }
    if(dx<40||p.holdSlide||p.attackMs>0)return;
    // Starting Slide can slow the world while the slide timer still runs at
    // full speed. Keep an ordinary dodge safe when the second tap is skipped.
    if(dodgeTiming(s,true,dx*1000/s.speed)==='act')
      return {text:'Slide then Shoot',control:'slide'};
    if(dx<=s.speed*1.18)return {text:'Silk Draw ahead'};
  }

  wrap(at){
    const s=this.s,p=s.player;
    const rock=s.obstacles.find(o=>!o.destroyed&&!o.dealtDamage&&o.type==='rock'&&
      o.x>at.x&&o.x-at.x<=50*window.GRIM_CONFIG.pxPerMeter);
    // Immutable world coordinates travel with the ordinary player snapshot.
    // Never keep a live obstacle reference across a Rewind.
    p.silkWrap={x:at.x,start:p.x,height:s.terrain.anchorAt(at.x)-at.y,rock:rock?.x??null};
    p.spiderX=null;
    p.silkDraws=(p.silkDraws||0)+1;
    s.puff(at.x,at.y,mint,7);
    s.trailCounter('silk-reel',rock?'Silk Draw · rock ahead':'Silk Draw');
  }

  pose(a){
    const s=this.s,travel=Math.max(0,s.player.x-a.start);
    const drop=ease(travel/78);
    // Spring forward out of the drop, then stay in view on a cover display.
    // The same world-space leading edge owns the visual and the collision.
    const reach=ease(travel/195);
    const x=a.x+travel+(172-(a.x-a.start))*reach;
    const bounce=Math.max(0,(travel-78)/80);
    const height=a.height+(18-a.height)*drop+Math.abs(Math.sin(bounce*Math.PI))*13*clamp(1-bounce/2);
    return {x,y:s.terrain.anchorAt(x)-height,travel};
  }

  step(){
    const s=this.s,p=s.player,a=p.silkWrap;
    if(!a)return;
    if(a.burst!=null){
      if(s.elapsed-a.burst>=.32)delete p.silkWrap;
      return;
    }
    const edge=this.pose(a).x+18;
    if(edge<(a.rock??a.x+265))return;
    const rock=a.rock!=null&&s.obstacles.find(o=>o.x===a.rock&&o.type==='rock'&&!o.destroyed&&!o.dealtDamage);
    if(!rock||!s.destroyObstacle(rock,null,'area')){
      s.puff(edge-18,s.terrain.anchorAt(edge-18)-18,ivory,5);
      delete p.silkWrap;
      return;
    }
    p.silkWrap={...a,burst:s.elapsed};
    p.silkSmashes=(p.silkSmashes||0)+1;
    s.coinCount++;s.goldCollected++;
    s.puff(rock.x+15,rock.y+24,gold,13);
    s.trailCounter('silk-crash','Rock smashed · +1 Gold');
  }

  hide(){this.ink?.setVisible(false);}

  draw(){
    this.hide();
    const s=this.s,p=s.player,a=p.silkWrap;
    const aim=this.roadTarget(),ready=aim&&!s.gunCooldownMs;
    if(!a&&!ready)return;
    this.ink??=s.add.graphics().setDepth(7.95);
    const g=this.ink.setVisible(true).clear();
    if(ready){
      drawShotBrackets(g,aim.x,aim.y,24);
      g.lineStyle(1.8,mint,.85).lineBetween(p.x+19,p.y-27,aim.x,aim.y+7);
      this.fight.label.setText('SHOOT').setVisible(true);
    }
    if(!a)return;
    if(a.burst!=null){
      const t=clamp((s.elapsed-a.burst)/.32),x=a.rock+16,y=s.terrain.anchorAt(x)-23;
      g.lineStyle(3,ivory,1-t).strokeEllipse(x,y,39+58*t,38+24*t);
      if(!s.reducedMotion)for(let i=-3;i<=3;i++){
        const px=x+15*i*t,py=y-Math.sin(Math.PI*t)*(25+14*(i%3+2))+t*19;
        g.fillStyle(i%2?gold:0xc9b4c9,1-t).fillTriangle(px-6,py+6,px+5,py+3,px+i,py-7);
      }
      return;
    }
    const {x,y,travel}=this.pose(a);
    const spin=s.reducedMotion?0:(x-a.x)/18;
    const r=18+4*(1-ease(travel/80));
    if(travel<78)g.lineStyle(2,mint,1-travel/78).lineBetween(a.x,s.renderCameraY,x,y);
    g.fillStyle(ink,.55).fillEllipse(x,s.terrain.anchorAt(x)-2,37,7);
    for(let i=-1;i<=1;i++){
      g.lineStyle(1.6,mint,.67).lineBetween(x-r-22+i*7,y+i*8,x-r+4,y+i*7);
    }
    g.fillStyle(ink,1).fillCircle(x,y,r).lineStyle(2,mint,1).strokeCircle(x,y,r);
    g.fillStyle(0x63465a,1).fillCircle(x,y,r*.8);
    for(let i=0;i<7;i++){
      const angle=spin+i*Math.PI*2/7;
      g.lineStyle(2.6,ivory,.93).lineBetween(x+r*Math.cos(angle),y+r*Math.sin(angle),
        x+r*Math.cos(angle+2.17),y+r*Math.sin(angle+2.17));
    }
    for(const side of [-1,1])g.fillStyle(gold,1).fillCircle(x+side*4*Math.cos(spin),y+side*4*Math.sin(spin),2.5);
  }
}
