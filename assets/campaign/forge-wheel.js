// The wheel and incoming stones ride the same slab. Its catch angle and time
// to contact are independent of the camera, the gap width and the frame rate.
const gold=0xffca50,mint=0x81ffe0,ash=0x261c2a,hot=0xff7538,white=0xfff6d6;
const clamp=x=>Math.min(1,Math.max(0,x));
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);
const beat=1150,ram=320,windowSize=.21;
const aligned=w=>w.index<w.targets.length&&Math.abs(clamp(w.turn)-w.targets[w.index])<=windowSize;

export function forgePattern(s,left,boss){
  if(!s.campaign.forgeWheel)return;
  if(boss){
    const b=s.campaign.guardian;
    // Leave the first half of a double break as a quick crossing.
    if(!b.double||b.slab)return b.pass%2?[1,.5,0]:[0,.5,1];
  }else{
    const slabs=[...s.forestRoute.slabs.keys()];
    if(left===slabs[0])return [1,0];
    if(left===slabs[1])return [1,0,1];
    if(left===slabs.at(-1))return [.5,1,0];
  }
}

export class ForgeWheel {
  constructor(fight){this.s=fight.scene;}

  begin(){
    const s=this.s,p=s.player,r=p.slab;
    if(!r?.targets||r.release||r.wheel||!p.holdSlide||s.graveRush)return;
    const reverse=r.targets[0]===0;
    p.slab={...r,wheel:{targets:r.targets,turn:reverse?1:0,dir:reverse?-1:1,
      start:p.x,index:0,caught:0,ms:0,locked:false}};
    sound('guardian-basalt-plant');
  }

  release(r){
    const w=r.wheel;
    if(w.locked||!aligned(w))return;
    this.s.player.slab={...r,wheel:{...w,locked:true,turn:w.targets[w.index]}};
    sound('slab-ring');
  }

  move(r,dt){
    const s=this.s,p=s.player,w={...r.wheel};
    // Rewind frames keep references to the previous slab. Publish a new
    // value every tick, including when a stone arrives on the release frame.
    p.slab={...r,wheel:w};
    const n=w.targets.length;
    if(w.index<n){
      if(p.holdSlide&&!w.locked){
        // Linger at the ends so the player can let go after seeing gold.
        w.turn+=w.dir*Math.min(dt,beat-w.ms)/670;
        if(w.turn>=1.16||w.turn<=-.16){
          w.turn=clamp(w.turn);w.dir*=-1;
        }
      }
      w.ms+=dt;
      if(w.ms>=beat){
        w.ms-=beat;
        w.last=w.locked;
        if(w.locked)w.caught++;
        sound(w.locked?'guardian-basalt-knock':'slab-land');
        w.index++;w.locked=false;w.turn=clamp(w.turn);
        // After a miss the next socket can be under the blade already.
        // Start with the same grace period at either end of the arc.
        const next=w.targets[w.index];
        w.dir=next===1||next>w.turn?1:-1;
      }
    }else w.ms+=dt;

    const drift=w.index<n?(w.index+w.ms/beat)/n:1;
    const rush=w.index===n?clamp(w.ms/ram):0;
    p.x=w.start+(r.right-w.start)*(.68*drift+.32*rush*rush);
    if(rush<1)return;
    p.x=r.right;
    delete p.slab;
    if(!w.caught){
      s.trailCounter('slab-land','Forge Wheel · release on gold');
      return;
    }
    const b=s.campaign.guardian,amount=r.boss?Math.min(b.hp,w.caught):w.caught;
    if(r.boss){
      b.hp-=amount;p.forgeDamage=(p.forgeDamage||0)+amount;
      if(!b.hp){
        b.phase='fall';b.ms=0;b.hitPart='fist';b.scrollRate=.31;
        sound('guardian-basalt-fall');
      }
    }else{
      p.forgeGold=(p.forgeGold||0)+amount;
      s.coinCount+=amount;s.goldCollected+=amount;
    }
    p.slabImpact={x:r.right,at:s.elapsed,boss:r.boss,forge:amount};
    s.puff(p.x+12,p.y-8,gold,6+amount*4);
    s.trailCounter('slab-smash','Forge Wheel · '+(r.boss?amount+' damage':'+'+amount+' Gold'));
  }

  cue(w){
    if(w.index===w.targets.length)return w.caught?'RAM ×'+w.caught:'COASTING';
    if(w.locked)return 'LOCKED · '+(w.index+1)+' / '+w.targets.length;
    if(!this.s.player.holdSlide)return 'HOLD SLIDE TO TURN';
    return aligned(w)?'RELEASE ON GOLD':'KEEP TURNING';
  }

