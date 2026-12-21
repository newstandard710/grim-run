// A slowed, out-of-reach swing sends its edge ahead. Both flights follow
// the blade clock. Only the road slows, and Jump or Slide can release it.
const ink=0x112039,mint=0x70ffed,gold=0xffbf42,white=0xfff5ce;
const clamp=t=>Math.max(0,Math.min(1,t));
const mix=(a,b,t)=>a+(b-a)*t;
const play=name=>window.GRIM_ACTION_AUDIO?.play('cast-'+name);
const live=o=>o.type==='bramble'&&!o.dealtDamage&&!o.destroyed;
const heights={level:76,low:32,high:180};
const target=q=>({x:q.x-26,y:q.y-27,width:52,height:54});

export class TimeCast {
  constructor(trail){this.trail=trail;this.s=trail.s;}

  tree(){
    const s=this.s,p=s.player;
    if(!s.campaign.timeCast||s.campaign.guardian||s.graveRush||p.hp<=0||p.cast||
       !p.grounded||p.onSoulPlatform||s.lowProfile||p.holdSlide||p.split||p.attackCooldownMs>0)return;
    const ob=s.obstacles.find(o=>live(o)&&o.x-p.x>0&&o.x-p.x<=390);
    if(!ob)return;
    const m=(ob.x-s.startX)/window.GRIM_CONFIG.pxPerMeter;
    const lane=ob.x===s.cutLessons[0]?'level':m===1095?'low':m===2125?'high':null;
    // Leave close swings to the ordinary blade, including Soul Cleave.
    const dx=ob.x-p.x;
    if(!lane||dx<190+126*s.powerManager.attackBonus())return;
    return {x:ob.x,m,lane,dx};
  }

  aligned(a){
    const s=this.s,p=s.player;
    if(a.lane==='high')return !p.grounded&&!s.lowProfile&&s.terrain.anchorAt(p.x)-p.y>=66;
    return p.grounded&&(a.lane==='low'?p.sliding:!s.lowProfile);
  }

  ready(a){
    if(a.hit==null||a.catchSwing!=null)return false;
    const age=this.s.elapsed-a.hit;
    return age>=.29&&age<.64&&this.aligned(a)&&!this.s.player.attackCooldownMs;
  }

  // Only a new swing started in the return window can catch the blade.
  begin(){
    const s=this.s,p=s.player,a=p.cast;
    if(a){
      if(this.ready(a))p.cast={...a,catchSwing:s.swingSequence};
      return;
    }
    if(!(p.focusMs>0))return;
    const tree=this.tree();
    if(tree&&tree.dx<=350)p.cast={...tree,swing:s.swingSequence};
  }

  cut(hits){
    const s=this.s,p=s.player,a=p.cast;
    if(a.sent==null){
      if(a.swing!==s.swingSequence||!p.grounded||s.lowProfile||
         !hits(target({x:p.x+84,y:p.y-76})))return;
      // Keep previous Rewind frames intact. Heights are relative to the
      // terrain so a suspended flight can resume at a different screen size.
      const from=p.x+84;
      p.cast={...a,from,sent:s.elapsed,flight:(a.x-from)/790};
      play('send');
      return;
    }
    if(a.catchSwing!==s.swingSequence||!this.aligned(a))return;
    const q=this.point(a);
    if(!hits(target(q)))return;
    delete p.cast;
    p.castCatches=(p.castCatches||0)+1;
    this.trail.observe('Caught the blade',a.m);
    this.trail.bank();
    s.puff(q.x,q.y,mint,10);
    s.trailCounter('cast-catch','Time Cast · Refilled');
  }

  step(){
    const s=this.s,p=s.player,a=p.cast;
    if(!s.campaign.timeCast||s.campaign.guardian||s.graveRush||p.hp<=0){
      delete p.cast;return;
    }
    if(a.hit!=null){
      if(s.elapsed-a.hit>=.93){
        delete p.cast;
        this.trail.observe('Blade slipped past',a.m);
      }
      return;
    }
    const ob=s.obstacles.find(o=>o.x===a.x&&live(o));
    if(!ob||p.x>=a.x||(a.sent==null&&!p.attackMs)){delete p.cast;return;}
    if(a.sent==null||s.elapsed-a.sent<a.flight)return;
    // Resolve one real tree, including its Soul, log or moth, on the
    // crossing frame even if a long frame carries the blade past the bark.
    p.cast={...a,hit:s.elapsed};
    p.castTrees=(p.castTrees||0)+1;
    this.trail.observe('Time Cast · '+a.lane,a.m);
    s.cutObstacle(ob,ob,target(this.point(p.cast)));
    play('turn');
  }

