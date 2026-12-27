// The trailing edge of the second, third and tenth skystones carries iron.
// Gold sticks to the field when Cut lifts. The heavier spike springs back.
const road={1:1,2:2,9:3};
const ink=0x19172e,mint=0x72ffda,gold=0xffbd41,red=0xff6258,ivory=0xfff5cf;
const point=(x,y)=>({x,y});
const clamp=n=>Math.max(0,Math.min(1,n));
const sound=id=>window.GRIM_ACTION_AUDIO?.play(id);
const ore=i=>460+730*i,flight=220,limit=960,warn=480,clear=65;
const canFinish=a=>ore(a.count-1)-a.drawn<=limit-a.spike;

export class Lodestone {
  constructor(pass){this.pass=pass;this.s=pass.s;}

  marked(){
    const a=this.s.player.stone;
    return this.s.campaign.lodestone&&a?.phase==='glide'&&(a.boss||!!road[a.index]);
  }
  ready(){
    const s=this.s,p=s.player;
    // Cairn Break uses the approaching tab. Wait until that window has
    // closed, then require a low crossing all the way past the back rim.
    return this.marked()&&!p.attackCooldownMs&&p.sliding&&p.holdSlide&&p.grounded&&!s.graveRush&&this.pass.remaining()<=200;
  }

  begin(){
    const s=this.s,a=s.player.stone,b=s.campaign.guardian;
    const count=a.boss?Math.min(b.hp,s.campaign.hard?4:3):road[a.index];
    Object.assign(a,{phase:'lode',age:0,start:s.elapsed,count,drawn:0,spike:0,caught:0,
      paid:0,span:[0,1550,2650,3900,4750][count]});
    if(a.boss){b.phase='lode';b.ms=0;b.hit=true;b.cast=false;a.follow=b.follow;b.follow='';}
    sound('sling-hook');
  }

  cue(){
    const a=this.s.player.stone;
    if(a.stop!=null)return {text:a.jam?'Spike · pull ended':a.caught===a.count?'Lodestone ×'+a.caught:'Field faded'};
    if(!this.s.ui.cutting){
      if(a.spike>clear&&!canFinish(a))return {text:'Let the spike fall back'};
      return {text:'Hold Cut to pull',control:'attack'};
    }
    if(canFinish(a))return {text:'Keep holding Cut',control:'attack'};
    if(a.spike>=warn)return {text:'Release Cut · repel spikes'};
    return {text:'Pulling · '+a.caught+' / '+a.count,control:'attack'};
  }

  step(){
    const s=this.s,p=s.player,a=p.stone,b=s.campaign.guardian;
    const age=(s.elapsed-a.start)*1000;
    if(a.stop==null){
      // Both bodies run on the player's clock. Clip at the first actual
      // contact, including a last catch partway through a slow frame.
      const held=s.ui.cutting&&!s.graveRush;
      const dt=Math.min(age,a.span)-a.age;
      const room=a.count>1?limit-a.spike:Infinity;
      const move=held?Math.min(dt,room,ore(a.count-1)-a.drawn):0;
      if(held){
        a.drawn+=move;
        if(a.count>1){
          a.spike+=move;
          if(a.spike>=warn&&a.spike-move<warn&&!canFinish(a))sound('guardian-stone-knock');
        }
      }else a.spike=Math.max(0,a.spike-dt*2.5);
      const next=ore(a.caught);
      if(a.drawn>=next){
        a.caught++;a.sent=a.age+move-(a.drawn-next);
        const {x,y}=this.core();
        s.puff(x,y,gold,7);
        if(a.boss)sound('sling-cast');
        else{
          a.paid++;p.lodeGold=(p.lodeGold||0)+1;
          s.coinCount++;s.goldCollected++;
          s.trailCounter('stone-seal','Lodestone · +'+a.paid+' Gold');
        }
      }
      if(a.caught===a.count||a.spike>=limit||age>=a.span||s.graveRush){
        a.stop=a.age+(held?move:dt);
        a.jam=a.spike>=limit&&a.caught<a.count;
        if(a.jam)sound('stone-skim');
      }
    }
    a.age=age;
    // Only one shard can be in flight. Its launch precedes the next
    // catch by at least 730 ms. A jam never recalls a shot already fired.
    if(a.boss&&a.paid<a.caught&&age-a.sent>=flight){
      a.paid++;b.hp--;b.flash=210;
      p.lodeDamage=(p.lodeDamage||0)+1;
      s.trailCounter('guardian-stone-crack','Lodestone · '+a.paid+' damage');
    }
    if(a.stop==null||age-a.stop<320)return;
    if(a.boss){
      if(!a.paid)b.follow=a.follow;
      b.phase=a.paid?'stagger':b.follow?'link':'open';
      b.ms=0;b.cuts=0;b.lastSwing=s.swingSequence;
    }
    if(a.caught<a.count)s.trailCounter('stone-skim',(a.jam?'Spike':'Field faded')+' · '+a.paid+(a.boss?' damage':' Gold'));
    delete p.stone;
  }

  mark(g,x,y){
    const c=this.ready()?mint:ivory;
    // A horseshoe on the trailing side, separate from the front sling loop.
    x+=40;y+=13;
    for(const [w,color] of [[10,ink],[5,c]])g.lineStyle(w,color)
      .beginPath().arc(x,y,9,0,Math.PI).strokePath()
      .lineBetween(x-9,y,x-9,y-10).lineBetween(x+9,y,x+9,y-10);
    g.fillStyle(c).fillRect(x-12,y-12,6,4).fillRect(x+6,y-12,6,4);
  }

