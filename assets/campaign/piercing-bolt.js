// The diamond sits between the actual muzzle and the selected target.
// The first one crosses a standing shot. Later ones skim the ice or hang
// above the shot so the runner has to change the angle of the bolt.
const ink=0x13213a, ice=0x96eaff, gold=0xffc24a, white=0xfff9dc;
const fraction=.44, flightMs=190;
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));

export class PiercingBolt {
  constructor(fight){this.fight=fight;this.scene=fight.scene;}

  lane(){
    const s=this.scene,p=s.player,b=s.campaign.guardian;
    if(!s.campaign.piercingBolt||p.twins||s.graveRush)return;
    if(b)return b.phase==='open'&&b.wispDuel&&!b.volleyHit?(b.cycle%2?'slide':'jump'):null;
    if(p.wispMs==null)return;
    switch(p.nextWisp){
      case 1:return 'stand';
      case 2:return 'jump';
      case 3:return 'slide';
      default:{
        const remaining=s.forestRoute.wisps.length-p.nextWisp;
        if(remaining===1)return 'jump';
        if(remaining===0)return 'slide';
      }
    }
  }

  sight(){
    const lane=this.lane();
    if(!lane)return;
    const s=this.scene,p=s.player,b=s.campaign.guardian;
    const ms=b?b.ms:p.wispMs, left=(b?this.fight.duration(b):1440)-ms;
    if(!this.fight.canCueShot(left))return;
    const aim=this.fight.target();
    if(!aim)return;
    const floor=s.terrain.anchorAt(p.x),from=window.GRIM_COMBAT_ART?.muzzle(s)||{x:p.x+29,y:p.y-58};
    const center=b?740:p.nextWisp<=3?620:825;
    const offset=ms-center;
    // A moving diamond eases into reach, then pulls away. Low diamonds
    // never cross the standing line. Leave room for a tucked jump after dodging a sweep.
    const drift=clamp((Math.abs(offset)-85)*.091,0,33);
    const high=lane==='jump',low=lane==='slide';
    const height=high?174:low?36:65;
    const shift=high?-drift:low?drift:clamp(offset*.052,-32,32);
    const x=mix(from.x,aim.x,fraction),line=mix(from.y,aim.y,fraction);
    const y=mix(floor-height,aim.y,fraction)+shift;
    const radius=high?17:11;
    const ready=Math.abs(line-y)<=radius;
    return {lane,from,aim,x,y,line,radius,ready,offset};
  }

  cue(){
    const mark=this.sight();
    if(!mark)return;
    const {lane,ready,offset}=mark;
    if(ready)return {text:'Shoot through gold',control:'crossbow'};
    if(offset>230)return;
    if(lane==='stand')return {text:'Wait for the gold diamond'};
    const jump=lane==='jump',p=this.scene.player;
    // Death's Delay slows the diamond, but the player still jumps in real time.
    const rate=p.slowMs>0?this.scene.powerManager.slowEffect().multiplier:1;
    const lead=jump?435-Math.min(380,p.slowMs||0)*(1-rate):275;
    if(offset < -lead)return {text:jump?'High diamond ahead':'Low diamond ahead'};
    if(jump&&offset>0&&p.grounded)return;
    return {text:jump?'Hold Jump · shoot high':'Hold Slide · shoot low',control:lane};
  }

  lock(bolt){
    const mark=this.sight();
    if(!mark?.ready||bolt.campaignTarget!==mark.aim.id)return;
    // Store the line at release. Landing, releasing Slide, rotating and
    // reloading cannot change a shot or turn a miss into a hit.
    bolt.pierceHeight=this.scene.terrain.anchorAt(this.scene.player.x)-mark.from.y;
    bolt.pierceX=mark.from.x-this.scene.player.x;
  }

  path(bolt,aim,t){
    const s=this.scene,p=s.player;
    return {x:mix(p.x+bolt.pierceX,aim.x,t),
      y:mix(s.terrain.anchorAt(p.x)-bolt.pierceHeight,aim.y,t)};
  }

  fly(bolt,aim){
    const s=this.scene,t=Math.min(1,bolt.ageMs/flightMs);
    Object.assign(bolt,this.path(bolt,aim,t));
    if(!bolt.pierced&&t>=fraction){
      bolt.pierced=true;
      const at=this.path(bolt,aim,fraction);
      s.puff(at.x,at.y,gold,9);
      window.GRIM_ACTION_AUDIO?.play('pierce-glass');
    }
    if(t<1)return;
    bolt.dead=true;
    this.fight.strike(aim,true);
  }

  draw(g){
    const s=this.scene;
    const bolt=s.bullets.find(b=>!b.dead&&b.pierceHeight!=null);
    if(bolt){
      const aim=this.fight.target();
      if(aim?.id!==bolt.campaignTarget)return;
      if(!s.campaign.guardian)this.fight.label.setVisible(false);
      const from=this.path(bolt,aim,0),at=this.path(bolt,aim,fraction);
      g.lineStyle(6,ink,.78).lineBetween(from.x,from.y,bolt.x,bolt.y);
      g.lineStyle(3,gold).lineBetween(from.x,from.y,bolt.x,bolt.y);
      if(!bolt.pierced)this.diamond(g,at.x,at.y,12,true);
      return;
    }
    const mark=this.sight();
    if(!mark)return;
    const {from,aim,x,y,line,radius,ready}=mark,color=ready?gold:ice;
    // Don't ask for the opposite dodge while highlighting the firing gesture.
    // Bring the normal dodge text back as soon as the bonus window closes.
    if(!s.campaign.guardian){
      const label=this.fight.label;
      if(s.ui.lessonControl)label.setVisible(false);
      else label.y=Math.min(label.y,y-22);
    }
    // Keep the guide distinct from the horizontal warning under the wisp.
    for(const [width,tint] of [[4,ink],[1.8,color]]){
      g.lineStyle(width,tint,ready?1:.78);
      for(let i=0;i<8;i++){
        const a=i/8,b=(i+(ready?1:.6))/8;
        g.lineBetween(mix(from.x,aim.x,a),mix(from.y,aim.y,a),
          mix(from.x,aim.x,b),mix(from.y,aim.y,b));
      }
    }
    if(!ready)g.fillStyle(ink).fillCircle(x,line,4).fillStyle(white).fillCircle(x,line,2);
    this.diamond(g,x,y,radius,ready);
    if(ready){
      for(const side of [-1,1])g.lineStyle(2.5,gold).beginPath().moveTo(x+side*20,y-5)
        .lineTo(x+side*15,y).lineTo(x+side*20,y+5).strokePath();
    }
  }

  diamond(g,x,y,r,ready){
    const color=ready?gold:ice;
    g.fillStyle(color,.2).fillCircle(x,y,r+6);
    for(const side of [-1,1]){
      g.fillStyle(ink).fillTriangle(x,y-r-4,x+side*13,y,x,y+r+4);
      g.fillStyle(color).fillTriangle(x,y-r,x+side*10,y,x,y+r);
      g.fillStyle(side<0?white:ink,side<0?.85:.35).fillTriangle(x,y-r,x+side*10,y,x,y+1);
    }
    g.fillStyle(ink).fillCircle(x,y,5);
    if(ready)g.fillStyle(white).fillCircle(x,y,3);
  }
}
