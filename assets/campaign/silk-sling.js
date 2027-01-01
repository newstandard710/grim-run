// A second input catches a Silk Draw already in motion. The ordinary roll
// and the sling share one spider and one chance to break the real rock.
const nests=[
  {eggs:[[110,36]]},
  {eggs:[[55,21],[162,2]],thorn:[103,48]},
  {eggs:[[52,63],[118,88],[185,52]],thorn:[95,50]}
];
const pulls=[[37,18],[61,29],[46,38],[44,55]];
const limit=8000, snap=110, settle=450;
const ink=0x21152f, mint=0x88ffe0, gold=0xffc453, rose=0xff707c, ivory=0xfff6d8;
const sound=name=>window.GRIM_ACTION_AUDIO?.play(name);
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));

// Continuous ballistic flight. Sweep at fixed 5 ms intervals once at launch,
// so the sight, each impact and a restored shot agree even on long frames.
function position([dx,dy],ms){
  const t=ms/1000;
  return [4*dx*t,215*t*t-5*dy*t];
}
function shot(stage,pull){
  const {eggs,thorn}=nests[stage],hits=[];
  for(let ms=0;;ms+=5){
    const [x,y]=position(pull,ms);
    const near=([u,v],r)=>Math.hypot(x-u,y+v)<=r;
    const blocked=!!thorn&&near(thorn,18);
    if(blocked||x>=212||y>=23)return {pull,hits,blocked,end:ms};
    if(near(eggs[hits.length],16))hits.push(ms);
    // The far egg can still be hit after missing a nearer one.
    if(hits.length<eggs.length&&x>eggs[hits.length][0]+16)hits.push(null);
    if(hits.length===eggs.length)return {pull,hits,end:ms};
  }
}

export class SilkSling {
  constructor(fight){this.f=fight;this.s=fight.scene;}

  stage(){
    const s=this.s,p=s.player,c=this.f.campaign;
    if(!c.silkSling||c.guardian||!p.grounded||p.onSoulPlatform||s.graveRush||p.hp<=0)return;
    const i=p.nextSpider;
    if(i===1)return 0;
    if(i===3)return 1;
    if(i===s.forestRoute.spiders.length)return 2;
  }

  offered(){
    const p=this.s.player;
    return p.silkWrap&&!p.silkWrap.launched&&p.silkWrap.burst==null&&this.stage()!=null;
  }

  cut(){
    const s=this.s,p=s.player,a=p.sling;
    if(a){
      if(!a.shot&&a.done==null&&!this.drag){
        p.sling={...a,aim:(a.aim+1)%pulls.length};
        sound('stitch-peg');
        s.refreshTrailFeedback();
      }
      return true;
    }
    if(this.stage()==null)return false;
    if(this.offered())return this.catch();
    // A quick second thumb can arrive before the bolt. Bind the request
    // to this spider so a lost projectile cannot catch a later roll.
    if(p.spiderX==null||!s.bullets.some(v=>!v.dead&&v.campaignTarget==='silk-'+p.nextSpider))return false;
    p.catchSpider=p.nextSpider;
    return true;
  }

  catch(){
    const s=this.s,p=s.player;
    if(!this.offered())return false;
    p.sling={stage:this.stage(),wrap:p.silkWrap,age:0,aim:0,hits:0};
    delete p.silkWrap;
    delete p.catchSpider;
    p.bufferJumpMs=0;
    this.drag=null;
    sound('stitch-hook');
    s.refreshTrailFeedback();
    return true;
  }

  launch(pull){
    const s=this.s,p=s.player,a=p.sling;
    if(!a||a.shot||a.done!=null||this.drag)return;
    p.sling={...a,shot:shot(a.stage,pull||pulls[a.aim]),age:0};
    sound('guardian-brood-snap');
    s.refreshTrailFeedback();
  }

