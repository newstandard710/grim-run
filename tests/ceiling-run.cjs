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
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {attackBox,overlaps}=window.GRIM_CORE;
  let complete=0,partial=0,missed=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'finalRealm',3,hard);
    assert.deepEqual([0,3,6].map(i=>(route.gates[i]-200)/12),[155,2390,6230]);
    for(const [index,track] of [[0,'U'],[3,'UD'],[6,'UDDU'],[-1,'UDU'],[-3,'UUDU']]){
      for(let miss=-1;miss<track.length;miss++){
        const boss=index<0;
        const p={x:boss?200:route.gates[index],nextGate:index,y:300,grounded:true,hp:3,invulMs:0};
        const s={player:p,width:[320,344,640,1280][seed%4],height:390,seed,forestRoute:route,
          terrain:{anchorAt:()=>300},coinCount:6,goldCollected:7,state:'playing',bullets:[],
          cameraFloorY:()=>s.width<400?560:235,puff(){},trailCounter(){},ui:{setArena(){}}};
        const c=s.campaign={scene:s,hard,bellDrop:true,shieldTurn:true,keyShuffle:true,shadowDuel:true,
          tripwire:true,timeFracture:true};
        const f=c.encounter=new Gatekeeper(c),gate=()=>c.guardian||p.gate;
        const dt=1000/[30,60,90,120][seed%4]*(seed%3===0?.48:1);
        const tick=()=>boss?f.step(dt):f.crossing(dt);
        function until(cond){
          for(let i=0;i<8000&&!cond();i++)tick();
          assert(cond(),JSON.stringify({index,miss,run:p.ceiling}));
        }
        if(boss){
          c.guardian={gatehouse:1,phase:'approach',court:-index,hp:4+index,standX:p.x,
            anchor:p.x+113,ms:0,arena:false,lockWaitMs:0};
        }else{
          tick();
          p.gate.phase='seal';p.gate.ms=0;
        }
        const shot=f.target(),original=gate(),phase=original.phase;
        const hit=box=>overlaps(attackBox(p.x,p.y,0,false),box);
        f.cut(hit);assert.equal(p.ceiling,undefined,'v0.113.0 save');
        c.ceilingRun=true;
        for(const type of ['sliding','holdSlide','onSoulPlatform']){
          p[type]=true;f.cut(hit);assert(!p.ceiling);p[type]=false;
        }
        p.grounded=false;f.cut(hit);p.grounded=true;
        s.graveRush=true;f.cut(hit);s.graveRush=false;
        s.bullets.push({campaignTarget:shot.id});f.cut(hit);s.bullets=[];
        f.cut(()=>false);assert.equal(gate().phase,phase);
        assert.equal(f.target().id,shot.id);
        f.cut(hit);assert.equal(p.ceiling.path,track);
        if(!boss)assert.equal(original.phase,'seal','old gate snapshot');
        f.strike(shot);assert.equal(gate().phase,'ceiling');
        const first=p.ceiling;
        // Reverse the pull in flight, recover, then change screen shape.
        f.ceiling.jump();until(()=>p.ceiling.height>.24);
        f.ceiling.jump();until(()=>p.ceiling.height===0);
        assert.equal(first.age,0);assert(!first.up);
        s.width=s.width>400?344:844;
        for(let i=0;i<track.length;i++){
          if((p.ceiling.up!==(track[i]==='U'))!==(i===miss))f.ceiling.jump();
          until(()=>p.ceiling.count>i||p.ceiling.done!=null);
          if(i===miss)break;
          assert.equal(p.ceiling.count,i+1);
          assert.equal(p.y,track[i]==='U'?300-f.ceiling.rise():300);
        }
        assert.equal(s.goldCollected,7,'no credit before landing');
        const pending=p.ceiling;
        f.ceiling.jump();assert.equal(p.ceiling,pending);
        until(()=>!p.ceiling);
        const n=miss<0?track.length:miss,paid=boss?0:n;
        assert.deepEqual([p.hp,p.y,s.coinCount,s.goldCollected,p.ceilingGold||0],[3,300,6+paid,7+paid,paid]);
        if(boss){
          assert.equal(gate().hp,4+index-Number(miss<0));
          assert.equal(p.ceilingHits||0,Number(miss<0));
        }
        if(miss===0||boss&&miss>=0){
          assert.equal(gate().phase,phase);
          f.cut(hit);assert(!p.ceiling,'do not farm a failed seal');
          assert.equal(f.target().id,shot.id);
          f.strike(shot);
          assert(boss?gate().unlocked:gate().phase==='passage');
          missed++;
        }else if(miss>0)partial++;
        else complete++;
        tick();
        assert.equal(s.goldCollected,7+paid);
      }
    }
  }
  console.log({routes:256,complete,partial,missed});
})().catch(e=>{console.error(e);process.exitCode=1;});
