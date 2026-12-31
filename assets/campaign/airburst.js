// Work in barrel coordinates. The sight, moving targets and damage test
// share this space even if the screen rotates while a shell is in flight.
const mount=360, aimTime=5200, flight=2000, impact=470;
const ink=0x211826, copper=0xcf7543, coal=0x564054, fire=0xff5428;
const gold=0xffcf52, mint=0x79ffdf, white=0xfff3d0;
const radius=35;
const clamp=t=>Math.min(1,Math.max(0,t));
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);
// Dwell at either end, then sweep back so a player can correct an overshoot.
const rise=a=>30+80*clamp(1.25-Math.abs(a.charge%3000-1500)/1200);
const arc=(a,t)=>({x:180*t,y:rise(a)*4*t*(1-t)});
const clusters=[[],[[0,0]],[[-16,0],[16,0]],[[-17,-10],[17,-10],[0,17]],
  [[-18,0],[18,0],[0,-18],[0,18]]];

// Aiming previews the burst at the apex. After launch the ring belongs
// to the shell itself. Only the centers inside it at the tap count.
export function sight(a){
  const t=a.shot==null?.5:clamp(a.shot/flight),shell=arc(a,t);
  const drift=a.n>=3?15*Math.sin((t-.5)*Math.PI*2):0;
  const targets=clusters[a.n].map(([dx,dy])=>{
    const x=90+dx+drift,y=a.row+dy;
    return {x,y,lit:Math.hypot(x-shell.x,y-shell.y)<=radius};
  });
  return {shell,targets,hits:targets.filter(v=>v.lit).length};
}

export class Airburst {
  constructor(fight){this.fight=fight;this.s=fight.scene;}

  offer(){
    const s=this.s,p=s.player,b=s.campaign.guardian;
    if(!s.campaign.airburst||p.grounded||!p.jumpsUsed||p.airTuck||p.holdSlide||
      p.slab||p.attackMs>0||p.stackEdge!=null||s.graveRush||!s.gunUnlocked||s.gunCooldownMs>0)return;
    let left,right,n,row;
    if(b){
      if(!b.causeway||b.double&&!b.slab||b.brace==='cut'||!['mark','break'].includes(b.phase)||
        b.left-p.x>160||p.y>this.fight.floor())return;
      left=b.left;right=b.right;n=s.campaign.hard?4:3;row=b.pass%2?30:110;
    }else{
      const gap=s.terrain.nextOpenGap(p.x,p.x+s.speed*1.1);
      if(!gap||p.y>gap.y0)return;
      left=gap.start;right=gap.end;
      const marks=[...s.forestRoute.slabs.keys()];
      n=left===marks[0]?1:left===marks[1]?2:left===marks.at(-1)?3:0;
      if(!n)return;
      row=[0,30,110,70][n];
    }
    if(p.x<=left+(right-left)*.35)return {left,right,boss:!!b,n,row};
  }

  shoot(){
    const entry=this.offer();
    if(!entry)return false;
    const s=this.s,p=s.player,{left,right,boss,n,row}=entry;
    p.slab={left,right,boss,burst:{n,row,x:p.x,y:p.y,ms:0,charge:0}};
    Object.assign(p,{grounded:true,jumpsUsed:0,jumpHeld:false,hovering:false,airJumpUsed:false,
      velocityY:0,visualFireMs:window.GRIM_COMBAT_ART?.FIRE_MS||180,visualShotMotion:s.combatArt?.shotReady===true});
    delete p.knell;delete p.crossingGapEnd;
    s.motionArt?.rising?.acceptBow();
    play('bow-shot');
    s.puff(left,p.y-12,mint,8);
    return true;
  }

  // Allow a quick tap during boarding. Only an actual release fires, so
  // restoring a held aim or losing focus cannot launch the shot.
  cut(){
    const p=this.s.player,r=p.slab,a=r.burst;
    if(a.done!=null)return;
    if(a.shot==null){
      p.slab={...r,burst:{...a,aiming:true}};
      return;
    }
    const hits=sight(a).hits;
    p.slab={...r,burst:{...a,hits,done:0}};
    play(hits?'coal-smash':'coal-pop');
  }

  release(){
    const p=this.s.player,r=p.slab,a=r.burst;
    if(!a.aiming||a.shot!=null||a.done!=null)return;
    p.slab={...r,burst:{...a,shot:0}};
    if(a.ms>=mount)play('slab-ring');
  }

