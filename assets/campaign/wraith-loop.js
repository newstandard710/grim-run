// A broken mask scatters small wraiths. The boots draw the top of the
// snare and the forest floor closes the bottom. A Cut drops the far edge
// straight down where it was pressed, even if the jump continues.
const packs=[
  [{x:78,h:70}],
  [{x:25,h:16},{x:55,h:16},{x:59,h:102,thorn:true}],
  [{x:32,h:28},{x:65,h:79},{x:99,h:47},{x:157,h:24,thorn:true}]
];
const ink=0x161128,cream=0xfff7df,lilac=0xdebcff,gold=0xffc342,red=0xff425d;
const invitation=1.5;
const clamp=t=>Math.max(0,Math.min(1,t));
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);

// The trail moves only to the right. Test the target's center against
// the swept edge, including low hops that move past it between frames.
function inside(path,x,h){
  if(x<0)return false;
  for(let i=1;i<path.length;i++){
    const [u,a]=path[i-1],[v,b]=path[i];
    if(x<=v)return h<=a+(b-a)*(x-u)/(v-u);
  }
  return false;
}

export class WraithLoop {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  offer(wraith){
    const s=this.s,p=s.player;
    if(!s.campaign.wraithLoop||!p.grounded||p.hp<=0||p.wraithLoop)return;
    // The double still needs the original forward swing.
    if(wraith.double&&wraith.hit==null)return;
    const row=wraith.hit!=null?2:wraith.low?1:0;
    p.wraithLoop={row,at:s.elapsed,m:wraith.m};
    this.trail.observe('Wraith Loop offered',wraith.m);
  }

  jump(){
    const s=this.s,p=s.player,a=p.wraithLoop;
    if(a.path||s.graveRush)return;
    p.wraithLoop={...a,start:p.x,path:[[0,0]],caught:0};
    play('thread-lift');
    this.trail.observe('Wraith Loop jump',a.m);
  }

  speed(){
    const s=this.s,p=s.player,a=p.wraithLoop;
    // Let the fragments keep pace until takeoff. The arc follows the
    // jump clock through Death's Delay, like the vine dismount.
    if(!a.path)return .08;
    const rate=p.slowMs>0?s.powerManager.slowEffect().multiplier:1;
    // Leave a landing strip before the 502 m knot even on a late, high miss.
    const pace=a.row===2?232:a.torn?88:190;
    return pace/(rate*s.speed);
  }

  cut(){
    const s=this.s,p=s.player,a=p.wraithLoop;
    if(!a.path){delete p.wraithLoop;return;} // A second ground swing resumes the run.
    if(a.closed!=null||p.grounded)return;
    // Save the edge on the input frame. Pay on the next simulation step
    // so all Gold goes through the regular collectible and Rewind paths.
    p.wraithLoop={...a,closed:s.elapsed};
    this.trail.observe('Wraith Loop cut',a.m);
  }

  tick(){
    const s=this.s,p=s.player,a=p.wraithLoop;
    if(s.graveRush||s.campaign.guardian||p.hp<=0){delete p.wraithLoop;return;}
    if(!a.path){
      if(s.elapsed-a.at>=invitation||!p.grounded)delete p.wraithLoop;
      return;
    }
    if(a.paid!=null){
      if(s.elapsed-a.closed>=.36)delete p.wraithLoop;
      return;
    }
    if(a.closed!=null)return this.finish(a);

    // Replace each sample instead of extending an earlier Rewind frame.
    // Heights are relative to terrain, so the same path survives rotation.
    const x=p.x-a.start,h=Math.max(0,s.terrain.anchorAt(p.x)-p.y);
    const path=x>a.path.at(-1)[0]?[...a.path,[x,h]]:a.path;
    const pack=packs[a.row];
    const trapped=pack.filter(q=>inside(path,q.x,q.h));
    const torn=trapped.some(q=>q.thorn);
    const caught=trapped.length-Number(torn);
    // One earned beat to see the final thorn and bring the blade down.
    const next=p.wraithLoop={...a,path,caught,torn,focus:a.row===2&&caught===3};
    if(caught>a.caught&&!torn)play('bounce-'+caught);
    // A wing extension can carry the player beyond the whole pack.
    if(torn||p.grounded||x>pack.at(-1).x+92)this.finish({...next,closed:s.elapsed});
  }

  finish(a){
    const s=this.s,p=s.player,paid=a.torn?0:a.caught;
    p.wraithLoop={...a,paid,focus:false};
    for(let i=0;i<paid;i++)
      s.coins.push({kind:'loop',x:p.x,baseY:p.y,offset:-34,taken:false});
    // Sweep in an ordinary trail coin enclosed under a high jump too.
    // Move the existing coin so it cannot also be collected on landing.
    if(paid)for(const c of s.coins){
      if(!c.taken&&c.kind==='free'&&inside(a.path,c.x-a.start,s.terrain.anchorAt(c.x)-c.baseY-c.offset)){
        c.x=p.x;c.baseY=p.y;
      }
    }
    if(paid)p.loopGold=(p.loopGold||0)+paid;
    const result=paid?'Wraith Loop · +'+paid+' Gold':a.torn?'Thorn broke the loop':'Masks escaped';
    this.trail.observe(result,a.m);
    s.trailCounter(paid?'lash-hit':a.torn?'lash-break':'flock-miss',result);
  }