  core(){
    const s=this.s,p=s.player;
    return point(p.x+36,s.terrain.anchorAt(p.x)-Math.min(100,s.height*.29));
  }

  draw(g){
    const s=this.s,p=s.player,a=p.stone,{x,y}=this.core();
    // Keep the spike clear of the Jump button on short landscape screens.
    const reach=Math.min(216,s.width*.40);
    const left=s.height>s.width?Math.min(145,s.width*.23):Math.min(145,Math.max(52,x-s.cameraX-170));
    const pulling=s.ui.cutting&&a.stop==null,hot=a.spike>=warn&&!canFinish(a);
    const color=hot?red:mint;
    const line=(u,v,w,h,c,thick=2,alpha=1)=>g.lineStyle(thick,c,alpha).lineBetween(u,v,w,h);
    const band=(u,v,w,h,c)=>{line(u,v,w,h,ink,6,.85);line(u,v,w,h,c,2.5);};
    const jewel=(u,v,r)=>{
      const pts=[point(u-r,v),point(u,v-r*1.22),point(u+r,v),point(u,v+r*1.22)];
      g.fillStyle(ink).fillPoints(pts,true).lineStyle(6,ink).strokePoints(pts,true);
      g.fillStyle(gold).fillPoints(pts,true).fillStyle(ivory).fillTriangle(u-r,v,u,v-r*1.22,u+2,v);
      g.fillStyle(0xae5623).fillTriangle(u-r,v,u,v+r*1.22,u,v+2);
      g.lineStyle(1.5,ivory).strokePoints(pts,true);
    };
    // Floating shards converge on the brass fitting. Their distance is
    // remaining pull, independent of camera scale or how long Cut was up.
    const radius=i=>reach*Math.sqrt(clamp((ore(i)-a.drawn)/ore(a.count-1)));
    if(a.stop==null)for(let i=a.count-1;i>=a.caught;i--){
      const d=radius(i),u=x+d,v=y+(i%2?1:-1)*Math.min(30,d*.36);
      if(pulling)band(x,y,u,v,mint);
      jewel(u,v,i===a.caught?11:9);
    }
    if(a.count>1&&(a.stop==null||a.jam)){
      const d=left*(1-a.spike/limit),u=x-19-d,v=y-30*(d/left);
      line(x,y,x-19-left,y-30,ink,7,.74);
      const dir=pulling?1:-1;
      for(let i=0;i<3;i++){
        const cx=u+dir*(23+i*11),cy=v+dir*(23+i*11)*30/(left+19);
        if(cx>x-8||cx<x-19-left)continue;
        for(const side of [-1,1])band(cx-dir*4,cy+side*5,cx+dir*2,cy,pulling?red:mint);
      }
      const angle=s.reducedMotion?0:a.spike*.004;
      const pts=Array.from({length:16},(_,i)=>{
        const r=i%2?10:19,t=angle+i*Math.PI/8;
        return point(u+r*Math.cos(t),v+r*Math.sin(t));
      });
      g.fillStyle(ink).fillPoints(pts,true).lineStyle(6,ink).strokePoints(pts,true);
      g.lineStyle(2.5,red).strokePoints(pts,true);
      for(const side of [-1,1])line(u-5,v-5*side,u+5,v+5*side,ivory,3);
    }
    // Brass collar and the same forked poles as the trailing marker.
    // The field stays tethered to the runner even as the slide ends.
    const grip=p.y-(p.sliding?27:54);
    for(const side of [-1,1]){
      line(p.x+24,grip,x+side*9,y+10,ink,4,.63);
      line(p.x+24,grip,x+side*9,y+10,color,1.5,.9);
    }
    g.fillStyle(ink,.96).fillCircle(x,y,18).lineStyle(2,0xb48957).strokeCircle(x,y,16);
    for(const [w,c] of [[6,0x62566a],[4,color]])g.lineStyle(w,c)
      .beginPath().arc(x,y,10,0,Math.PI).strokePath()
      .lineBetween(x-10,y,x-10,y-8).lineBetween(x+10,y,x+10,y-8);
    for(const side of [-1,1])g.fillStyle(ivory).fillRect(x+side*10-3,y-10,6,4);
    if(pulling)g.fillStyle(hot?red:ivory).fillTriangle(x-5,y-2,x+5,y-2,x,y+5);
    if(a.jam)line(x-6,y-6,x+6,y+6,red,4);
    else if(a.sent!=null&&a.age-a.sent<180&&!s.reducedMotion)
      g.lineStyle(3,gold,1-(a.age-a.sent)/180).strokeCircle(x,y,16+(a.age-a.sent)*.13);
    if(a.boss&&a.caught>a.paid){
      const target=this.pass.owner.art.pieces?.get('hand');
      const t=clamp((a.age-a.sent)/flight),u=x+((target?.x??x+reach)-x)*t;
      const v=y+((target?.y??y)-y)*t-(s.reducedMotion?0:38*Math.sin(t*Math.PI));
      if(!s.reducedMotion)line(x,y,u,v,gold,4,.65);
      jewel(u,v,12);
    }
    const base=y+47;
    g.fillStyle(ink,.89).fillRoundedRect(x-31,base-7,62,14,6);
    for(let i=0;i<a.count;i++)g.fillStyle(i<a.caught?gold:0x797489)
      .fillCircle(x+(i-(a.count-1)/2)*13,base,4);
    line(x-27,base+9,x+27,base+9,ink,6);
    line(x-27,base+9,x-27+54*(1-clamp(a.age/a.span)),base+9,ivory,2);
  }
}
