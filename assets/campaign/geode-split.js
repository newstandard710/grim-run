// Geode space is independent of the camera. Split the same stone on a
// rotated phone, even if the player suspended it between the two cuts.
const seams = {
  58: [[-.58,.08],[.58,-.08]],
  1910: [[-.78,-.14],[0,-.14],[.55,.68]],
  3110: [[-.79,-.62],[-.31,.37],[.27,-.39],[.73,.61]]
};
const ink=0x1a182a, mint=0x91ffe0, gold=0xffc052, light=0xfff6cc, red=0xff7668;
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);
const clamp=n=>Math.min(1,Math.max(0,n));
const point=(x,y)=>({x,y});
const wait=260, sweep=1400, limit=wait+2*sweep, flight=420;

// All unresolved pieces see the same blade. A cut through a crystal spoils
// its piece, but the other side of a previous split can still pay out.
function slice(pieces,axis,line){
  const freed=[],left=[];
  let clipped=false;
  for(const piece of pieces){
    if(piece.some(g=>Math.abs(g[axis]-line)<(axis ? .145 : .10))){
      clipped=true;
      continue;
    }
    for(const side of [-1,1]){
      const part=piece.filter(g=>side*(g[axis]-line)>0);
      if(part.length===1)freed.push(part[0]);
      else if(part.length>1)left.push(part);
    }
  }
  return {freed,left,clipped};
}

export class GeodeSplit {
  constructor(owner){this.s=owner.scene;}

  offer(id){
    const s=this.s,p=s.player,b=s.campaign.guardian;
    const m=b?(s.campaign.hard?3110:1910):Math.round((id-s.startX)/window.GRIM_CONFIG.pxPerMeter);
    if(!seams[m]||b&&!b.hp)return;
    const gems=seams[m].map(([x,y])=>[b ? 0-x : x,y]);
    p.geode={active:false,boss:!!b,pieces:[gems],total:gems.length,paid:0,axis:0,start:s.elapsed};
  }

  age(a){return (this.s.elapsed-a.start)*1000;}

  lift(){
    const s=this.s,p=s.player,a=p.geode;
    if(a.active)return true;
    if(!p.grounded||s.graveRush)return false;
    p.geode={...a,active:true,start:s.elapsed};
    if(a.boss)s.campaign.guardian.ms=360;
    p.sliding=true;p.slideMs=0;
    s.puff(p.x+42,p.y-8,mint,7);
    play('stone-lift');
    s.refreshTrailFeedback();
    return true;
  }

  aim(a){
    const t=clamp((this.age(a)-wait)/(2*sweep));
    const line=1-4*Math.abs(t-.5);
    const result=slice(a.pieces,a.axis,line);
    const perfect=!result.clipped&&(a.axis?result.freed.length===a.total-a.paid:
      result.left.length+result.freed.length===2&&result.left.every(piece=>piece.length===2&&Math.abs(piece[0][1]-piece[1][1])>.29));
    return {...result,line,perfect};
  }

  cut(){
    const s=this.s,p=s.player,a=p.geode;
    if(a.strike||this.age(a)<wait||this.age(a)>=limit)return;
    // Sample the line at input. Keep snapshots immutable while the blade
    // follows through, and settle each travelling gem only once on arrival.
    p.geode={...a,strike:this.aim(a),start:s.elapsed};
    s.swing();
    s.refreshTrailFeedback();
  }

  step(){
    const s=this.s,p=s.player,a=p.geode,b=s.campaign.guardian,age=this.age(a);
    if(!a.active){
      if(age>=900||!p.grounded||s.graveRush||b&&b.phase!=='stagger')delete p.geode;
      return false;
    }
    if(!a.strike){
      if(age>=limit){
        delete p.geode;
        s.trailCounter('stone-skim',a.paid?'Time up · kept '+a.paid:'Geode closed');
      }
      return true;
    }
    if(age<flight)return true;
    const {freed,left,line,clipped}=a.strike;
    const n=Math.min(freed.length,b?.hp??Infinity),paid=a.paid+n;
    if(b){
      b.hp-=n;
      if(n){b.flash=230;p.geodeDamage=(p.geodeDamage||0)+n;}
    }else if(n){
      p.geodeGold=(p.geodeGold||0)+n;
      s.goldCollected+=n;s.coinCount+=n;
    }
    if(!a.axis&&a.total>2&&left.length&&(!b||b.hp)){
      p.geode={...a,axis:1,split:line,paid,pieces:left,start:s.elapsed,strike:null};
      play(n?'stone-seal':'sling-split');
    }else{
      delete p.geode;
      const result=paid?(b?paid+' damage':'+'+paid+' Gold'):clipped?'Gem cracked':'No gems freed';
      s.trailCounter(paid?'stone-seal':'stone-skim','Geode · '+result);
    }
    return true;
  }

