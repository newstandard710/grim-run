// A second Jump braces for the next stone. Only descending boots can launch
// from it. The boss clock may slow down, but both jumps use player gravity.
const lower=54,upper=112,impulse=538;
const ink=0x211b30,mint=0x7affdc,gold=0xffc345,ivory=0xfff3c1;
const pt=(x,y)=>({x,y});
const sound=name=>window.GRIM_ACTION_AUDIO?.play('summit-'+name);

export class SummitStrike {
  constructor(owner){this.owner=owner;this.s=owner.scene;}

  height(){
    const s=this.s;
    return s.terrain.anchorAt(s.player.x)-s.player.y;
  }

  // Only the last ridge in a combination sheds usable footholds. A missed
  // dodge, a linked backswing and a fist broken before the heave never do.
  first(b){
    return b.ridgeVersion===2&&b.attack==='ridge'&&!b.follow&&!b.hit&&
      (b.phase==='strike'&&b.ms>=135||b.phase==='open'&&b.ms<350&&!b.cuts);
  }

  available(b){
    const p=this.s.player;
    if(p.grounded||p.stone||p.hovering||p.airTuck||p.attackMs>0||this.s.graveRush)return false;
    if(b.phase==='summit')return b.tier===1&&b.ms>=185&&this.height()>=upper;
    return this.first(b)&&p.velocityY>=-190&&this.height()>=lower;
  }

  jump(b){
    if(!this.available(b))return false;
    if(!b.stepQueued){
      b.stepQueued=true;
      this.s.player.bufferJumpMs=0;
      this.s.refreshTrailFeedback();
    }
    return true;
  }

  step(b){
    const s=this.s,p=s.player,climbing=b.phase==='summit';
    if(climbing){
      b.ms=(s.elapsed-b.launch)*1000;
      if(p.grounded||b.ms>1700){
        this.finish(b);
        s.trailCounter('stone-skim','Missed the crest');
        return true;
      }
    }
    if(!b.stepQueued)return climbing;
    // Cancel if the original action was interrupted before the landing.
    if((!climbing&&!this.first(b))||p.grounded||p.hovering||p.stone||p.attackMs>0||p.airTuck){
      delete b.stepQueued;
      return climbing;
    }
    const top=climbing?upper:lower;
    if(p.velocityY<0||this.height()>top)return climbing;
    delete b.stepQueued;
    b.phase='summit';b.tier=climbing?2:1;b.ms=0;b.launch=s.elapsed;
    b.lastSwing=s.swingSequence;
    p.y=s.terrain.anchorAt(p.x)-top;
    p.velocityY=-impulse;p.visualLaunchVelocity=impulse;
    p.jumpAgeMs=window.GRIM_CONFIG.jumpCutWindowMs+1;
    p.hoverPressKind='none';p.bufferJumpMs=0;
    s.puff(p.x,p.y,climbing?gold:mint,9);
    sound(climbing?'high':'low');
    return true;
  }

  target(b){
    const s=this.s,p=s.player;
    return pt(p.x+82,s.terrain.anchorAt(p.x)-(b.tier===1?202:260));
  }

  cut(b,hits){
    const s=this.s,p=s.player;
    if(b.lastSwing===s.swingSequence||b.stepQueued||p.grounded||b.ms<95)return;
    const {x,y}=this.target(b);
    if(!hits({x:x-24,y:y-24,width:48,height:48}))return;
    const high=b.tier===2,damage=Math.min(b.hp,high?4:2);
    b.hp-=damage;b.lastSwing=s.swingSequence;b.flash=230;
    p.summitDamage=(p.summitDamage||0)+damage;
    p.summitBurst={start:s.elapsed,high};
    s.puff(x,y,high?gold:mint,14);
    this.finish(b);
    s.trailCounter(high?'summit-crown':'summit-chest',(high?'Crown':'Chest')+' broken · '+damage+' damage');
  }

  finish(b){
    b.leavingSummit=b.flash?'hit':'miss';
    delete b.launch;delete b.tier;delete b.stepQueued;
    b.ms=0;
    if(!b.hp){b.phase='fall';window.GRIM_ACTION_AUDIO?.play('guardian-stone-break');}
    else if(b.hp<=2&&!b.split){b.split=true;b.phase='fracture';window.GRIM_ACTION_AUDIO?.play('guardian-stone-fracture');}
    else b.phase='recover';
  }

