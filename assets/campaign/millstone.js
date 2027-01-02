// Ride the hooked skystone. Each tooth and seam is positioned by its arrival
// at twelve o'clock. Turning the axle and travelling along the ground share
// one distance. Pinning it stops both, while the jumper stays in flight.
const rides={1:'1',4:'21',10:'121'};
const radius=38,omega=.00252,mount=520,lead=1150,flight=1080,exit=440;
const ink=0x191627,slate=0x504b61,cream=0xfff4cc,mint=0x7affdc,gold=0xffb734,red=0xff6758;
const clamp=t=>Math.min(1,Math.max(0,t));
const arc=t=>4*t*(1-t);
const sound=id=>window.GRIM_ACTION_AUDIO?.play(id);
const single={teeth:[0],start:170,end:500};
const double={teeth:[0,295],start:495,end:920};
const seam=a=>a.path[a.paid]==='2'?double:single;
const aligned=a=>a.rim>=seam(a).start&&a.rim<=seam(a).end;
const canJump=a=>a.rim>=-565&&a.rim<=-180;

export class Millstone {
  constructor(scene){this.s=scene;}
  get a(){return this.s.player.stone;}

  marked(){
    const a=this.a;
    return this.s.campaign.millstone&&(a.boss||!!rides[a.index]);
  }

  offered(){
    const s=this.s,p=s.player,a=p.stone;
    // A late hook must leave the full ride and a clear approach to the gap.
    return a?.phase==='aim'&&this.marked()&&p.grounded&&!p.onSoulPlatform&&
      !s.lowProfile&&!s.graveRush&&(a.boss||p.x<=a.x+230);
  }

  jump(){
    const s=this.s,p=s.player,a=p.stone;
    if(a.phase!=='mill'){
      if(!this.offered())return false;
      const path=a.boss?(s.campaign.hard?'21212':'1212'):rides[a.index];
      // The hook has spent the alternative low coin. Transfer its ownership
      // from Sling without recording a missed throw. Keep snapshots scalar.
      p.slingCatches--;
      Object.assign(a,{phase:'mill',stage:'mount',path,paid:0,age:0,start:s.elapsed,
        rim:-lead,angle:0});
      p.bufferJumpMs=0;p.slideReleaseBufferMs=0;p.jumpHeld=false;
      sound('stone-lift');
    }else{
      if(a.stage!=='roll'||a.hop!=null)return true;
      a.hop=a.age;
      sound('jump');
    }
    p.grounded=false;p.visualLandingMs=0;p.jumpAgeMs=0;
    p.velocityY=a.stage==='mount'?-450:-215;p.visualLaunchVelocity=-p.velocityY;
    s.refreshTrailFeedback();
    return true;
  }

  brake(){
    const a=this.a;
    if(a.stage!=='roll'||a.hop==null||a.pinned)return;
    a.pinned=true;
    this.s.swing();
    sound('wall-plant');
    this.s.refreshTrailFeedback();
  }

  cue(){
    const a=this.a;
    if(a.stage==='mount')return {text:'Jump over red · land on gold'};
    if(a.stage==='exit')return {text:a.loss||'Millstone cleared'};
    const pair=seam(a)===double;
    if(a.hop==null){
      if(canJump(a))return {text:pair?'Jump both · let it roll':'Jump now · then Cut',control:'jump'};
      return {text:pair?'Two teeth · coast over both':'One tooth · Cut on gold'};
    }
    if(a.pinned)return {text:aligned(a)?'Locked on gold':'Locked off target'};
    if(a.rim>seam(a).end)return {text:'Past the gold'};
    // A late seam rolls under the landing on its own. A well-judged
    // early leap can do the same on a single. No brake required.
    const landing=a.rim+flight-(a.age-a.hop);
    if(landing>=seam(a).start&&landing<=seam(a).end)return {text:'Let it roll'};
    if(aligned(a))return {text:'Cut now · lock',control:'attack'};
    return {text:'Cut when gold is underfoot'};
  }

  // Keep the left tooth clear of Jump and Rewind. Ease across only
  // during the vault and dismount so a brake never moves the sight.
  cameraX(p,width){
    const a=p.stone,origin=width*window.GRIM_CONFIG.reaperXRatio;
    const offset=Math.max(0,Math.min(width*.46,320)-origin);
    const t=a.stage==='mount'?clamp(a.age/mount):a.stage==='exit'?1-clamp(a.age/exit):1;
    return p.x-origin-offset*t*t*(3-2*t);
  }

