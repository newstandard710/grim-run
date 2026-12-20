// A low strike trades the knot's high route for a short sprint. A rolling
// thorn gets pulled onto the blade for a second swing, as in the clearing.
// Keep all mutable state on the existing thorn / Guardian frame for Rewind.
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const red=0xff795a,light=0xffefb4,ink=0x36192a;
const sound=name=>window.GRIM_ACTION_AUDIO?.play('root-'+name);

// Contact, drawing and the second prompt use the same orbit. The root curls
// into reach and stays there long enough to stand up or stay in a slide.
export function recoil(s,age,dir=1){
  const p=s.player,t=ease(age/.36);
  return {x:p.x+dir*(91+25*(1-t)),y:p.y-42-25*4*t*(1-t)};
}

export function rootBox(s,q,dir=1){
  return {x:s.player.x+dir*(q.x-s.player.x)-20,y:q.y-20,width:40,height:40};
}

export function drawRoot(g,q,origin,lit,dir=1){
  const {x,y}=q,r=lit?19:15;
  if(origin){
    for(const [w,col] of [[5,ink],[2,red]]){
      g.lineStyle(w,col,.95).beginPath().moveTo(origin.x,origin.y)
        .lineTo(origin.x+dir*12,origin.y+12).lineTo(x-dir*13,y-8).lineTo(x,y).strokePath();
    }
  }
  // A rosette with a pale center and a split rim reads even in silhouette.
  g.fillStyle(ink,.93).fillCircle(x,y,r+2);
  for(let i=0;i<7;i++){
    const a=i*Math.PI*2/7-.86,dx=Math.cos(a),dy=Math.sin(a);
    const tipX=x+dx*r,tipY=y+dy*r;
    g.fillStyle(0xbc3941,1).fillTriangle(tipX,tipY,x+dx*6+dy*8,y+dy*6-dx*8,x,y);
    g.fillStyle(red,1).fillTriangle(tipX,tipY,x+dx*6-dy*6,y+dy*6+dx*6,x,y);
    g.fillStyle(0xffb86c,1).fillTriangle(tipX,tipY,x+dx*12-dy*3,y+dy*12+dx*3,x+dx*8,y+dy*8);
  }
  g.fillStyle(ink,1).fillCircle(x,y,7);
  g.fillStyle(light,1).fillCircle(x,y,lit?5:3);
  if(lit){
    g.lineStyle(2,light,1).strokeCircle(x,y,r+2);
    for(const d of [-1,1])g.fillTriangle(x+d*25,y,x+d*32,y-5,x+d*32,y+5);
  }
}

export function flare(s,g,x,y,t){
  if(t>=1)return;
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4+.38,d=s.reducedMotion?26:19+ease(t)*(32+16*(i%2));
    const u=Math.cos(a),v=Math.sin(a);
    g.fillStyle(i%2?red:light,1-t).fillTriangle(x+d*u,y+d*v,
      x+.46*d*u+3*v,y+.46*d*v-3*u,x+.46*d*u-3*v,y+.46*d*v+3*u);
  }
  if(!s.reducedFlashes)g.lineStyle(2,red,1-t).strokeCircle(x,y,12+28*t);
}

export class RootRush {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  // The short first two exits leave room for the first overhang and blue bell.
  end(a){
    return a.x+(a.practice?154:a.meters===294?276:357);
  }

  speed(a){
    const x=this.s.player.x;
    const burst=(start,end)=>ease((x-start)/46)*ease((end-x)/69);
    const first=burst(a.launch,a.paired?a.x+99:this.end(a));
    const next=a.chainX==null?0:burst(a.chainX,this.end(a));
    return 1+Math.max(1.05*first,1.5*next);
  }

  target(a){
    const s=this.s,p=s.player;
    if(a.action||!p.grounded||!p.sliding||s.graveRush||a.x<p.x-32||a.x-p.x>s.speed*.8)return;
    const x=a.x+34;
    return {x,y:s.terrain.anchorAt(x)-42};
  }

  ready(q){
    const s=this.s,p=s.player,dx=q.x-p.x;
    return p.attackCooldownMs<=0&&dx>30&&dx<=153+s.speed*this.trail.worldMs(140)/1000;
  }