  prompt(result){
    const s=this.s,a=s.player.geode;
    const cue=(text,detail='',control='')=>s.ui.showTrailFeedback(text,detail,control,false,true);
    if(!a.active)return cue('Slide · lift geode',result,'slide');
    if(a.strike)return cue(a.strike.clipped?'Gem cracked':'Splitting stone');
    const aim=this.aim(a);
    const ready=this.age(a)>=wait&&aim.perfect;
    const hint=a.axis?(a.pieces.length>1?'Split both pairs':'Split the pair'):a.total===4?'Make two pairs':'One gem per piece';
    return cue(ready?'Cut now':'Cut between gems',hint,ready?'attack':'');
  }

  hide(){this.g?.setVisible(false);}

  draw(){
    const s=this.s,p=s.player,a=p.geode;
    if(!a)return this.hide();
    const g=this.g??=s.add.graphics().setDepth(16.4);
    g.clear().setVisible(true);
    const age=this.age(a),still=s.reducedMotion;
    const lift=!a.active?0:a.axis||a.strike||still?1:1-(1-clamp(age/wait))**2;
    const w=31+lift*(Math.min(107,s.width*.264)-31),h=21+lift*36;
    const x=Math.min(p.x+87+lift*43,s.cameraX+s.width-w-24);
    const y=Math.max(s.renderCameraY+80+h,p.y-51-76*lift);
    const hit=a.strike,t=hit?clamp(age/flight):0;
    const cutX=a.split??(hit&&!a.axis?hit.line:null),cutY=hit&&a.axis?hit.line:null;
    const dx=cutX==null?0:a.axis?5:5*clamp(t*4);
    const dy=cutY==null?0:6*clamp(t*4);
    const col=u=>x+u*w+(u<cutX?-dx:dx);
    const row=v=>y+v*h+(v<cutY?-dy:dy);
    const fade=hit&&(a.axis||!hit.left.length||a.total===2)?1-t:1;
    // A separated slab drops out of the next pass with its crystal.
    for(const piece of a.pieces){
      const lo=cutX==null||piece[0][0]<cutX;
      const bounds=a.axis?(lo?[-1,cutX]:[cutX,1]):[-1,1];
      const xs=!a.axis&&hit?[-1,cutX,1]:bounds,ys=cutY==null?[-1,1]:[-1,cutY,1];
      for(let i=1;i<xs.length;i++)for(let j=1;j<ys.length;j++){
        const ox=xs[i]<=cutX?-dx:dx,oy=ys[j]<=cutY?-dy:dy;
        slab(g,x+xs[i-1]*w+ox,y+ys[j-1]*h+oy,x+xs[i]*w+ox,y+ys[j]*h+oy,fade);
      }
    }
    for(const gem of a.pieces.flat()){
      const [u,v]=gem,fx=col(u),fy=row(v);
      const fly=hit?.freed.some(([i,j])=>i===u&&j===v);
      const k=fly&&!still?clamp((t-.15)/.85):0;
      const tx=a.boss?p.x+Math.min(327,s.width*.38):p.x;
      const ty=a.boss?p.y-Math.min(438,s.height*.885)*.64:p.y-56;
      const size=4+lift*6;
      jewel(g,fx+(tx-fx)*k,fy+(ty-fy)*k-37*Math.sin(Math.PI*k),size,fly?1:fade);
    }
    if(!a.active){
      g.lineStyle(3,mint).beginPath().arc(x,y,40,-Math.PI/2,Math.PI*(1.5-2*age/900)).strokePath();
      return;
    }
    const aim=hit||this.aim(a);
    if(!hit&&age<wait)return;
    const color=aim.perfect?gold:aim.clipped?red:mint;
    const pos=a.axis?y+h*aim.line:x+w*aim.line;
    const ends=a.axis?[x-w-11,pos,x+w+11,pos]:[pos,y-h-11,pos,y+h+11];
    g.lineStyle(7,ink,1-t).lineBetween(...ends);
    g.lineStyle(aim.perfect?4:3,color,1-t).lineBetween(...ends);
    if(!hit&&aim.clipped){
      const cx=a.axis?x:pos,cy=a.axis?pos:y;
      g.fillStyle(ink).fillCircle(cx,cy,10);
      g.lineStyle(3,red).lineBetween(cx-5,cy-5,cx+5,cy+5).lineBetween(cx-5,cy+5,cx+5,cy-5);
    }
    if(hit){
      g.lineStyle(2,light,1-t).lineBetween(...ends);
      if(!still)for(let i=0;i<9;i++){
        const u=(i-4)/4,d=(i%2?1:-1)*t*(24+i*4);
        const px=a.axis?x+w*u:pos+d,py=(a.axis?pos+d:y+h*u)+40*t*t;
        g.fillStyle(i%2?color:light,1-t).fillTriangle(px-3,py-3,px+4,py,px,py+4);
      }
      return;
    }
    for(const side of [-1,1]){
      const tip=a.axis?x+side*(w+7):y+side*(h+7);
      g.fillStyle(color);
      if(a.axis)g.fillTriangle(tip,pos,tip+side*10,pos-7,tip+side*10,pos+7);
      else g.fillTriangle(pos,tip,pos-7,tip+side*10,pos+7,tip+side*10);
    }
    g.fillStyle(ink,.94).fillRoundedRect(x-49,y+h+20,98,7,3);
    g.fillStyle(mint).fillRect(x-46,y+h+22,92*(1-age/limit),3);
  }
}

