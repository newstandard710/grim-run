// A shadow races in the same world clock as the stag. One tick is one
// metre at unboosted speed. Slowing the world slows both competitors.
// The flag result uses exact crossing fractions, never sampled positions.
const digits='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const stride=2, clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const mix=(a,b,t)=>a+(b-a)*t;
export const meters=n=>(n/10).toFixed(1)+' m';
export const margin=n=>(n>0?'+':'')+meters(n);
export const total=legs=>legs.reduce((n,l)=>n+l.gain,0);
const frames=(length,gain)=>Math.floor((length-gain/10)/stride)+1;

export function validShadow(legs,sprints){
  return Array.isArray(legs)&&legs.length===sprints.length&&sprints.every(({start,finish},i)=>{
    const l=legs[i];
    return Number.isInteger(l?.gain)&&l.gain>=0&&l.gain<10*(finish-start)&&
      typeof l.tape==='string'&&l.tape.length===4*frames(finish-start,l.gain)&&
      /^[\w-]+$/.test(l.tape);
  });
}

function pose(s){
  const p=s.player;
  if(s.lowProfile)return p.attackMs>0?8:7;
  if(p.attackMs>0)return 3+clamp(Math.floor(4*(1-p.attackMs/window.GRIM_CONFIG.attackDurationMs)),0,3);
  return p.grounded?0:p.velocityY<0?1:2;
}

// Four printable characters per sample. Gain in twentieths of a metre,
// relative foot height and action. No absolute screen coordinates or input IDs.
function pack(gain,height,action){
  const n=clamp(Math.round(gain*20),0,4095);
  return digits[n>>6]+digits[n&63]+digits[clamp(Math.round(height/4)+6,0,63)]+digits[action];
}

function point(tape,i){
  const j=i*4;
  return {gain:(digits.indexOf(tape[j])*64+digits.indexOf(tape[j+1]))/20,
    height:4*(digits.indexOf(tape[j+2])-6),pose:digits.indexOf(tape[j+3])};
}

export function playback(leg,clock,length){
  const t=Math.max(0,clock),last=leg.tape.length/4-1;
  const i=Math.min(last,Math.floor(t/stride)),a=point(leg.tape,i);
  const b=i<last?point(leg.tape,i+1):{...a,gain:leg.gain/10};
  const end=i<last?(i+1)*stride:length-leg.gain/10;
  const f=end>i*stride?clamp((t-i*stride)/(end-i*stride),0,1):1;
  return {gain:mix(a.gain,b.gain,f),height:mix(a.height,b.height,f),pose:f<.5?a.pose:b.pose};
}

// Keep a single tape per attempt, outside the eight-second Rewind ring.
// Each frame owns the clock, gain and write cursor. When play branches the
// next sample replaces the abandoned future, even after a mid-Rewind reload.
export function recordStep(s,a,leg,from,to,ordinary){
  if(to<=from)return;
  const left=Math.max(leg.start,from),right=Math.min(leg.finish,to);
  if(right<=left)return;
  const book=s.campaign.recording,slot=book[a.index]??={tape:''};
  const before=a.gain||0,prev=a.clock||0;
  const gain=before+(right-left)*Math.max(0,1-ordinary/(to-from));
  // Displacement during a fall or revival confers no boost.
  const clock=right-leg.start-gain;
  const height=s.terrain.anchorAt(s.player.x)-s.player.y;
  let cursor=a.cursor||0;
  const done=to>=leg.finish;
  const ticks=Math.round(gain*10);
  const count=done?frames(leg.finish-leg.start,ticks):Math.floor(clock/stride)+1;
  if(count>cursor){
    let tail='';
    const action=pose(s);
    while(cursor<count){
      const t=clamp((cursor++*stride-prev)/Math.max(.000001,clock-prev),0,1);
      tail+=pack(mix(before,gain,t),mix(a.height??height,height,t),action);
    }
    slot.tape=slot.tape.slice(0,(a.cursor||0)*4)+tail;
  }
  if(done){
    slot.gain=ticks;
    slot.tape=slot.tape.slice(0,count*4);
    a.banked=(a.banked||0)+ticks;
  }
  a.cursor=count;a.height=height;a.clock=clock;a.gain=gain;
  const target=s.campaign.shadow?.[a.index];
  if(!target)return;
  if(done){
    a.diff=ticks-target.gain;
    a.lead=a.diff/10;
    a.deltas=(a.deltas?a.deltas+',':'')+a.diff;
  }else{
    a.lead=gain-playback(target,clock,leg.finish-leg.start).gain;
  }
}