  // A missed follow-up is safe. Leave the next bell's entire swing window
  // open even on Hard, with the ordinary 405 ms cooldown.
  limitX(a){return a.x+(a.meters===294?248:298);}

  live(a){
    const s=this.s;
    return a.paired&&!a.burr&&s.elapsed-a.time<.98&&s.player.x<this.limitX(a);
  }

  secondReady(a){
    const s=this.s,p=s.player;
    return p.grounded&&p.attackCooldownMs<=0&&s.elapsed-a.time<.78&&
      p.x+s.speed*this.trail.worldMs(166)/1000<this.limitX(a);
  }

  cut(a,hits){
    const s=this.s,p=s.player;
    if(s.graveRush||!p.grounded)return;
    if(a.action==='rush'){
      if(!this.live(a)||s.swingSequence===a.swing||s.elapsed-a.time<.25)return;
      const q=recoil(s,s.elapsed-a.time);
      if(!hits(rootBox(s,q)))return;
      a.chainX=p.x;a.burr='broken';a.breakAt=s.elapsed;
      p.rootChains=(p.rootChains||0)+1;
      this.trail.observe('Root Rush · second cut');
      this.burst(q);
      this.trail.bite.hit(q);
      if(s.campaign.manualFocus)this.trail.bank();
      return;
    }
    const q=this.target(a);
    if(!q||!hits(rootBox(s,q)))return;
    a.action='rush';a.launch=p.x;a.time=s.elapsed;a.swing=s.swingSequence;
    p.rootDashes=(p.rootDashes||0)+1;
    p.snareCuts=(p.snareCuts||0)+1;
    // Replace the choice of Gold lanes with one low pickup. Never grant
    // direct currency or open a second reward on a canopy fork.
    const x=p.x+82;
    s.coins.push({x,baseY:s.terrain.anchorAt(x),offset:-28,kind:'thorn',knot:a.x,lane:'low',taken:false});
    this.trail.observe('Root Rush');
    sound('rush');
    this.trail.bite.hit(q);
    s.puff(q.x,q.y,red,10);
  }

  burst(q){
    this.s.puff(q.x,q.y,red,14);
    sound('burst');
  }

  resolve(a){
    if(a.paired&&!a.burr&&!this.live(a)){
      a.burr='shed';a.breakAt=this.s.elapsed;
      this.trail.observe('Root Rush · seed lost');
    }
  }

  cue(a){
    const s=this.s,p=s.player;
    if(a.action==='rush'){
      if(this.live(a)){
        if(this.secondReady(a))
          return {text:'Cut again for speed',control:'attack'};
        return {text:'Root Rush'};
      }
      if(a.chainX!=null&&p.x<this.end(a))return {text:'Double cut · Root Rush'};
      if(p.x<a.x+100)return {text:'Root Rush'};
      return;
    }
    const q=this.target(a);
    if(q&&this.ready(q))return {text:'Keep sliding · Cut now',control:'attack'};
  }

  draw(a,g){
    const s=this.s,p=s.player,q=this.target(a);
    if(q)drawRoot(g,q,this.trail.knot(a),this.ready(q));
    if(a.action!=='rush')return;
    const t=s.elapsed-a.time;
    const x=p.x,y=p.y-24;
    if(t<.31)flare(s,g,a.x+34,s.terrain.anchorAt(a.x+34)-42,t/.31);
    if(this.live(a)){
      const seed=recoil(s,t),roll=this.trail.roller(a),u=ease(t/.25);
      seed.x+=(roll.x-seed.x)*(1-u);seed.y+=(roll.y-seed.y)*(1-u);
      drawRoot(g,seed,{x:x+23,y},this.secondReady(a));
    }else if(a.breakAt!=null)flare(s,g,x+91,y-18,(s.elapsed-a.breakAt)/.29);
    if(s.reducedMotion)return;
    const power=this.speed(a)-1;
    if(power<.04)return;
    for(let i=0;i<5;i++){
      const dx=28+((s.elapsed*220+i*37)%79),h=y-21+i*10;
      g.lineStyle(i%2?2:3,i%2?light:red,Math.min(.84,power*.84))
        .lineBetween(x-dx-41,h+4,x-dx+6,h);
    }
    g.lineStyle(3,light,Math.min(.9,power)).beginPath().arc(x,y,42,-.81,.76).strokePath();
  }
}
