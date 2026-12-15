'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');

(async()=>{
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const world={};world.window=world;
  const html=fs.readFileSync(__dirname+'/../index.html','utf8');
  for(const [,body] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
    if(body.includes('window.GRIM_CONFIG =')||body.includes('scope.GRIM_CORE ='))vm.runInNewContext(body,world);
  }
  global.window=world;
  const terrain=r=>{
    let cursor=0;
    const parts=[];
    r.terrain((x,y,kind)=>{cursor=x;parts.push([x,y,kind]);},()=>cursor,300,[]);
    return parts;
  };
  for(const hard of [false,true])for(let seed=1;seed<=64;seed++){
    const old=forestRoute(seed,200,12,'forest',4,hard);
    const fresh=forestRoute(seed,200,12,'forest',4,hard,true);
    assert.equal(old.snares.some(a=>a.fork),false);
    assert.deepEqual(fresh.encounters,old.encounters);
    assert.deepEqual(terrain(fresh),terrain(old));
    const forks=fresh.snares.filter(a=>a.fork);
    assert.deepEqual(forks.map(a=>[a.meters,a.fork,fresh.encounters.get(a.gate).type]),
      [[502,'cut','branch'],[1302,'slide','rock'],[2060,'swing','bramble']]);
    for(const [i,a] of forks.entries()){
      const shop=200+(fresh.vendorInterval*(i+1)-25)*12;
      assert(a.gate+405<shop&&a.gate+405<fresh.encounters.get(a.gate).nextX);
      assert(!fresh.gaps.some(g=>g.x>=a.x&&g.x<=a.gate+405));
    }
  }
  const s={campaign:{manualFocus:true},coins:[],player:{onSoulPlatform:false,grounded:true},
    elapsed:1,terrain:{anchorAt:()=>300},puff(){},ui:{showForestTime(){}},
    destroyObstacle(o){o.destroyed=true;}};
  const t=new ThornTrail(s),p=s.player,c=t.canopy;
  const a=p.thorn={x:100,meters:502,launch:0,gate:1050,fork:'cut',action:'cut'};
  c.open(a);
  p.x=100;p.grounded=false;c.step(a);
  assert.equal(c.platform().y,208);
  const jumping=JSON.stringify(p);
  t.collect(s.coins[0]);
  assert.equal(c.platform(),undefined,'A late air jump cannot take both lanes');
  Object.assign(p,JSON.parse(jumping));s.terrain.anchorAt=()=>800;
  assert.equal(c.platform().y,708,'Surface follows resize after Rewind');
  p.x=229;p.y=708;p.grounded=true;p.onSoulPlatform='canopy';
  c.step(p.thorn);
  assert.equal(p.boughs,1);
  const before=JSON.stringify(p);
  s.coins.push({x:756,interval:0,baseY:800,offset:-43});
  s.obstacles=[{x:1050},{x:1070}];
  p.x=415;
  t.cut(()=>false);assert.equal(p.tailwinds,undefined);
  t.cut(()=>true);t.cut(()=>true);c.step(p.thorn);
  assert.equal(p.tailwinds,1);
  assert.equal(s.coins.filter(c=>c.lane==='high').length,2);
  assert.equal(s.coins.find(c=>c.interval===0).baseY,708);
  assert(!s.obstacles[0].destroyed);
  p.x=756;assert(c.speed()>1);
  c.step(p.thorn);
  assert(s.obstacles[0].destroyed&&!s.obstacles[1].destroyed);
  p.x=1190;assert.equal(c.speed(),1);
  s.player=JSON.parse(before);
  assert.equal(c.speed(),1);
  assert(c.platform().width<500);
  assert.equal(s.player.tailwinds,undefined);
  console.log('128 Forest routes, Gold exclusivity, resize, single hit, speed, obstacle scope and restored bough passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
