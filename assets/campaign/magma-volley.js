// The coal and blade use the same coordinates between the two pillars.
// Fold the flight at each wall, including its predicted landing point.
const ink=0x201727, ember=0xff642c, mint=0x73ffe1, gold=0xffcf50, white=0xfff6dc;
const clamp=x=>Math.max(0,Math.min(1,x));
const play=name=>window.GRIM_ACTION_AUDIO?.play(name);
const fold=x=>1-Math.abs(1-((x%2+2)%2));
const half=.17, glide=900, slam=370;
const period=v=>!v.hits?1320:1320-90*v.hits;
const at=(v,t)=>fold(v.from+v.dx*t);
const height=(v,t)=>v.hits?4*t*(1-t):1-t*t;
export const landing=v=>at(v,1);
const aligned=v=>Math.abs(landing(v)-v.blade)<=half+1e-8;

export class MagmaVolley {
  constructor(fight){this.s=fight.scene;}

  offer(){
    const s=this.s,p=s.player,b=s.campaign.guardian;
    if(!s.campaign.magmaVolley||p.slab||p.volleyEdge!=null||p.stackEdge!=null||!p.grounded||
      p.sliding||p.holdSlide||p.attackMs>0||s.graveRush||!s.gunUnlocked||s.gunCooldownMs>0)return;
    if(b){
      if(b.causeway&&(!b.double||b.slab)&&b.brace!=='cut'&&(b.phase==='mark'||b.phase==='break')&&
        p.x<b.left&&b.left-p.x<=160)return b.left;
      return;
    }
    const gap=s.terrain.nextOpenGap(p.x,p.x+s.speed*1.1);
    if(!gap||gap.start<=p.x)return;
    const marks=[...s.forestRoute.slabs.keys()];
    if(gap.start===marks[0]||gap.start===marks[1]||gap.start===marks.at(-1))return gap.start;
  }

  shoot(){
    const edge=this.offer();
    if(edge==null)return false;
    const s=this.s,p=s.player;
    p.volleyEdge=edge;
    p.visualFireMs=window.GRIM_COMBAT_ART?.FIRE_MS||180;
    p.visualShotMotion=s.combatArt?.shotReady===true;
    s.motionArt?.rising?.acceptBow();
    s.puff(edge,p.y-39,mint,7);
    play('bow-shot');
    return true;
  }

  begin(r){
    const s=this.s,p=s.player,b=s.campaign.guardian;
    const n=b?(s.campaign.hard?4:3):r.left===s.forestRoute.gaps[0].x?1:r.left===s.forestRoute.gaps[1].x?2:3;
    const reverse=b&&b.pass%2===0;
    const target=reverse?.14:n<=2?.86:.60;
    const from=reverse?.82:.18;
    // The third crossing banks into the middle. The next punch comes
    // from the opposite side, so start with the blade on the right.
    p.slab={...r,volley:{n,blade:from,from,dx:(reverse?-target:n===3?2-target:target)-from,hits:0,ms:0}};
    play('slab-board');
  }

  move(r,dt){
    const s=this.s,p=s.player,v={...r.volley};
    // Rewind keeps the previous trajectory and paddle position by reference.
    p.slab={...r,volley:v};
    if(v.finish==null){
      const span=period(v),step=Math.min(dt,span-v.ms);
      const steer=ms=>{v.blade=Math.max(half,Math.min(1-half,v.blade+(s.ui.cutting?ms:-ms)/glide));};
      steer(step);
      v.ms+=step;
      const u=(v.hits+v.ms/span)/v.n;
      p.x=r.left+(r.right-r.left)*.62*u;
      if(v.ms<span)return;
      const caught=aligned(v);
      v.from=landing(v);
      v.ms=dt-step;
      const offset=(v.from-v.blade)/half;
      if(caught){
        v.hits++;
        // The blade sends a centered catch across the gap. Its tips add
        // sideways speed, so two players can get different return paths.
        v.dx=(v.from>.5?-1:1)*.70+offset*.48;
        play('slab-ring');
        if(v.hits<v.n){steer(v.ms);return;}
      }else{
        v.drop=true;
        play('slab-land');
      }
      v.finish=p.x;
    }else v.ms+=dt;

    const t=clamp(v.ms/slam);
    p.x=v.finish+(r.right-v.finish)*t*t;
    if(t<1)return;
    delete p.slab;
    p.x=r.right;
    const b=s.campaign.guardian,n=r.boss?Math.min(b.hp,v.hits):v.hits;
    if(!n)return s.trailCounter('slab-land','Move the blade under the coal');
    if(r.boss){
      b.hp-=n;p.volleyDamage=(p.volleyDamage||0)+n;
      if(!b.hp){
        b.phase='fall';b.ms=0;b.hitPart='fist';b.scrollRate=.31;
        play('guardian-basalt-fall');
      }
    }else{
      s.coinCount+=n;s.goldCollected+=n;p.volleyGold=(p.volleyGold||0)+n;
    }
    p.slabImpact={boss:r.boss,x:p.x,at:s.elapsed,volley:n};
    s.puff(p.x+10,p.y-7,gold,8+4*n);
    s.trailCounter('slab-smash','Magma Volley · '+(r.boss?n+' damage':'+'+n+' Gold'));
  }

  cue(v){
    if(v.finish!=null)return v.hits?'RAM ×'+v.hits:'COASTING';
    if(aligned(v))return 'ON TARGET · '+v.hits+' / '+v.n;
    return v.blade<landing(v)?'HOLD CUT →':'← RELEASE CUT';
  }

