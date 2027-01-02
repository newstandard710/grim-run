// A second Cut catches the two kernels left by a shattered rolling seed.
// Work in one local plane. Rotation and camera travel only change its projection.
import {hornet} from './vine-lash.js?v=69410b5ce269';

const marks=[294,853,1657];
const gold=0xffc449,mint=0x75ffe1,white=0xfff8da,ink=0x1b1423;
const limit=6400,windup=110,finish=1050,velocity=.34,diameter=26,rack=90;
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);
const clamp=t=>Math.min(1,Math.max(0,t));
const fixed=[
  [{x:188,y:0}],
  [{x:118,y:-81},{x:194,y:78}],
  [{x:118,y:81},{x:194,y:-78}]
];

function targets(row,ms){
  if(row!==2)return fixed[row];
  const up=ms%3200<1600;
  return [...fixed[row],{x:136,y:28-66*(1-Math.abs(ms%3200-1600)/1600),
    vy:(up?-66:66)/1600,left:1600-ms%1600}];
}

// Equal masses. Transfer the normal component of the incoming velocity
// to the green seed. The amber one keeps its tangential component.
function paths(aim){
  const h=-aim*.30,c=Math.sqrt(1-h*h),x=rack-diameter*c,y=diameter*h;
  return {at:windup+x/velocity,balls:[
    {x,y,vx:velocity*h*h,vy:velocity*h*c,color:gold},
    {x:rack,y:0,vx:velocity*c*c,vy:-velocity*h*c,color:mint}
  ]};
}

// First swept contact of a kernel and a hornet. Split at the patrol's
// reversal so the preview includes flight time even at the turn.
function contact(ball,target,end){
  const dx=ball.x-target.x,dy=ball.y-target.y,vx=ball.vx,vy=ball.vy-(target.vy||0);
  const v2=vx*vx+vy*vy,dot=dx*vx+dy*vy,miss=dx*dx+dy*dy-20*20;
  if(miss<=0)return 0;
  const disc=dot*dot-v2*miss;
  if(dot>=0||disc<0)return Infinity;
  const t=(-dot-Math.sqrt(disc))/v2;
  return t<=end?t:Infinity;
}
const point=(ball,t)=>({...ball,x:ball.x+t*ball.vx,y:ball.y+t*ball.vy});

export function forecast(row,aim,ms){
  const {at,balls}=paths(aim);
  return targets(row,ms+at).map(target=>{
    const turn=target.left??Infinity;
    return at+Math.min(...balls.map(ball=>{
      const hit=contact(ball,target,Math.min(turn,finish-at));
      if(hit!==Infinity||turn>=finish-at)return hit;
      return turn+contact(point(ball,turn),{...target,y:target.y+turn*target.vy,vy:-target.vy},finish-at-turn);
    }));
  });
}

export class BurrBilliards {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  offered(){
    const s=this.s,p=s.player,a=p.thorn;
    return s.campaign.burrBilliards&&!s.campaign.guardian&&!s.graveRush&&
      a?.burr==='broken'&&a.standingHit&&a.tied==null&&!a.braiding&&a.vaultAt==null&&
      marks.includes(a.meters)&&s.elapsed-a.breakAt<.94&&p.x-a.x<344&&
      p.hp>0&&p.grounded&&!s.lowProfile&&!p.holdSlide&&!p.onSoulPlatform&&!p.attackCooldownMs;
  }

  catch(){
    if(!this.offered())return false;
    const s=this.s,p=s.player,a=p.thorn;
    a.burr='caught';
    p.billiards={row:marks.indexOf(a.meters),aim:0,ms:0,paid:0};
    p.bufferJumpMs=p.bufferCutMs=0;
    this.trail.observe('Burr Billiards · caught',a.meters);
    play('burr-catch');
    s.refreshTrailFeedback();
    return true;
  }

  aim(dir){
    const s=this.s,p=s.player,a=p.billiards;
    if(a.shot!=null||Math.abs(a.aim+dir)>3)return;
    p.billiards={...a,aim:a.aim+dir};
    play('braid-cross');
    s.refreshTrailFeedback();
  }

  strike(){
    const s=this.s,p=s.player,a=p.billiards;
    if(a.shot!=null)return;
    p.billiards={...a,shot:a.ms};
    this.trail.observe('Burr Billiards · aim '+a.aim,marks[a.row]);
    s.swing();
    s.refreshTrailFeedback();
  }

