'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  global.window={GRIM_CONFIG:{pxPerMeter:12}};
  const make=m=>{
    const x=200+12*m,rock={type:'rock',x,width:54,height:48};
    const branch={type:'branch',x:200+2354*12};
    const p={x:x-95,hp:3,grounded:true,sliding:true};
    const s={player:p,campaign:{boulderRush:true},speed:352,elapsed:2,startX:200,
      terrain:{anchorAt:x=>420-x*.025},swingSequence:1,forestRoute:{snares:[]},
      obstacles:[rock,branch],get lowProfile(){return p.sliding;},
      destroyObstacle(o){assert(!o.destroyed);o.destroyed=true;},removeCutSign(){},trailCounter(){}};
    const trail=new ThornTrail(s);
    return {s,p,rock,branch,trail,b:trail.boulder};
  };
  for(const reason of ['old','other','guardian','air','miss','upright','broken','hurt','rush','ledge']){
    const {s,p,rock,b}=make(reason==='other'?368:70);
    if(reason==='old')s.campaign.boulderRush=false;
    if(reason==='guardian')s.campaign.guardian={};
    if(reason==='air')p.grounded=false;
    if(reason==='upright')p.sliding=false;
    if(reason==='broken')rock.destroyed=true;
    if(reason==='hurt')rock.dealtDamage=true;
    if(reason==='rush')s.graveRush={};
    if(reason==='ledge')p.onSoulPlatform='moss';
    b.cut(()=>reason!=='miss');
    assert(!p.boulder,reason);
  }
  let cases=0;
  for(const [m,close] of [[70,232],[1375,220],[2318,210]])
    for(const hz of [30,60,90,120])for(const factor of [1,.48,.65])
      for(const at of [131,132,close,close+1])for(const blade of [true,false]){
        const {s,p,rock,branch,b,trail}=make(m);
        b.cut(o=>o===rock);
        assert(rock.destroyed&&p.boulder);
        const first=p.boulder;
        const saved=structuredClone(first);
        p.sliding=false;
        const drive=dx=>{
          const a=p.boulder;
          p.x=a.from+dx;
          s.swingSequence++;b.aim();
          p.x+=32;
          b.cut(()=>blade);b.cut(()=>blade);
          assert.deepEqual(first,saved);
        };
        drive(at);
        const success=blade&&at>=132&&at<=close;
        if(success&&m===1375){
          assert.equal(p.boulder.drives,1);assert(!p.boulderRushes);
          drive(196);
        }
        assert.equal(p.boulderRushes||0,Number(success));
        assert(!branch.destroyed,'branch survives until actual impact');
        let extra=0;
        while(p.boulder){
          assert(s.elapsed<7);
          s.elapsed+=1/hz;
          const speed=trail.speed(1/hz);
          extra+=(speed-1)*factor*s.speed/hz;
          p.x+=speed*s.speed*factor/hz;
          b.step();
        }
        assert(Math.abs(extra-(success?60*factor:0))<1e-6);
        assert.equal(!!branch.destroyed,m===2318&&success);
        if(success)assert.match(trail.result(),/Boulder Rush 1\/3/);
        trail.reset(p);
        assert(!p.boulderRushes);
        cases++;
      }
  console.log(cases,'Boulder Rush timing, blade contact, travel, branch and reset cases passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
