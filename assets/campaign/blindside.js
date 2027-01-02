// The eye scans in arena fractions, always from the queen toward the runner
// first. Mirroring the whole hunt keeps the two approaches equally long.
const queen=.8, leap=520, recovery=610, stride=.00034;
const ink=0x21182b, gold=0xffce6c, mint=0x94ffdf, white=0xfff4dd, red=0xff766b;
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const orient=(b,u)=>b.huntDir===1?u:1-u;
const near=[.60,.72], far=[.89,1];
const inBand=(u,[a,z])=>u>=a-1e-8&&u<=z+1e-8;

// After molting she doubles back partway through the return sweep.
// At the turn the floor is briefly clear. A fast runner can get behind her
// before the return. A cautious one can follow in its wake.
const first=[[0,.94],[1760,-.16],[4180,1.16]];
const molt=[[0,.94],[1760,-.16],[2860,.54],[3530,.13],[5340,1.16]];
function scan(b,ms){
  const path=b.molted?molt:first,t=(ms-leap)*b.scanRate;
  for(let i=1;i<path.length;i++){
    const [at,u]=path[i-1],[end,v]=path[i];
    if(t<=end)return u+(v-u)*clamp((t-at)/(end-at));
  }
  return 1.16;
}

// Fraction of a linear step spent in the light, including a crossing
// between frames. Only distance travelled in the light gives the runner away.
export function exposed(a,z,r){
  if(a===z)return Math.abs(a)<=r?1:0;
  if(z<a)[a,z]=[z,a];
  return Math.max(0,Math.min(z,r)-Math.max(a,-r))/(z-a);
}

export class Blindside {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  target(b,lock){
    const s=this.s,p=s.player;
    if(!this.f.campaign.blindside||!b?.silkArena||b.phase!=='pinned'||b.hit||
      b.severed||b.stitch!=null||b.cuts||b.mountAt!=null||s.graveRush||
      !p.grounded||p.sliding||p.holdSlide||p.attackMs>0)return null;
    const id='eye-'+b.pass;
    if(lock!=null&&lock!==id)return null;
    const x=this.f.world(b,b.landing),y=s.terrain.anchorAt(x)-63;
    // Don't invite a shot that cannot arrive before she climbs.
    if(lock==null&&this.f.duration(b)-b.ms<100+1000*Math.abs(x-p.x)/window.GRIM_CONFIG.boltSpeed)return null;
    return {id,x,y};
  }

  begin(b,aim){
    const u=this.f.playerFraction(b);
    b.huntDir=u<.5?1:-1;
    b.huntU=orient(b,u);
    b.facing=b.huntDir;
    b.scanRate=this.f.campaign.hard?1.13:1;
    b.from=b.landing;
    b.landing=orient(b,queen);
    b.phase='blindside';b.ms=0;b.podMs=0;
    b.exposure=0;b.warned=false;
    this.s.puff(aim.x,aim.y,mint,9);
    sound('guardian-brood-stalk');
  }

  duration(b){
    if(b.phase==='ambushCut')return recovery;
    return leap+(b.molted?molt:first).at(-1)[0]/b.scanRate+620;
  }

  leaping(b){return b.ms<leap;}

  radius(){return this.f.campaign.hard?.115:.10;}

  lit(b){return Math.abs(b.huntU-scan(b,b.ms))<=this.radius();}

  warning(b){
    const now=b.huntU-scan(b,b.ms),next=b.huntU-scan(b,b.ms+270);
    return Math.abs(next)<=this.radius()+.06||now*next<=0;
  }

  power(b){
    if(b.ms<leap||this.lit(b))return 0;
    if(inBand(b.huntU,near))return 2;
    if(inBand(b.huntU,far))return this.f.campaign.hard?4:3;
    return 0;
  }

  move(b,ms){
    const dir=this.s.ui.arenaDirection;
    if(b.phase!=='blindside'||!dir)return;
    const travel=Math.max(0,b.ms+ms-Math.max(leap,b.ms));
    const u=clamp(b.huntU+travel*stride*dir*b.huntDir);
    this.s.player.x=this.f.world(b,orient(b,u));
    b.facing=dir;
  }

