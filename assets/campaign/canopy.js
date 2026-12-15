// The fork lives on the active thorn, so the runner, the one-way surface,
// the wind and its rewards all travel together through a save or Rewind.
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);
const mint=0xa0ffe1,leaf=0x5fcf98,ink=0x102120,cream=0xfff5c4;
const lip=505, height=92, entry=114;

export class Canopy {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  open(a){
    const s=this.s,x=a.launch+215;
    a.path='open';
    s.coins.push({x,baseY:s.terrain.anchorAt(x),offset:-36,kind:'thorn',knot:a.x,lane:'low',taken:false});
    sound('canopy-rise');
  }

  // Use the terrain as a vertical reference, never a stored screen coordinate.
  floor(a){return this.s.terrain.anchorAt(a.launch)-height;}
  end(a){return a.windX!=null?a.gate+137:a.launch+lip;}
  platform(){
    const a=this.s.player.thorn;
    if(!a?.path||a.path==='low'||a.path==='miss')return;
    const x=a.launch+entry;
    return {id:'canopy',x,y:this.floor(a),width:this.end(a)-x};
  }

  lift(anchor){
    const s=this.s,p=s.player,a=p.thorn;
    if(!a.path||a.path==='low'||(a.path==='miss'&&p.grounded)||s.height>=520)return 0;
    // Track elevation gradually on short screens, including the first jump.
    return Math.min(1,(520-s.height)/125)*clamp((anchor-p.y)/height)*65;
  }

  speed(){
    const p=this.s.player,a=p.thorn;
    if(a?.windX==null||p.x>=this.end(a))return 1;
    return 1+1.12*ease((p.x-a.windX)/105)*ease((this.end(a)-p.x)/135);
  }

  // The last seed swings toward the runner. Position and blade prediction
  // both use travel along the bough, so Slow Time affects the same motion.
  seed(a,x=this.s.player.x){
    const offset=a.fork==='swing'?596-88*ease((x-a.launch-226)/250):500;
    return a.launch+offset;
  }
  ready(a){
    const s=this.s,p=s.player;
    if(p.onSoulPlatform!=='canopy'||s.lowProfile||p.attackCooldownMs>0)return false;
    const ahead=ms=>p.x+s.speed*this.trail.worldMs(ms)/1000;
    const early=ahead(162),late=ahead(136);
    return this.seed(a,early)-early<116+126*s.powerManager.attackBonus()&&
      this.seed(a,late)-late>40;
  }

  cut(a,hits){
    const s=this.s,p=s.player;
    if(a.fork==='slide'||s.lowProfile||s.graveRush||p.onSoulPlatform!=='canopy')return;
    const x=this.seed(a),y=this.floor(a)-68;
    if(x>=p.x&&hits({x:x-24,y:y-26,width:48,height:52}))this.launch(a,x,y);
  }

  // Feed the normal pickup path so a reward, its sound and the saved total
  // share the same frame. One Gold for the climb and one for the follow-up.
  award(a){
    const s=this.s,p=s.player;
    s.coins.push({x:p.x,baseY:p.y,offset:s.lowProfile?-17:-44,kind:'thorn',knot:a.x,lane:'high',taken:false});
  }

  launch(a,x,y){
    const s=this.s,p=s.player;
    a.windX=p.x;a.path='wind';
    if(a.fork!=='slide'&&s.campaign.manualFocus)this.trail.bank();
    p.tailwinds=(p.tailwinds||0)+1;
    this.trail.observe(a.fork==='slide'?'Tailwind · slid through':'Tailwind · cut the seed');
    s.puff(x,y,mint,14);
    this.award(a);
    // Lift the existing loose Gold onto the shortcut. No duplicate pickups.
    for(const coin of s.coins){
      if(!coin.taken&&coin.interval!=null&&coin.x>p.x&&coin.x<this.end(a)){
        coin.baseY=this.floor(a);coin.offset=-38;
      }
    }
    sound('canopy-wind');
  }

  wave(a){return Math.min(a.gate+26,a.windX+84+2.1*(this.s.player.x-a.windX));}

