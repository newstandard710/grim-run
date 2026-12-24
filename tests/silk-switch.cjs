'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
}

(async()=>{
  const {Broodmother}=await import('../assets/campaign/brood-ambush.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {overlaps,attackBox}=window.GRIM_CORE;
  const patterns=new Set();
  let trials=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'caves',3,hard),meters=x=>(x-200)/12;
    const markers=route.spiders.slice(0,3);
    assert.deepEqual(markers.map(meters),hard?[65,267,390]:[65,157,398]);
    const rock=markers[2]+(hard?36:34)*12;
    assert.equal(route.encounters.get(rock).type,'rock');
    for(const row of [1,2,3,4])for(const mode of ['all','first miss','miss all','late','last']){
      const boss=row===4,frame=1000/[30,60,90,120][seed%4];
      const p={x:boss?4000:markers[row-1]-98,y:310,hp:3,sliding:true,grounded:true};
      const s={player:p,seed,width:seed%2?344:844,height:390,elapsed:0,state:'playing',tips:[],
        terrain:{anchorAt:()=>310},textures:{exists:()=>true},bullets:[],ui:{arenaDirection:0,setArena(){},runNotice(){}},
        coinCount:5,goldCollected:8,refreshTrailFeedback(){},puff(){},syncWorldScroll(){},trailCounter(){}};
      const c=s.campaign={scene:s,hard,crossStitch:true,silkSwitch:true,echoFlock:true};
      const f=c.encounter=new Broodmother(c);
      const hp=mode==='last'?seed%4+1:6;
      if(boss){
        f.enter();f.startCoil(c.guardian);c.guardian.hp=hp;
        if(seed%2){p.x=f.world(c.guardian,.86);f.startCoil(c.guardian);}
      }else{p.spiderX=markers[row-1];p.nextSpider=row;}
      const b=c.guardian;
      const hits=box=>overlaps(attackBox(p.x,p.y,0,true),box);
      s.bullets=[{kind:'brood',campaignTarget:'silk-1'}];
      assert(!f.pair.marked());s.bullets=[];
      c.silkSwitch=false;assert(!f.pair.cut(hits));c.silkSwitch=true;
      p.sliding=false;assert(!f.pair.cut(hits));p.sliding=true;
      assert(!f.pair.cut(()=>false));
      assert(f.pair.cut(hits));assert(!f.pair.cut(hits));
      if(boss)patterns.add(p.silkPair.pattern);
      const initial=p.silkPair,copy=JSON.stringify(initial),wanted=initial.pattern.length;
      const total=boss?Math.min(hp,4):wanted;
      assert.equal(wanted,[1,2,4,4][row-1]);
      const caught=mode==='miss all'?0:total-Number(mode==='first miss');
      let across=0;
      for(let i=0;p.silkPair&&i<1700;i++){
        const a=p.silkPair,idx=a.next,letter=a.pattern[idx];
        if(letter){
          const yes=mode!=='miss all'&&(mode!=='first miss'||idx!==0);
          const up=letter==='G'||letter==='f';
          const until=a.first+a.interval*idx-a.age;
          if((up===yes)!==a.high&&until<=(mode==='late'?210:690)){
            f.pair.swap();f.pair.swap();
            assert.equal(p.silkPair.high,!a.high,'one swap per crossing');
          }
        }
        const dt=frame*(seed%3===0?.45:1);
        if(!boss)p.x+=(300+seed%20)*dt/1000;
        f.pair.ride(dt);
        if(boss)f.step(dt);
        if(row===3&&p.x>=rock-21&&p.x<=rock+74&&mode!=='miss all'){
          assert(p.y<310-48,JSON.stringify({mode,seed,hard,x:p.x-rock,y:p.y,a}));across++;
        }
      }
      if(row===3&&mode!=='miss all')assert(across);
      assert.equal(JSON.stringify(initial),copy,'old frame remained immutable');
      assert(!p.silkPair);assert(p.y>=310);
      assert.equal(s.coinCount,5+(boss?0:caught));
      assert.equal(s.goldCollected,8+(boss?0:caught));
      assert.equal(p.switchGold||0,boss?0:caught);
      if(boss){
        assert.equal(p.switchDamage||0,caught);assert.equal(b.hp,hp-caught);
        if(!b.hp){assert.equal(b.phase,'fall');assert.equal(b.landing,b.perch);}
        else if(caught===4)assert.match(b.phase,/molt|climb/);
        else{
          assert.equal(b.phase,'coil');assert(b.ms<frame+.001);
          p.grounded=p.sliding=true;assert(!f.pair.marked(),'the same dive cannot be stalled');
        }
      }
      trials++;
    }
  }
  assert.equal(patterns.size,4);
  console.log('Silk Switch passed',trials,'runs on 256 routes, four volleys, misses, late swaps, interrupted dives and finishes.');
})().catch(error=>{console.error(error);process.exitCode=1;});
