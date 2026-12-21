'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {Timberfall,fallPose}=await import('../assets/campaign/timberfall.js');
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const sounds=[];
  global.window={GRIM_ACTION_AUDIO:{play:id=>sounds.push(id)}};
  require('../assets/visuals/obstacle-catalog.js');
  require('../assets/visuals/obstacle-mount-data.js');
  const skins=window.GRIM_OBSTACLE_SPRITES.filter(k=>k.biome==='forest'&&k.category==='cut');
  assert.equal(skins.length,3);
  const p={hp:3},s={player:p,campaign:{},textures:{exists:()=>true},
    obstacleSpriteScaleFor:k=>({x:k.treeScale?.[0]??1.3,y:k.treeScale?.[1]??1.69}),
    obstacleVisualInset:(o,k)=>9+(k.visualInsetPx||0)};
  const fall=new Timberfall(s);
  let count=0;
  for(const skin of skins)for(const height of [180,270,560])for(const slope of [-.13,0,.13])
    for(const hz of [30,60,90,120])for(const rate of [1,.48])for(const edge of [32,65,195]){
      const ground=x=>380+slope*(x-230);
      s.terrain={groundAt:ground,anchorAt:ground};s.obstacleSkinFor=()=>skin;
      p.grounded=edge<100;
      sounds.length=0;
      const y=fall.cut({x:200,width:60,height,type:'bramble'},380-edge);
      const a=p.fallingTree,copy=structuredClone(a);
      assert(a.height>0&&a.height<=edge&&a.seam>.685&&a.seam<1);
      assert.equal(a.key,skin.key);
      const start=fallPose(a,s.terrain);
      assert.equal(start.y,y);assert.equal(start.angle,0);
      assert.equal(start.x,230);assert.equal(start.scale,1);
      const step=1000*rate/hz;
      let previous=0;
      while(p.fallingTree.ms+step<a.drop){
        fall.tick(step);
        const pose=fallPose(p.fallingTree,s.terrain);
        assert(pose.angle>=previous&&pose.scale<=1&&pose.scale>0);
        assert.equal(sounds.length,0);
        previous=pose.angle;
      }
      const before=p.fallingTree,serialized=JSON.stringify(before);
      fall.tick(step);
      const landing=fallPose(p.fallingTree,s.terrain);
      assert(landing.tip>landing.x&&landing.tip-landing.x<=185+1e-7);
      const contact=fallPose({...a,ms:a.drop},s.terrain);
      assert(Math.abs(contact.angle-Math.PI/2-Math.atan(slope))<1e-6);
      assert(landing.angle<=contact.angle&&landing.angle>=contact.angle-.085);
      const cue=a.light?'crown-rustle':'crown-land';
      assert.deepEqual(sounds,[cue]);
      const after=JSON.parse(JSON.stringify(p.fallingTree));
      while(p.fallingTree)fall.tick(step);
      assert.deepEqual(a,copy);
      assert.equal(JSON.stringify(before),serialized);
      assert.deepEqual(sounds,[cue]);
      p.fallingTree=after;fall.tick(400);
      assert.deepEqual(sounds,[cue]);
      p.fallingTree=JSON.parse(serialized);fall.tick(step);
      assert.deepEqual(fallPose(p.fallingTree,s.terrain),landing);
      assert.deepEqual(sounds,[cue,cue]);
      new ThornTrail(s).reset(p);
      assert.equal(p.fallingTree,undefined);
      count++;
    }
  s.textures.exists=()=>false;
  assert.equal(fall.cut({x:0,type:'bramble'},290),undefined);
  assert.equal(p.fallingTree,undefined);
  console.log('Timberfall passed',count,'cut, slope, timing, restore and Rewind cases.');
})().catch(e=>{console.error(e);process.exitCode=1;});
