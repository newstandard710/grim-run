// Each roost teaches a longer command. Read the whole flock left to right,
// then call the bats in order at your own pace. Never advance the route RNG.
const patterns={
  2:['CS'],
  3:['CSC','SCC','SSC','CCS','CSS','SCS'],
  4:['SCCS','CSCS','CCSS','SSCC','CSSC','SCSC']
};
const mint=0x90ffe1,gold=0xffca66,ink=0x201528,rose=0xff927f;
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);
const clamp=t=>Math.max(0,Math.min(1,t));
const word=key=>key==='C'?'CUT':'SHOOT';

export class BatRecall {
  constructor(fight){this.f=fight;this.s=fight.scene;this.labels=[];}

  offered(){
    const s=this.s,p=s.player,a=p.flock,b=this.f.campaign.guardian;
    if(!this.f.campaign.batRecall||s.graveRush||p.recall||p.sliding)return false;
    if(b)return b.phase==='stalk'&&p.grounded;
    // Only replace the opening shot. A committed bolt owns this bat.
    if(!a||a.index||![0,2,4].includes(a.row)||!this.f.flock.target())return false;
    if(a.rock&&p.grounded&&p.x<a.rock+80)return false;
    return !s.bullets.some(v=>!v.dead&&v.campaignTarget==='echo-'+a.row+'-0');
  }

  begin(){
    if(!this.offered())return;
    const s=this.s,p=s.player,b=this.f.campaign.guardian;
    const count=b?(this.f.campaign.hard||b.pass?4:3):2+p.flock.row/2;
    const bag=patterns[count],offset=b?b.pass+1:p.flock.row;
    const code=bag[((s.seed>>>0)+offset)%bag.length].slice(0,b?.hp??count);
    const ready=820+code.length*320,limit=ready+750+code.length*580;
    // Save a distance threshold so calling in midair never shortens a rock jump.
    p.recall={code,ready,limit,age:0,hits:0,calls:[],runUntil:p.flock?.rock?p.flock.rock+125:0};
    delete p.flock;
    if(b){
      b.phase='recall';b.ms=0;b.recallEnd=limit+520;
      b.podMs=0;b.from=b.perch;
    }
    sound('flock-rise');
    s.refreshTrailFeedback();
  }

  // These are commands to the flock. They don't fire a physical bolt or
  // restart the Scythe cooldown. Replace records shared with Rewind frames.
  call(key){
    const s=this.s,p=s.player,b=this.f.campaign.guardian,a=p.recall;
    if(a.age<a.ready||a.done!=null||a.age>=a.limit)return;
    if(key!==a.code[a.hits])return this.close(a);
    const next={...a,hits:a.hits+1,calls:[...a.calls,a.age]};
    p.recall=next;
    if(b){
      b.hp--;b.flash=250;p.recallDamage=(p.recallDamage||0)+1;
      sound('stitch-impact');
    }else{
      p.recallGold=(p.recallGold||0)+1;s.coinCount++;s.goldCollected++;
      sound('bat-down');
    }
    if(b?.hp===0||next.hits===a.code.length)this.close(next);
    else s.refreshTrailFeedback();
  }

  close(a){
    const s=this.s,b=this.f.campaign.guardian;
    const won=b?.hp===0||a.hits===a.code.length;
    s.player.recall={...a,done:a.age,won};
    if(b)b.recallEnd=a.age+520;
    sound(won?'flock-clear':'flock-miss');
    s.refreshTrailFeedback();
  }

  step(dt){
    const p=this.s.player,a=p.recall,b=this.f.campaign.guardian;
    const age=b?b.ms:a.age+dt;
    p.recall={...a,age};
    if(a.done==null&&age>=a.limit)this.close({...a,age:a.limit});
    else if(!b&&a.done!=null&&age>=a.done+520){
      delete p.recall;
      this.s.trailCounter(a.won?'silk-crash':'flock-miss','Bat Recall · '+a.hits+' Gold');
    }
  }

  finish(b){
    const p=this.s.player,{won}=p.recall;
    delete p.recall;
    if(!won)return this.f.startCoil(b);
    b.landing=b.perch;
    if(!b.hp){b.phase='fall';sound('guardian-brood-fall');}
    else this.f.beginClimb(b);
  }

