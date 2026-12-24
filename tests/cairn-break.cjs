'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
global.window={GRIM_META:{jumpVelocity:()=>-610}};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
}

(async()=>{
  const {StoneGuardian}=await import('../assets/campaign/stone-pursuit.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {overlaps,attackBox}=window.GRIM_CORE;
  const patterns=new Set();
  let trials=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'foothills',6,hard);
    for(const [index,n] of [[0,2],[2,3],[9,4],[-1,4]])for(const mode of ['clear','wrong','timeout','jump','last']){
      const boss=index<0,dt=1000/[30,60,90,120][seed%4],width=[320,390,844,1280][seed%4];
      const p={x:200,y:300,hp:3,grounded:true,sliding:true,attackMs:0};
      const s={player:p,seed,width,height:390,speed:320,elapsed:0,state:'playing',forestRoute:route,
        coinCount:5,goldCollected:9,terrain:{anchorAt:()=>300},swingSequence:1,
        tips:[],obstacles:[],coins:[],get lowProfile(){return p.sliding;},puff(){},trailCounter(){}};
      const c=s.campaign={scene:s,hard,stoneSling:true,cairnBreak:true},f=c.encounter=new StoneGuardian(c);
      const hp=mode==='last'?seed%4+1:8;
      const hit=box=>overlaps(attackBox(p.x,p.y,0,p.sliding),box);
      const tick=()=>{
        s.elapsed+=dt/1000;p.x+=s.speed*dt/1000;
        if(boss)f.step(dt);else f.crossing();
      };
      const until=fn=>{
        for(let i=0;i*dt<4000&&!fn();i++)tick();
        assert(fn(),JSON.stringify({mode,index,seed,stone:p.stone}));
      };
      if(boss){
        f.enter();
        const b=c.guardian;
        Object.assign(b,{phase:'wind',attack:'sweep',cast:true,hp,follow:'ridge'});
        b.ms=f.duration(b)-20;
        f.pass.launch({paired:true,high:hard},true);
      }else{
        const k=route.stones[index];
        assert.equal((k.x-200)/12,[112,615,2860][n-2]);
        p.x=k.x-96;p.nextStone=index+1;
        if(index)s.coins.push({x:k.x,kind:'low',taken:false});
        f.pass.launch(k);
      }
      c.cairnBreak=false;f.cut(hit);assert.equal(p.stone.phase,'glide');
      c.cairnBreak=true;f.cut(()=>false);assert.equal(p.stone.phase,'glide');
      if(!boss&&index){
        s.coins[0].taken=true;f.cut(hit);assert.equal(p.stone.phase,'glide');
        s.coins[0].taken=false;
      }
      f.cut(hit);
      const a=p.stone;
      assert.equal(a.phase,'cairn');assert.equal(a.blocks.length,n);
      if(boss)patterns.add(a.blocks);
      else if(index)assert(s.coins[0].taken);
      f.cut(hit);assert(!a.removed&&!f.cairn.kick(),'no duplicate on entry');
      const wanted=boss?Math.min(hp,n):n;
      const keep=mode==='clear'||mode==='last'?wanted:seed%n;
      p.sliding=false;
      for(let i=0;i<keep;i++){
        until(()=>f.cairn.readyBlock());
        if(mode==='last'&&i===keep-1)until(()=>a.age+dt>=a.limit-1e-5);
        if(a.blocks[i]==='C'){
          s.swingSequence++;p.attackMs=210;f.cairn.swing();tick();
          f.cut(()=>false);assert(!a.flying);
          f.cut(hit);f.cut(hit);p.attackMs=0;
        }else{
          assert(f.cairn.kick());p.sliding=false;p.holdSlide=false;
        }
        assert(a.flying&&!f.cairn.kick());assert.equal(a.removed,i+1);
        assert.equal(boss?c.guardian.hp:s.coinCount,boss?hp-i:5+i);
        until(()=>!a.flying);
      }
      if(keep<wanted){
        until(()=>f.cairn.readyBlock());
        if(mode==='wrong'){
          if(a.blocks[keep]==='C')assert(f.cairn.kick());
          else{s.swingSequence++;f.cairn.swing();f.cut(hit);}
        }else if(mode==='jump')p.grounded=false;
        until(()=>!p.stone);
      }
      assert(!p.stone);
      assert.deepEqual([s.coinCount,s.goldCollected,p.cairnGold||0,p.hp],boss?[5,9,0,3]:[5+keep,9+keep,keep,3]);
      if(boss){
        const b=c.guardian;
        assert.deepEqual([p.cairnDamage||0,b.hp,b.phase,b.follow],[keep,hp-keep,keep===wanted?'stagger':'link',keep===wanted?'':'ridge']);
        if(!b.hp){until(()=>b.phase==='fall');assert.equal(b.hp,0);}
      }
      trials++;
    }
  }
  assert.equal(patterns.size,4);
  console.log('Cairn Break:',trials,'stacks on 256 routes, all four casts, recovery, late and lethal hits passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