  // Called before terrain and camera sampling. Stop at the exact landing
  // time even when a long frame straddles the edge of the gold inlay.
  move(){
    const s=this.s,a=this.a;
    if(a.stage!=='roll'||a.pinned)return;
    const until=a.hop==null?lead:a.hop+flight;
    const rim=Math.min(until,(s.elapsed-a.start)*1000)-lead;
    const turn=(rim-a.rim)*omega;
    a.rim=rim;a.angle+=turn;
    s.player.x+=radius*turn;
  }

  step(){
    const s=this.s,p=s.player,a=this.a,b=s.campaign.guardian,floor=s.terrain.anchorAt(p.x);
    const stage=name=>{a.stage=name;a.start=s.elapsed;a.age=0;};
    const roll=()=>{
      stage('roll');a.rim=-lead;a.pinned=false;delete a.hop;
      p.grounded=true;p.velocityY=0;p.jumpAgeMs=0;
      p.y=floor-2*radius;
      s.landingArt?.contact(260);
    };
    const dismount=loss=>{
      a.loss=loss;a.from=floor-p.y;stage('exit');
      p.grounded=false;p.velocityY=0;p.visualLaunchVelocity=180;
      if(loss)sound('stone-skim');
    };
    if(a.stage==='mount'){
      const t=clamp(a.age/mount);
      p.y=floor-2*radius*t-40*arc(t);p.velocityY=(160*(2*t-1)-2*radius)*1000/mount;
      if(t===1){roll();sound('stone-spring');}
      return;
    }
    if(a.stage==='exit'){
      const t=clamp(a.age/exit);
      p.y=floor-a.from*(1-t*t)-16*arc(t);
      p.velocityY=(2*a.from*t+64*(2*t-1))*1000/exit;
      if(t<1)return;
      p.y=floor;p.velocityY=0;p.grounded=true;p.jumpAgeMs=0;p.jumpsUsed=0;
      s.landingArt?.contact(420);
      if(a.boss){
        b.cast=false;b.ms=0;b.cuts=0;b.lastSwing=s.swingSequence;
        b.phase=a.paid?'stagger':b.follow?'link':'open';
        if(a.paid)b.follow='';
      }
      delete p.stone;
      const result=a.boss?a.paid+' damage':'+'+a.paid+' Gold';
      s.trailCounter(a.paid?'sling-split':'stone-skim',(a.loss||'Millstone')+' · '+result);
      return;
    }

    const t=a.hop==null?0:clamp((a.age-a.hop)/flight);
    p.y=floor-2*radius-56*arc(t);
    if(a.hop!=null)p.velocityY=224000*(2*t-1)/flight;
    // Sample the boot's clearance exactly as each tooth crosses the axle.
    for(const tooth of seam(a).teeth){
      if(a.rim<tooth)continue;
      if(a.hop==null||56*arc(clamp((lead+tooth-a.hop)/flight))<19)
        return dismount('Clipped a tooth');
    }
    if(t<1)return;
    if(!aligned(a))return dismount(a.pinned&&a.rim<seam(a).start?'Locked too soon':'Missed the seam');

    a.paid++;a.hit=s.elapsed;
    s.puff(p.x,p.y,gold,9);
    if(a.boss){
      b.hp--;b.flash=210;p.millDamage=(p.millDamage||0)+1;
      s.trailCounter('guardian-stone-crack','Millstone · '+a.paid+' damage');
    }else{
      s.goldCollected++;s.coinCount++;p.millGold=(p.millGold||0)+1;
      s.trailCounter('stone-seal','Millstone · +'+a.paid+' Gold');
    }
    if(a.paid===a.path.length||a.boss&&!b.hp)dismount('');
    else roll();
  }