function slab(g,l,u,r,d,alpha){
  const bevel=Math.min(13,(r-l)*.22,(d-u)*.22);
  if(bevel<1)return;
  // Three nested rings of chipped facets around the violet crystal bed.
  const w=r-l,h=d-u;
  const rim=[point(l,u+bevel),point(l+bevel,u+2),point(l+w*.39,u),
    point(r-bevel,u+3),point(r,u+bevel),point(r-1,u+.58*h),
    point(r,d-bevel),point(r-bevel,d-2),point(l+w*.42,d),
    point(l+bevel,d-1),point(l,d-bevel),point(l+1,u+.42*h)];
  const inner=rim.map(({x,y},i)=>point(x+(l+w*.5-x)*(.09+i%3*.024),y+(u+h*.5-y)*(.17+i%4*.035)));
  g.fillStyle(0x282337,alpha).fillPoints(rim,true);
  g.lineStyle(5,ink,alpha).strokePoints(rim,true);
  const slate=[0x91869a,0xb4b0b0,0x807990,0x626780,0x43405c,0x51516a,0x38415d,0x696381,0x463c59,0x837588,0x67607d,0x938994];
  for(let i=0;i<rim.length;i++){
    const k=(i+1)%rim.length,a=rim[i],b=rim[k],c=inner[i],e=inner[k];
    g.fillStyle(slate[i],alpha).fillTriangle(a.x,a.y,b.x,b.y,c.x,c.y);
    g.fillStyle(slate[(i+4)%12],alpha*.73).fillTriangle(b.x,b.y,e.x,e.y,c.x,c.y);
    if(w<44||h<33)continue;
    const x=(c.x+e.x)*.5,y=(c.y+e.y)*.5;
    g.fillStyle(i%2?0x644e81:0x564e77,alpha*.84).fillTriangle(c.x,c.y,e.x,e.y,
      x+(l+w*.5-x)*.32,y+(u+h*.5-y)*.32);
    g.lineStyle(1.2,0xd6bcff,alpha*.62).lineBetween(c.x,c.y,e.x,e.y);
  }
  g.lineStyle(1.3,0xdbd1c7,alpha*.9).strokePoints(rim,true);
}

function jewel(g,x,y,r,alpha){
  const shape=[point(x-r,y),point(x,y-r*1.42),point(x+r,y),point(x,y+r*1.42)];
  g.fillStyle(gold,.12*alpha).fillCircle(x,y,1.94*r);
  g.fillStyle(gold,alpha).fillPoints(shape,true);
  g.lineStyle(4,ink,alpha).strokePoints(shape,true);
  g.fillStyle(light,alpha).fillTriangle(x-r,y,x,y-r*1.42,x,y+2);
  g.fillStyle(0xd97635,alpha).fillTriangle(x-r,y,x,y+r*1.42,x,y+2);
  g.lineStyle(1.5,light,alpha).strokePoints(shape,true);
}
