/* v0.19.8 — Summit shrine presentation and bow registration. */
(function(scope){
  'use strict';
  const CELL=224,ANCHOR=[136,214],BOW_FRAMES=169;
  const SHRINE_MS=4000,HOLD_START=3,HOLD_SECONDS=1;
  const ROOT='assets/cutscenes/v0197/';
  const clamp=v=>Math.max(0,Math.min(1,v));
  const smooth=v=>{v=clamp(v);return v*v*v*(10+v*(-15+v*6));};
  function preload(s){
    for(const [key,file,cell] of [['cutscene-bow','reaper-bow.png',CELL],['cutscene-hands','bow-hands.png',64]])
      s.load.spritesheet(key,ROOT+file+'?v=character-motion1',
        {frameWidth:cell,frameHeight:cell,endFrame:BOW_FRAMES-1});

  }
  function relicMotionAt(t){
    t=Math.max(0,t);
    // Carry some velocity through contact. The hands start taking the load
    // as the body finishes bending, then the legs and arms lift it together.
    const reach=clamp(t/1.65), lift=clamp((t-1.65)/1.35);
    const pose=t<1.65?72*reach*reach*(3-2*reach)+49.5*reach*reach*(reach-1):
      72+96*lift*lift*(3-2*lift)+40.5*lift*(1-lift)*(1-lift);
    const hold=t>=HOLD_START&&t<HOLD_START+HOLD_SECONDS;
    // Quantization must not select the final painting early: the raised
    // drawing, glow clock and one-second exit all begin on the same boundary.
    return {pose,frame:t<1.65?Math.min(71,Math.round(pose)):t<HOLD_START?Math.min(167,Math.round(pose)):168,hold,grabbed:t>=1.65,
      glow:hold?smooth((t-HOLD_START)/.16)*(.90+.10*Math.sin((t-HOLD_START)*Math.PI)):0};
  }
  scope.GRIM_CUTSCENES={CELL,ANCHOR,BOW_FRAMES,SHRINE_MS,HOLD_START,HOLD_SECONDS,preload,relicMotionAt};
})(typeof window!=='undefined'?window:globalThis);