  cue(){
    const a=this.s.player.recall;
    if(a.done!=null){
      if(!a.won)return 'Missed '+word(a.code[a.hits])+' · '+a.hits+' of '+a.code.length;
      return this.f.campaign.guardian?'Dive stopped · '+a.hits+' hits':'Bat Recall · +'+a.hits+' Gold';
    }
    return a.age<a.ready?'Remember left to right':'Repeat · '+a.hits+' of '+a.code.length;
  }

  hide(){
    this.ink?.setVisible(false);
    for(const t of this.labels)t.setVisible(false);
  }

  draw(){
    const s=this.s,p=s.player,a=p.recall,b=this.f.campaign.guardian;
    if(!a){
      if(b&&this.offered()){
        const x=this.f.world(b,b.perch),floor=s.terrain.anchorAt(b.standX);
        const y=Math.max(s.renderCameraY+78,floor-200);
        this.ink??=s.add.graphics().setDepth(13);
        const g=this.ink.clear().setVisible(true);
        for(const d of [-1,1])this.f.flock.bat(g,(d+1)/2,x+d*56,y,.79,d>0,gold);
      }
      return;
    }
    this.ink??=s.add.graphics().setDepth(13);
    const g=this.ink.clear().setVisible(true);
    const n=a.code.length,dx=Math.min(73,(s.width-22)/n);
    const mid=s.cameraX+Math.min(s.width/2,s.width*.32+115);
    const floor=s.terrain.anchorAt(p.x);
    const y=Math.max(s.renderCameraY+105,floor-(b?158:176));
    const watch=a.age<a.ready,open=a.done==null;
    const r=watch?1-a.age/a.ready:clamp((a.limit-a.age)/(a.limit-a.ready));
    const length=dx*n-14,left=mid-length/2;
    g.lineStyle(6,ink,.95).lineBetween(left,y+23,left+length,y+23);
    if(open)g.lineStyle(3,watch?mint:gold,1).lineBetween(left,y+23,left+length*r,y+23);
    for(let i=0;i<n;i++){
      const x=mid+(i-(n-1)/2)*dx,hit=i<a.hits,active=i===a.hits;
      const miss=!open&&!a.won&&active;
      const color=miss?rose:hit?gold:watch?(a.code[i]==='C'?mint:gold):active?0xffffff:0xa593b8;
      const w=dx*.45;
      if(!hit){
        const lift=s.reducedMotion?0:Math.sin(a.age*.007+i)*3;
        this.f.flock.bat(g,i,x,y-34+lift,.68,i%2===0,color);
        g.lineStyle(1.5,color,.9).lineBetween(x,y-25,x,y-13);
      }
      g.fillStyle(ink,.98).fillRoundedRect(x-w,y-13,2*w,26,9);
      g.lineStyle(!watch&&active?3:1.6,color,1).strokeRoundedRect(x-w,y-13,2*w,26,9);
      const label=this.labels[i]??=s.add.text(0,0,'',{fontFamily:'Georgia, serif',fontSize:'13px',
        fontStyle:'bold',color:'#fff5de'}).setOrigin(.5).setDepth(14);
      const text=watch||miss?word(a.code[i]):hit?(b?'−1':'+1'):'?';
      label.setVisible(true).setPosition(x,y).setTint(color);
      if(label.text!==text)label.setText(text);
      if(hit&&a.age-a.calls[i]<350){
        const t=clamp((a.age-a.calls[i])/350);
        const toX=b?this.f.world(b,b.perch):p.x,toY=floor-(b?83:65);
        const targetX=s.reducedMotion?toX:x+(toX-x)*t;
        const targetY=s.reducedMotion?toY:y-35+(toY-y+35)*t-44*Math.sin(Math.PI*t);
        if(!s.reducedMotion){
          g.lineStyle(2,gold,1-t).lineBetween(x,y-35,targetX,targetY);
          this.f.flock.bat(g,i,targetX,targetY,.94,toX>x,gold);
        }
        g.lineStyle(3,gold,1-t).strokeCircle(toX,toY,12+32*t);
      }
    }
  }
}