  draw(g,w){
    const s=this.s,p=s.player,x=p.x+18,y=p.y-40;
    const n=w.targets.length,goal=w.targets[w.index],turn=clamp(w.turn);
    const arc=t=>-.08-t*1.48;
    const point=(t,d)=>({x:x+d*Math.cos(arc(t)),y:y+d*Math.sin(arc(t))});
    const ring=(r,a,z,c,width,opacity=1)=>g.lineStyle(width,c,opacity).beginPath()
      .arc(x,y,r,arc(z),arc(a)).strokePath();
    const ray=(a,b,c,width)=>g.lineStyle(width,c).lineBetween(a.x,a.y,b.x,b.y);
    const rim=aligned(w)?gold:mint;
    if(goal!=null){
      // Socket, blade and comet all meet on the same arc. The narrowing
      // white trail shows time to contact even with reduced effects.
      ring(69,-.13,1.13,ash,11);
      ring(69,-.13,1.13,0x987675,4);
      ring(69,goal-windowSize,goal+windowSize,gold,7);
      for(const t of [goal-windowSize,goal+windowSize])ray(point(t,60),point(t,78),white,3);
      const tip=point(turn,69);
      ray({x,y},tip,ash,9);ray({x,y},tip,rim,3);
      ring(69,turn-.13,turn+.13,ash,17);
      ring(69,turn-.13,turn+.13,rim,11);
      ring(73,turn-.13,turn+.13,white,3);
      // A dark ferrule separates the blade from the gold socket.
      g.fillStyle(ash).fillCircle(tip.x,tip.y,8);
      if(w.locked){
        g.lineStyle(3,white).lineBetween(tip.x-7,tip.y,tip.x-2,tip.y+5)
          .lineBetween(tip.x-2,tip.y+5,tip.x+8,tip.y-6);
      }else stone(g,tip.x,tip.y,6,rim);
      const t=1-w.ms/beat,to=point(goal,69);
      const a=to.x+t*97,b=to.y-t*36-24*Math.sin(t*Math.PI);
      g.lineStyle(2,ash).lineBetween(a,b,to.x,to.y);
      g.lineStyle(1,white).lineBetween(a,b,to.x,to.y);
      if(!s.reducedMotion){
        g.fillStyle(hot,.8).fillTriangle(a-5,b-6,a+35,b-12,a+5,b+7);
        g.fillStyle(gold).fillTriangle(a-3,b,a+22,b-6,a+6,b+6);
      }
      g.fillStyle(hot,.34).fillCircle(a,b,16);
      stone(g,a,b,11,hot);
    }
    // Each catch leaves a visible piece in the hub. Drive the whole load
    // into the far lip together, with one payout only on solid ground.
    const charge=goal==null?clamp(w.ms/ram):0;
    for(let i=0;i<n;i++){
      const dx=x+9+i*17,dy=y+17;
      g.fillStyle(ash).fillCircle(dx,dy,8);
      g.lineStyle(1.5,i<w.caught?gold:0xad8791).strokeCircle(dx,dy,7);
      if(i<w.caught){
        const fly=w.last&&i===w.caught-1&&!s.reducedMotion?clamp(1-w.ms/190):0;
        const at=fly?point(w.targets[w.index-1],69):{x:dx,y:dy};
        stone(g,dx+(at.x-dx)*fly-i*17*charge,dy+(at.y-dy)*fly+(i-1)*16*charge,6+4*(fly+charge),gold);
      }
    }
    if(w.index&&w.ms<260){
      const at=point(w.targets[w.index-1],69),t=w.ms/260;
      g.lineStyle(3,w.last?gold:hot,1-t).strokeCircle(at.x,at.y,12+(s.reducedMotion?0:t*22));
      if(!w.last)g.lineStyle(3,hot,1-t).lineBetween(at.x-7,at.y-7,at.x+7,at.y+7)
        .lineBetween(at.x+7,at.y-7,at.x-7,at.y+7);
    }
  }
}

function stone(g,x,y,r,c){
  g.fillStyle(ash).fillCircle(x,y,r+2);
  g.fillStyle(c).fillTriangle(x-r,y,x+r*.3,y-r,x+r,y+r*.45)
    .fillTriangle(x-r,y,x+r,y+r*.45,x-r*.25,y+r);
  g.fillStyle(0x85352d).fillTriangle(x-r*.9,y,x+r*.8,y+r*.4,x-r*.25,y+r);
  g.fillStyle(white).fillTriangle(x-r*.72,y,x+r*.22,y-r*.7,x,y+.2*r);
  g.lineStyle(1.5,gold).lineBetween(x+r*.4,y-r*.6,x,y+.2*r).lineBetween(x,y+.2*r,x+r*.22,y+.5*r);
}