  floor(r,y){
    const a=r.burst,t=clamp(a.ms/mount);
    return a.y+(y-a.y)*t*t-28*4*t*(1-t);
  }

  move(r,dt){
    const s=this.s,p=s.player,a={...r.burst};
    // Rewind frames retain the previous shell rather than a live reference.
    p.slab={...r,burst:a};
    const boarding=Math.min(dt,Math.max(0,mount-a.ms));
    a.ms+=dt;
    const seated=r.left+(r.right-r.left)*.39;
    p.x=a.x+(seated-a.x)*clamp(a.ms/mount);
    if(a.done==null&&a.shot==null&&a.aiming&&s.ui.cutting)
      a.charge+=dt;
    if(a.ms<mount)return;
    if(boarding)play(a.shot==null?'slab-board':'slab-ring');
    if(a.done==null){
      if(a.shot!=null)a.shot+=dt-boarding;
      if(a.shot!=null?a.shot<flight:a.ms<mount+aimTime)return;
      a.hits=0;a.done=0;a.expired=true;
      play('slab-land');
    }else a.done+=dt-boarding;
    const t=clamp(a.done/impact);
    p.x=seated+(r.right-seated)*t*t;
    if(t<1)return;
    delete p.slab;
    p.x=r.right;
    const b=s.campaign.guardian,n=r.boss?Math.min(a.hits,b.hp):a.hits;
    if(!n)return s.trailCounter('slab-land',a.shot==null?'Release Cut to fire':'Tap Cut inside the swarm');
    if(r.boss){
      b.hp-=n;p.burstDamage=(p.burstDamage||0)+n;
      if(!b.hp){
        b.phase='fall';b.ms=0;b.hitPart='fist';b.scrollRate=.31;
        play('guardian-basalt-fall');
      }
    }else{
      s.coinCount+=n;s.goldCollected+=n;p.burstGold=(p.burstGold||0)+n;
    }
    p.slabImpact={boss:r.boss,x:p.x,at:s.elapsed,burst:n};
    s.puff(p.x+10,p.y-8,gold,8+n*4);
    s.trailCounter('slab-smash','Airburst · '+(r.boss?n+' damage':'+'+n+' Gold'));
  }

  cue(a){
    if(a.done!=null)return a.hits?'BLAST ×'+a.hits:'COASTING';
    const {hits}=sight(a);
    if(a.shot!=null)return hits?'CUT NOW · '+hits+' / '+a.n:'TAP CUT TO BURST';
    if(!a.aiming)return a.row===30?'TAP CUT TO FIRE':'HOLD CUT TO AIM';
    return hits?'RELEASE · '+hits+' / '+a.n:rise(a)>a.row?'HOLD TO LOWER':'HOLD TO RAISE';
  }

  prompt(){
    const s=this.s,a=s.player.slab?.burst,b=s.campaign.guardian;
    if(a){
      const hint=a.done!=null?'':a.shot!=null?(a.n===1?'Catch the skull in the ring':'Catch all '+a.n+' in the ring'):
        a.row===30?'Aim low':a.row===110?'High arc · release on gold':'Half arc · release on gold';
      s.ui.showTrailFeedback(b?'':this.cue(a),hint,a.done==null?'attack':'');
    }else if(this.offer())s.ui.showTrailFeedback(b?'':s.player.trailWarning,'Shoot · Airburst','crossbow');
    else return false;
    return true;
  }

