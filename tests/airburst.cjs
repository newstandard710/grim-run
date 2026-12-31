'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('scope.GRIM_TERRAIN=')||js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))
    vm.runInNewContext(js,{window});
}

(async()=>{
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {markSlabs}=await import('../assets/campaign/slab-ride.js');
  const {BasaltColossus}=await import('../assets/campaign/basalt-causeway.js');
  const {sight}=await import('../assets/campaign/airburst.js');
  function setup(hard,seed=33){
    const route=forestRoute(seed,200,12,'lava',3,hard);
    route.slabs=markSlabs(route,200,12);
    const terrain=window.GRIM_TERRAIN.makeTerrain(seed,300,200,12,route);
    const p={x:200,y:300,grounded:false,jumpsUsed:1,hp:3};
    const s={player:p,terrain,forestRoute:route,elapsed:0,speed:320,coinCount:2,goldCollected:5,
      gunUnlocked:true,gunCooldownMs:0,ui:{cutting:false},trailCounter(){},puff(){},
      takeDamage(){throw Error('Unexpected fall');}};
    const c=s.campaign={scene:s,hard,slabRide:true,forgeWheel:true,chainHaul:true,basaltStack:true,magmaVolley:true,airburst:true};
    const f=c.encounter=new BasaltColossus(c);
    return {p,s,c,f,ride:f.ride,burst:f.ride.burst,marks:[...route.slabs.keys()]};
  }

  let entries=0,road=0,arena=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const {p,s,c,ride,burst,marks}=setup(hard,seed);
    const launch=[marks[0],marks[1],marks.at(-1)];
    if(seed===33)assert.deepEqual(launch.map(x=>(x-200)/12),hard?[58,174,4120]:[58,164,4247]);
    for(const {x} of s.forestRoute.gaps){
      p.x=x-20;p.y=s.terrain.anchorAt(x)-35;
      assert.equal(burst.offer()?.n,launch.indexOf(x)+1||undefined);
      if(launch.includes(x))entries++;
    }
    p.x=marks[0]-1;p.y=s.terrain.anchorAt(marks[0])-1;
    for(const [owner,key,value] of [[c,'airburst',false],[p,'holdSlide',true],[p,'airTuck',true],
      [p,'grounded',true],[p,'jumpsUsed',0],[s,'gunCooldownMs',1],[s,'graveRush',true],
      [s,'gunUnlocked',false],[p,'attackMs',25],[p,'stackEdge',marks[0]]]){
      const old=owner[key];owner[key]=value;assert(!burst.shoot());owner[key]=old;
    }
    p.grounded=true;assert.equal(ride.volley.offer(),marks[0]);p.grounded=false;
    const gap=s.terrain.sectionAt(marks[0]+1);
    p.x=gap.end-1;assert(!burst.shoot());
    p.x=marks[0]-1;s.terrain.fillGaps(p.x,gap.end+1,0);
    assert(!burst.shoot(),'No cannon on a filled split');
  }
  assert.equal(entries,768);
  for(const hard of [false,true])for(const hz of [30,60,90,120])for(const scale of [1,.65,.45])
  for(const pass of [-1,-2,-3,1,2,3])for(const hp of pass>0?[1,7]:[0])
  for(const mode of ['hit','return','early','wrong','idle','late','partial']){
    const {p,s,c,f,ride,burst,marks}=setup(hard);
    const dt=1000*scale/hz;
    let b;
    if(pass>0){
      b=c.guardian={causeway:1,origin:200,hp,pass:pass-1};
      f.mark(b);
      if(b.double){
        p.x=b.left-30;f.step(dt);assert(!burst.shoot());
        p.x=b.right+6;p.grounded=true;f.step(dt);assert.equal(b.slab,1);p.grounded=false;
      }
      p.x=b.left-40;f.step(dt);
      b.brace='cut';assert(!burst.shoot());b.brace='intact';
      p.y=f.floor()-40;arena++;
    }else{
      const edge=marks[[0,1,marks.length-1][-pass-1]];
      p.x=edge-70;p.y=s.terrain.anchorAt(edge)-50;road++;
    }
    assert(burst.shoot());assert(!burst.shoot());
    const entry=p.slab,copy=structuredClone(entry);
    const a=()=>p.slab?.burst;
    const {n,row}=a();
    assert.equal(n,b?(hard?4:3):-pass);
    assert.equal(row,b?(pass%2?30:110):[0,30,110,70][-pass]);
    const tick=()=>{
      const x=p.x;
      p.x+=s.speed*dt/1000;
      ride.move(x,dt);
      if(p.slab)p.y=ride.floor();
      if(b)f.step(dt);
      assert(p.x>=x&&p.x<=entry.right);
    };
    function until(fn){
      for(let i=0;i<8*hz/scale;i++){if(fn())return;tick();}
      assert.fail(JSON.stringify({hard,pass,hz,scale,mode,hp,burst:a()}));
    }
    ride.release();
    if(mode!=='idle'){
      burst.cut();s.ui.cutting=true;
      const aim=mode==='wrong'?(row===30?1200:0):(row-30)*15;
      until(()=>a().charge>=(mode==='return'?3000-aim:aim));
      s.ui.cutting=false;
      const held=a().charge;
      tick();assert.equal(a().charge,held);
      burst.release();
      if(mode!=='late'){
        const partial=mode==='partial'&&n>1,subset=n===4?2:1;
        until(()=>mode==='early'||(partial?sight(a()).hits===subset:a().shot>=1000));
        burst.cut();
        assert.equal(a().hits,mode==='early'?0:partial?subset:mode==='wrong'?(row===70?2:0):n);
        const done=a();burst.cut();burst.release();assert.deepEqual(a(),done);
      }
    }
    until(()=>a().done!=null);
    const hits=a().hits;
    if(mode==='idle'||mode==='late')assert.equal(hits,0);
    assert.equal(s.coinCount,2);if(b)assert.equal(b.hp,hp);
    until(()=>!a());
    assert.deepEqual(entry,copy);
    assert.equal(p.x,entry.right);
    assert.deepEqual([s.goldCollected-5,s.coinCount-2,p.burstGold||0],Array(3).fill(b?0:hits));
    if(b){
      assert.deepEqual([b.hp,p.burstDamage||0],[Math.max(0,hp-hits),Math.min(hp,hits)]);
      assert.equal(b.phase,b.hp?'break':'fall');
    }
  }
  console.log('Airburst passed',entries,'launches,',road,'trail crossings and',arena,'arena crossings.');
})().catch(error=>{console.error(error);process.exitCode=1;});
