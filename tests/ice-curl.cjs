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
  let throws=0,returns=0;
  function setup(route,hard,seed){
    const p={x:200,y:310,grounded:true,sliding:true,holdSlide:true,hp:3};
    const s={forestRoute:route,player:p,width:seed%2?344:844,height:seed%2?882:390,
      elapsed:0,ui:{cutting:true},terrain:{anchorAt:()=>310},bullets:[],tips:[],
      state:'playing',coinCount:5,goldCollected:8,puff(){},trailCounter(){},lowProfile:true};
    const c=s.campaign={scene:s,hard,snowball:true,iceCurl:true},f=new FrostCrown(c);
    f.prepare=()=>{};
    return {s,c,p,f};
  }
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'tundra',5,hard);
    const dt=1000/[30,60,90,120][seed%4];
    for(const [i,x] of route.wisps.entries()){
      const lane=[45,1330,2875].indexOf((x-200)/12);
      for(const [hold,expected] of [[0,Number(lane>0)],[300,0],[[640,920,1010][lane],lane+2],[1350,0]]){
        const {s,c,p,f}=setup(route,hard,seed);
        p.nextWisp=i+1;p.wispMs=801;f.cast();assert(!p.curl);
        p.wispMs=800;
        if(lane<0){f.cast();assert(!p.curl);break;}
        c.iceCurl=false;f.cast();assert(!p.curl);c.iceCurl=true;
        p.holdSlide=false;f.cast();assert(!p.curl);p.holdSlide=true;
        s.graveRush={};f.cast();assert(!p.curl);s.graveRush=null;
        p.grounded=false;f.cast();assert(!p.curl);p.grounded=true;
        const target=f.target();
        s.bullets=[{campaignTarget:target.id}];f.cast();assert(!p.curl);s.bullets=[];
        f.cast();assert.equal(p.curl.lane,lane);assert.equal(f.target(),null);
        const initial=p.curl;
        f.strike(target);f.cast();assert.equal(initial,p.curl);
        f.crossing(hold);
        s.ui.cutting=false;
        const prediction=f.curl.forecast();
        assert.equal(prediction.value,expected);
        assert.equal(initial.x,0);
        const snap=JSON.stringify(p.curl);
        for(const frame of [dt,73]){
          p.curl=JSON.parse(snap);p.curlGold=0;s.coinCount=5;s.goldCollected=8;
          for(let j=0;j<100&&p.curl;j++){
            assert(Math.abs(f.curl.forecast().x-prediction.x)<1e-8);
            f.crossing(frame);
          }
          assert(!p.curl);
          assert.deepEqual([s.coinCount,s.goldCollected,p.curlGold,p.hp],[5+expected,8+expected,expected,3]);
          throws++;
        }
      }
    }
    for(const mode of ['near','far','miss','finish']){
      const {p,s,f,c}=setup(route,hard,seed);f.enter();
      const b=c.guardian;
      b.phase='flight';b.paired=seed%2===0;b.follow=seed%4===0;
      b.hp=mode==='finish'?1:b.maxHp;
      const start=b.hp;
      b.ms=f.duration(b)*.48+.01;f.cast();assert(!p.curl);
      b.ms-=1;b.hit=true;f.cast();assert(!p.curl);b.hit=false;
      f.cast();assert.equal(b.phase,'curl');assert.equal(f.target(),null);
      f.step(mode==='near'?70:mode==='miss'?350:975);
      s.ui.cutting=false;
      const value=mode==='miss'?0:mode==='near'?1:hard?4:3;
      assert.equal(f.curl.forecast().value,value);
      for(let i=0;i<100&&p.curl&&p.curl.landed==null;i++)f.step(dt);
      assert.equal(b.hp,start);
      if(!value){
        assert.equal(b.phase,'gather');assert(b.snowSpent);
        f.step(f.duration(b));f.cast();assert(!p.curl);assert.equal(b.phase,'flight');
        continue;
      }
      assert.equal(p.curl.hits,mode==='near'?0:hard?2:1);
      f.step(239);assert.equal(b.hp,start);
      const snap=JSON.stringify({b,p});
      for(const part of [1,dt]){
        Object.assign(b,JSON.parse(snap).b);s.player=JSON.parse(snap).p;
        f.step(part);
        const hits=Math.min(start,value);
        assert.deepEqual([b.hp,s.player.curlDamage,s.player.curl,s.coinCount],[start-hits,hits,undefined,5]);
        const chain=seed%2===0&&seed%4!==0;
        assert.equal(b.phase,!b.hp?'fall':chain?'gather':'struck');
        if(b.hp&&chain)assert(b.follow&&!b.snowSpent);
        returns++;
      }
    }
  }
  console.log('Ice Curl passed',throws,'trail outcomes and',returns,'counterattacks across 256 routes.');
})().catch(e=>{console.error(e);process.exitCode=1;});