export function shadowResult(a){
  if(!a.finished)return 'First sprint unfinished';
  const d=a.deltas.split(',').map(Number),delta=d.reduce((n,v)=>n+v,0);
  const result=a.finished<3?'Shadow after '+a.finished:
    delta>0?'Shadow beaten':delta<0?'Shadow ahead':'Shadow tied';
  return result+' · '+margin(delta);
}

// Reuse verified, registered Reaper paintings. A small violet atlas keeps
// transparency and tint equivalent in Canvas and WebGL. The distant lane is
// decorative, with no physics, collisions or extra pickups.
const key='forest-shadow';
const tint=0xdab1ff;
export function shadowAtlas(s){
  if(s.textures.exists(key))return true;
  const art=window.GRIM_VISUALS;
  if(!art?.V2_REAPER)return false;
  const names=[...art.V2_REAPER_RUN,'jump','fall',...art.V2_REAPER_SWING,'slide'];
  const first=names.find(n=>s.visuals?.reaperPoseSprites[n]);
  if(!first)return false;
  const w=152,h=112,texture=s.textures.createCanvas(key,w*4,h*4),ctx=texture.context;
  names.forEach((name,i)=>{
    const meta=art.V2_REAPER[s.visuals.reaperPoseSprites[name]?name:first];
    const img=s.textures.get(meta.key).getSourceImage(),k=meta.scale*.57;
    const x=(i%4)*w,y=Math.floor(i/4)*h;
    ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
    ctx.drawImage(img,x+74-k*meta.anchor[0],y+102-k*meta.anchor[1],img.width*k,img.height*k);
    ctx.restore();texture.add(i,0,x,y,w,h);
  });
  ctx.globalCompositeOperation='source-atop';ctx.fillStyle='rgba(174,106,255,.62)';
  ctx.fillRect(0,0,w*4,h*4);
  ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.67;ctx.drawImage(texture.canvas,0,0);
  texture.refresh();
  return true;
}

export function drawShadow(race,g,a,leg,alpha){
  const s=race.s,p=s.player;
  if(alpha<=0){race.echo?.setVisible(false);return;}
  const q=playback(s.campaign.shadow[a.index],a.clock,leg.finish-leg.start);
  const span=a.lead>0?Math.min(124,s.width*.17):Math.min(255,s.width*.43);
  const x=p.x-span*Math.tanh(a.lead*9/span);
  const floor=s.terrain.anchorAt(p.x)-Math.min(130,s.height*.32);
  const y=floor-clamp(q.height*.53,-8,Math.min(85,s.height*.14));
  const dist=(a.clock+q.gain)*window.GRIM_CONFIG.pxPerMeter;
  const slide=q.pose>=7;
  const frame=slide?14:q.pose?7+q.pose:s.reducedMotion?2:Math.floor(dist/24)%8;
  g.fillStyle(0x281744,.58*alpha).fillEllipse(x,floor+2,74,8);
  g.fillStyle(tint,.85*alpha).fillEllipse(x,floor,57,3);
  if(!s.reducedMotion)for(let i=0;i<8;i++){
    const f=(dist/126+i*.38196)%1;
    g.fillStyle(i%2?tint:0xffe4ff,alpha*(1-f)).fillCircle(x-15-f*69,y-(slide?7:18)-9*Math.sin(i+f*4),2-f);
  }
  if(shadowAtlas(s)){
    const body=race.echo??=s.add.image(x,y,key,frame).setOrigin(74/152,102/112).setDepth(9.7);
    body.setVisible(true).setPosition(x,y).setFrame(frame).setAlpha(.88*alpha);
  }else{
    g.fillStyle(tint,alpha).fillTriangle(x-16,y,x,y-40,x+16,y);
  }
  if(q.pose===8||q.pose>=3&&!slide){
    const cy=y-(slide?11:37);
    g.lineStyle(2.5,0xffeaff,.9*alpha).beginPath().arc(x,cy,slide?32:48,-1.75,.3).strokePath();
  }
}