  cue(){
    const a=this.s.player.wraithLoop;
    if(a.closed!=null)return;
    if(!a.path)return {
      text:['Hold Jump over the mask','Tap Jump for a low loop','Hold Jump, then Cut'][a.row],
      option:['Land to close the loop','Keep red outside','Close before the thorn'][a.row],
      control:'jump',priority:true
    };
    if(a.focus)return {text:'Cut to close the loop',option:'All three inside',control:'attack',priority:true};
    return {text:['Land to close the loop','Keep the thorn outside','Cut before the thorn'][a.row],
      option:a.caught+' of '+(a.row+1)+' inside',priority:true};
  }

  draw(g){
    const s=this.s,p=s.player,a=p.wraithLoop;
    const done=a.closed!=null,t=done?clamp((s.elapsed-a.closed)/.36):0;
    const origin=a.start??p.x,ground=x=>s.terrain.anchorAt(x);
    const color=a.torn?red:a.focus||a.paid?gold:lilac,fade=1-t;
    if(a.path){
      const edges=a.path.map(([dx,h])=>{
        const x=origin+dx,v=ground(x);
        return {x,y:v-h,v};
      });
      g.fillStyle(color,(done ? .34 : .17)*fade);
      for(let i=1;i<edges.length;i++){
        const l=edges[i-1],r=edges[i];
        g.fillTriangle(l.x,l.y,l.x,l.v,r.x,r.y).fillTriangle(r.x,r.y,l.x,l.v,r.x,r.v);
      }
      for(const [width,c] of [[5,ink],[2.5,color]]){
        g.lineStyle(width,c,fade).beginPath().moveTo(origin,edges[0].v);
        for(const {x,y} of edges)g.lineTo(x,y);
        g.moveTo(origin,edges[0].v);
        for(const {x,v} of edges)g.lineTo(x,v);
        g.strokePath();
      }
      const {x,y,v}=edges.at(-1);
      if(done||a.focus){
        for(const [width,c] of [[8,ink],[5,color],[2,cream]])
          g.lineStyle(width,c,fade*(done?1:.7)).lineBetween(x,y,x,v);
        if(done&&!s.reducedMotion)g.lineStyle(3,color,fade).strokeEllipse(x,v,12+74*t,5+18*t);
      }
    }else{
      const left=clamp(1-(s.elapsed-a.at)/invitation);
      const x=p.x+18,y=ground(x)+10;
      g.lineStyle(5,ink,1).lineBetween(x,y,x+100,y).lineStyle(2.5,lilac,1).lineBetween(x,y,x+100*left,y);
    }
    for(const q of packs[a.row]){
      const x=origin+q.x,y=ground(x)-q.h;
      const hit=a.path&&inside(a.path,q.x,q.h);
      if(q.thorn){
        thorn(g,x,y,fade,hit);
        continue;
      }
      if(done&&hit&&!a.torn){
        // The snare pulls its catch into the blade.
        const k=s.reducedMotion?0:1-(1-t)**3;
        const u=x+(p.x-x)*k,v=y+(p.y-39-y)*k;
        g.fillStyle(gold,fade).fillCircle(u,v,10).fillStyle(cream,fade).fillCircle(u-2,v-2,5);
      }else{
        // Scatter from the actual strike. Pin the pack immediately on
        // takeoff, so even a jump buffered through hit stop is accurate.
        const w=p.wraith;
        const k=!s.reducedMotion&&!a.path&&w?.done!=null?clamp(1-(s.elapsed-a.at)/.28):0;
        const rise=s.reducedMotion?0:done?45*t*t:70*4*k*(1-k);
        mask(g,k?x+(p.x+w.dx-x)*k:x,k?y+(ground(p.x)-w.height-y)*k-rise:y-rise,hit,fade);
      }
    }
  }
}

function mask(g,x,y,hit,alpha){
  const tint=hit?gold:lilac;
  g.fillStyle(ink,alpha).fillCircle(x,y,14);
  g.lineStyle(2,tint,alpha).strokeCircle(x,y,12);
  for(const d of [-1,1]){
    g.fillStyle(ink,alpha).fillTriangle(x,y-6,x+d*14,y-17,x+d*11,y+5);
    g.fillStyle(cream,alpha).fillTriangle(x,y-4,x+d*11,y-12,x+d*7,y+6)
      .fillTriangle(x,y-4,x+d*7,y+6,x,y+10);
    g.fillStyle(ink,alpha).fillTriangle(x+d,y+2,x+d*8,y-2,x+d*5,y+4);
  }
  if(hit)g.lineStyle(2,gold,alpha).strokeCircle(x,y,15);
}

function thorn(g,x,y,alpha,hit){
  for(let i=0;i<8;i++){
    const angle=Math.PI*i/4,c=Math.cos(angle),s=Math.sin(angle);
    for(const [r,w,tint] of [[20,7,ink],[16,4,red]])
      g.fillStyle(tint,alpha).fillTriangle(x+r*c,y+r*s,x+w*(c-s),y+w*(s+c),x+w*(c+s),y+w*(s-c));
  }
  g.fillStyle(hit?red:ink,alpha).fillCircle(x,y,9);
  for(const d of [-1,1])g.lineStyle(2.5,cream,alpha).lineBetween(x-4,y-4*d,x+4,y+4*d);
}