  step(b,previous){
    const start=Math.max(leap,previous);
    if(b.ms<=start)return;
    const u=this.f.playerFraction(b),end=orient(b,u),delta=end-b.huntU;
    // Split a long frame at every reversal so the predicted cone and the
    // actual cost agree on both halves. Resting in the light is always safe.
    let at=start,x=b.huntU;
    for(const [time] of b.molted?molt:first){
      const to=Math.min(b.ms,leap+time/b.scanRate);
      if(to<=at)continue;
      const z=b.huntU+delta*(to-start)/(b.ms-start);
      const overlap=exposed(x-scan(b,at),z-scan(b,to),this.radius());
      b.exposure+=Math.abs(z-x)*overlap;
      at=to;x=z;
    }
    b.huntU=end;
    if(b.exposure>=.045)return this.resolve(b,0,'SPOTTED');
    if(Math.abs(delta)<1e-8)b.exposure=Math.max(0,b.exposure-.00018*(b.ms-start));
    const danger=this.lit(b)||this.warning(b);
    if(danger&&!b.warned)sound('silk-warn');
    b.warned=danger;
  }

  arm(b){
    if(b.ms<leap)return;
    const power=this.power(b);
    b.facing=b.huntU<queen?b.huntDir:-b.huntDir;
    this.resolve(b,power,this.lit(b)?'SPOTTED':'OUT OF REACH');
  }

  resolve(b,power,reason){
    b.phase='ambushCut';b.ms=0;
    b.huntPower=power;b.huntHit=0;
    if(!power){b.huntMiss=reason;sound('rider-slip');}
  }

  // Lock the side on button-down, but deal damage only when the blade
  // crosses the queen. The engine tests left-facing swings in mirrored space.
  contact(b,hits){
    if(!b.huntPower||b.huntHit)return;
    const s=this.s,p=s.player,x=this.f.world(b,b.landing);
    const cx=b.facing===1?x:2*p.x-x;
    if(!hits({x:cx-36,y:p.y-109,width:72,height:86}))return;
    const damage=b.huntHit=Math.min(b.hp,b.huntPower);
    b.hp-=damage;b.flash=265;
    p.blindsideDamage=(p.blindsideDamage||0)+damage;
    if(!s.reducedMotion)s.puff(x,p.y-60,gold,14);
    sound('stitch-impact');
  }

  finish(b){
    for(const key of ['huntDir','huntU','scanRate','exposure','warned','huntPower','huntHit','huntMiss'])delete b[key];
    if(b.hp)this.f.beginClimb(b);
    else {b.phase='fall';sound('guardian-brood-fall');}
  }

  pose(b,floor,h){
    const k=this.s.reducedMotion?1:ease(b.ms/leap);
    const t=b.phase==='blindside'?k:1;
    return {x:this.f.world(b,b.from+(b.landing-b.from)*t),
      bottom:floor-1-(this.s.reducedMotion?0:55*Math.sin(Math.PI*t)),
      height:h*.78*(1-t)+Math.min(128,this.s.height*.34)*t,
      frame:b.flash?'flinch':t<1?'coil':'watch',
      angle:this.s.reducedMotion?0:-b.facing*12*b.flash/265};
  }