  step(dt){
    const s=this.s,p=s.player,old=p.sling,a=p.sling={...old,age:old.age+dt};
    const v=a.shot;
    if(a.done==null){
      if(v){
        for(const t of v.hits){
          if(t==null||old.age>=snap+t||a.age<snap+t)continue;
          a.hits++;s.coinCount++;s.goldCollected++;
          p.slingGold=(p.slingGold||0)+1;
          sound('stitch-impact');
        }
        if(a.age>=snap+v.end)a.done=snap+v.end;
      }else if(a.age>=limit){
        this.drag=null;a.done=limit;
      }
    }
    if(a.done==null||a.age<a.done+settle)return;
    delete p.sling;
    const full=a.hits===nests[a.stage].eggs.length;
    if(full&&a.wrap.rock!=null)p.silkWrap={...a.wrap,launched:true};
    s.trailCounter(full?'flock-clear':'flock-miss','Silk Sling · '+a.hits+' Gold');
  }

  cue(){
    const a=this.s.player.sling;
    if(!a)return ['Cut · catch the roll','Let it roll for Silk Draw','attack'];
    const n=nests[a.stage].eggs.length;
    if(a.done!=null||a.shot){
      const message=a.hits===n&&a.wrap.rock!=null?'Rock next':
        a.done==null?'':!a.shot?'Time up':a.shot.blocked?'Thorn hit':'';
      return ['Silk Sling · '+a.hits+' of '+n,message,''];
    }
    if(this.drag)return ['Release to launch','Light every egg',''];
    return ['Pull down and left','Or Cut to aim · Jump to fire',a.aim?'jump':'attack'];
  }

  frame(){
    const {width:w,height:h}=this.s;
    const scale=Math.max(.4,Math.min(1.6,(w-18)/300,(h-105)/183));
    return {x:w/2-70*scale,y:(h>w?h*.4:h*.47)+27*scale,scale};
  }

  bind(listen){
    const s=this.s,canvas=s.game.canvas;
    const live=()=>s.state==='playing'&&s.player.sling&&!s.player.sling.shot&&
      s.player.sling.done==null&&s.practiceScale()>0;
    const point=e=>{
      const r=canvas.getBoundingClientRect(),f=this.frame();
      return {x:((e.clientX-r.left)*s.width/r.width-f.x)/f.scale,
        y:((e.clientY-r.top)*s.height/r.height-f.y)/f.scale};
    };
    // Use relative movement across the web so a thumb can start clear
    // of the ball on a narrow display. Never persist a captured pointer.
    listen(canvas,'pointerdown',e=>{
      if(e.button!==0||this.drag||!live())return;
      const {x,y}=point(e);
      if(x< -80||x>220||y< -120||y>65)return;
      canvas.setPointerCapture(e.pointerId);
      this.drag={id:e.pointerId,x,y,pull:[0,0]};
    });
    const draw=e=>{
      const {x,y}=point(e),d=this.drag;
      d.pull=[clamp(d.x-x,0,65),clamp(y-d.y,0,60)];
    };
    listen(canvas,'pointermove',e=>{if(this.drag?.id===e.pointerId)draw(e);});
    listen(canvas,'pointerup',e=>{
      if(this.drag?.id!==e.pointerId)return;
      draw(e);
      const {pull}=this.drag;this.drag=null;
      if(live()&&pull[0]>=12)this.launch(pull);
    });
    const cancel=e=>{if(e.pointerId==null||this.drag?.id===e.pointerId)this.drag=null;};
    for(const event of ['pointercancel','lostpointercapture'])listen(canvas,event,cancel);
    for(const event of ['resize','blur'])listen(window,event,cancel);
  }

  hide(){
    this.ink?.setVisible(false);
    if(this.s.state!=='playing'||!this.s.player?.sling)this.drag=null;
  }