  cue(b){
    if(b.stepQueued)return {text:b.phase==='summit'?'Going for the crown':'Spring off the stone'};
    if(b.phase==='summit'){
      if(this.s.player.attackMs>0)return;
      if(b.tier===1&&this.available(b))return {text:'Cut ×2 or Jump higher',control:'jump'};
      if(b.ms<400)return {text:b.tier===1?'Cut chest ×2':'Cut crown ×4',control:'attack'};
      return;
    }
    if(this.available(b))return {text:'Tap Jump again',control:'jump'};
    if(b.attack==='ridge'&&!b.follow&&b.phase==='strike'&&!b.hit){
      const p=this.s.player;
      if(p.grounded&&b.ms<180)return {text:'Jump the ridge',control:'jump'};
      if(!p.grounded&&p.velocityY<0&&p.jumpAgeMs>=190)return {text:'Release · then Jump again'};
    }
  }

  hide(){this.g?.setVisible(false);}

  draw(b,pose){
    const s=this.s,p=s.player,burst=p.summitBurst;
    const fade=burst?1-(s.elapsed-burst.start)/.44:0;
    const climbing=b.phase==='summit',high=b.tier===2;
    const ready=this.available(b);
    const rising=!s.reducedMotion&&!p.grounded&&!p.airTuck&&(
      climbing?!high&&b.ms<185:
      b.phase==='strike'&&b.attack==='ridge'&&!b.follow&&!b.hit&&p.velocityY<0&&this.height()>54);
    const stone=b.stepQueued||ready||rising;
    if(!climbing&&!stone&&fade<=0)return this.hide();
    const g=this.g??=s.add.graphics().setDepth(8.2);
    g.setVisible(true).clear();
    if(stone){
      const travel=ready||b.stepQueued?0:Math.max(0,1-(climbing?b.ms/185:b.ms/270));
      const x=p.x+travel*80,y=pose.floor-(climbing?upper:lower)+travel*(climbing?58:42);
      const color=b.stepQueued?ivory:ready?(climbing?gold:mint):0x968998;
      const slab=[[-33,0],[33,0],[24,12],[6,19],[-15,15],[-28,9]].map(([i,j])=>pt(x+i,y+j));
      g.fillStyle(0x5c5166).fillPoints(slab,true);
      g.lineStyle(3,ink).strokePoints(slab,true);
      g.fillStyle(0x998a99).fillTriangle(x-22,y+2,x+12,y+2,x+1,y+13);
      g.lineStyle(5,color).lineBetween(x-32,y,x+32,y);
      if(ready||b.stepQueued)for(const side of [-1,1]){
        const u=x+side*42;
        const arrow=[pt(u-6,y),pt(u,y-8),pt(u+6,y)];
        g.lineStyle(7,ink).strokePoints(arrow,false);
        g.lineStyle(3,color).strokePoints(arrow,false);
      }
    }
    if(climbing){
      const {x,y}=this.target(b),color=high?gold:mint;
      const root=pt(pose.torso.x-pose.width*.14,pose.torso.y-(high?pose.h*.18:0));
      g.lineStyle(9,ink,.85).lineBetween(root.x,root.y,x,y);
      g.lineStyle(3,color).lineBetween(root.x,root.y,x,y);
      g.fillStyle(ink).fillCircle(root.x,root.y,9);
      g.fillStyle(color).fillCircle(root.x,root.y,5);
      const jewel=[pt(x,y-24),pt(x+20,y-7),pt(x+16,y+12),pt(x,y+22),pt(x-16,y+12),pt(x-20,y-7)];
      g.fillStyle(ink).fillPoints(jewel,true);
      g.lineStyle(7,ink).strokePoints(jewel,true);
      g.lineStyle(3,color).strokePoints(jewel,true);
      if(high){
        const crown=[[-14,-8],[-7,-2],[0,-13],[7,-2],[14,-8],[10,6],[-10,6]].map(([i,j])=>pt(x+i,y+j));
        g.fillStyle(gold).fillPoints(crown,true);
      }else{
        g.fillStyle(mint).fillTriangle(x-12,y-5,x+12,y-5,x,y+9);
        for(const dx of [-6,6])g.fillCircle(x+dx,y-6,6);
      }
      for(let i=1-b.tier*2;i<b.tier*2;i+=2){
        g.fillStyle(ink).fillCircle(x+i*5,y+30,5);
        g.fillStyle(color).fillCircle(x+i*5,y+30,3);
      }
    }
    if(fade>0){
      const x=p.x+82,y=pose.floor-(burst.high?260:202);
      const r=s.reducedMotion?29:24+54*(1-fade);
      g.lineStyle(5*fade,ivory,fade).strokeCircle(x,y,r);
      if(!s.reducedMotion)for(let i=0;i<9;i++){
        const a=i*2*Math.PI/9,u=x+r*Math.cos(a),v=y+r*Math.sin(a)+26*(1-fade)**2;
        g.fillStyle(i%2?ivory:burst.high?gold:mint,fade).fillTriangle(u-5,v-6,u+6,v,u-4,v+7);
      }
    }
  }
}
