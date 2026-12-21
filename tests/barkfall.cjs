'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  const {socket,bloomX,drawBark}=await import('../assets/campaign/barkfall.js');
  const {hartPose}=await import('../assets/campaign/forest-hunt-art.js');
  const cues=[];
  global.window={GRIM_ACTION_AUDIO:{play:name=>cues.push(name)}};
  const f=Object.create(ForestGuardian.prototype);
  f.scene={terrain:{anchorAt:()=>400},renderCameraY:100,player:{},elapsed:0};
  let cases=0;
  for(const [width,height] of [[344,882],[680,320],[844,390],[1280,720]])
    for(const maxHp of [7,9])for(const dir of [-1,1]){
      Object.assign(f.scene,{width,height});
      f.campaign={hard:maxHp===9,routeVersion:4};
      const base={overhaul:2,standX:500,anchor:.42,phase:'open',ms:450,dir,
        hp:maxHp,maxHp,flash:0,caught:true,bark:[],barkMs:0};
      const pose=hartPose(f,base);
      for(let frame=0;frame<53;frame++){
        const roots=new Set();
        for(let n=0;n<maxHp;n++){
          const a=socket({...pose,frame},n,maxHp);
          assert(Number.isFinite(a.x)&&a.y<pose.floor&&Number.isFinite(a.angle));
          roots.add(bloomX(f,base,n));
        }
        assert.equal(roots.size,maxHp);
      }
      for(const hz of [30,60,90,120])for(const rate of [1,.48])for(const power of [1,2,3]){
        const b={...base},ms=rate*1000/hz;
        const step=()=>f.barkfall(b,ms);
        cues.length=0;
        step();assert.deepEqual(cues,[]);
        b.hp-=power;step();
        assert.equal(b.bark.length,power);
        const saved={...b},json=JSON.stringify(saved);
        for(let i=0;i<hz/8;i++)step();
        b.hp--;step();
        assert.equal(b.bark.length,power+1);
        assert.deepEqual(cues,['bark-'+power,'bark-1']);
        while(b.hp){
          b.hp-=Math.min(b.hp,3);
          if(!b.hp)b.phase='fall';
          step();
          assert.equal(b.bark.length,maxHp-b.hp);
        }
        const resume=JSON.parse(JSON.stringify(b));
        for(let i=0;i<2;i++){
          if(i)Object.assign(b,resume);
          cues.length=0;
          while(b.barkMs-b.bark.at(-1).at<510-ms)step();
          assert.deepEqual(cues,[]);
          for(let j=0;j<hz;j++)step();
          assert.deepEqual(cues,['bark-bloom']);
          assert.deepEqual(b.bark,Array(maxHp).fill(null));
        }
        assert.equal(JSON.stringify(saved),json,'later damage cannot mutate a Rewind frame');
        assert.deepEqual(base.bark,[]);
        cases++;
      }
      // Count actual primitives in the fight's painter. Each plate is four
      // facets, each flower two leaves. Reduced motion skips the flight.
      const b={...base,hp:maxHp-2};
      f.barkfall(b,16);
      for(const reducedMotion of [false,true]){
        f.scene.reducedMotion=reducedMotion;
        for(const age of [0,160,440,640,850]){
          const triangles=[];
          const g=new Proxy({},{get:(_,key)=>(...args)=>{
            assert(args.every(Number.isFinite));
            if(key==='fillTriangle')triangles.push(args);
            return g;
          }});
          b.barkMs=age;
          const before=JSON.stringify(b);
          drawBark(f,b,pose,g);
          assert.equal(JSON.stringify(b),before);
          assert.equal(triangles.length,4*maxHp-(reducedMotion||age>=520?4:0));
        }
      }
    }
  console.log(cases,'Barkfall timing cases, both facings, 53 poses, Rewind, overlapping hits and interrupted finishes passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
