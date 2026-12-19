'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
}

(async()=>{
  const {Broodmother}=await import('../assets/campaign/brood-ambush.js');
  let doubles=0,singles=0,misses=0;
  for(const hard of [false,true])for(const hz of [30,60,120])for(const rate of [1,.5])
  for(const [width,height] of [[320,720],[344,882],[680,320],[844,390],[1600,900]]){
    const dt=1000/hz;
    function setup(u=.5,pass=2){
      const p={x:2000,y:300,grounded:true,hp:3,invulMs:0};
      const s={width,height,swingSequence:0,player:p,state:'playing',elapsed:0,feetY:300,terrain:{anchorAt:()=>300},
        tips:[],puff(){},syncWorldScroll(){},takeDamage(){p.hp--;},ui:{setArena(){},runNotice(){},arenaDirection:0}};
      const c={scene:s,hard,silkDraw:true,crossStitch:true},f=new Broodmother(c);
      f.prepare=()=>{};f.enter();
      const b=c.guardian;
      Object.assign(b,{pass,ms:0,clutch:.95,double:pass===2,molted:pass===2});
      p.x=f.world(b,u);f.startCoil(b);
      const step=(dir=0)=>{s.ui.arenaDirection=dir;f.move(dt/1000);s.elapsed+=dt/1000;f.step(dt*rate);};
      const until=(done,dir)=>{
        for(let i=0;i<hz*10&&!done();i++)step(dir);
        assert(done(),JSON.stringify({width,hz,rate,hard,b,x:p.x}));
      };
      const tie=side=>until(()=>b.stitch===side||b.stitch===2,side);
      const land=()=>until(()=>!['coil','dive'].includes(b.phase));
      const cut=(hits=()=>true)=>{s.swingSequence++;f.beginSwing(b);f.cut(hits);};
      return {p,s,c,f,b,step,until,tie,land,cut};
    }
    for(const side of [-1,1])for(const pass of [0,2])for(const reaction of [0,145,270]){
      const {f,p,b,step,until,tie,land,cut}=setup(.5,pass);
      until(()=>b.ms>=230);
      b.facing=side;
      cut(box=>window.GRIM_CORE.overlaps(box,window.GRIM_CORE.attackBox(p.x,p.y)));
      assert.equal(b.stitch,0);
      const end=b.weaveEnd;
      for(let i=0;i<reaction/dt;i++)step();
      tie(side);
      for(let i=0;i<100/dt;i++)step();
      cut();
      assert.equal(b.weaveEnd,end,'cannot extend the timer');
      assert.equal(b.stitch,side,'one side alone is one hit');
      tie(-side);
      assert.equal(b.stitch,2);
      assert.equal(b.hp,b.maxHp);
      land();
      assert.deepEqual([b.hp,p.hp,b.phase,b.podMs,p.webCatches,p.crosses,p.webDamage],
        [b.maxHp-2,3,'pinned',0,1,1,2]);
      assert.equal(f.duration(b),2350);
      step();assert.equal(p.webDamage,2);
      doubles++;
    }
    for(const side of [-1,1]){
      const {f,p,b,tie,land,cut}=setup(side===1?.06:.94);
      assert.equal(f.peg(b,-side),null);
      cut();tie(side);land();
      assert.deepEqual([p.hp,b.hp,b.phase,p.webDamage,b.podMs>0],[3,b.maxHp-1-Number(side===-1),'pinned',1,hard]);
      assert.equal(b.crushed,side===-1);  // The right wall also covers the eggs.
      assert.equal(f.longPin(b),b.crushed);
      singles++;
    }
    for(const why of ['old','air','slide','reach','miss','late','untied','fangs','bolt']){
      const {f,p,b,c,until,tie,land,cut}=setup(.5,1);
      until(()=>b.ms>=230);
      if(why==='old')c.crossStitch=false;
      if(why==='air')p.grounded=false;
      if(why==='slide')p.sliding=true;
      if(why==='reach')p.x+=45;
      if(why==='late')until(()=>b.phase==='dive');
      cut(()=>why!=='miss');
      p.grounded=true;p.sliding=false;
      if(['fangs','bolt','untied'].includes(why)){
        assert.equal(b.stitch,0);
        if(why!=='untied')tie(1);
        if(why==='bolt')f.strike(f.target());
        else p.x=f.world(b,b.mark);
      }else{
        assert.equal(b.stitch,undefined);
        p.x=f.world(b,.76);
      }
      land();
      assert.equal(b.hp,b.maxHp);
      assert.equal(p.webDamage,undefined);
      assert.equal(p.hp,['fangs','untied'].includes(why)?2:3);
      assert.equal(b.severed,why==='bolt');
      misses++;
    }
    const {f,b,p,tie,land,cut}=setup();
    b.hp=1;cut();tie(-1);tie(1);land();
    assert.deepEqual([b.hp,p.webDamage,b.phase,b.podMs],[0,1,'fall',0]);
  }
  console.log('Cross Stitch passed',doubles,'crosses,',singles,'wall traps,',misses,'misses or alternatives and capped finishing blows.');
})().catch(e=>{console.error(e);process.exitCode=1;});
