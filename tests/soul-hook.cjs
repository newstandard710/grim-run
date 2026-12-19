'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
}

(async()=>{
  const {PrismSentinel}=await import('../assets/campaign/prism-duel.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {attackBox,overlaps}=window.GRIM_CORE;
  let strikes=0,misses=0,escapes=0;
  for(const hard of [false,true])for(const duel of [false,true])for(const high of [false,true])
  for(const hz of [30,60,120])for(const rate of [1,.45])for(const width of [320,344,844,1280]){
    function setup(){
      const p={x:960,y:310,hp:3,grounded:true,invulMs:0,slowCooldownMs:0,attackCooldownMs:0};
      const s={width,height:width<500?882:390,player:p,state:'playing',elapsed:0,swingSequence:8,tips:[],
        terrain:{anchorAt:()=>310},powerManager:{slowEffect:()=>({durationMs:0})},coinCount:4,goldCollected:8,
        forestRoute:{prisms:[{x:p.x,high},{x:p.x+1800,high:!high}]},get feetY(){return p.y;},get lowProfile(){return !!p.sliding;},get clearingOverhead(){return !!p.sliding;},
        takeDamage(){p.hp--;},puff(){},trailCounter(){}};
      const c=s.campaign={scene:s,hard,routeVersion:7,glassTwin:true,soulHook:true},f=new PrismSentinel(c);
      if(duel){f.prepare=()=>{};f.enter();c.guardian.cycle=Number(high);}
      const b=c.guardian,h=b||p,phase=()=>b?b.phase:p.prismPhase,ms=()=>b?b.ms:p.prismMs;
      const tick=()=>b?f.step(1000*rate/hz):f.crossing(1000*rate/hz);
      function until(name,t=0){
        for(let i=0;i<hz*10;i++){
          if(phase()===name&&ms()>=t)return;
          tick();
        }
        throw Error('Missed '+name+' '+JSON.stringify(h));
      }
      function jump(){p.grounded=false;p.y=196;}
      function cut(){s.swingSequence++;f.cut(box=>overlaps(box,attackBox(p.x,p.y)));}
      until(b?'align':'warning',250);
      assert.equal(b?b.high:p.prismHigh,high);
      const aim=f.target();
      assert(aim?.id);
      return {p,b,s,c,h,f,aim,until,phase,jump,cut};
    }
    for(const air of high?[true]:[true,false]){
      const {p,b,s,f,aim,until,phase,jump,cut}=setup(),n=air?2:1;
      if(b)b.hp=2;
      f.strike(aim);
      until('reel',air?940:300);
      assert.equal(f.target(),null);
      if(air)jump();
      cut();f.strike(aim);cut();
      if(b)assert.deepEqual([phase(),b.hp,p.hookDamage,s.coinCount],[air?'fall':'struck',2-n,n,4]);
      else assert.deepEqual([phase(),p.hookGold,s.coinCount,s.goldCollected],[null,n,4+n,8+n]);
      strikes++;
    }
    for(const reason of ['legacy','too late','late arrival','old swing','no contact','wrong height','rush','blocked']){
      const {p,b,s,c,f,aim,until,phase,cut}=setup();
      const old=b?.hp;
      if(reason==='legacy')c.soulHook=false;
      if(reason==='too late'||reason==='late arrival'){
        until(b?'align':'warning',(b?f.duration(b):f.warningMs)-500);
        assert.equal(f.target(),null);
        assert.equal(f.target(aim.id).id,aim.id);
        assert.equal(f.target('unrelated'),null);
        if(reason==='late arrival')until(b?'align':'warning',(b?f.duration(b):f.warningMs)-240);
      }
      if(reason==='blocked')s.graveRush={};
      if(reason!=='too late')f.strike(aim);
      if(['legacy','too late','late arrival','blocked'].includes(reason)){
        assert.equal(phase(),b?'align':'warning');
      }else{
        until('reel',950);
        if(reason==='rush')s.graveRush={};
        if(reason==='wrong height')cut();
        else{
          if(reason!=='old swing')s.swingSequence++;
          p.grounded=false;p.y=196;f.cut(()=>reason!=='no contact');
        }
        assert.equal(phase(),'reel');
      }
      assert.deepEqual([s.coinCount,p.hookGold,b?.hp,p.hookDamage],[4,undefined,old,undefined]);
      misses++;
    }
    {
      const {p,b,f,aim,until,phase,jump}=setup();
      f.strike(aim);until(b?'align':'warning');
      assert.equal(f.target(),null);
      f.strike(aim);
      assert.equal(phase(),b?'align':'warning');
      if(high)p.sliding=true;else jump();
      until(b?'pulse':'beam');
      if(!b&&hard){
        until('warning');
        assert.equal(f.target(),null);
        p.grounded=true;p.sliding=false;p.y=310;
        if(high)jump();else p.sliding=true;
      }
      until(b?'facet':'open');
      assert.equal(p.hp,3);
      const normal=f.target();
      assert(normal&&normal.id!==aim.id);
      f.strike(normal);
      assert.equal(phase(),b?'turn':null);
      escapes++;
    }
  }
  // A failed reel, dodge and ordinary shot must fit before the road turns.
  for(const hard of [false,true])for(let seed=0;seed<100;seed++){
    const r=forestRoute(seed,0,12,'crystals',7,hard);
    const rest=[...r.encounters.keys(),...r.prisms.map(p=>p.x),...r.gaps.map(g=>g.x),r.end*12];
    for(const q of [r.prisms[0],r.prisms[1],r.prisms.at(-1)]){
      const space=Math.min(...rest.filter(x=>x>q.x))-q.x;
      assert(space>=320*(hard?5.5:4.1),'Recovery space at '+q.x/12);
    }
  }
  console.log('Soul Hook passed',{strikes,misses,escapes});
})().catch(e=>{console.error(e);process.exitCode=1;});
