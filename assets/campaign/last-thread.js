// A missed landing can spend a stored hourglass. Freeze travel, not the
// input or blade clock. Replace the thread on each transition so a Rewind
// frame can share it without inheriting the next input or its outcome.
const duration=.8;
const mint=0x83fff0,ivory=0xfff7d6,ink=0x10262f;
const clamp=t=>Math.max(0,Math.min(1,t));
const play=id=>window.GRIM_ACTION_AUDIO?.play(id);

export function offerThread(trail){
  const s=trail.s,p=s.player,end=p.crossingGapEnd;
  if(!s.campaign.lastThread||!p.focusReady||p.thread||end==null||p.threadTried===end||
    p.grounded||p.coyoteMs>0||p.velocityY<=0||p.hovering||s.graveRush||s.campaign.guardian)return;
  const gap=s.terrain.sectionAt(end-1);
  if(gap?.kind!=='gap'||p.x>end+14)return;
  // The terrain sweep can recover a near-top arrival on the next frame.
  // Even without gravity, the feet must be past that 28 px tolerance by
  // the far bank. Slower travel can only put them farther below the lip.
  const depth=p.y-gap.y1;
  if(depth<8||depth+p.velocityY*Math.max(0,end-p.x)/s.speed<=28)return;
  p.threadTried=end;
  p.thread={at:s.elapsed,end,x:p.x,depth,meters:Math.round((gap.start-s.startX)/window.GRIM_CONFIG.pxPerMeter)};
  p.bufferCutMs=0;
  play('thread-catch');
  trail.observe('Last Thread offered',p.thread.meters);
}

export function tickThread(trail){
  const s=trail.s,p=s.player,t=p.thread;
  if(!t)return;
  if(s.graveRush||p.grounded||p.hovering){delete p.thread;return;}
  if(t.cut!=null)return;
  if(t.queued&&p.attackCooldownMs<=0)s.attack();
  else if(t.swing!=null?p.attackMs<=0:!t.queued&&s.elapsed-t.at>=duration-1e-7){
    trail.observe('Let go of the thread',t.meters);
    delete p.thread;
  }
}

// Only a fresh Cut while hanging commits the charge. If the previous swing
// is recovering, keep the tap until the Scythe is available.
export function threadInput(s){
  const p=s.player,t=p.thread;
  if(!t||t.cut!=null||t.swing!=null)return;
  p.thread=p.attackCooldownMs>0?{...t,queued:true}:{...t,queued:false,swing:s.swingSequence+1};
}

export function cutThread(trail,hits){
  const s=trail.s,p=s.player,t=p.thread;
  if(t.swing!==s.swingSequence||!p.focusReady||t.cut!=null||
    !hits({x:t.x+58,y:p.y-135,width:48,height:112}))return;
  p.thread={...t,cut:s.elapsed};
  p.focusReady=false;
  p.threadSaves=(p.threadSaves||0)+1;
  p.jumpHeld=false;p.hoverPressKind='none';p.velocityY=-320;
  trail.observe('Cut back to the bank',t.meters);
  trail.syncButton();
  play('thread-lift');
  s.puff(t.x+82,p.y-t.depth-99,mint,9);
}

// The taut line reels the feet up and over the bank. Follow real travel,
// including Death's Delay. Leave touchdown to the ordinary swept landing.
// All Forest ravines have a flat runway extending 190 px beyond the rim.
export function rideThread(s){
  const p=s.player,t=p.thread;
  if(t.cut==null)return;
  const length=t.end+88-t.x,u=(p.x-t.x)/length;
  const height=Math.min(74,length*.64);
  p.y=s.terrain.anchorAt(t.end)+(1-u)*(t.depth-4*height*u);
  p.velocityY=(8*height*u-4*height-t.depth)*s.speed/length;
}

export function threadCue(t){
  if(t.cut!=null)return {text:'Last Thread · Heart saved'};
  if(t.swing!=null||t.queued)return {text:'Last Thread'};
  return {text:'Cut · Use Slow Time to escape',control:'attack'};
}

export function drawThread(s,g){
  const p=s.player,t=p.thread;
  const y=s.terrain.anchorAt(t.end),x=t.x+82,cy=y-99;
  const lifting=t.cut!=null;
  const u=lifting?clamp((p.x-t.x)/(t.end+88-t.x)):0;
  // Show the strand leading into the far bank and the loop under the boots.
  for(const [w,c] of [[6,ink],[2,mint]]){
    g.lineStyle(w,c,1-u).beginPath().moveTo(p.x-16,p.y-9);
    // The two ends recoil toward the boots and anchor after the snip.
    for(let i=1;i<=16;i++){
      const a=i/16,b=1-a;
      g.lineTo(b*b*(p.x-16)+2*a*b*(p.x+47)+a*a*(x-28*u),
        b*b*(p.y-9)+2*a*b*(p.y+33)+a*a*(cy+7+46*u));
    }
    g.strokePath().beginPath().moveTo(x+23*u,cy-7);
    for(let i=1;i<=16;i++){
      const a=i/16,b=1-a;
      g.lineTo(b*b*(x+23*u)+2*a*b*(x+47)+a*a*(t.end+61),
        b*b*(cy-7)+2*a*b*(cy-68)+a*a*y);
    }
    g.strokePath();
  }
  if(lifting){
    if(!s.reducedMotion){
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4,r=18+54*u,dx=Math.cos(a)*r,dy=Math.sin(a)*r;
        g.lineStyle(2,i%2?ivory:mint,(1-u)*.85).lineBetween(x+dx*.6,cy+dy*.6,x+dx,cy+dy);
      }
    }
    return;
  }
  const left=clamp(1-(s.elapsed-t.at)/duration);
  if(!s.reducedMotion){
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3+left*1.6,r=28+6*(i%2);
      g.fillStyle(mint,.72).fillCircle(x+Math.cos(a)*r,cy+Math.sin(a)*r,1.7);
    }
  }
  g.fillStyle(ink,.95).fillCircle(x,cy,24);
  g.lineStyle(2,mint,.55).strokeCircle(x,cy,23);
  if(left>0)g.lineStyle(4,ivory,1).beginPath().arc(x,cy,22,-Math.PI/2,2*Math.PI*left-Math.PI/2).strokePath();
  for(const sign of [-1,1]){
    g.lineStyle(2.6,mint,1).beginPath().moveTo(x-10,cy+sign*12)
      .lineTo(x+10,cy+sign*12).lineTo(x,cy).closePath().strokePath();
  }
  g.fillStyle(ivory,.96).fillTriangle(x-6,cy-9,x+6,cy-9,x,cy-1);
  g.fillTriangle(x-6,cy+10,x+6,cy+10,x,cy+6);
  g.lineStyle(3,ivory,1).lineBetween(x-15,cy+16,x+15,cy-16);
}
