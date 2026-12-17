// A standing cut springs the runner into the high lane. A tap during windup
// still jumps immediately. Only a real blade hit can turn that hop into a vault.
const windowSeconds=.22, flight=.48, thrust=1.08;
const gold=0xffcc62, ivory=0xfff7cb, bark=0x392023;
const clamp=t=>Math.max(0,Math.min(1,t));

export function vaultReady(s,a){
  return s.campaign.thornVault && a?.action==='cut' && a.vaultAt==null &&
    a.standingHit && s.elapsed-a.time<=windowSeconds+1e-7 && !s.graveRush;
}

export function vaultFlight(p){
  return p.thorn?.vaultAt!=null && !p.grounded && !p.airJumpUsed && !p.hovering &&
    p.jumpsUsed===1 && p.thorn.landedAt==null;
}

// Use the normal movement integrator and race clock. Keep the shorter
// approach on a branch so even an upgraded jump can land before the wind seed.
export function vaultPace(s,a,age=s.elapsed-a.vaultAt){
  const t=clamp(age/flight);
  // Death's Delay slows travel but not gravity. Keep enough horizontal
  // impulse to cross the leading lip before the feet descend.
  const carry=a.fork && !(s.player.slowMs>0) ? .39 : thrust;
  return 1+carry*4*t*(1-t);
}

export function vaultJump(trail){
  const s=trail.s,p=s.player,a=p.thorn;
  if(!s.campaign.thornVault||!a||p.airTuck||s.graveRush)return;
  if(!a.action&&p.attackMs>0&&p.rootSwing!==s.swingSequence){
    a.jumpSwing=s.swingSequence;
  }else if(vaultReady(s,a))launch(trail,a);
}

export function vaultContact(trail,a){
  const s=trail.s,p=s.player;
  const early=a.jumpSwing!=null&&a.jumpSwing===s.swingSequence&&!p.airJumpUsed&&!p.hovering&&p.jumpsUsed===1;
  if(!s.campaign.thornVault||(!p.grounded&&!early))return;
  a.standingHit=true;
  if(early)launch(trail,a);
}

function launch(trail,a){
  const s=trail.s,p=s.player,c=window.GRIM_CONFIG;
  const speed=-window.GRIM_META.jumpVelocity(c.jumpVelocity,s.runLoadout);
  // Recover only the missing vertical energy of a released hop. Holding
  // Jump through contact never adds a second jump on top of the first.
  const up=Math.max(0,s.terrain.anchorAt(p.x)-p.y-1);
  p.velocityY=-Math.sqrt(Math.max(0,speed*speed-2*c.gravity*up));
  a.vaultAt=s.elapsed;a.vaultX=p.x;
  p.vaults=(p.vaults||0)+1;
  if(!a.fork){
    // Move the original two high pickups onto the faster arc. The ordinary
    // pickup test commits the lane and the wallet, including through Rewind.
    const coins=s.coins.filter(coin=>coin.knot===a.x&&coin.lane==='high'&&!coin.taken);
    for(const [i,coin] of coins.entries()){
      // Integrate the same parabolic burst used by vaultPace. A tap
      // just before contact has already covered part of the climb.
      const seconds=(i ? .49 : .32)-up/speed;
      const t=clamp(seconds/flight);
      const mean=1+thrust*flight*(2*t*t-4*t*t*t/3)/seconds;
      coin.x=p.x+s.speed*trail.worldMs(seconds*1000)/1000*mean;
      coin.baseY=s.terrain.anchorAt(p.x);
      coin.offset=-(speed*speed/(2*c.gravity)+35);
    }
  }
  trail.observe('Thorn Vault');
  window.GRIM_ACTION_AUDIO?.play('thorn-vault');
  s.puff(p.x,p.y-4,gold,8);
}

export function drawVault(s,a,g){
  const p=s.player;
  if(vaultReady(s,a)&&p.grounded){
    const t=clamp((s.elapsed-a.time)/windowSeconds);
    const x=p.x+22,y=p.y-111-(s.reducedMotion?0:13*t);
    for(const offset of [0,10])for(const [width,color] of [[6,bark],[2.6,ivory]]){
      g.lineStyle(width,color,.98).beginPath().moveTo(x-10,y+offset+6)
        .lineTo(x,y+offset-2).lineTo(x+10,y+offset+6).strokePath();
    }
  }
  if(a.vaultAt==null)return;
  const t=clamp((s.elapsed-a.vaultAt)/.59);
  if(t<1&&!s.reducedMotion&&vaultFlight(p)){
    const y=s.terrain.anchorAt(a.vaultX)-4;
    // Two tapered ribbons spring from the takeoff point, curling up to the boots.
    for(const sign of [-1,1]){
      let x1=a.vaultX,y1=y;
      for(let i=1;i<=9;i++){
        const u=i/9,x=a.vaultX+(p.x-a.vaultX)*u;
        const h=y+(p.y-y)*u*(2-u)+sign*19*u*(1-u)*3;
        g.lineStyle(1+u*3,sign===1?gold:ivory,(1-t)*.84).lineBetween(x1,y1,x,h);
        x1=x;y1=h;
      }
    }
  }
  const landing=a.landedAt!=null;
  const age=landing?s.elapsed-a.landedAt:s.elapsed-a.vaultAt;
  if(age<.32){
    const x=landing?a.landedX:a.vaultX;
    const y=s.terrain.anchorAt(x)-(landing?a.landedHeight:0);
    const u=s.reducedMotion ? .4 : age/.32;
    for(let i=-3;i<=3;i++){
      const dx=i*(5+u*13),h=(4-Math.abs(i))*(2+u*10);
      g.fillStyle(i%2?gold:ivory,(1-age/.32)*(s.reducedFlashes ? .52 : .92))
        .fillTriangle(x+dx,y-h,x+dx*.62-3,y-h*.45,x+dx*.62+3,y-h*.45);
    }
  }
}