  draw(g,b,p,caption){
    const s=this.s;
    if(b.phase==='arrival')return 'DODGE · THEN SHOOT THE EYE';
    if(b.phase==='pinned'){
      const aim=this.target(b);
      if(!aim||s.gunCooldownMs>0)return caption;
      eye(g,aim.x,aim.y,mint,0);
      return 'CUT  /  SHOOT FOR BLINDSIDE';
    }
    if(b.phase==='ambushCut'){
      if(!b.huntHit)return b.huntMiss||'CUT';
      const t=clamp(b.ms/recovery),x=p.x,y=p.bottom-55;
      const d=s.reducedMotion?36:20+52*t;
      for(const k of b.huntPower>2?[-1,1]:[b.facing]){
        g.lineStyle(7,ink,1-t).lineBetween(x-d,y+k*d,x+d,y-k*d);
        g.lineStyle(4,gold,1-t).lineBetween(x-d,y+k*d,x+d,y-k*d);
        g.lineStyle(1.6,white,1-t).lineBetween(x-d*.7,y+k*d*.7,x+d*.7,y-k*d*.7);
      }
      return (b.huntPower>2?'BLINDSIDE':'FRONT CUT')+'  −'+b.huntHit;
    }
    if(b.phase!=='blindside')return caption;
    const at=u=>this.f.world(b,orient(b,clamp(u)));
    const x=p.x,y=p.bottom-p.h*.55,floor=p.floor,feet=s.player.x;
    if(b.ms<leap)return 'FREEZE IN RED LIGHT';
    const u=scan(b,b.ms),r=this.radius(),lit=this.lit(b),power=this.power(b);
    const left=at(u-r),right=at(u+r);
    const warning=this.warning(b);
    // The striped footprint, rather than the apparent width of the cone at
    // head height, shows exactly where moving boots give the runner away.
    for(const [band,n] of [[near,2],[far,this.f.campaign.hard?4:3]]){
      const a=at(band[0]),z=at(band[1]),dx=Math.abs(z-a),center=(a+z)/2;
      const color=power===n?white:n===2?mint:gold;
      g.fillStyle(ink,.93).fillRoundedRect(center-dx/2,floor-14,dx,16,5);
      g.lineStyle(2,color,1).strokeRoundedRect(center-dx/2,floor-14,dx,16,5);
      for(let i=0;i<n;i++){
        const px=center+Math.min(9,dx/(n+1))*(i-(n-1)/2);
        g.lineStyle(2.6,color,1).lineBetween(px-1.5,floor-3,px+1.5,floor-9);
      }
    }
    if(left!==right){
      g.fillStyle(red,lit?.38:.22).fillTriangle(x,y,left,floor,right,floor);
      for(const edge of [left,right]){
        g.lineStyle(3,ink,.67).lineBetween(x,y,edge,floor);
        g.lineStyle(1.5,red,1).lineBetween(x,y,edge,floor);
      }
      const a=Math.min(left,right),z=Math.max(left,right);
      g.fillStyle(ink,.95).fillRect(a,floor-11,z-a,12);
      g.lineStyle(2.8,red,1);
      for(let k=a+3;k<z-6;k+=9)g.lineBetween(k,floor-2,k+5,floor-10);
      g.lineBetween(a,floor,z,floor);
    }
    eye(g,x,y,lit?red:white,(at(u)-x)/this.f.bounds(b).span);
    const t=clamp(1-b.ms/this.duration(b));
    g.lineStyle(2.5,t<.22?red:mint,1).beginPath().arc(x,y,20,-Math.PI/2,Math.PI*(2*t-.5)).strokePath();
    const cy=floor-108;
    g.fillStyle(ink,.96).fillCircle(feet,cy,14);
    if(power){
      // The blade replaces the travel arrow on either striking mark.
      g.lineStyle(2,power>2?gold:mint,1).strokeCircle(feet,cy,13)
        .lineBetween(feet-6,cy+8,feet+1,cy-8);
      g.fillStyle(white,1).fillTriangle(feet-3,cy-7,feet+4,cy-8,feet+9,cy+3);
    }else if(lit||warning){
      for(const d of [-1,1])g.fillStyle(lit?red:white,1).fillRect(feet+4*d-2,cy-6,4,12);
      if(b.exposure>0)g.lineStyle(3,red,1).beginPath().arc(feet,cy,12,-Math.PI/2,Math.PI*(2*b.exposure/.045-.5)).strokePath();
    }else{
      const d=b.huntDir;
      g.fillStyle(mint,1).fillTriangle(feet-d*5,cy-7,feet+d*7,cy,feet-d*5,cy+7);
    }
    if(lit)return 'FREEZE · LET GO';
    if(power>2)return 'CUT NOW · '+power+' DAMAGE';
    if(power)return warning?'CUT FOR 2 OR FREEZE':'CUT FOR 2 OR PASS HER';
    if(warning)return 'STOP · LIGHT INCOMING';
    return b.huntDir===1?'MOVE RIGHT TO GOLD':'MOVE LEFT TO GOLD';
  }
}

function eye(g,x,y,color,look){
  g.fillStyle(ink,1).fillEllipse(x,y,39,26);
  g.lineStyle(2,white,.95).strokeEllipse(x,y,35,21);
  g.fillStyle(color,1).fillEllipse(x,y,28,15);
  g.fillStyle(ink,1).fillEllipse(x+look*9,y,6,14);
  g.fillStyle(white,1).fillCircle(x+look*9-2,y-3,1.8);
}
