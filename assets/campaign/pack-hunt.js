// Both hunters cross the same stretch of snow in one stride. The farther
// hunter needs a head start. All times are on the encounter clock in ms.
const stride=1200, decision=2300, burst=360;
const left={x:.28},right={x:.73},inward={x:.81,drift:-.18},outward={x:.36,drift:-.18};
const hunts=[[left],[right,left],[left,inward,outward],[right,outward,inward,left]];
const ink=0x102039,mint=0x84ffe3,white=0xf9ffff,blue=0x60c9fc,gold=0xffc543,red=0xff886a;
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);
const clamp=t=>Math.max(0,Math.min(1,t));
const pair=a=>a.wolf!=null&&a.blade!=null;
const first=a=>pair(a)?Math.min(a.wolf,a.blade):a.wolf??a.blade;
const radius=a=>a.track===0?.112:.084;
const quarry=a=>hunts[a.track][a.index];
function target(a,ms){
  const {x,drift=0}=quarry(a);
  return x+drift*clamp((ms-(first(a)??ms))/stride);
}

// Solve for the crossing time, including any fraction of a frame. Before
// the second launch, show exactly where the two would meet if pressed now.
function crossing(a){
  const blade=a.blade??a.ms,wolf=a.wolf??a.ms;
  const ms=(stride+blade+wolf)/2,x=(ms-blade)/stride;
  const hit=Math.abs(target(a,ms)-x)<=radius(a);
  return {ms,x,hit};
}

export class PackHunt {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  available(){
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    if(!this.f.campaign.packHunt||p.hp<=0||s.graveRush||p.pack||p.grounded||p.hovering)return;
    if(b)return this.f.snow.parry(b)?(s.campaign.hard?3:2):undefined;
    return this.f.snow.trail();
  }

  begin(){
    const track=this.available();
    if(track==null)return false;
    const s=this.s,b=s.campaign.guardian,p=s.player;
    if(b){b.phase='pack';b.ms=0;b.snowSpent=true;}
    else p.wispMs=null;
    p.jumpHeld=false;p.bufferJumpMs=0;p.hoverPressKind='none';
    p.pack={track,index:0,hits:0,ms:-520};
    sound('twins-rise');
    return true;
  }

  send(who){
    const s=this.s,p=s.player,a=p.pack;
    if(a.ms<0||a[who]!=null||a.result!=null)return;
    p.pack={...a,[who]:a.ms};
    if(who==='blade')s.swing();
    else sound('wheel-bend');
  }

  step(dt,b){
    const s=this.s,p=s.player;
    // Rewind snapshots keep player fields by reference. Never mutate an
    // earlier flight, including on the frame which deposits the reward.
    const a=p.pack={...p.pack};
    const lit=first(a)!=null&&!pair(a)&&crossing(a).hit;
    a.ms+=dt;
    if(a.result==null){
      const both=pair(a),meet=crossing(a);
      const end=both?meet.ms:first(a)==null?decision:first(a)+stride;
      if(a.ms<end){
        if(!lit&&first(a)!=null&&!both&&meet.hit)sound('twins-latch');
        return;
      }
      a.result=both&&meet.hit;
      a.end=end;
      a.at=both?meet.x:target(a,end);
      const {x,y}=this.point(a.at);
      s.puff(x,y,a.result?gold:blue,a.result?14:6);
      sound(a.result?'twins-crack':'wisp-pass');
    }
    if(a.ms<a.end+burst)return;
    if(a.result){
      a.hits++;
      if(b){
        b.hp--;p.packDamage=(p.packDamage||0)+1;
        const h=this.f.currentHeart(b);
        s.puff(h.x,h.y,gold,12);
      }else{
        s.coinCount++;s.goldCollected++;p.packGold=(p.packGold||0)+1;
        s.puff(p.x,p.y-45,gold,8);
      }
      sound('wheel-hit');
    }
    if(a.index+1<hunts[a.track].length&&(!b||b.hp)){
      p.pack={track:a.track,index:a.index+1,hits:a.hits,ms:a.ms-a.end-burst};
      return;
    }
    delete p.pack;
    if(b){
      b.ms=0;
      if(!a.hits)this.f.gather(b);
      else{
        this.f.finishCast(b,true);
        if(b.phase==='recover')b.phase='struck';
      }
    }
    s.trailCounter(a.hits?'twins-gold':'twins-crack',a.hits?
      'Pack Hunt · '+(b?a.hits+' damage':'+'+a.hits+' Gold'):'Miss · Send the farther one first');
  }

