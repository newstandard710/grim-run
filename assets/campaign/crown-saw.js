// Cut throws a blade into the exposed heart. Once it bites, Cut supplies
// torque and releasing it lets the blade coast. Only time in gold counts.
const flight=240, low=300, high=820, limit=1000, tooth=450;
const ink=0x12203c, gold=0xffc54b, cold=0x83dcff, white=0xffffed, red=0xff705c;
const clamp=t=>Math.max(0,Math.min(1,t));

export class CrownSaw {
  constructor(fight){this.f=fight;this.s=fight.scene;}
  get duration(){return flight+(this.f.campaign.hard?2180:2350);}

  available(b){
    if(!this.f.campaign.crownSaw||!b?.wispDuel||b.phase!=='open'||this.s.graveRush)return false;
    const id=this.f.target().id;
    return !this.s.bullets.some(bolt=>!bolt.dead&&bolt.campaignTarget===id);
  }

  begin(b){
    if(!this.available(b))return;
    // The rest of the fight is snapshotted by value. Keep the moving
    // parts scalar too, including the fraction of the next tooth earned.
    Object.assign(b,{phase:'saw',ms:0,rpm:0,angle:0,grind:0,bites:0,biteAt:-200,idle:0});
  }

  step(b,dt){
    const prev=b.ms;
    b.ms+=dt;
    if(b.ms<flight)return;
    const run=b.ms-Math.max(flight,prev);
    const s=this.s,p=s.player,from=b.rpm,rate=s.ui.cutting?1:-.8;
    b.rpm=limit*clamp((from+run*rate)/limit);
    // A frame can straddle either edge of the band, especially under
    // Death's Delay. Integrate the actual portion inside it in either direction.
    const inside=Math.min(high,Math.max(from,b.rpm))-Math.max(low,Math.min(from,b.rpm));
    b.grind+=Math.max(0,inside)/Math.abs(rate);
    b.angle+=(from+b.rpm)*.000012*run;
    b.idle=b.rpm?0:b.idle+Math.max(0,run-from/.8);
    const count=Math.min(5,1+Math.floor((b.grind+1e-6)/tooth));
    if(count>b.bites){
      const damage=Math.min(b.hp,count-b.bites);
      b.hp-=damage;b.bites+=damage;
      p.sawDamage=(p.sawDamage||0)+damage;
      const at=this.f.currentHeart(b);
      s.puff(at.x,at.y,b.bites===1?cold:gold,9);
      window.GRIM_ACTION_AUDIO?.play('saw-'+b.bites);
      b.biteAt=b.ms;
    }
    if(!b.hp||b.bites===5||b.idle>=480||b.rpm>=limit)b.ms=this.duration;
  }

  finish(b){
    const jam=b.rpm>=limit;
    this.s.trailCounter(jam?'saw-jam':'saw-out',(jam?'Overheated':'Crown Saw')+' · '+b.bites+' damage');
    b.phase=b.hp?'struck':'fall';
    if(!b.hp)window.GRIM_ACTION_AUDIO?.play('guardian-frost-break');
  }

  draw(g,b,heart,pose){
    const s=this.s,p=s.player,t=clamp(b.ms/flight);
    const startY=s.feetY-(s.lowProfile?28:66);
    const x=heart.x+(p.x+25-heart.x)*(1-t);
    const y=heart.y+(startY-heart.y)*(1-t)-Math.sin(t*Math.PI)*34;
    const biting=b.rpm>=low&&b.rpm<=high;
    const tint=b.rpm>high?red:biting?gold:cold;
    const spin=s.reducedMotion?0:t*5+b.angle;
    const flash=1-clamp((b.ms-(b.biteAt??-200))/180);
    g.fillStyle(ink,.86).fillCircle(x,y,22);
    // Three curved cutting edges surround the highlighted heart.
    for(let i=0;i<3;i++){
      const a=spin+i*Math.PI*2/3,tip=a+1.64;
      for(const [w,c] of [[8,ink],[5,tint],[2,white]]){
        g.lineStyle(w,c,1).beginPath().arc(x,y,19,a,tip).strokePath();
      }
      g.fillStyle(tint,1).fillTriangle(x+14*Math.cos(a),y+14*Math.sin(a),
        x+23*Math.cos(a),y+23*Math.sin(a),x+28*Math.cos(a-.47),y+28*Math.sin(a-.47));
    }
    g.fillStyle(gold,1).fillCircle(x,y,7+flash*3).fillStyle(white,1).fillCircle(x,y,4);
    if(t<1)return 'HOLD CUT TO SPIN';
    if(flash&&!s.reducedMotion)for(let i=0;i<7;i++){
      const a=i*2*Math.PI/7+b.bites,r=52-22*flash;
      g.lineStyle(2,white,flash).lineBetween(x+r*Math.cos(a),y+r*Math.sin(a),
        x+(r+11)*Math.cos(a),y+(r+11)*Math.sin(a));
    }
    const left=(this.duration-b.ms)/(this.duration-flight);
    g.lineStyle(5,ink,1).strokeCircle(x,y,32);
    g.lineStyle(2.5,white,1).beginPath().arc(x,y,32,-Math.PI/2,(2*left-.5)*Math.PI).strokePath();

    // Fixed dial under the moving blade. The notches mark the working
    // range even with sound off or without relying on the colors.
    const cx=pose.x,cy=pose.floor-57;
    const at=n=>cx-55+n*.11;
    g.fillStyle(ink,.97).fillRoundedRect(cx-63,cy-12,126,37,8);
    for(const [lo,hi,c] of [[0,low,cold],[low,high,gold],[high,limit,red]]){
      const h=c===gold?10:4;
      g.fillStyle(c,1).fillRect(at(lo),cy-h/2,at(hi)-at(lo),h);
    }
    const px=at(b.rpm);
    g.fillStyle(ink,1).fillRect(px-4,cy-8,8,16);
    g.fillStyle(white,1).fillTriangle(px-6,cy-9,px+6,cy-9,px,cy-2).fillRect(px-1.5,cy-4,3,12);
    for(let i=0;i<5;i++){
      const q=cx+(i-2)*20;
      g.fillStyle(0x52617b,1).fillRect(q-8,cy+13,16,6);
      const fill=i<b.bites?1:i===b.bites?clamp(b.grind/tooth+1-b.bites):0;
      if(fill)g.fillStyle(i<b.bites?gold:white,1).fillRect(q-8,cy+13,16*fill,6);
    }
    // Ask for a change before the needle reaches either edge.
    if(s.ui.cutting&&b.rpm>high)return 'RELEASE CUT!';
    if(s.ui.cutting)return b.rpm>=600?'RELEASE CUT':'HOLD CUT';
    return b.rpm<=480?'HOLD CUT':'LET IT COAST';
  }
}