  prompt(){
    const s=this.s,p=s.player,v=p.slab?.volley,b=s.campaign.guardian;
    if(v){
      const steer=v.finish==null;
      s.ui.showTrailFeedback(b?'':this.cue(v),steer?'Release ←   •   Cut →':'',
        steer&&v.blade<landing(v)?'attack':'');
    }else if(p.volleyEdge!=null){
      const right=!b||b.pass%2;
      s.ui.showTrailFeedback(b?'':'VOLLEY READY',right?'Hold Cut to move right':'Release Cut to move left',right?'attack':'');
    }else if((b||p.trailWarning)&&this.offer()!=null)
      s.ui.showTrailFeedback(b?'':p.trailWarning,'Shoot for Magma Volley','crossbow');
    else return false;
    return true;
  }

  marker(g,x,y){
    const ready=this.s.player.volleyEdge!=null;
    g.lineStyle(6,ink).strokeCircle(x,y,16);
    g.lineStyle(3,ready?gold:mint).strokeCircle(x,y,16);
    coal(g,x,y-2,8);
    g.lineStyle(3,white).lineBetween(x-9,y+9,x+9,y+9);
  }

  draw(g,v){
    const s=this.s,p=s.player;
    const left=p.x+48,w=Math.min(188,s.cameraX+s.width-left-24);
    const bottom=p.y-43,h=Math.max(54,Math.min(126,bottom-s.renderCameraY-142));
    const x=u=>left+w*u,y=u=>bottom-h*u;
    const done=v.finish!=null,lit=aligned(v),t=done?clamp(v.ms/slam):v.ms/period(v);
    const color=lit?gold:mint;
    const blade=x(v.blade),a=blade-w*half,z=blade+w*half;
    const bx=done?x(v.from):x(at(v,t)),by=done?bottom+(v.drop?55*t*t:-h*Math.sin(t*Math.PI)):y(height(v,t));
    if(!done){
      // Raised side walls, a dotted flight and a hollow diamond show where
      // to catch even with sound and motion effects disabled.
      g.fillStyle(ink,.67).fillRoundedRect(left-13,y(1)-12,w+26,h+35,10);
      for(const side of [left-11,left+w+11]){
        g.lineStyle(5,ink).lineBetween(side,y(1),side,bottom);
        g.lineStyle(2,mint).lineBetween(side,y(1),side,bottom);
        for(let i=0;i<4;i++)g.fillStyle(white).fillRect(side-2,y(i/3)-2,4,4);
      }
      for(let j=1;j<20;j++){
        const u=j/20;
        if(u>t)g.fillStyle(white,.84).fillCircle(x(at(v,u)),y(height(v,u)),1.6);
      }
      const aim=x(landing(v));
      for(const d of [-1,1]){
        g.lineStyle(2,color).lineBetween(aim,bottom-11,aim+d*10,bottom)
          .lineBetween(aim+d*10,bottom,aim,bottom+11);
      }
      g.lineStyle(4,ink).lineBetween(p.x+15,p.y-28,blade,bottom+16);
      g.lineStyle(1.5,mint).lineBetween(p.x+15,p.y-28,blade,bottom+16);
      // Two raised tips frame the actual contact span.
      for(const [end,d] of [[a,1],[z,-1]]){
        g.fillStyle(ink).fillTriangle(end-4*d,bottom-6,end+15*d,bottom+10,end-2*d,bottom+14);
        g.fillStyle(color).fillTriangle(end,bottom-1,end+12*d,bottom+10,end,bottom+11);
      }
      g.fillStyle(ink).fillTriangle(a-4,bottom+7,z+4,bottom+7,blade,bottom+25);
      g.fillStyle(color).fillTriangle(a,bottom+9,z,bottom+9,blade,bottom+20);
      g.lineStyle(3,white).lineBetween(a,bottom+9,z,bottom+9);
      g.fillStyle(ink).fillTriangle(blade-4,bottom+12,blade+4,bottom+12,blade,bottom+17);
    }
    if(v.hits&&!v.drop&&v.ms<210){
      const f=v.ms/210;
      g.lineStyle(3,gold,1-f).strokeCircle(x(v.from),bottom,12+(s.reducedMotion?0:f*24));
    }
    if(!s.reducedMotion&&!done){
      for(let i=4;i>0;i--){
        const u=Math.max(0,t-i*.018);
        g.fillStyle(ember,.64).fillCircle(x(at(v,u)),y(height(v,u)),10-i*1.6);
      }
    }
    if(!done||t<.85)coal(g,bx,by,9);
    for(let i=0;i<v.n;i++){
      const cx=p.x+(i-(v.n-1)/2)*16,cy=p.y+9;
      g.fillStyle(ink).fillCircle(cx,cy,7);
      if(i<v.hits)coal(g,cx,cy,5);
      else g.lineStyle(1.5,mint).strokeCircle(cx,cy,5);
    }
  }
}

function coal(g,x,y,r){
  g.fillStyle(ink).fillCircle(x,y,r+2);
  g.fillStyle(ember).fillCircle(x,y,r);
  g.fillStyle(gold).fillTriangle(x-r,y,x+r*.4,y-r,x+r*.7,y+r*.7);
  g.fillStyle(white).fillCircle(x-r*.18,y-r*.25,r*.36);
}
