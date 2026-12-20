'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
}

(async()=>{
  const {Gatekeeper}=await import('../assets/campaign/gatehouse.js');
  let wins=0,misses=0,excluded=0;
  for(const width of [320,344,680,844,1280])for(const hard of [false,true])
  for(const court of [2,3])for(const dir of [-1,1])for(const hz of [30,60,120]){
    const dt=1000/hz;
    function duel(){
      const p={x:200,y:300,grounded:true,sliding:true,hp:3,invulMs:0};
      const s={player:p,width,terrain:{anchorAt:()=>300},state:'playing',feetY:300,
        ui:{arenaDirection:0,setArena(){}},puff(){},takeDamage(){p.hp--;}};
      const c=s.campaign={scene:s,hard,bellDrop:true,shieldTurn:true,timeFracture:true,tripwire:true};
      const f=c.encounter=new Gatekeeper(c);
      const b=c.guardian={gatehouse:1,court,hp:4-court,standX:p.x,arena:true,
        keeper:dir===-1?.82:.18,exchange:0,facing:-dir};
      p.x=f.world(b,dir===-1?.32:.68);
      f.startMeasure(b);f.step(f.duration(b));
      const hit=r=>window.GRIM_CORE.overlaps(window.GRIM_CORE.attackBox(p.x,p.y,0,true),r);
      const cross=()=>{
        s.ui.arenaDirection=-dir;
        for(let i=0;i<Math.ceil(hz*.77);i++){f.move(dt/1000);f.step(dt);}
        s.ui.arenaDirection=0;
      };
      return {p,s,c,f,b,hit,cross};
    }
    for(const when of ['first','last','rotate']){
      const {p,s,b,f,hit,cross}=duel();
      const target=f.target();f.cut(hit);f.strike(target);
      assert.equal(b.phase,'wire');assert.equal(f.target(),null);
      assert((b.stake-b.keeper)*dir>0);
      p.sliding=false;cross();assert(b.taut);
      if(when==='rotate'){
        const w=width===344?1280:344;
        f.resizeArena(b,p,width,w);s.width=w;
        Object.assign(b,JSON.parse(JSON.stringify(b)));
      }
      if(when==='last')b.ms=f.duration(b)-1;
      p.grounded=false;p.velocityY=-610;
      while(b.phase==='wire'){p.y+=p.velocityY*dt/1000;p.velocityY+=1550*dt/1000;f.step(dt);}
      assert.equal(b.phase,'topple');assert.equal(b.hp,4-court);
      f.cut(hit);f.step(f.duration(b));f.cut(hit);f.step(dt);
      assert.deepEqual([b.phase,b.hp,p.hp,p.wireHits],[court===2?'struck':'fall',3-court,3,1]);wins++;
    }
    for(const miss of ['idle','early','reverse','short']){
      const {p,b,f,hit,cross}=duel();
      f.cut(hit);
      if(miss==='early'){p.grounded=false;p.velocityY=-310;p.y=210;}
      if(miss!=='idle')cross();
      if(miss==='reverse')p.x=f.world(b,b.stake);
      p.grounded=false;p.velocityY=-100;p.y=miss==='short'?300-(court===3?84:23):170;
      f.step(dt);assert.equal(b.phase,'wire');
      p.velocityY=0;f.step(f.duration(b));
      assert.deepEqual([b.phase,b.ms,b.hp,p.hp,p.wireHits],['brace',0,4-court,3,undefined]);
      p.grounded=true;p.y=300;p.x=f.world(b,dir===-1?.32:.68);f.cut(hit);
      assert.equal(b.phase,'brace','one wire per charge');
      f.startMeasure(b);assert.equal(b.triedWire,undefined);misses++;
    }
    for(const guard of ['old','air','rung','return','back','near','miss','rush','clock','standing']){
      const {p,b,f,c,s,hit}=duel();
      if(guard==='old')c.tripwire=false;
      if(guard==='air')p.grounded=false;
      if(guard==='rung')b.rung=true;
      if(guard==='return')b.returning=true;
      if(guard==='back')b.facing=dir;
      if(guard==='near')p.x=f.world(b,b.keeper)+dir*30;
      if(guard==='rush')s.graveRush=true;
      if(guard==='clock')b.triedClock=true;
      if(guard==='standing')p.sliding=false;
      f.cut(guard==='miss'||guard==='rung'?()=>false:hit);
      assert(!b.triedWire);assert.equal(b.hp,4-court);excluded++;
    }
  }
  console.log('Tripwire passed',{wins,misses,excluded});
})().catch(e=>{console.error(e);process.exitCode=1;});
