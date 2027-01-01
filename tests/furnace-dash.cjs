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
  function setup(hard,seed=33){
    const route=forestRoute(seed,200,12,'lava',3,hard);
    route.slabs=markSlabs(route,200,12);
    const terrain=window.GRIM_TERRAIN.makeTerrain(seed,300,200,12,route);
    const p={x:200,y:300,grounded:true,sliding:true,holdSlide:true,hp:3};
    const s={player:p,terrain,forestRoute:route,elapsed:0,speed:320,coinCount:2,goldCollected:5,
      gunUnlocked:true,gunCooldownMs:0,ui:{cutting:false},trailCounter(){},puff(){},
      takeDamage(){throw Error('Unexpected fall');}};
    const c=s.campaign={scene:s,hard,slabRide:true,forgeWheel:true,chainHaul:true,basaltStack:true,magmaVolley:true,airburst:true,furnaceDash:true};
    const f=c.encounter=new BasaltColossus(c);
    return {p,s,c,f,ride:f.ride,dash:f.ride.dash,marks:[...route.slabs.keys()]};
  }

  let entries=0,crossings=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const {p,s,c,dash,marks}=setup(hard,seed);
    const launch=[marks[0],marks[1],marks.at(-1)];
    if(seed===33)assert.deepEqual(launch.map(x=>(x-200)/12),hard?[58,174,4120]:[58,164,4247]);
    for(const {x} of s.forestRoute.gaps){
      p.x=x-20;
      const entry=dash.offer();
      assert.equal(entry?.order.length,launch.indexOf(x)+1||undefined);
      if(entry){
        assert.equal(entry.left,x);assert.equal(s.terrain.sectionAt(x+1).end,entry.right);
        entries++;
      }
    }
    p.x=marks[0]-1;
    for(const [owner,key,value] of [[c,'furnaceDash',false],[p,'grounded',false],[p,'sliding',false],
      [p,'holdSlide',false],[s,'gunCooldownMs',1],[s,'graveRush',true],[s,'gunUnlocked',false],
      [p,'attackMs',25],[p,'stackEdge',marks[0]],[p,'volleyEdge',marks[0]],[p,'slab',{left:marks[0]}]]){
      const old=owner[key];owner[key]=value;assert(!dash.shoot());owner[key]=old;
    }
    const gap=s.terrain.sectionAt(marks[0]+1);
    p.x=marks[0];assert(!dash.shoot(),'Leave the boarded shot to Chain Haul');
    p.x--;s.terrain.fillGaps(p.x,gap.end+1,0);
    assert(!dash.shoot(),'Do not start on a filled gap');
  }
  assert.equal(entries,768);

  // Follow the displayed input after a reaction delay, or deliberately
  // ignore the brake. Repeat in Slow Time and after the first Hard break.
  for(const hard of [false,true])for(const hz of [30,60,90,120])for(const scale of [1,.65,.45])
  for(const pass of [-1,-2,-3,1,2,3])for(const hp of pass>0?[1,7]:[0])
  for(const mode of [0,160,280,'idle','flat','recover']){
    const {p,s,c,f,ride,dash,marks}=setup(hard);
    const dt=1000*scale/hz;
    let b;
    if(pass>0){
      b=c.guardian={causeway:1,origin:200,hp,pass:pass-1};
      f.mark(b);
      if(b.double){
        p.x=b.left-30;f.step(dt);assert(!dash.shoot());
        p.x=b.right+6;f.step(dt);assert.equal(b.slab,1);
      }
      p.x=b.left-90;
      b.brace='cut';assert(!dash.shoot());b.brace='intact';
      p.y=f.floor();
    }else{
      const edge=marks[[0,1,marks.length-1][-pass-1]];
      p.x=edge-70;p.y=s.terrain.anchorAt(edge);
    }
    assert(dash.shoot());assert(!dash.shoot());
    const entry=p.slab,copy=structuredClone(entry),order=entry.dash.order;
    assert.equal(order.length,b?(hard?4:3):-pass);
    ride.release();p.holdSlide=false;
    let at=0,previous=false,switchAt=0,final;
    while(p.slab){
      const d=p.slab.dash,priorX=p.x;
      assert(at<17000,'All riders reach solid ground');
      if(d.index===order.length)final=d;
      const gas=ride.cue().includes('HOLD');
      if(previous!==gas){switchAt=at+Number(mode);previous=gas;}
      if(typeof mode==='number'){
        if(at>=switchAt)s.ui.cutting=gas;
      }else s.ui.cutting=mode==='flat'||mode==='recover'&&d.index>0&&gas;
      assert.equal(s.coinCount,2);if(b)assert.equal(b.hp,hp);
      p.x+=s.speed*dt/1000;ride.move(priorX,dt);
      if(p.slab)p.y=ride.floor();
      if(b)f.step(dt);
      assert(p.x>=priorX-1e-7&&p.x<=entry.right);
      at+=dt;
    }
    const hits=mode==='idle'?0:mode==='flat'?order.filter(v=>v!=='wait').length:
      mode==='recover'?order.length-1:order.length;
    assert.deepEqual(entry,copy,'Rewind must retain the original press, position and speed');
    assert.equal(final.hits,hits,JSON.stringify({pass,hz,mode,hard,scale,final}));
    assert.equal(p.x,entry.right);
    assert.deepEqual([s.goldCollected-5,s.coinCount-2,p.dashGold||0],Array(3).fill(b?0:hits));
    if(b){
      assert.deepEqual([b.hp,p.dashDamage||0],[Math.max(0,hp-hits),Math.min(hp,hits)]);
      assert.equal(b.phase,b.hp?'break':'fall');
    }
    crossings++;
  }

  // Verify both pistons fit between the runner and the touch controls.
  for(const [width,height] of [[344,882],[640,320],[844,390]]){
    const {dash,s,p}=setup(false);
    Object.assign(s,{width,height,cameraX:p.x-.32*width});
    const positions=[];
    const g=new Proxy({},{get:(_,key)=>(...args)=>{
      assert(args.every(Number.isFinite),key);
      if(key==='fillRoundedRect'&&args[2]===48)positions.push(args[0]);
      return g;
    }});
    dash.draw(g,{order:['open','pair'],index:0,ms:0,x:0,hits:0,v:1});
    positions.sort((a,b)=>a-b);
    assert.equal(positions.length,2);assert(positions[1]-positions[0]>48);
    assert(positions[1]+48<s.cameraX+width-(width>height?120:0));
  }
  console.log('Furnace Dash passed',entries,'approaches and',crossings,'crossings.');
})().catch(error=>{console.error(error);process.exitCode=1;});
