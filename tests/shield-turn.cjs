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
  let wins=0,slips=0,guards=0;
  for(const width of [320,344,680,844,1280])for(const hard of [false,true])
  for(const court of [2,3])for(const dir of [-1,1])for(const hz of [30,60,120]){
    const dt=1000/hz;
    function duel(){
      const p={x:200,y:300,grounded:true,hp:3,invulMs:0};
      const s={player:p,width,terrain:{anchorAt:()=>300},state:'playing',feetY:300,
        ui:{arenaDirection:0,setArena(){}},puff(){},takeDamage(){p.hp--;}};
      const c=s.campaign={scene:s,hard,bellDrop:true,shieldTurn:true};
      const f=c.encounter=new Gatekeeper(c);
      const b=c.guardian={gatehouse:1,court,hp:4-court,standX:p.x,arena:true,
        keeper:dir===-1?.82:.18,exchange:0,facing:-dir};
      p.x=f.world(b,dir===-1?.32:.68);
      f.startMeasure(b);f.step(f.duration(b));
      assert.equal(b.dir,dir);
      const hit=r=>window.GRIM_CORE.overlaps(window.GRIM_CORE.attackBox(p.x,p.y),r);
      const walk=(direction,ms)=>{
        s.ui.arenaDirection=direction;
        for(let i=0;i<Math.ceil(ms/dt);i++){
          f.move(dt/1000);f.step(dt);
          assert(f.bounds(b).left<=p.x&&p.x<=f.bounds(b).right);
        }
      };
      return {p,s,c,f,b,hit,walk};
    }
    for(const delay of [0,180,500]){
      const {p,s,b,f,hit,walk}=duel();
      const old={...b};f.cut(hit);
      assert.equal(b.phase,'bind');
      walk(-dir,180);const part=b.force;walk(dir,65);
      assert(b.force<part&&b.force>=0);
      const at=f.fraction(b,p.x),w=width===344?1280:344;
      f.resizeArena(b,p,width,w);s.width=w;
      assert(Math.abs(f.fraction(b,p.x)-at)<1e-8);
      for(let i=0;i<hz&&b.phase==='bind';i++)walk(-dir,dt);
      assert.equal(b.phase,'lever');
      walk(0,delay);assert.equal(b.hp,4-court);
      walk(dir,dt);assert.equal(b.phase,'turn');
      f.cut(hit);walk(0,560);f.cut(hit);
      assert.equal(old.phase,'brace');assert.equal(old.hp,4-court);
      assert.deepEqual([b.phase,b.hp,p.hp,p.shieldTurns],[court===2?'struck':'fall',3-court,3,1]);
      assert(Math.abs(b.keeper-(dir<0?.11:.89))<1e-9);wins++;
    }
    for(const miss of ['idle','late','jump','slide']){
      const {p,b,f,hit,walk}=duel();f.cut(hit);
      if(miss==='late')walk(-dir,b.high?530:400);
      if(miss==='jump')p.grounded=false;
      if(miss==='slide')p.sliding=true;
      walk(0,miss==='late'?950:miss==='idle'?2050:dt);
      assert.equal(b.phase,'slip');walk(0,540);
      assert.deepEqual([b.phase,b.hp,p.hp,p.shieldTurns],['measure',4-court,3,undefined]);slips++;
    }
    for(const guard of ['old','rung','behind','jump','slide','miss','rush']){
      const {p,b,f,c,hit}=duel();
      if(guard==='old')c.shieldTurn=false;
      if(guard==='rung')b.rung=true;
      if(guard==='behind')b.facing=dir;
      if(guard==='jump')p.grounded=false;
      if(guard==='slide')p.sliding=true;
      if(guard==='rush')f.step(f.duration(b));
      f.cut(guard==='miss'?()=>false:hit);
      assert.equal(b.phase,guard==='rush'?'rush':'brace');assert.equal(b.hp,4-court);guards++;
    }
  }
  console.log({wins,slips,guards});
})().catch(e=>{console.error(e);process.exitCode=1;});
