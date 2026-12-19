import {drawShotBrackets} from './road-cues.js?v=d4452cbbda33';

const mint=0x88ffe1,gold=0xffcb76,ink=0x1c1428;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);

// D = dive into the blade, S = scatter out of reach. Times are relative
// to the silk cut or, at a rock, the instant the runner crosses its lip.
const flights=[
  [['S',220,900]],
  [['D',410,830],['S',1090,1730]],
  [['S',-180,410],['D',680,1100]],
  [['S',-180,410],['D',680,1100],['S',1410,1950]],
  [['S',-180,410],['D',680,1100],['D',1490,1910]]
];

// Mark existing spiders without changing the seed, spider sequence or terrain.
// The last two phrases need a long recovery after the rock on either difficulty.
export function markRoosts(route,origin,unit){
  const {spiders,encounters,gaps,vendorInterval}=route;
  const rocks=[...encounters.keys()].filter(x=>encounters.get(x).type==='rock');
  const rockAfter=x=>rocks.find(r=>r>x&&r-x<=40*unit);
  const roosts=new Map([[spiders[0],{row:0}],[spiders[1],{row:1}],
    [spiders[2],{row:2,rock:rockAfter(spiders[2])}]]);
  for(const shop of [2,3]){
    const start=origin+shop*vendorInterval*unit,end=start+(vendorInterval-28)*unit;
    const markers=[...spiders,...encounters.keys(),...gaps.map(g=>g.x),end];
    const x=spiders.find(x=>{
      if(x<=start||x>=end)return false;
      const rock=rockAfter(x);
      return rock&&rock<end&&!markers.some(m=>m>rock&&m-rock<90*unit);
    });
    if(x!=null)roosts.set(x,{row:shop+1,rock:rockAfter(x)});
  }
  return roosts;
}

export class EchoFlock {
  constructor(scene){this.s=scene;this.views=[];}

  wake(x){
    const s=this.s,p=s.player,roost=s.forestRoute.roosts?.get(x);
    if(!roost||s.graveRush||p.spiderHit)return;
    p.flock={...roost,index:0,ms:roost.rock?(p.x-roost.rock)*1000/s.speed:0,
      swing:s.swingSequence};
  }

  // All changes replace the record so earlier Rewind frames retain their beat.
  step(dt){
    const s=this.s,p=s.player,f=p.flock;
    if(!f)return;
    if(s.graveRush||p.spiderX!=null&&p.spiderX-p.x<=195){delete p.flock;return;}
    const ms=f.rock&&f.ms<0?(p.x-f.rock)*1000/s.speed:f.ms+dt;
    const [kind,open,close]=flights[f.row][f.index];
    if(ms>close+(kind==='S'?260:190)){
      delete p.flock;
      s.trailCounter('flock-miss','Flock escaped · '+f.index+' of '+flights[f.row].length);
      return;
    }
    const called=ms>=open;
    p.flock={...f,ms,called};
    if(called&&!f.called)sound(kind==='S'?'flock-rise':'bat-dive');
  }

  pose(f,i=f.index){
    const s=this.s,p=s.player,[kind,open,close]=flights[f.row][i];
    const age=f.ms-open,far=Math.min(192,s.width*.48);
    const dive=kind==='D',t=ease((age+290)/400);
    const escape=ease((f.ms-close)/(dive?205:285));
    const wave=s.reducedMotion?0:Math.sin(age*.009+i)*6;
    const dx=dive?far-(far-112)*t-66*escape:far-40+44*clamp(age/(close-open))+18*escape;
    const height=dive?175-91*t-19*escape:151+23*clamp(age/(close-open))+40*escape;
    return {x:p.x+dx,y:s.terrain.anchorAt(p.x)-height+wave,kind,open,close,
      id:'echo-'+f.row+'-'+i};
  }

  target(lock){
    const s=this.s,f=s.player.flock;
    if(!f||s.graveRush)return null;
    const a=this.pose(f);
    if(a.kind!=='S'||(lock!=null?lock!==a.id:f.ms<a.open||f.ms>a.close))return null;
    return {x:a.x,y:a.y,id:a.id};
  }

  cut(hits){
    const s=this.s,f=s.player.flock;
    if(!f||s.graveRush||s.swingSequence===f.swing)return;
    const a=this.pose(f);
    if(a.kind==='D'&&f.ms>=a.open&&hits({x:a.x-27,y:a.y-22,width:54,height:44}))this.hit(a);
  }

  hit(a){
    const s=this.s,p=s.player,f=p.flock;
    if(!f||a.id!==this.pose(f).id)return;
    const total=flights[f.row].length,count=f.index+1;
    p.echoHits=(p.echoHits||0)+1;
    s.combatArt?.enemyHit({kind:'bat',x:a.x,y:a.y},true);
    s.puff(a.x,a.y,this.pose(f).kind==='S'?gold:mint,9);
    if(count===total){
      delete p.flock;
      const reward=total===3?2:1;
      s.coinCount+=reward;s.goldCollected+=reward;
      p.echoGold=(p.echoGold||0)+reward;
      p.echoClears=(p.echoClears||0)+1;
      s.trailCounter('flock-clear','Echo Flock · +'+reward+' Gold');
    }else{
      p.flock={...f,index:count,called:false,swing:s.swingSequence};
      s.trailCounter('bat-down','Bat down · '+count+' of '+total);
    }
  }