  draw(g,a){
    const s=this.s,p=s.player,{shell,targets,hits}=sight(a);
    const left=p.x+37,base=p.y-38;
    const scale=Math.min(1.38,(s.cameraX+s.width-left-12)/220,
      Math.max(.56,(base-s.renderCameraY-130)/151));
    const x=u=>left+u*scale,y=v=>base-v*scale;
    const aiming=a.shot==null,done=a.done!=null,f=done?clamp(a.done/impact):0;
    const color=hits?gold:mint,alpha=1-f;
    const sx=x(shell.x),sy=y(shell.y);
    // A brass mortar bolted to the front of the slab, aimed along the
    // tangent at launch. The perforated arc remains visible after firing.
    const angle=Math.atan2(4*rise(a),180);
    const bx=left-24*Math.cos(angle),by=base+24*Math.sin(angle);
    g.lineStyle(9,ink).lineBetween(p.x+13,p.y,bx,by);
    g.lineStyle(5,copper).lineBetween(p.x+13,p.y,bx,by);
    for(const [w,c] of [[19,ink],[14,copper],[6,gold]])
      g.lineStyle(w,c).lineBetween(bx,by,left,base);
    g.fillStyle(ink).fillCircle(bx,by,9).fillCircle(left,base,10);
    g.lineStyle(3,gold).strokeCircle(bx,by,6).strokeCircle(left,base,9);
    // Recess the ironwork against the bright lava. A short trail makes
    // the moving shell distinct from the hollow aiming sight.
    if(!done){
      for(const v of targets)g.fillStyle(ink,.36).fillCircle(x(v.x),y(v.y),19*scale);
      if(!aiming&&!s.reducedMotion){
        for(let i=6;i>0;i--){
          const pt=arc(a,Math.max(0,a.shot/flight-i*.016));
          g.fillStyle(fire,.78-i*.08).fillCircle(x(pt.x),y(pt.y),7-i*.8);
        }
      }
      for(let i=1;i<24;i++){
        const pt=arc(a,i/24);
        if(pt.x<shell.x&&!aiming)continue;
        g.fillStyle(ink).fillCircle(x(pt.x),y(pt.y),3);
        g.fillStyle(white).fillCircle(x(pt.x),y(pt.y),1.7);
      }
      if(aiming){
        g.lineStyle(5,ink).lineBetween(x(0),base+15,x(180),base+15);
        g.lineStyle(2,mint).lineBetween(x(0),base+15,x(180*(1-clamp((a.ms-mount)/aimTime))),base+15);
      }
    }
    for(const v of targets){
      const cx=x(v.x),cy=y(v.y),r=11*scale;
      const lit=v.lit&&!a.expired;
      if(done&&lit){
        const u=s.reducedMotion?0:f;
        g.lineStyle(3,gold,alpha).strokeCircle(cx,cy,r*(1+u));
        g.fillStyle(gold,alpha).fillCircle(cx+(p.x-cx)*u,cy+(p.y-cy)*u,5);
        continue;
      }
      // Horned iron skulls show a crosshair only when their core is caught.
      for(const d of [-1,1]){
        g.fillStyle(ink,alpha).fillTriangle(cx,cy,cx+1.55*d*r,cy-1.4*r,cx+d*r,cy+.4*r);
        g.fillStyle(copper,alpha).fillTriangle(cx,cy,cx+1.24*d*r,cy-.96*r,cx+.8*d*r,cy);
      }
      g.fillStyle(ink,alpha).fillCircle(cx,cy,r+2).fillRect(cx-r*.65,cy,1.3*r,1.2*r);
      g.fillStyle(lit?gold:coal,alpha).fillCircle(cx,cy,r*.85).fillRect(cx-r*.42,cy,r*.84,r);
      g.lineStyle(2,lit?ink:fire,alpha);
      for(const d of [-1,1])g.lineBetween(cx+d*.13*r,cy,cx+d*.67*r,cy-.32*r);
      if(lit)g.lineStyle(2,white).strokeCircle(cx,cy,r+3);
    }
    if(done&&a.expired)return;
    const reach=radius*scale*(done&&!s.reducedMotion?1+.6*f:1);
    g.lineStyle(5,ink,alpha).strokeCircle(sx,sy,reach);
    g.lineStyle(2,color,alpha).strokeCircle(sx,sy,reach);
    if(done){
      g.fillStyle(ink,.62*alpha).fillCircle(sx,sy,reach-2);
      g.fillStyle(white,.8*alpha).fillCircle(sx,sy,reach*(1-f)*.4);
      for(let i=0;i<12;i++){
        const t=i*Math.PI/6,dx=reach*Math.cos(t),dy=reach*Math.sin(t);
        g.lineStyle(3,i%2?fire:gold,alpha).lineBetween(sx+dx*.28,sy+dy*.28,sx+dx,sy+dy);
      }
    }else if(!aiming){
      g.fillStyle(ink).fillCircle(sx,sy,8);
      g.fillStyle(fire).fillCircle(sx,sy,6);
      g.fillStyle(white).fillCircle(sx,sy,3);
    }
  }
}
