// The same eight directions are available on the touch stick and arrow keys.
// Signed eighth-turns let the player start anywhere, wind either way and
// back out of a turn. A straight flick through the centre earns no silk.
const ink=0x21172e, gold=0xffc15d, mint=0x87ffdf, ivory=0xfff5db, red=0xff8383;
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const turn=Math.PI/4, drop=300, recover=460;

function direction(ui){
  const down=k=>Number(ui.holdSources[k].size>0);
  const x=down('right')-down('left'), y=down('slide')-down('jump');
  return x||y?Math.round(Math.atan2(y,x)/turn):null;
}

export class SilkSpool {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  offered(b){
    const s=this.s,p=s.player;
    return this.f.campaign.silkSpool&&b.silkArena&&b.phase==='coil'&&
      b.stitch==null&&b.spoolPass!==b.pass&&!p.sliding&&!p.holdSlide&&!s.graveRush&&
      Math.abs(this.f.world(b,b.mark)-p.x)<=38&&
      !s.bullets.some(v=>!v.dead&&v.campaignTarget);
  }

  arm(b){
    // Keep the airborne press through the swing's windup, even if the
    // runner lands. A grounded Cut still belongs to Cross Stitch.
    if(this.offered(b)&&!this.s.player.grounded)b.spoolSwing=this.s.swingSequence;
  }

  catch(b,hits){
    const s=this.s,p=s.player;
    if(b.spoolSwing==null||b.spoolSwing!==s.swingSequence||!this.offered(b))return false;
    if(!hits({x:p.x+22,y:p.y-142,width:60,height:114}))return false;
    b.spoolPass=b.pass;
    b.phase='spool'; b.ms=0; b.podMs=0;
    b.spoolAngle=direction(s.ui); b.turns=0; b.bands=0;
    b.from=b.perch;
    b.facing=this.f.playerFraction(b)<.5?1:-1;
    b.landing=b.facing===1?.75:.25;
    s.puff(p.x+b.facing*45,p.y-64,mint,10);
    sound('silk-reel');
    return true;
  }

  get limit(){return this.f.campaign.hard?4:3;}
  get window(){return this.f.campaign.hard?3700:4400;}

  wind(b){
    const next=direction(this.s.ui);
    if(next==null||next===b.spoolAngle||b.bands===this.limit)return;
    if(b.spoolAngle!=null){
      const delta=(next-b.spoolAngle+12)%8-4;
      if(Math.abs(delta)>2)return;
      b.turns+=delta;
    }
    b.spoolAngle=next;
    const bands=Math.floor(Math.abs(b.turns)/4);
    if(bands>b.bands)sound(bands===this.limit?'stitch-cross':'stitch-peg');
    b.bands=bands;
  }

  pull(b){
    if(b.phase!=='spool'||!b.bands||this.s.player.attackCooldownMs>0)return;
    // Yank the wrapped queen back toward the blade, clear of the egg clutch.
    b.from=b.landing;
    b.landing=.5+b.facing*.065;
    b.phase='spoolDrop'; b.ms=0;
    this.s.swing();
  }

  step(b,previous){
    if(b.phase==='spool')return this.wind(b);
    if(previous>=drop||b.ms<drop)return;
    const s=this.s,p=s.player;
    b.bands=Math.min(b.hp,b.bands);
    b.hp-=b.bands; b.flash=265;
    p.spoolDamage=(p.spoolDamage||0)+b.bands;
    const x=this.f.world(b,b.landing);
    s.puff(x,s.terrain.anchorAt(x)-18,gold,15);
    sound('stitch-impact');
  }

  duration(b){return b.phase==='spool'?this.window:drop+recover;}

  finish(b){
    const missed=b.phase==='spool';
    delete b.turns; delete b.spoolAngle; delete b.bands;
    if(missed){
      // A full warning after a miss. No repeat catches on this dive.
      b.perch=b.landing;
      this.f.startCoil(b);
      sound('rider-slip');
    }else if(b.hp)this.f.beginClimb(b);
    else { b.phase='fall'; sound('guardian-brood-fall'); }
  }

  pose(b,floor,h,lift){
    const winding=b.phase==='spool', t=winding?ease(b.ms/300):1;
    const size=Math.min(106,Math.max(74,this.s.height*.27));
    const down=winding?0:clamp(b.ms/drop)**2;
    const gap=Math.min(lift+12,Math.max(47,this.s.height*.20));
    return {frame:down===1?'flinch':'coil',
      x:this.f.world(b,b.from+(b.landing-b.from)*(winding?t:ease(b.ms/drop))),
      bottom:floor-1-(1-down)*((1-t)*(lift+10)+gap*t),
      height:h*.915*(1-t)+t*size*(1+.14*down),
      angle:this.s.reducedMotion?0:7*Math.sin(b.turns*turn)+b.facing*down*13};
  }

