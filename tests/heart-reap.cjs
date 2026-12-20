'use strict';
const assert=require('node:assert/strict');
(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const openingLessons=[{type:'rock',x:1040},{type:'branch',x:1916},{type:'bramble',x:2744}];
  const health=[],feedback=[];
  const s={campaign:{heartReap:true},forestRoute:{openingLessons,snares:[]},
    terrain:{anchorAt:()=>380},ui:{updateHealth:(...args)=>health.push(args)},
    confirmHealthFeedback:(...args)=>feedback.push(args)};
  const trail=new ThornTrail(s),crow=trail.heartReap;
  const reset=()=>{
    health.length=feedback.length=0;
    Object.assign(s,{lowProfile:false,elapsed:8,distance:68,swingSequence:1});
    return s.player={hp:2,maxHp:3,x:1020,y:380,grounded:true,jumpsUsed:0};
  };
  const g=new Proxy({},{get:()=>()=>g});
  for(const ob of openingLessons){
    for(const option of ['disabled','guardian','rush','fatal','spent','later']){
      const p=reset();
      if(option==='disabled')s.campaign.heartReap=false;
      if(option==='guardian')s.campaign.guardian={};
      if(option==='rush')s.graveRush={};
      if(option==='fatal')p.hp=0;
      if(option==='spent')p.heartReaped=true;
      crow.offer(option==='later'?{...ob,x:ob.x+10000}:ob);
      assert.equal(p.heartCrow,undefined,option);
      s.campaign.heartReap=true;delete s.campaign.guardian;delete s.graveRush;
    }
    for(const option of ['early','late','ground','tucked','old swing','miss','full','clean']){
      const p=reset();crow.offer(ob);
      const saved=p.heartCrow,copy=structuredClone(saved);
      assert.equal(saved.until,ob.type==='branch'?1.65:1.26);
      s.elapsed+=option==='early'?.2:option==='late'?saved.until+.01:.68;
      assert.equal(crow.cue()?.control,option==='early'||option==='late'?undefined:'jump');
      if(option!=='ground')Object.assign(p,{grounded:false,jumpsUsed:1,jumpAgeMs:210,y:280});
      if(option!=='old swing')s.swingSequence++;
      if(option==='full')p.hp=3;
      s.lowProfile=option==='tucked';
      for(const reduced of [true,false]){
        s.reducedMotion=reduced;
        crow.draw(g);
        crow.cut(box=>{
          const q=crow.point(s.elapsed-saved.at);
          assert(box.x<=q.x&&box.x+box.width>=q.x&&box.y<=q.y&&box.y+box.height>=q.y);
          return option!=='miss';
        });
      }
      const success=option==='clean';
      assert.equal(!!p.heartReaped,success,option);
      assert.equal(p.hp,success||option==='full'?3:2);
      assert.deepEqual(health,success?[[3,3]]:[]);
      assert.deepEqual(feedback,success?[['heart-reap','Heart Reap · +1 HP','playing']]:[]);
      assert.deepEqual(saved,copy);
      s.elapsed+=2;crow.tick();assert(!p.heartCrow);
      p.hp=1;crow.offer(openingLessons[1]);
      assert.equal(!!p.heartCrow,!success);
      if(success)assert.match(trail.result(),/Heart Reap/);
      trail.reset(p);assert(!p.heartCrow&&!p.heartReaped);
    }
  }
  console.log('Heart Reap passed all three encounters, misses, recovery limit, feedback and shared Rewind frames.');
})().catch(e=>{console.error(e);process.exitCode=1;});