  cue(){
    const a=this.s.player.pack;
    const count=(a.index+1)+' / '+hunts[a.track].length;
    if(a.ms<0)return {text:'Pack Hunt',option:'Jump sends wolf · Cut sends blade'};
    if(a.result!=null)return {text:a.result?'Caught!':'Wisp escaped',option:count};
    const wolf=quarry(a).x<.5;
    if(first(a)==null)return {text:wolf?'Jump · Send wolf first':'Cut · Send blade first',
      option:count+' · Start on the far side',control:wolf?'jump':'attack'};
    const meet=crossing(a);
    if(pair(a))return {text:meet.hit?'Closing in':'Wide',option:count};
    const blade=a.wolf!=null,key=blade?'Cut':'Jump';
    const late=blade!==wolf||!meet.hit&&(blade?meet.x<target(a,meet.ms):meet.x>target(a,meet.ms));
    if(late)return {text:blade!==wolf?'Other side first':'Too late',option:count};
    return meet.hit?{text:key+' now!',control:blade?'attack':'jump',option:count}:
      {text:'Wait · '+key+' on gold',option:count};
  }

  point(u){
    const s=this.s,p=s.player,tall=s.width<=s.height;
    // In landscape the wolf's tail has to clear the Shoot and Cut buttons.
    const edge=tall?0:Math.min(152,26+Math.max(97,s.height*.29));
    const width=Math.max(96,Math.min(304,s.width*.68-edge-98));
    return {x:p.x+37+width*u,y:s.terrain.anchorAt(p.x)-72,width};
  }