  step(a){
    const s=this.s,p=s.player,dx=p.x-a.launch;
    if(s.graveRush)return;
    if(a.path==='open'){
      if(!p.grounded)a.path='jump';
      else if(dx>=164){
        a.path='low';a.closed=s.elapsed;
        this.trail.observe('Stayed on the trail');
      }
    }
    if(a.path==='jump'){
      if(p.onSoulPlatform==='canopy'){
        a.path='high';
        p.boughs=(p.boughs||0)+1;
        this.trail.observe('Landed in the canopy');
        this.award(a);
        sound('canopy-step');
        s.puff(p.x,p.y,mint,7);
      }else if(p.grounded||dx>lip)this.miss(a,'Missed the bough');
    }
    if(a.path==='high'){
      if(a.fork==='slide'&&p.sliding&&p.onSoulPlatform==='canopy'&&dx>=431&&dx<=502)
        this.launch(a,a.launch+470,this.floor(a)-44);
      else if(dx>lip+14)this.miss(a,'Missed the wind');
    }
    if(a.path==='wind'&&!a.burst&&this.wave(a)>=a.gate){
      // Only the obstacle on this fork can be broken. It has already spawned
      // by the time the gust reaches it, even on the narrowest screen.
      a.burst=s.elapsed;
      const ob=s.obstacles.find(o=>o.x===a.gate&&!o.destroyed);
      if(ob)s.destroyObstacle(ob,null,'area');
      s.puff(a.gate+26,s.terrain.anchorAt(a.gate)-65,mint,18);
      sound('thorn-crush');
    }
  }

  miss(a,reason){
    a.path='miss';a.closed=this.s.elapsed;
    this.trail.observe(reason);
  }

  cue(a){
    const s=this.s,p=s.player,dx=p.x-a.launch;
    if(a.path==='open')return {text:'Hold Jump for the canopy',control:'jump'};
    if(a.path==='jump')return {text:a.fork==='slide'?'Land, then Slide':'Land, then Cut'};
    if(a.path==='high'){
      if(a.fork==='slide')return dx>=308?{text:'Hold Slide for wind',control:'slide'}:{text:'Wind arch · Get ready'};
      if(this.ready(a))return {text:'Cut now for wind',control:'attack'};
      if(p.attackMs>0)return {text:'Wind seed'};
      if(dx<370)return {text:a.fork==='swing'?'Watch the swinging seed':'Watch the wind seed'};
    }
    if(a.path==='wind'&&p.x<this.end(a))
      return {text:p.focusReclaimed&&s.elapsed-p.focusAt<1.25?'Tailwind · Time reclaimed':'Tailwind · Shortcut open'};
    if((a.path==='miss'||a.path==='low')&&p.x<a.gate+16&&a.gate-p.x<s.speed*1.2){
      const ob=s.obstacles.find(o=>o.x===a.gate&&!o.destroyed);
      if(!ob||ob.dealtDamage)return;
      const ready=a.gate-p.x;
      if(ob.type==='branch')return ready<165?{text:'Hold Slide',control:'slide'}:{text:'Trail · Low branch'};
      if(ob.type==='rock')return ready<145?{text:'Hold Jump',control:'jump'}:{text:'Trail · Rock ahead'};
      return ready<155?{text:'Cut the bramble',control:'attack'}:{text:'Trail · Bramble ahead'};
    }
  }

  hide(){this.wood?.clear();}