  cue(){
    const s=this.s,p=s.player,f=p.flock;
    if(s.graveRush)return;
    if(!f){
      if(!p.spiderHit&&p.grounded&&!p.holdSlide&&!p.sliding&&s.forestRoute.roosts?.has(p.spiderX)){
        const dx=p.spiderX-p.x;
        if(dx>165)return {text:'Cut the spider to wake the bats'};
        // Leave the ordinary Slide then Shoot reminder alongside the spider's Cut label.
      }
      return;
    }
    const a=this.pose(f);
    if(f.rock&&f.index===0&&f.ms<0&&p.grounded&&s.obstacles.some(o=>o.x===f.rock&&!o.destroyed)){
      if(f.ms>=-350&&f.ms<-115)return {text:'Jump then Shoot',control:'jump'};
      if(f.ms<-350)return {text:'Jump the rock · Shoot in the air'};
    }
    if(f.ms<a.open)return {text:a.kind==='D'?'Bat diving':'Bat flying away'};
    if(a.kind==='S'&&s.bullets.some(b=>b.campaignTarget===a.id))return {text:'Bolt away'};
    if(f.ms>a.close)return;
    if(a.kind==='S'&&s.gunCooldownMs<=0)return {text:'Shoot the fleeing bat',control:'crossbow'};
    if(a.kind==='D'&&p.attackCooldownMs<=0)return {text:'Cut the diving bat',control:'attack'};
  }

  hide(){
    this.ink?.setVisible(false);
    for(const v of this.views)v?.setVisible(false);
  }

  bat(g,i,x,y,scale,away,color){
    const s=this.s,art=window.GRIM_BAT_FLIGHT;
    if(art&&s.combatArt?.ready['bat-flight']){
      const v=this.views[i]??=s.add.image(0,0,'combat-bat-flight',0).setDepth(7.89);
      const [ax,ay]=art.SPEC.anchor,[w,h]=art.SPEC.cell;
      const frame=art.motion(s.reducedMotion?0:s.elapsed*1.7,i*2).a;
      // Register both facings by the face, where the bolt makes contact.
      v.setOrigin(away?ax/w:1-ax/w,ay/h).setFlipX(!away).setFrame(frame)
        .setPosition(x,y).setScale(scale*.27/art.SOURCE_SCALE).setTint(color).setVisible(true);
    }else{
      g.fillStyle(color,1).fillEllipse(x,y,22*scale,28*scale);
      for(const side of [-1,1])g.fillTriangle(x,y-10*scale,x+side*34*scale,y-19*scale,x+side*17*scale,y+9*scale);
    }
  }

  draw(){
    const s=this.s,p=s.player,f=p.flock;
    const marked=!p.spiderHit&&s.forestRoute.roosts?.has(p.spiderX);
    if(!f&&!marked)return;
    this.ink??=s.add.graphics().setDepth(7.91);
    const g=this.ink.clear().setVisible(true);
    if(!f){
      const x=Math.min(s.cameraX+s.width-57,p.spiderX),y=s.terrain.anchorAt(p.spiderX)-185;
      for(const side of [-1,1])this.bat(g,(side+1)/2,x+side*31,y+side*4,.47,side>0,gold);
      return;
    }
    const a=this.pose(f),total=flights[f.row].length;
    const ready=f.ms>=a.open&&f.ms<=a.close,away=a.kind==='S',color=away?gold:mint;
    for(let i=f.index+1;i<total;i++){
      const offset=i-f.index;
      this.bat(g,i,p.x+61+offset*45,s.terrain.anchorAt(p.x)-212+offset*9,.53,false,0xb89dbf);
    }
    this.bat(g,f.index,a.x,a.y,1,away,ready?0xffffff:0xceb9da);
    if(ready&&away)drawShotBrackets(g,a.x,a.y,26);
    if(ready&&!away){
      g.lineStyle(5,ink,.8).strokeCircle(a.x,a.y,28);
      g.lineStyle(2,mint,1).strokeCircle(a.x,a.y,28);
    }
    const direction=away?1:-1;
    for(const shift of [34,42]){
      const x=a.x+shift*direction;
      g.lineStyle(3,color,.95).beginPath().moveTo(x,a.y-6).lineTo(x+direction*6,a.y)
        .lineTo(x,a.y+6).strokePath();
    }
    for(let i=0;i<total;i++){
      const x=a.x+(i-(total-1)/2)*12,y=a.y-36;
      g.fillStyle(ink,.94).fillCircle(x,y,5).lineStyle(1.5,gold,1).strokeCircle(x,y,4);
      if(i<f.index)g.fillStyle(gold).fillCircle(x,y,3);
    }
  }
}