  draw(g,b){
    const s=this.s,p=s.player,a=p.pack,ms=a.end??a.ms;
    const meet=crossing(a),active=first(a)!=null,lit=active&&meet.hit;
    const {x,y,width}=this.point(0),at=u=>x+width*u;
    const u=target(a,ms),aim=at(u),r=radius(a);
    const blade=a.blade==null?0:clamp((ms-a.blade)/stride);
    const wolf=a.wolf==null?1:1-clamp((ms-a.wolf)/stride);
    const line=(l,h,d,v,color,w)=>g.lineStyle(w,color,1).lineBetween(l,h,d,v);
    const dot=(l,h,d,color)=>g.fillStyle(color,1).fillCircle(l,h,d);
    const ring=(l,h,d,color,w)=>g.lineStyle(w,color,1).strokeCircle(l,h,d);
    const diamond=(l,h,d,color)=>{
      for(const sign of [-1,1])g.fillStyle(color,1).fillTriangle(l-d,h,l+d,h,l,h+d*sign);
    };
    if(a.result!=null){
      const t=clamp((a.ms-a.end)/burst),hit=at(a.at);
      const to=b?this.f.currentHeart(b):{x:p.x,y:p.y-46};
      const endX=a.result?to.x:aim,endY=a.result?to.y:y-62;
      const fly=hit+(endX-hit)*t,up=y+(endY-y)*t;
      if(!s.reducedMotion){
        if(a.result){
          // Snap both jaws shut, then throw the splinters out from the bite.
          for(let i=0;i<8;i++){
            const angle=i*Math.PI/4+.25,dx=Math.cos(angle),dy=Math.sin(angle);
            const near=6+36*t,far=near+(1-t)*(i%2?15:26);
            line(hit+near*dx,y+near*dy,hit+far*dx,y+far*dy,i%2?gold:white,3);
          }
          this.wolf(g,hit+13*t,y+18*t,Math.min(1,width/196)*(1-t),Math.PI*t);
        }
        g.lineStyle(3,a.result?gold:mint,1-t).strokeCircle(hit,y,13+33*t);
        line(hit,y,fly,up,ink,6);line(hit,y,fly,up,a.result?gold:blue,3);
      }
      diamond(fly,up,10,ink);diamond(fly,up,7,a.result?gold:blue);
      return;
    }
    const tone=lit?gold:mint;
    line(x,y,at(1),y,ink,6);line(x,y,at(1),y,blue,2);
    // The two teeth bracket the actual hit region. A moving quarry leaves
    // its smaller hollow outline at the projected point of interception.
    if(quarry(a).drift){
      const end=at(quarry(a).x+quarry(a).drift),side=Math.sign(quarry(a).drift);
      for(const d of [-1,1])line(end-side*6,y+24+d*5,end,y+24,ink,4);
      if(active)ring(at(target(a,meet.ms)),y,11,white,2);
      line(end,y+24,end-side*13,y+24,ink,4);
      for(const d of [-1,1])line(end-side*6,y+24+d*5,end,y+24,white,2);
    }
    for(const edge of [aim-width*r,aim+width*r]){
      line(edge,y-15,edge,y+15,ink,5);line(edge,y-14,edge,y+14,tone,2);
    }
    dot(aim,y,13,ink);diamond(aim,y,10,tone);diamond(aim,y,5,white);
    for(const sign of [-1,1])line(aim+sign*2,y,aim+sign*7,y-3,ink,2);
    if(active){
      const marker=at(meet.x);
      line(marker,y-30,marker,y-14,ink,4);
      diamond(marker,y-32,10,ink);diamond(marker,y-32,7,lit?gold:blue);
      if(lit)ring(aim,y,18,gold,3);
    }else{
      const time=clamp(1-ms/decision),far=quarry(a).x<.5?at(1):x;
      ring(aim,y,19,ink,4);
      g.lineStyle(2,time<.25?red:white,1).beginPath().arc(aim,y,19,-Math.PI/2,Math.PI*(2*time-.5)).strokePath();
      if(a.ms>=0)for(const k of [-1,1])line(far+k*6,y-35,far,y-27,gold,4);
    }
    const bx=at(blade),wx=at(wolf);
    if(blade>0&&!s.reducedMotion)line(Math.max(x,bx-32),y,bx,y,gold,5);
    for(const [weight,c] of [[9,ink],[5,gold],[2,white]])
      g.lineStyle(weight,c,1).beginPath().arc(bx-10,y,16,-1.42,1.42).strokePath();
    if(wolf<1&&!s.reducedMotion)for(let i=0;i<3;i++){
      const trail=wx+24+i*6,dy=-8+i*6;
      line(trail,y+dy,Math.min(at(1)+42,trail+32),y+dy,i===1?white:mint,2);
    }
    this.wolf(g,wx,y,Math.min(1,width/196),s.reducedMotion?0:(1-wolf)*Math.PI*9);
  }

  // Keep the nose at the collision point while the spine, paws and tail
  // cycle behind it. A dark silhouette keeps the white fur visible on snow.
  wolf(g,x,y,k,phase){
    const step=Math.sin(phase),rise=3*Math.abs(step);
    const facet=(color,...v)=>{
      g.fillStyle(color,1).beginPath().moveTo(x+k*v[0],y+k*v[1]);
      for(let i=2;i<v.length;i+=2)g.lineTo(x+k*v[i],y+k*v[i+1]);
      g.closePath().fillPath();
    };
    const back=-12-rise;
    facet(ink,30,back,47,back-4,59,back-9+5*step,53,back+3,38,6);
    facet(blue,37,back,55,back-4+5*step,50,back+2,39,2);
    for(const side of [-1,1]){
      const h=side<0?14:36,d=side*step*8;
      facet(ink,h-6,0,h+6,0,h+d+3,16,h+d-7,16,h+d-5,12);
      facet(side<0?white:blue,h-3,1,h+3,0,h+d+1,14,h+d-4,14);
    }
    facet(ink,-3,-2,6,-7,11,-23,16,-15,22,-22,23,back,39,back-2,47,1,38,9,27,6,15,12,9,5,0,4);
    facet(mint,1,-1,8,-5,12,-16,15,-10,20,-16,20,back+3,36,back+1,42,1,33,4,25,1,15,9,10,3,2,2);
    facet(blue,17,-5,34,back+2,40,2,24,-1,17,6);
    facet(white,2,0,11,-3,17,1,14,7,10,2);
    facet(ink,7,-5,14,-8,11,-3);
    g.fillStyle(gold,1).fillCircle(x+10*k,y-5*k,1.6*k);
  }
}