  tick(dt){
    const s=this.s,p=s.player,old=p.billiards;
    if(s.graveRush||s.campaign.guardian||p.hp<=0){delete p.billiards;return;}
    // Replace the record. A Rewind frame may still reference the old aim,
    // release time and payout count, including between two simultaneous hits.
    const a=p.billiards={...old,ms:old.ms+dt};
    if(a.shot==null){
      if(a.ms<limit)return;
    }else{
      const t=a.ms-a.shot,{at}=paths(a.aim);
      if(t>=at&&t-dt<at)play('timber-kick');
      const hits=forecast(a.row,a.aim,a.shot);
      for(const [i,hit] of hits.entries()){
        if(hit>t||hit<=old.ms-a.shot)continue;
        const pos=targets(a.row,a.shot+hit)[i],{x,y,z}=this.layout();
        s.puff(x+pos.x*z,y+pos.y*z,gold,9);
        a.paid++;
        p.billiardsGold=(p.billiardsGold||0)+1;
        s.coins.push({x:p.x,baseY:p.y,offset:-38,kind:'billiards',taken:false});
        play('bounce-'+a.paid);
      }
      if(t<finish)return;
    }
    delete p.billiards;
    const result=a.paid?'Burr Billiards · +'+a.paid+' Gold':a.shot==null?'Seeds released':'Hornets escaped';
    this.trail.observe(result,marks[a.row]);
    s.trailCounter(a.paid?'lash-hit':'flock-miss',result);
  }

  cue(){
    const a=this.s.player.billiards;
    if(a.shot!=null)return ['Burr Billiards',a.paid?'+'+a.paid+' Gold':''];
    const n=forecast(a.row,a.aim,a.ms).filter(Number.isFinite).length;
    if(n===a.row+1)return ['Cut to strike',n===1?'Straight shot':n+' hornets in line','attack'];
    if(a.row===2&&n===2)return ['Wait for the third ring','Cut now for 2 Gold'];
    const up=a.aim<[0,2,-2][a.row];
    return [up?'Tap Jump to aim higher':'Tap Slide to aim lower',
      n?'Cut now for '+n+' Gold':a.row===1?'Light both rings, then Cut':'Light all three, then Cut',up?'jump':'slide'];
  }

  layout(){
    const s=this.s,p=s.player;
    // Short phones put the prompt under the runner. On taller screens
    // keep the upper hornet below both the prompt and a pickup notice.
    const landscape=s.width>=s.height,low=landscape&&s.height<=430;
    const space=s.width*.68-62-(landscape?Math.min(s.height*.34,s.width*.21):0);
    const z=Math.min(1.48,space/228,(s.height*.79-(low?54:135))/232);
    return {x:p.x+52,y:s.cameraY+s.height*.79-10-118*z,z};
  }

  hide(){this.ink?.clear();}