  draw(g){
    const s=this.s,p=s.player,a=this.a,still=s.reducedMotion;
    const fade=a.stage==='exit'?clamp(a.age/exit):0;
    const lift=a.stage==='mount'?clamp(a.age/mount):1;
    const r=radius*(.36+.64*lift),floor=s.terrain.anchorAt(p.x);
    const x=p.x+52*(1-lift),y=floor-r-46*(1-lift);
    const alpha=1-fade,rolling=a.stage==='roll';
    const lit=rolling&&aligned(a),edge=a.pinned?(lit?gold:red):mint;
    const at=(angle,length)=>({x:x+length*Math.sin(angle),y:y-length*Math.cos(angle)});
    const line=(w,c,u,v,k=1)=>g.lineStyle(w,c,alpha*k).lineBetween(u.x,u.y,v.x,v.y);
    const face=(c,pts,k=1)=>g.fillStyle(c,alpha*k).fillPoints(pts,true);
    const dot=(q,size,c)=>g.fillStyle(c,alpha).fillCircle(q.x,q.y,size);
    const band=(start,end,inner,outer,c)=>{
      const points=[];
      for(let i=0;i<=12;i++)points.push(at(start+(end-start)*i/12,outer));
      for(let i=12;i>=0;i--)points.push(at(start+(end-start)*i/12,inner));
      face(c,points);
    };

    // Chipped basalt blocks around a brass axle. The rim rotates through
    // the same angle used for the collision and the road below it.
    g.fillStyle(ink,.48*alpha).fillEllipse(x,floor,r*2.1,10);
    dot({x,y},r+2,ink);
    for(let i=0;i<12;i++){
      const z=a.angle+i*Math.PI/6;
      face([0x655e77,0x84798b,slate][i%3],
        [at(z,r-2),at(z+.48,r-2),at(z+.4,r*.42),at(z+.21,r*.3),at(z+.08,r*.36)]);
      line(1.4,0xcbb9a2,at(z+.04,r-3),at(z+.32,r-3));
      if(!(i%2)){
        line(3,ink,at(z,r*.36),at(z,r*.72));
        dot(at(z,r*.68),2,0xf5cd85);
      }
    }
    if(!fade){
      const q=seam(a),start=(a.rim-q.end)*omega,end=(a.rim-q.start)*omega;
      band(start-.06,end+.06,r*.54,r+2,ink);
      band(start,end,r*.63,r,lit?cream:gold);
      const z=(start+end)/2;
      face(0x914524,[at(z,r*.62),at(z-.15,r*.80),at(z,r),at(z+.15,r*.8)]);
      dot(at(z,r*.8),2,cream);
      for(const tooth of q.teeth){
        const z=(a.rim-tooth)*omega;
        const triangle=[at(z-.23,r-3),at(z,r+19),at(z+.23,r-3)];
        g.lineStyle(5,ink).strokePoints(triangle,true);
        face(red,triangle);
        face(cream,[triangle[0],triangle[1],at(z,r+3)]);
        line(3,ink,at(z-.20,r-2),at(z+.20,r-2));
      }
    }
    dot({x,y},r*.46,ink);
    g.lineStyle(2,edge,alpha).strokeCircle(x,y,r*.36);
    if(a.pinned){
      for(const side of [-1,1]){
        const tip={x:x+side*(r+12),y:floor};
        line(6,ink,{x,y},tip);line(2,edge,{x,y},tip);
        line(3,edge,{x:tip.x-7,y:floor},{x:tip.x+7,y:floor});
      }
      dot({x,y},5,edge);
    }else{
      for(const dx of [-5,2])for(const d of [-1,1])
        line(2,edge,{x:x+dx,y:y+d*5},{x:x+dx+5,y});
    }
    if(rolling){
      const jump=a.hop==null&&canJump(a),c=lit?gold:jump?mint:cream;
      const h=y-r;
      // The two fixed pointers frame the actual contact, including on mute.
      for(const side of [-1,1]){
        const u=x+side*(r+9);
        const pts=[{x:u,y:h},{x:u+side*11,y:h-6},{x:u+side*11,y:h+6}];
        g.lineStyle(4,ink).strokePoints(pts,true);face(c,pts);
      }
      if(a.hop!=null){
        const end={x,y:h};
        line(4,ink,{x,y:p.y},end,.7);line(2,c,{x,y:p.y},end);
        dot(end,6,ink);dot(end,4,lit?gold:cream);
      }else if(jump){
        const tip={x:x+r+14,y:h-26};
        for(const w of [6,3])for(const d of [-1,1])
          line(w,w===6?ink:mint,tip,{x:tip.x+d*8,y:tip.y+10});
      }
    }
    if(a.hit!=null){
      const t=clamp((s.elapsed-a.hit)/.42);
      const from=floor-radius*2;
      if(t<1){
        g.lineStyle(3,cream,1-t).strokeCircle(x,from,still?18:10+t*38);
        if(still)return;
        const dx=a.boss?Math.min(327,s.width*.38):0;
        const dy=a.boss?2*radius-Math.min(438,s.height*.885)*.55:-64;
        for(let i=-2;i<=2;i++){
          const u=x+dx*t+i*11*arc(t),v=from+dy*t-arc(t)*(52-i*10);
          g.fillStyle(i?gold:cream,1-t*.62).fillTriangle(u-4,v,u,v-10,u+6,v+3);
        }
      }
    }
  }
}
