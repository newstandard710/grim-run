'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
global.window={};
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
}

(async()=>{
  const {Broodmother}=await import('../assets/campaign/brood-ambush.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  let flights=0,fights=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'caves',3,hard);
    const dt=1000/[30,60,90,120][seed%4];
    const setup=()=>{
      const p={x:1000,grounded:true,hp:3};
      const s={player:p,width:seed%2?344:640,height:seed%2?882:320,elapsed:0,state:'playing',tips:[],
        terrain:{anchorAt:()=>310},textures:{exists:()=>true},bullets:[],ui:{arenaDirection:0,setArena(){},runNotice(){}},
        coinCount:5,goldCollected:8,refreshTrailFeedback(){},puff(){},syncWorldScroll(){},trailCounter(){},
        forestRoute:route,renderCameraY:0,speed:425};
      const c=s.campaign={scene:s,hard,silkDraw:true,twinWings:true};
      const f=c.encounter=new Broodmother(c);
      return {p,s,c,f};
    };
    function fly({s,c,f,p},mode){
      const a=p.wings,copy=JSON.stringify(a);
      const tick=()=>{
        if(c.guardian)f.step(dt);
        else{p.x+=dt*s.speed*.09/1000;f.crossing(dt);}
      };
      for(let i=0;p.wings&&i<800;i++){
        const w=p.wings,j=w.index,key=w.pattern[j];
        const left=1520+j*w.interval-w.age;
        s.ui.cutting=mode==='wide'||(mode!=='idle'&&(key==='W'||key==='M'&&
          (left>400)===(a.pattern[j-1]==='W')));
        tick();
      }
      assert(!p.wings);
      assert.equal(JSON.stringify(a),copy);
      assert.equal(p.hp,3);
      flights++;
      return mode==='wide'?[...a.pattern].filter(k=>k==='W').length:mode==='idle'?0:a.pattern.length;
    }
    const indices=[0,3,route.spiders.length-1];
    for(const [i,x] of route.spiders.entries()){
      const tier=indices.indexOf(i),{s,p,f,c}=setup();
      Object.assign(p,{x:x-195,spiderX:x,nextSpider:i+1,silkMs:640});
      if(tier<0){assert.equal(f.target(),null);continue;}
      assert.equal((x-200)/12,(hard?[65,724,4020]:[65,861,4040])[tier]);
      c.twinWings=false;assert.equal(f.target(),null);c.twinWings=true;
      for(const k of ['holdSlide','attackMs','silkPair','spiderHit','slice','recall','onSoulPlatform']){
        p[k]=true;assert(!f.wings.target());delete p[k];
      }
      p.grounded=false;assert(!f.wings.target());p.grounded=true;
      s.graveRush=true;assert(!f.wings.target());s.graveRush=false;
      const shot=f.target();
      assert.equal(shot.id,'wings-'+(i+1));
      p.sliding=true;
      assert.equal(f.target().id,'silk-'+(i+1));
      assert.equal(f.target(shot.id).id,shot.id);
      p.sliding=false;assert.equal(f.target('silk-'+(i+1)).id,'silk-'+(i+1));
      assert(!f.target('wings-'+i));
      for(const mode of ['all','wide','idle']){
        const q=setup();
        Object.assign(q.p,p,{x:x-76});
        q.f.strike(shot);assert.equal(q.p.wings.pattern,['W','WC','WCM'][tier]);
        q.f.strike(shot);
        const hits=fly(q,mode);
        assert.deepEqual([q.s.coinCount,q.s.goldCollected,q.p.wingGold||0],[5+hits,8+hits,hits]);
        assert(!q.f.target(shot.id));
        const next=Math.min(...[...route.encounters.keys(),...route.spiders,...route.gaps.map(g=>g.x)].filter(m=>m>x));
        assert(next-q.p.x>s.speed*.4);
      }
    }
    for(const mode of ['all','wide','idle','finish']){
      const q=setup(),{s,c,f,p}=q;f.enter();
      const b=c.guardian;
      assert(!f.target());
      b.phase='stalk';b.pass=seed%2;
      p.sliding=true;assert(!f.target());p.sliding=false;
      const aim=f.target();
      b.phase='coil';b.ms=250;
      assert.match(f.target().id,/^brood-anchor-/);
      assert.equal(f.target(aim.id).id,aim.id);
      f.strike(aim);
      assert.equal(b.phase,'wings');
      const hp=b.hp=mode==='finish'?1:b.hp;
      const hits=Math.min(hp,fly(q,mode));
      assert.deepEqual([b.hp,p.wingDamage||0,s.coinCount,s.goldCollected],[hp-hits,hits,5,8]);
      assert.equal(b.phase,mode==='finish'?'fall':mode==='all'?'molt':'coil');
      assert.notEqual(f.target(aim.id)?.id,aim.id);
      fights++;
    }
  }
  console.log('Twin Wings passed',{routes:256,flights,fights});
})().catch(error=>{console.error(error);process.exitCode=1;});
