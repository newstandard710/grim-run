/* Offline geometry for the archived v0.19.7 Canvas vendor sheet. */
'use strict';
const VENDOR_ANIMATION_SECONDS=3;
  const clamp=v=>Math.max(0,Math.min(1,v));
  const smooth=v=>{v=clamp(v);return v*v*v*(10+v*(-15+v*6));};
  function vendorAmbientTime(t){
    if(t<=2.5)return t;
    const u=clamp((t-2.5)/.5);
    return 2.5+.5*(u+u*u-u*u*u);
  }
  function merchantPose(t,devil=false){
    const beat=(start,duration)=>smooth((t-start)/duration);
    const notice=devil?beat(.20,.69):beat(.10,.62);
    const shoulder=devil?beat(.74,.70):beat(.40,.76);
    const dip=devil?beat(1.34,.80):beat(1.07,.96);
    const answer=beat(2.13,.70);
    const headAngle=devil?-.12*notice-.23*dip+.08*answer:-.15*notice-.29*dip+.13*answer;
    const offer=beat(1.24,.92),wrist=beat(1.57,.80),fingers=beat(1.83,.70);
    const armAngle=-.68*(1-offer);
    const ambient=vendorAmbientTime(t);
    // The lantern is suspended from its hook. Its last arc damps out
    // after the shoulder has stopped responding to the arriving Reaper.
    const lantern=-.15*beat(.48,.53)+.27*beat(.96,.67)-.18*beat(1.57,.57)
      +.088*beat(2.12,.44)-.028*beat(2.55,.38);
    return {dip,notice,shoulder,offer,wrist,fingers,lantern,
      headAngle,headCos:Math.cos(headAngle),headSin:Math.sin(headAngle),
      lean:devil?.032*shoulder-.086*offer+.013*answer:-.072*shoulder-.028*dip+.039*answer,
      breath:Math.sin(ambient*1.45)*.003,cloth:Math.sin(ambient*1.15-.5)*.002,
      armCos:Math.cos(armAngle),armSin:Math.sin(armAngle)};
  }
  function deformMerchant(u,v,p,devil){
    const upper=1-smooth((v-.34)/.55);
    // The Angel's hand and the length of the planted staff stay registered.
    const staffX=.326+.122*v;
    const body=devil?1:smooth((Math.abs(u-staffX)-.019)/.039)*smooth((u-.29)/.065);
    let x=u-(v-.83)*p.lean*upper*body,y=v-p.breath*upper*body;
    x+=p.cloth*smooth((v-.49)/.36)*(1-smooth((v-.80)/.12))*Math.sin(u*Math.PI)*body;
    const head=(1-smooth((v-.24)/.12))*smooth((u-.32)/.08)*(1-smooth((u-.66)/.09));
    const dx=u-.53,dy=v-.335;
    x+=(dx*p.headCos-dy*p.headSin-dx-.013*p.dip)*head;
    y+=(dx*p.headSin+dy*p.headCos-dy+.019*p.dip)*head;
    if(devil){
      const arm=(1-smooth((u-.34)/.13))*smooth((v-.25)/.085)*(1-smooth((v-.49)/.11));
      const ax=u-.423,ay=v-.35;
      x+=(ax*p.armCos-ay*p.armSin-ax+.032*(1-p.offer))*arm;
      y+=(ax*p.armSin+ay*p.armCos-ay)*arm;
      const palm=arm*(1-smooth((u-.27)/.08));
      y+=palm*(.060*(p.offer-p.wrist)+.033*(p.wrist-p.fingers));
      x-=.034*p.fingers*palm;
    }else{
      const suspended=(1-smooth((u-.315)/.039))*smooth((v-.145)/.06)*(1-smooth((v-.468)/.065));
      const lx=u-.285,ly=v-.155,c=Math.cos(p.lantern),s=Math.sin(p.lantern);
      x+=(lx*c-ly*s-lx)*suspended;
      y+=(lx*s+ly*c-ly)*suspended;
    }
    return {x,y};
  }
  const MERCHANT_CELLS=32;
  function merchantSampleTime(i){return i*VENDOR_ANIMATION_SECONDS/(MERCHANT_CELLS-1);}
  function merchantPoint(u,v,t,devil=false){
    return deformMerchant(u,v,merchantPose(t,devil),devil);
  }
module.exports={merchantSampleTime,merchantPoint};
