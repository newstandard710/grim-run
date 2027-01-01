'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
global.window={};
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});

(async()=>{
  const {FrostCrown}=await import('../assets/campaign/frost-duel.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  let tests=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'tundra',5,hard);
    const dt=1000/[30,60,90,120][seed%4],delay=[0,80,160,230][Math.floor(seed/4)%4];
    for(const [track,m] of [[0,hard?246:238],[1,2340],[2,3350],[hard?4:3,0]]){
      const boss=!m,x=200+m*12;
      for(const mode of ['full','far first','partial','short','idle','long','last hp','shield']){
        if(mode==='shield'&&track<2||mode==='last hp'&&!boss)continue;
        const p={x,y:320,hp:3,grounded:true,nextWisp:route.wisps.indexOf(x)+1,wispMs:1040,holdSlide:boss};
        const s={player:p,forestRoute:route,width:344,height:882,elapsed:0,ui:{cutting:true},
          terrain:{anchorAt:()=>320},coinCount:3,goldCollected:6,bullets:[],tips:[],puff(){},trailCounter(){}};
        const c=s.campaign={scene:s,hard,icefall:true,crownSaw:true,frostEcho:true,snowball:true};
        const f=new FrostCrown(c);
        if(boss){f.prepare=()=>{};f.enter();Object.assign(c.guardian,{phase:'open',hp:mode==='last hp'?1:hard?9:7});}
        else assert(p.nextWisp);
        const b=c.guardian,hp=b?.hp,move=f.icefall;
        assert.equal(move.track(),track);
        c.icefall=false;assert(!move.begin());c.icefall=true;
        s.graveRush={};assert(!move.begin());s.graveRush=null;
        s.bullets=[{campaignTarget:f.target().id}];assert(!move.begin());s.bullets=[];
        p.holdSlide=!boss;assert(!move.begin());p.holdSlide=boss;
        f.cast();assert(p.icefall);assert.equal(f.target(),null);assert(!move.begin());
        const first=p.icefall,copy=JSON.stringify(first);
        let due,missed=false,paid=0,turns=0;
        for(let i=0;p.icefall&&i<22*120;i++){
          const a=p.icefall;
          if(a.fall==null){
            const cue=move.cue();
            s.ui.cutting=mode!=='idle'||a.length<10;
            if(mode==='short'||mode==='partial'&&paid){
              move.release();
            }else if(mode==='shield'){
              if(cue.text==='Keep holding')move.release();
            }else if(mode!=='long'&&mode!=='idle'){
              const wanted=mode!=='far first'||paid||a.length>135||track===0;
              if(wanted&&cue.text==='Release Cut now'&&due==null)due=a.ms+delay;
              if(due!=null&&a.ms>=due){move.release();due=null;}
            }
          }else{
            move.release();assert.equal(p.icefall,a);
            if(a.fall<310)assert.equal(a.paid,paid);
            if(a.hit===false)missed=true;
          }
          const old=p.icefall,saved=JSON.stringify(old);
          if(boss)f.step(dt);else f.crossing(dt);
          assert.equal(JSON.stringify(old),saved);
          if(p.icefall){
            paid=p.icefall.paid;
            if(a.dir!==p.icefall.dir)turns++;
            if(i%23===0)p.icefall=JSON.parse(JSON.stringify(p.icefall));
          }
          assert.equal(s.coinCount,3+(boss?0:paid));
          assert.equal(s.goldCollected,6+(boss?0:paid));
          if(boss)assert.equal(b.hp,hp-paid);
        }
        const label=JSON.stringify({track,hard,seed,dt,mode,delay,paid});
        assert(!p.icefall,label);assert.equal(JSON.stringify(first),copy);
        const full=boss?Math.min(hp,hard?5:4):track+1;
        const expected=['short','idle','long','shield'].includes(mode)?0:mode==='partial'?1:full;
        assert.equal(paid,expected,label);
        assert.equal(missed,paid<full,label);
        if(paid===full&&paid>1&&(track>=2||mode==='far first'))assert(turns,label);
        if(boss)assert.equal(b.phase,!b.hp?'fall':paid?'struck':'recover');
        else{
          assert.equal(p.wispMs,!paid&&track?0:null);
          assert(!move.begin(),'No repeat on a restored wisp');
        }
        tests++;
      }
    }
  }
  console.log('Icefall passed',tests,'chains across 256 seeded routes at 30–120 Hz');
})().catch(e=>{console.error(e);process.exitCode=1;});