  draw(){
    const s=this.s,a=s.player.sling;
    if(!a)return;
    this.ink??=s.add.graphics().setScrollFactor(0).setDepth(14);
    const {x,y,scale}=this.frame(),{eggs,thorn}=nests[a.stage];
    const g=this.ink.clear().setVisible(true).setPosition(x,y).setScale(scale);
    const v=a.shot||shot(a.stage,this.drag?.pull||pulls[a.aim]);
    const time=a.shot?Math.min(a.age-snap,v.end):-snap;
    const fade=a.done==null?1:clamp((a.done+settle-a.age)/180,0,1);
    g.setAlpha(fade);
    // A vaulted pocket of silk. The bottom strand shows the time left.
    const rim=[[-78,50],[-78,-45],[-44,-100],[55,-116],[158,-116],[215,-90],[215,30],[143,50],[0,66]];
    const loop=k=>rim.map(([u,w])=>({x:65+(u-65)*k,y:-30+(w+30)*k}));
    g.fillStyle(ink,.94).fillPoints(loop(1),true);
    for(const [u,w] of rim)g.lineStyle(1,0xb898ed,.22).lineBetween(u,w,65,-30);
    for(const k of [.3,.55,.78,1])g.lineStyle(k===1?2:1,0xcbb6ee,k===1?.84:.25).strokePoints(loop(k),true);
    if(!a.shot)g.lineStyle(3,a.age>limit*.75?rose:mint,1).lineBetween(20,39,20+137*clamp(1-a.age/limit,0,1),39);
    if(thorn){
      const [u,w]=thorn;
      for(let i=0;i<8;i++){
        const c=Math.cos(i*Math.PI/4),d=Math.sin(i*Math.PI/4);
        g.fillStyle(rose).fillTriangle(u+16*c,-w+16*d,u+6*c-4*d,-w+6*d+4*c,u+6*c+4*d,-w+6*d-4*c);
      }
      g.fillStyle(ink).fillCircle(u,-w,6);
      for(const k of [-1,1])g.lineStyle(2,ivory).lineBetween(u-3,-w+k*3,u+3,-w-k*3);
    }
    const line=v.blocked?rose:mint;
    for(let t=0;t<=v.end;t+=40){
      if(a.shot&&(t>time||time-t>180))continue;
      const [u,w]=position(v.pull,t);
      g.fillStyle(line,.9).fillCircle(u,w,1.9);
    }
    eggs.forEach(([u,w],i)=>{
      const hit=v.hits[i],lit=hit!=null&&!a.shot;
      if(hit!=null&&time>=hit){
        const f=clamp((time-hit+(a.done==null?0:a.age-a.done))/380,0,1);
        g.lineStyle(3,gold,1-f).strokeCircle(u,-w,11+(s.reducedMotion?0:18*f));
        g.fillStyle(ivory,1-f).fillCircle(u,-w-(s.reducedMotion?0:26*f),6);
        return;
      }
      g.lineStyle(1.4,ivory,.8).lineBetween(u,-109,u,-w-11);
      g.fillStyle(ink).fillEllipse(u,-w,26,32).lineStyle(2,lit?mint:gold).strokeEllipse(u,-w,23,28);
      g.fillStyle(gold).fillTriangle(u-7,-w,u,-w-10,u+7,-w).fillTriangle(u-7,-w,u,-w+10,u+7,-w);
      g.lineStyle(1.5,ivory).lineBetween(u-10,-w+5,u+10,-w-5);
      if(lit)g.lineStyle(2,mint).strokeCircle(u,-w,18);
    });
    // At rest keep enough room to pull directly from the ball on a phone.
    const [dx,dy]=a.shot||this.drag||a.aim?v.pull:[0,0];
    const [u,w]=time<0?[dx*time/snap,-dy*time/snap]:position(v.pull,time);
    for(const side of [-1,1]){
      const y=side*19;
      g.lineStyle(5,0x78547f).lineBetween(-13,40,1,y);
      g.lineStyle(2,ivory).lineBetween(1,y,time<0?u:0,time<0?w:0);
      g.fillStyle(mint).fillCircle(1,y,4);
    }
    if(a.done!=null)return;
    g.fillStyle(ink).fillCircle(u,w,11).lineStyle(2,mint).strokeCircle(u,w,11);
    for(let i=0;i<7;i++){
      const t=i*2*Math.PI/7+(s.reducedMotion?0:u/11);
      g.lineStyle(1.6,ivory).lineBetween(u+10*Math.cos(t),w+10*Math.sin(t),u+10*Math.cos(t+2.1),w+10*Math.sin(t+2.1));
    }
    if(!a.shot&&!this.drag&&!a.aim){
      g.lineStyle(2.5,mint).lineBetween(u-5,w+11,u-24,w+26);
      g.fillStyle(mint).fillTriangle(u-27,w+29,u-23,w+18,u-16,w+27);
    }
  }
}
