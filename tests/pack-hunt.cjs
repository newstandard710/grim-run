'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
global.window={};
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
}

(async()=>{
  const {FrostCrown}=await import('../assets/campaign/frost-duel.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const patterns=[[-528],[552,-528],[-528,447,-673],[552,-673,447,-528]];
  const modes=['gold','early','late','reverse','alone','idle','last-miss','last-hit'];
  let count=0;
  function run(route,hard,seed,track,mode,boss=false){
    const dt=1000/[30,60,90,120][seed%4],p={x:200,y:260,hp:3,grounded:false};
    const s={player:p,forestRoute:route,width:seed%2?344:844,height:seed%2?882:390,
      elapsed:0,terrain:{anchorAt:()=>310},bullets:[],tips:[],state:'playing',
      coinCount:5,goldCollected:8,puff(){},trailCounter(){},swing(){f.cast();}};
    const c=s.campaign={scene:s,hard,snowball:true,iceCurl:true,packHunt:true},f=new FrostCrown(c);
    f.prepare=()=>{};
    if(boss){
      f.enter();
      const b=c.guardian;
      b.phase='flight';b.paired=seed%2===0;b.follow=seed%4===0;
      b.ms=f.duration(b)*.48+.01;f.cast();assert(!p.pack);
      b.ms-=1;b.hit=true;f.cast();assert(!p.pack);b.hit=false;
      if(seed%5===0)b.hp=1;
    }else{
      p.x=200+12*[45,1330,2875][track];p.nextWisp=route.wisps.indexOf(p.x)+1;
      assert(p.nextWisp);
      p.wispMs=801;f.cast();assert(!p.pack);
      p.wispMs=800;
      s.bullets=[{campaignTarget:f.target().id}];f.cast();assert(!p.pack);s.bullets=[];
    }
    const b=c.guardian,hp=b?.hp;
    c.packHunt=false;f.cast();assert(!p.pack);c.packHunt=true;
    s.graveRush={};f.cast();assert(!p.pack);s.graveRush=null;
    f.cast();assert.equal(p.pack.track,track);assert.equal(f.target(),null);
    const pack=f.pack,initial=p.pack;
    pack.send('wolf');assert.equal(p.pack,initial);
    let hits=0;
    const advance=fn=>{
      for(let j=0;j<340;j++){
        if(fn())return;
        if(b)f.step(dt);else f.crossing(dt);
      }
      throw Error(JSON.stringify({p,b,mode,track}));
    };
    for(const [i,diff] of patterns[track].entries()){
      if(b&&!b.hp)break;
      advance(()=>p.pack.ms>=seed*3);
      assert.equal(p.pack.index,i);
      const left=diff<0;
      assert.equal(pack.cue().control,left?'jump':'attack');
      const last=i===patterns[track].length-1;
      const win=mode==='gold'||mode==='last-miss'&&!last||mode==='last-hit'&&last;
      if(mode!=='idle'){
        const who=(mode==='reverse'?!left:left)?'wolf':'blade';
        pack.send(who);
        const before=p.pack,stamp=before.ms;
        if(mode!=='alone'){
          const delay=win||mode==='reverse'?Math.abs(diff):mode==='early'?65:1000;
          advance(()=>p.pack.ms>=stamp+delay);
          assert.equal(before.ms,stamp);
          const live=p.pack;
          pack.send(who);assert.equal(p.pack,live);
          assert.equal(pack.cue().text.endsWith(' now!'),win);
          pack.send(who==='wolf'?'blade':'wolf');
        }
      }
      advance(()=>p.pack.result!=null);
      assert.equal(p.pack.result,win);
      assert.equal(b?b.hp:s.coinCount,b?hp-hits:5+hits);
      const pending=p.pack;
      p.pack=JSON.parse(JSON.stringify(pending));
      advance(()=>!p.pack||p.pack.index>i);
      assert.equal(pending.hits,hits);
      if(win)hits++;
    }
    assert.equal(initial.ms,-520);assert.equal(p.pack,undefined);
    if(b){
      const follow=seed%4===2;
      assert.deepEqual([b.hp,p.packDamage||0,s.coinCount],[hp-hits,hits,5]);
      assert.equal(b.phase,!b.hp?'fall':!hits||follow?'gather':'struck');
      if(!hits){
        assert(b.snowSpent);f.step(f.duration(b));f.cast();
        assert.equal(b.phase,'flight');assert(!p.pack);
      }else if(b.hp&&follow)assert(b.follow&&!b.snowSpent);
    }else assert.deepEqual([s.coinCount,s.goldCollected,p.packGold||0,p.hp],[5+hits,8+hits,hits,3]);
    count++;
  }
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'tundra',5,hard);
    for(const mode of modes){
      for(const track of [0,1,2])run(route,hard,seed,track,mode);
      run(route,hard,seed,hard?3:2,mode,true);
    }
  }
  console.log('Pack Hunt passed',count,'hunts across 256 routes.');
})().catch(e=>{console.error(e);process.exitCode=1;});
