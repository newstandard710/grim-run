// Distance is the clock for both the owl and its burr. A downstroke adds
// range to a live bounce. It can't steer the drop or rescue a spent bounce.
// The longest hop stays visible on a 344 px phone as the second pod breaks.
const short=7,long=12;
const pods={417:[426],1041:[1051,1051+long],1895:[1905,1905+short,1905+short+long]};
const reach=7, radius=2, fall=4.25, hop=6, gustEnd=4.5;
const ink=0x16162a,mint=0x80ffe0,ivory=0xfff6d9,plum=0xab73df,gold=0xffbe39,coral=0xff6455;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const play=id=>window.GRIM_ACTION_AUDIO?.play(id);
const at=(s,m)=>s.startX+m*window.GRIM_CONFIG.pxPerMeter;
const lit=(m,target)=>Math.abs(m-target)<=radius;
const blown=a=>a.gust!=null;
const open=(a,m)=>a.hits>0&&!blown(a)&&m-a.start<=gustEnd;
const contact=a=>a.start+(!a.hits?fall:blown(a)?9:hop);
const mark=a=>a.from+(!a.hits?reach:blown(a)?long:short);

// Keep position continuous on the frame Jump is pressed. The wingbeat
// pushes the burr forward and lifts it back into the air as the arc widens.
export function flight(a,m){
  if(!a.hits){
    const u=clamp((m-a.start)/fall);
    return {m:a.from+2+(reach-2)*u,h:a.height*(1-u*u)};
  }
  const t=m-a.start;
  let u=clamp(t/hop);
  if(blown(a)&&m>=a.gust){
    const v=clamp((m-a.gust)/(contact(a)-a.gust));
    u=(a.gust-a.start)/hop*(1-v)+v;
    const lift=4*v*(1-v);
    return {m:a.from+short*u+(long-short)*v,h:56*4*u*(1-u)+30*lift};
  }
  return {m:a.from+short*u,h:56*4*u*(1-u)};
}

export class BurrSkip {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  // A quick tap still takes the feather route. The choice closes once
  // the player flaps or lets go, even if they press Cut again later.
  load(){
    const s=this.s,p=s.player,o=p.owl;
    if(o.loadAt==null)return;
    if(o.flap!=null||!s.ui.cutting||p.holdSlide){
      p.owl={...o,loadAt:null};return;
    }
    if(s.elapsed<o.loadAt)return;
    p.owl={...o,loadAt:null,skip:{rise:s.distance,hits:0}};
    this.trail.observe('Burr Skip',o.perch);
    play('boulder-roll');
  }

  landing(o){return o.skip.cross?1984:o.rings.at(-1)+8;}

  height(o,m){
    const a=o.skip;
    const end=this.landing(o);
    return (24*ease((m-o.from)/4)+90*ease((m-a.rise)/3))*ease((end-m)/10);
  }

  speed(o){
    const a=o.skip;
    if(a.done==null)return .25;
    const end=this.landing(o);
    return a.hits?1+(a.cross ? .85 : .55)*ease((end-this.s.distance)/12):1;
  }

  drop(){
    const s=this.s,p=s.player,o=p.owl,a=o.skip;
    if(a.start!=null||a.done!=null)return;
    p.owl={...o,skip:{...a,start:s.distance,from:s.distance,
      height:Math.max(0,this.height(o,s.distance)-40)}};
    play('wing-fold');
  }

  flap(){
    const s=this.s,p=s.player,o=p.owl,a=o.skip;
    if(a.done!=null||!open(a,s.distance))return;
    p.owl={...o,skip:{...a,gust:s.distance}};
    this.trail.observe('Wing gust',o.perch);
    play('raven-hover');
  }

  step(){
    const s=this.s,p=s.player,o=p.owl,a=o.skip,m=s.distance,targets=pods[o.perch];
    if(a.done!=null)return;
    if(a.start==null){
      if(m+reach>targets[0]+radius){
        p.owl={...o,skip:{...a,done:m}};
        this.trail.observe('Burr held too long',o.perch);
        play('wing-fold');
      }else if(!a.ready&&lit(m+reach,targets[0])){
        p.owl={...o,skip:{...a,ready:true}};
        play('braid-cross');
      }
      return;
    }
    if(m<contact(a))return;
    // Split at the exact instant of impact, including on a long frame.
    // Replace both records so a rewind across this pickup keeps its old arc.
    const x=mark(a),target=targets[a.hits],hit=lit(x,target);
    const hits=a.hits+Number(hit),cross=hits===3;
    const next={...a,hits,start:contact(a),from:x,gust:null,impact:s.elapsed,miss:!hit,cross};
    if(!hit||hits===targets.length)next.done=next.start;
    p.owl={...o,skip:next};
    this.trail.observe(hit?'Pod broken':'Burr missed',target);
    if(!hit){play('anvil-glance');return;}
    p.skipGold=(p.skipGold||0)+1;
    s.coins.push({x:p.x,baseY:p.y,offset:s.lowProfile?-16:-43,kind:'burr',taken:false});
    play(cross?'flock-clear':'boulder-break');
    const px=at(s,target);
    if(!s.reducedMotion)s.puff(px,s.terrain.anchorAt(px)-25,gold,10);
  }