  point(a){
    const s=this.s,p=s.player;
    if(a.hit==null){
      const u=clamp((s.elapsed-a.sent)/a.flight),x=mix(a.from,a.x,u);
      return {x,y:s.terrain.anchorAt(x)-76-16*4*u*(1-u)};
    }
    // A press on the last gold frame still gets its full blade sweep.
    const t=s.elapsed-a.hit,u=clamp(t/.39),away=a.catchSwing==null?clamp((t-.69)/.24):0;
    const x=mix(a.x,p.x+84,u)+42*4*u*(1-u)-156*away;
    const height=mix(76,heights[a.lane],u)+(a.lane==='low'?-10:38)*4*u*(1-u);
    return {x,y:s.terrain.anchorAt(x)-height};
  }

  cue(){
    const s=this.s,p=s.player,a=p.cast;
    if(!a){
      const tree=this.tree();
      if(!tree)return;
      if(p.focusMs>0&&tree.dx<=350)return {text:'Cut to cast the blade',control:'attack'};
      if(this.trail.available()&&tree.dx>=245)return {text:'Slow Time for a long cut',control:'crossbow'};
      return;
    }
    if(a.hit==null)return {text:'Time Cast'};
    if(s.elapsed-a.hit>=.64||a.catchSwing!=null)return;
    if(this.ready(a))return {text:'Cut to catch the blade',control:'attack'};
    if(a.lane==='low'&&!p.sliding)return {text:'Hold Slide for the blade',control:'slide'};
    if(a.lane==='high'&&p.grounded)return {text:'Hold Jump for the blade',control:'jump'};
    return {text:'Returning · Cut on gold'};
  }

  draw(g){
    const s=this.s,p=s.player,a=p.cast;
    if(!a){
      const tree=this.tree();
      if(!tree||!(p.focusMs>0||this.trail.available()&&tree.dx>=245))return;
      // On a narrow phone the bark can still be offscreen when the
      // player needs to act. Point ahead until the mark meets its tree.
      const x=Math.min(tree.x+16,s.cameraX+s.width-34),y=s.terrain.anchorAt(x)-76;
      const ahead=x<tree.x+16,c=p.focusMs>0&&tree.dx<=350?gold:mint;
      g.fillStyle(ink,.94).fillCircle(x,y,17);
      g.lineStyle(2,c,1).strokeCircle(x,y,16);
      for(const d of [-1,1]){
        const tip=ahead&&d>0?30:20,base=50-tip;
        g.fillStyle(c,1).fillTriangle(x-8,y+d*10,x+8,y+d*10,x,y)
          .fillTriangle(x+d*tip,y,x+d*base,y-6,x+d*base,y+6);
      }
      return;
    }
    if(a.sent==null)return;
    const q=this.point(a),{x,y}=q,lit=this.ready(a),c=lit?gold:mint;
    const age=s.elapsed-a.hit,alpha=a.hit==null?1:1-clamp((age-.69)/.24);
    const d=a.hit==null?1:-1;
    if(!s.reducedMotion)for(let i=-1;i<=1;i++){
      const v=y+i*12;
      g.fillStyle(c,alpha*.7).fillTriangle(x,v-2,x,v+2,x-d*(i?33:51),v+i*5);
    }
    // Two swept edges share a pivot. Keep the silhouette when motion is reduced.
    const angle=s.reducedMotion?.45:(s.elapsed-a.sent)*12;
    for(const side of [-1,1]){
      const u=Math.cos(angle)*side,v=Math.sin(angle)*side;
      for(const [w,color] of [[9,ink],[5,c],[2,white]]){
        g.lineStyle(w,color,alpha).beginPath().moveTo(x,y);
        for(let i=1;i<=10;i++){
          const t=i/10,r=16*t*(2-t),h=25*t*t;
          g.lineTo(x+r*u-h*v,y+r*v+h*u);
        }
        g.strokePath();
      }
    }
    g.fillStyle(ink,alpha).fillCircle(x,y,8).fillStyle(white,alpha).fillCircle(x,y,5);
    if(a.hit==null||age>=.64)return;
    const r=lit?34:39;
    g.lineStyle(6,ink,alpha).strokeCircle(x,y,r);
    g.lineStyle(3,c,alpha).strokeCircle(x,y,r);
    if(lit)g.lineStyle(4,white,1).beginPath().arc(x,y,r,-Math.PI/2,
      Math.PI*(2*(.64-age)/.35-.5)).strokePath();
  }
}