  // The lit edge is the same top surface the feet cross. Wood and leaves
  // sit behind the runner, with only the moving target on the contact layer.
  draw(a){
    const t=this.trail,s=this.s,g=t.ink,p=s.player;
    if(!a.action){
      const {x,y}=t.knot(a);
      for(const side of [-1,1]){
        t.sprite('bud'+side,'leaves',x+side*28,y-27,34,side*39,12)?.setFlipX(side<0);
        g.lineStyle(2,mint,1).lineBetween(x+side*11,y-34,x,y-43);
      }
      return;
    }
    if(!a.path)return;
    const rest=s.reducedMotion,fade=a.closed==null?1:1-clamp((s.elapsed-a.closed)/.22);
    if(fade<=0)return;
    const wood=this.wood??=s.add.graphics().setDepth(9.3);
    const left=a.launch+entry,top=this.floor(a);
    const edge=a.launch+lip;
    const length=(edge-left)*(rest?1:ease((s.elapsed-a.time)/.31))+
      (this.end(a)-edge)*(rest?1:ease((p.x-(a.windX??p.x))/148));
    const right=left+length;
    if(length<2)return;
    const trunk=left+64,root=s.terrain.anchorAt(trunk),size=(root-top)*1.13;
    t.sprite('bridge-root','post',trunk+size*.27,root-size*.46,size,0,8)?.setTint(0xafcda1).setAlpha(fade);
    const start=Math.max(0,Math.floor((s.cameraX-left-110)/88));
    for(let i=start;i*88<length&&i*88+left<s.cameraX+s.width+48;i++){
      const x=left+i*88,w=Math.min(88,right-x);
      const dip=i%3===0?3:0;
      t.sprite('wood'+i,'vine',x+w*.5,top+12+dip,112,i%2?90:-90,9.1)
        ?.setDisplaySize(119,w+7).setTint(0xcbd2ac).setAlpha(fade);
      if(w>32)t.sprite('sprig'+i,'leaves',x+21,top+15,34+i%3*7,122+21*(i%4),9.2)
        ?.setAlpha(.94*fade).setFlipX(i%2===0);
      if(w>46){
        wood.lineStyle(2,0x254437,fade).lineBetween(x+10,top+7,x+19,top+21).lineBetween(x+19,top+21,x+32,top+9);
        wood.lineStyle(1.2,leaf,.8*fade).lineBetween(x+19,top+21,x+28,top+13);
      }
    }
    for(const [w,col,alpha] of [[9,ink,.94],[5,0x377d58,1],[2,mint,1]])
      wood.lineStyle(w,col,alpha*fade).lineBetween(left,top+2,right,top+2);
    for(let x=left+6;x<right-5;x+=19){
      wood.fillStyle(leaf,.8*fade).fillTriangle(x,top,x+6,top,x+9,top-4);
    }
    if(a.path==='open'||a.path==='jump'){
      const x=left+55,y=top-16-(rest?0:4*Math.sin(10*s.elapsed));
      for(const offset of [0,8])for(const [width,color] of [[5,ink],[2.6,cream]])
        wood.lineStyle(width,color,1).beginPath().moveTo(x-9,y+offset).lineTo(x,y-7+offset).lineTo(x+9,y+offset).strokePath();
    }
    if(a.fork!=='slide'&&length>280){
      const hook=a.launch+506,base=s.terrain.anchorAt(hook+135);
      const size=(base-top+169)/.86;
      const alpha=rest?1:ease((length-280)/110);
      t.sprite('seed-tree','post',hook+size*.27,base-size*.49,size,0,8.1)
        ?.setFlipX(true).setTint(0xa7b696).setAlpha(.9*alpha*fade);
    }
    if(a.closed!=null)return;
    if(a.path!=='wind'){
      if(length<300)return;
      const x=this.seed(a),y=top-68;
      if(a.fork==='slide'){
        const mid=a.launch+470;
        // An open-bottomed wind arch. A miss closes the bridge without damage.
        for(const [w,c] of [[15,ink],[10,0x386967],[3,mint]])
          g.lineStyle(w,c,.95).beginPath().arc(mid,top-52,30,Math.PI,2*Math.PI).strokePath();
        for(const dir of [-1,1]){
          t.sprite('curl'+dir,'leaves',mid+dir*29,top-62,31,dir*36,12)?.setFlipX(dir===1);
          g.lineStyle(2.5,cream,1).lineBetween(mid+dir*9,top-68,mid,top-60);
        }
        g.lineStyle(3,mint,.84).lineBetween(mid-37,top-49,mid+37,top-49);
        for(const d of [0,11])g.lineStyle(3,mint,1).beginPath().moveTo(mid-11+d,top-32)
          .lineTo(mid-4+d,top-24).lineTo(mid-11+d,top-16).strokePath();
      }else{
        const ready=a.path==='high'&&this.ready(a);
        const r=ready?26:31;
        const hook=a.launch+506;
        wood.lineStyle(5,ink,.85).lineBetween(hook,top-169,x,y);
        wood.lineStyle(2,leaf,1).lineBetween(hook,top-169,x,y);
        wood.fillStyle(ink,.8).fillCircle(x,y,r);
        t.sprite('wind-seed','burr',x,y,46,rest?0:(x-p.x)*.28,13)?.setTint(0xcaffda);
        for(const [width,col] of [[5,ink],[2.5,ready?cream:mint]])
          g.lineStyle(width,col,1).beginPath().moveTo(x,y-r).lineTo(x+r,y).lineTo(x,y+r)
            .lineTo(x-r,y).closePath().strokePath();
        if(ready)g.lineStyle(3,cream,1).lineBetween(x-35,y,x-24,y).lineBetween(x+24,y,x+35,y);
        g.fillStyle(ready?cream:mint,1).fillCircle(x,y,4);
      }
      return;
    }
    const head=this.wave(a);
    if(!a.burst){
      const y=top+12*ease((head-a.windX)/(a.gate-a.windX));
      for(const d of [0,14,28])g.lineStyle(4,mint,1-d/44).beginPath().arc(head-d-34,y,46,-1,1).strokePath();
      t.sprite('wind-leaf','leaves',head,y,56,rest?0:head*1.4,14);
    }else if(s.elapsed-a.burst<.42){
      const f=(s.elapsed-a.burst)/.42;
      for(let i=0;i<7;i++){
        const angle=Math.PI*2*i/7,reach=rest?36:18+75*f;
        t.sprite('burst'+i,'leaves',a.gate+24+Math.cos(angle)*reach,top+25+Math.sin(angle)*reach,
          33-18*f,angle*57,14)?.setAlpha(1-f);
      }
    }
    if(!rest&&p.x<this.end(a)){
      for(let i=0;i<6;i++){
        const y=p.y-9-12*i,x=p.x-25-(s.elapsed*370+i*37)%87;
        wood.lineStyle(2,mint,.7).lineBetween(x,y,x-38-i*7,y+4);
      }
    }
  }
}