  cue(o){
    const s=this.s,a=o.skip,m=s.distance,targets=pods[o.perch];
    if(a.done!=null)return {text:a.cross?'Triple · Fly over the gap':
      a.miss?'Burr missed':a.hits?'Burr Skip ×'+a.hits:'Burr held too long'};
    if(a.start==null){
      const ready=lit(m+reach,targets[0]),verb=s.ui.cutting?'Release':'Tap';
      return {text:verb+' Cut '+(ready?'now':'on gold'),control:ready?'attack':''};
    }
    if(!a.hits)return {text:'Burr falling'};
    if(blown(a))return {text:'Long bounce'};
    if(lit(mark(a),targets[a.hits]))return {text:'Short bounce · wait'};
    if(open(a,m))return {text:'Jump for a long bounce',control:'jump'};
    return {text:'Short bounce'};
  }

  draw(g,o){
    const s=this.s,a=o.skip,m=s.distance,targets=pods[o.perch];
    const aim=a.start==null,active=a.done==null;
    const dest=aim?m+reach:mark(a);
    const ready=active&&lit(dest,targets[a.hits]);
    for(let i=a.hits;i<targets.length;i++){
      const x=at(s,targets[i]);
      if(x-s.player.x>s.width+32)break;
      pod(g,x,s.terrain.anchorAt(x)-23,ready&&i===a.hits);
    }
    if(a.impact!=null&&s.elapsed-a.impact<.35){
      const x=at(s,a.miss?a.from:targets[a.hits-1]),y=s.terrain.anchorAt(x)-23;
      const t=(s.elapsed-a.impact)/.35;
      if(!s.reducedFlashes)g.lineStyle(3,a.miss?coral:ivory,1-t).strokeCircle(x,y,21+21*t);
      for(let i=-2;i<=2;i++){
        const cx=x+i*(s.reducedMotion?9:21*t),cy=y-(s.reducedMotion?19:4*t*(1-t)*(55-10*Math.abs(i)));
        g.fillStyle(a.miss?coral:i%2?gold:ivory,1-t).fillTriangle(cx-6,cy,cx+4,cy-9,cx+6,cy+5);
      }
    }
    if(!active){
      if(a.hits&&!s.reducedMotion){
        const x=s.player.x,y=s.player.y;
        for(let i=-1;i<=1;i++){
          const length=30+16*Math.cos(s.elapsed*14+i*2);
          g.fillStyle(i?gold:ivory,.86).fillTriangle(x-27,y+12*i,x-51,y+12*i+4,x-57-length,y+12*i+1);
        }
      }
      return;
    }
    const path=aim?{from:m,start:m,hits:0,height:Math.max(0,this.height(o,m)-40)}:a;
    const point=t=>{
      const q=flight(path,t),x=at(s,q.m);
      return {x,y:s.terrain.anchorAt(x)-23-q.h};
    };
    const color=ready?gold:mint;
    for(let i=1;i<=9;i++){
      const {x,y}=point(m+(contact(path)-m)*i/10);
      g.fillStyle(ink,.88).fillCircle(x,y,3.7).fillStyle(color,1).fillCircle(x,y,2);
    }
    const x=at(s,dest),y=s.terrain.anchorAt(x)-23;
    for(const [width,c] of [[6,ink],[2.5,color]]){
      g.lineStyle(width,c,1).strokeEllipse(x,y+19,48,12);
      g.beginPath().moveTo(x-7,y-35).lineTo(x,y-28).lineTo(x+7,y-35).strokePath();
    }
    const q=point(m);
    if(blown(a)&&!s.reducedMotion){
      for(let i=-1;i<=1;i++)g.lineStyle(2,mint,.9).lineBetween(q.x-45,q.y+i*8,q.x-14,q.y+i*6);
    }
    g.fillStyle(ink,1).fillCircle(q.x,q.y,16).lineStyle(2,color,1).strokeCircle(q.x,q.y,16);
    this.trail.sprite('skip-burr','burr',q.x,q.y,32,s.reducedMotion?0:(m-path.start)*44,15.2);
  }
}

function pod(g,x,y,lit){
  const shell=lit?gold:plum;
  for(const d of [-1,1]){
    g.fillStyle(ink,1).fillTriangle(x,y+22,x+d*26,y+20,x+d*30,y+4);
    g.fillStyle(mint,1).fillTriangle(x+d*9,y+19,x+d*22,y+17,x+d*26,y+10);
    g.fillStyle(ink,1).fillTriangle(x,y,x+d*22,y-25,x+d*20,y+4);
    g.fillStyle(coral,1).fillTriangle(x+d*8,y-5,x+d*18,y-18,x+d*16,y);
  }
  g.fillStyle(ink,1).fillCircle(x,y,21).fillStyle(shell,1).fillCircle(x,y,17);
  g.fillStyle(ink,1).fillEllipse(x,y+3,31,17);
  for(const d of [-1,1])g.fillStyle(ivory,1).fillTriangle(x+d*3,y+3,x+d*12,y-2,x+d*9,y+6);
  g.fillStyle(gold,1).fillTriangle(x-7,y-16,x+7,y-16,x,y-7);
  if(lit)g.lineStyle(2,gold,1).strokeCircle(x,y,25);
}