  draw(g,b,p,caption){
    const s=this.s,player=s.player;
    if(b.phase==='arrival')return 'SILK SPOOL · UP + CUT';
    if(this.offered(b)&&!player.attackCooldownMs&&this.f.duration(b)-b.ms>150){
      const x=player.x+b.facing*49,y=p.floor-117;
      g.lineStyle(5,ink,.8).strokeCircle(x,y,12);
      g.lineStyle(2.5,mint,1).strokeCircle(x,y,12);
      g.fillStyle(ivory,1).fillTriangle(x-6,y+3,x,y-6,x+6,y+3);
      return player.grounded?'CUT WEB / UP + CUT TO WRAP':'CUT NOW · CATCH SILK';
    }
    if(b.phase!=='spool'&&b.phase!=='spoolDrop')return caption;
    const x=p.x,y=p.bottom-p.h*.5,r=p.h*.62,full=b.bands===this.limit;
    const winding=b.phase==='spool', impact=!winding&&b.ms>=drop;
    if(impact){
      const t=(b.ms-drop)/recover;
      g.lineStyle(4,gold,1-t).strokeEllipse(x,p.floor-4,s.reducedMotion?95:53+125*t,22);
      if(!s.reducedMotion)for(let i=0;i<7;i++){
        const a=(i+1)*Math.PI/8,dx=Math.cos(a),dy=-Math.sin(a);
        const dist=(.36+t*.94)*p.h;
        g.lineStyle(3,i%2?mint:ivory,1-t).lineBetween(x+dx*dist,y+dy*dist,
          x+dx*(dist+13),y+dy*(dist+13));
      }
      return 'SILK SPOOL  −'+b.bands;
    }
    const a=(b.spoolAngle??-2)*turn, dx=Math.cos(a),dy=Math.sin(a);
    const tipX=x+dx*r,tipY=y+dy*r;
    const hand=player.x+b.facing*22;
    for(const [width,color] of [[5,ink],[2,ivory]]){
      g.lineStyle(width,color,.95).lineBetween(hand,player.y-53,tipX,tipY);
    }
    // Each loop stays on the body until it is unwound or the line snaps.
    for(let i=0;i<b.bands;i++){
      const k=i%2?-1:1,cy=y+(i-(this.limit-1)/2)*p.h*.11;
      for(const [w,color] of [[8,ink],[5,gold],[1.6,ivory]]){
        g.lineStyle(w,color,.97).beginPath().moveTo(x-r*.64,cy-k*r*.23)
          .lineTo(x-r*.32,cy-k*r*.115+3).lineTo(x,cy+4)
          .lineTo(x+r*.32,cy+k*r*.115+3).lineTo(x+r*.64,cy+k*r*.23).strokePath();
      }
    }
    if(!winding)return 'SLAM';
    const remaining=1-b.ms/this.window;
    g.lineStyle(7,ink,.9).strokeCircle(x,y,r);
    g.lineStyle(3.5,remaining<.25?red:mint,1).beginPath()
      .arc(x,y,r,-Math.PI/2,-Math.PI/2+2*Math.PI*remaining).strokePath();
    for(let i=0;i<8;i++){
      const u=i*turn;
      g.fillStyle(ivory,.95).fillCircle(x+r*Math.cos(u),y+r*Math.sin(u),2.1);
    }
    // The shuttle follows the thumb. Its arrow suggests the next direction.
    const d=Math.sign(b.turns)||1;
    if(!full){
      const k=a+d*turn,ex=Math.cos(k),ey=Math.sin(k);
      g.fillStyle(gold,1).fillTriangle(x+ex*(r-7),y+ey*(r-7),x+ex*(r+7),y+ey*(r+7),
        x+ex*r-d*ey*11,y+ey*r+d*ex*11);
    }
    g.fillStyle(ink,1).fillCircle(tipX,tipY,9);
    g.fillStyle(full?gold:mint,1).fillCircle(tipX,tipY,6);
    for(let i=0;i<this.limit;i++){
      const u=x+(i-(this.limit-1)/2)*16,v=y+r+17;
      g.fillStyle(ink,1).fillCircle(u,v,7);
      g.lineStyle(1.6,ivory,1).strokeCircle(u,v,5);
      if(i<b.bands)g.fillStyle(gold,1).fillCircle(u,v,4);
    }
    if(!b.bands)return 'CIRCLE THE STICK';
    return full||remaining<.25||b.hp<=b.bands?'CUT NOW · '+b.bands+' DAMAGE':'CUT FOR '+b.bands+' OR KEEP TURNING';
  }
}