  draw(){
    const s=this.s,p=s.player,a=p.billiards;
    if(!a&&!this.offered())return;
    const {x,y,z}=this.layout();
    const g=this.ink??=s.add.graphics().setDepth(16.46);
    g.setPosition(x,y).setScale(z);
    if(!a){
      // The two cores rise from the break and settle into the sight.
      const age=s.elapsed-p.thorn.breakAt,k=s.reducedMotion?1:clamp(age/.29);
      const ox=(p.thorn.breakX-x)/z,oy=(s.terrain.anchorAt(p.thorn.breakX)-18-y)/z;
      for(const side of [-1,1]){
        const u=ox*(1-k)+(38+side*19)*k,v=oy*(1-k)-17*4*k*(1-k);
        kernel(g,u,v,side<0?gold:mint,0);
      }
      g.lineStyle(5,ink).lineBetween(31,14,45,-14).lineStyle(2,white).lineBetween(31,14,45,-14);
      return;
    }
    const {at,balls}=paths(a.aim),ready=a.shot==null,t=ready?0:a.ms-a.shot;
    const hits=forecast(a.row,a.aim,a.shot??a.ms);
    const sight=(u,v,r,color)=>{
      g.fillStyle(0x493140,.93).fillCircle(u,v,r+2);
      g.lineStyle(2.5,color).strokeCircle(u,v,r);
    };
    if(ready){
      // Tick marks show the selected height. The shrinking edge is the
      // remaining aim time, independent of the patrol and the blade.
      for(let i=-3;i<=3;i++){
        const v=-i*12;
        g.lineStyle(5,ink).lineBetween(-23,v,-15,v)
          .lineStyle(2,i===a.aim?gold:white).lineBetween(-23,v,-15,v);
        if(i===a.aim)g.fillStyle(gold).fillTriangle(-10,v,-19,v-5,-19,v+5);
      }
      g.lineStyle(5,ink).lineBetween(0,114,202,114)
        .lineStyle(2.5,mint).lineBetween(0,114,202*(1-a.ms/limit),114);
      for(const b of balls){
        const speed=Math.hypot(b.vx,b.vy);
        if(!speed)continue;
        for(let d=12;d<speed*(finish-at);d+=10){
          const q=point(b,d/speed);
          if(q.x>212||Math.abs(q.y)>95)break;
          g.fillStyle(ink,.9).fillCircle(q.x,q.y,3.5).fillStyle(b.color).fillCircle(q.x,q.y,2);
        }
      }
      const b=balls[0];
      g.lineStyle(5,ink,.8).lineBetween(0,b.y,b.x,b.y)
        .lineStyle(2,gold).lineBetween(0,b.y,b.x,b.y);
      g.lineStyle(1.5,white,.8).strokeCircle(b.x,b.y,diameter/2);
    }
    for(const [i,q] of targets(a.row,a.ms).entries()){
      const lit=Number.isFinite(hits[i]),age=t-hits[i];
      if(age>=0){
        burst(g,targets(a.row,a.shot+hits[i])[i],age/310,s.reducedMotion);
        continue;
      }
      const {x:u,y:v}=q;
      if(q.vy)g.lineStyle(4,ink,.8).lineBetween(u,-38,u,28).lineStyle(1.5,mint).lineBetween(u,-38,u,28);
      sight(u,v,24,lit?gold:mint);
      hornet(g,u,v,s.reducedMotion?0:Math.sin(a.ms*.031+i),false);
      if(lit)for(const d of [-1,1]){
        const cx=u+d*23;
        g.fillStyle(white).fillTriangle(cx,v,cx+9*d,v-6,cx+9*d,v+6);
      }
    }
    if(!ready&&t<windup+120&&!s.reducedMotion){
      const k=clamp(t/windup),alpha=clamp((windup+120-t)/120);
      // Carry the visible Scythe swing up to the amber seed.
      const u=-28/z,v=(p.y-y-40)/z;
      const tipX=u*(1-k),tipY=v+(balls[0].y-v)*k;
      for(const [width,color] of [[6,ink],[3,gold],[1,white]])
        g.lineStyle(width,color,alpha).beginPath().moveTo(u,v)
          .lineTo(tipX+12*k,tipY+16*k).lineTo(tipX,tipY).strokePath();
    }
    for(const [i,b] of balls.entries()){
      const q=t>=at?point(b,t-at):i?b:{x:Math.max(0,t-windup)*velocity,y:b.y};
      if(q.x>221||Math.abs(q.y)>102)continue;
      if(t>at&&!s.reducedMotion)g.lineStyle(6,b.color,.6)
        .lineBetween(q.x-b.vx*84,q.y-b.vy*84,q.x,q.y);
      kernel(g,q.x,q.y,b.color,s.reducedMotion?0:t*.013);
    }
    if(t>=at&&t-at<230)burst(g,{x:rack,y:0},(t-at)/230,s.reducedMotion);
  }
}

function kernel(g,x,y,color,angle){
  g.fillStyle(ink).fillCircle(x,y,15).fillStyle(color).fillCircle(x,y,12);
  for(let i=0;i<6;i++){
    const a=angle+i*Math.PI/3,c=Math.cos(a),s=Math.sin(a);
    g.fillTriangle(x+16*c,y+16*s,x+9*c-4*s,y+9*s+4*c,x+9*c+4*s,y+9*s-4*c);
  }
  g.fillStyle(ink).fillCircle(x,y,8).fillStyle(color).fillCircle(x,y,5).fillStyle(white).fillCircle(x-3,y-3,3);
}

function burst(g,q,t,still){
  if(t>=1)return;
  for(let i=0;i<9;i++){
    const a=i*2.4,c=Math.cos(a),s=Math.sin(a),r=still?21:12+(29+i%3*6)*t;
    const x=q.x+c*r,y=q.y+s*r;
    g.fillStyle(i%2?white:gold,1-t).fillTriangle(x+14*c,y+14*s,x-4*s,y+4*c,x+4*s,y-4*c);
  }
}
