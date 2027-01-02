'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');

(async()=>{
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const {hartPose}=await import('../assets/campaign/forest-hunt-art.js');
  const w=global.window={};w.window=w;
  for(const [,script] of fs.readFileSync(__dirname+'/../index.html','utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)){
    if(script.includes('window.GRIM_CONFIG =')||script.includes('scope.GRIM_CORE ='))vm.runInNewContext(script,w);
  }
  const {jumpVelocity,gravity}=w.GRIM_CONFIG;
  function encounter(width,hard,dir,hp=hard?9:7){
    const f=Object.create(ForestGuardian.prototype);
    const b={overhaul:2,phase:'open',ms:100,standX:1000,hp,maxHp:hard?9:7,pass:0,dir,facing:dir,
      anchor:dir===1?1:0,armed:-1,spent:-1,slipped:true,caught:false,cuts:0,flash:0,bark:[],barkMs:0};
    const c=f.campaign={guardian:b,encounter:f,hard,routeVersion:4,chaseCut:true,mothlight:true,heartRun:true};
    const p={grounded:true,y:400,hp:3,attackMs:260,attackCooldownMs:0};
    const s=f.scene={player:p,campaign:c,width,height:width<500?882:390,terrain:{anchorAt:()=>400},forestRoute:{snares:[]},
      state:'playing',swingSequence:1,ui:{arenaDirection:0,cutting:true},elapsed:10,get lowProfile(){return !!p.sliding;},puff(){}};
    f.trail=new ThornTrail(s);
    p.x=f.world(b,.5);
    function chase(contact=true){
      f.beginChase(b);s.elapsed+=.14;f.move(.14);f.step(140);
      f.cut(box=>contact&&w.GRIM_CORE.overlaps(w.GRIM_CORE.attackBox(p.x,p.y),box));
      f.barkfall(b,140);
    }
    return {f,s,p,b,c,chase};
  }
  let count=0;
  for(const width of [344,390,640,844,1280])for(const dir of [1,-1])for(const hard of [false,true])
    for(const rate of [1,.48])for(const fps of [30,60,90,120])
    for(const mode of ['run','delay','turn','idle','ground','late','middle','finish','moth','echo','slideMiss']){
      const start=mode==='finish'?4:mode==='echo'?3:hard?9:7;
      const {s,f,b,p,chase}=encounter(width,hard,dir,start);
      if(mode==='echo'||mode==='moth')p.rescues=1;
      chase();assert.equal(b.phase,'heartRun');
      const saved={...b},old=JSON.stringify(saved);
      const dt=1/fps;
      let jumped=false,turned=false;
      for(let i=0;i<fps*14&&b.phase==='heartRun';i++){
        const a=b.carry,ms=b.ms-a.since;
        const wait=mode==='delay'?520:mode==='late'&&a.hits?2400:120;
        let drive=!a.end&&ms>=wait&&mode!=='idle';
        if(mode==='middle'&&!a.hits)drive=drive&&(ms-wait)<420*rate;
        s.ui.arenaDirection=drive?(a.hits===1?dir:-dir):0;
        if(mode==='turn'&&a.hits===1&&!turned&&ms>=260){
          const next=width<500?844:344;
          s.width=next;s.height=next<500?882:390;
          f.resizeArena(b,p,width,next);turned=true;
        }
        if(a.hits===1&&!jumped&&drive&&mode!=='ground'){
          jumped=true;p.y--;p.velocityY=jumpVelocity;p.grounded=false;
        }
        if(!p.grounded){
          p.y+=dt*p.velocityY;p.velocityY+=dt*gravity;
          if(p.y>=400){p.y=400;p.grounded=true;}
        }
        p.sliding=a.hits===2&&drive&&mode!=='slideMiss'&&p.grounded;
        s.elapsed+=dt;f.move(dt);f.step(dt*1000*rate);f.barkfall(b,dt*1000*rate);
        const q=hartPose(f,b);
        assert(Number.isFinite(q.x+q.y+q.frame)&&p.x>=f.bounds(b).left&&p.x<=f.bounds(b).right);
        assert.equal(b.bark.length,b.maxHp-b.hp);
      }
      const hits=['echo','idle','middle'].includes(mode)?0:['ground','late'].includes(mode)?1:
        !hard||['finish','slideMiss'].includes(mode)?2:3;
      assert.equal(p.heartRunDamage||0,hits,JSON.stringify({width,dir,rate,fps,mode,b,p}));
      assert.equal(b.hp,start-2-hits-(p.rescues||0));
      assert.equal(p.hp,3);assert.equal(b.phase,b.hp?'rise':'fall');assert(!b.carry);
      assert.equal(JSON.stringify(saved),old,'old Rewind sample mutated');
      if(hits)assert(f.trail.result().includes('Heart Run · '+hits+' damage'));
      f.trail.reset(p);assert(!p.heartRunDamage);
      count++;
    }
  for(const reason of ['tap','old','miss','ordinary','fatal']){
    const {chase,s,b,c}=encounter(640,false,-1,reason==='fatal'?2:7);
    if(reason==='tap')s.ui.cutting=false;
    if(reason==='old')delete c.heartRun;
    if(reason==='ordinary')delete b.slipped;
    chase(reason!=='miss');
    assert(!b.carry);
    if(reason==='tap'||reason==='old')assert.equal(b.hp,5);
    if(reason==='miss')assert.equal(b.hp,7);
    if(reason==='fatal')assert.equal(b.phase,'fall');
  }
  console.log('Heart Run passed',count,'runs and five entry exclusions.');
})().catch(e=>{console.error(e);process.exitCode=1;});
