'use strict';
const assert=require('node:assert/strict');

// Restore the actual final catch before each attempt. Swing through the
// registered blade poses, including the last frame of the gold cue.
module.exports=async function timing(page,row){
  const report=await page.evaluate(row=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),draw=s.drawScene,save=c.save;
    const powers=s.powerManager.levels,old={...powers},book=structuredClone(c.recording);
    const errors=[],play=GRIM_ACTION_AUDIO.play;
    let hits=0,misses=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;GRIM_ACTION_AUDIO.play=()=>{};
      for(const hz of [30,60,90,120])for(const slow of [false,true])for(const cleave of [0,3])
        for(const mode of ['first','middle','last','early','late','skip','tuck','rewind']){
          s.applyRewindSnapshot(base);
          const dt=1000/hz,p=s.player,step=()=>s.update(0,dt);
          const fail=why=>errors.push({why,row,hz,slow,cleave,mode,m:s.distance,hp:p.hp,lash:p.lash});
          powers.soulCleave=cleave;powers.deathsDelay=slow?4:0;
          if(slow)p.slowMs=1300;
          const want=['first','middle','last','rewind'].includes(mode);
          const last=row===0?.68:.67;
          if(mode==='early'){
            while(p.attackCooldownMs>0)step();
          }else if(mode==='late'||mode==='last'){
            const until=last+(mode==='late'?.1:0);
            while(s.elapsed+1/hz-base.player.lash.at<=until)step();
          }else{
            for(let i=0;i<hz&&s.ui.lessonControl!=='attack';i++)step();
            if(mode!=='first')for(let i=0;i<Math.floor(.13*hz);i++)step();
          }
          if(mode==='tuck')s.startSlide();
          if(mode!=='skip')s.attack();
          let mid;
          for(let i=0;i<2*hz&&!p.grounded;i++){
            step();
            if(p.vine?.pull!=null&&!mid)mid=s.worldSnapshot();
          }
          if(!p.grounded||p.hp!==3||s.fallCount||!!mid!==want||
            (p.vineLashes||0)!==row+Number(want))fail('landing');
          if(mode==='rewind'&&mid){
            const gold=s.goldCollected;
            s.applyRewindSnapshot(mid);
            for(let i=0;i<hz&&!s.player.grounded;i++)step();
            if(s.goldCollected!==gold||s.player.vineLashes!==row+1||mid.player.lash.hit!=null)fail('rewind');
          }
          if(row===2){
            const x=s.startX+2354*GRIM_CONFIG.pxPerMeter;
            for(let i=0;i<3*hz&&s.player.x<x-100;i++)step();
            if(s.obstacles.some(o=>o.x===x&&!o.destroyed)===want)fail('branch');
            if(want&&s.ui.lessonControl==='slide')fail('stale Slide');
          }
          if(base.player.lash.cast!=null||base.player.vine.released)fail('shared frame');
          if(want)hits++;else misses++;
        }
    }finally{
      s.applyRewindSnapshot(base);Object.assign(powers,old);c.recording=book;
      GRIM_ACTION_AUDIO.play=play;c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {hits,misses,failed:errors.length,errors:errors.slice(0,16)};
  },row);
  console.log('Vine Lash timing',row,JSON.stringify(report));
  assert.equal(report.failed,0);
};
