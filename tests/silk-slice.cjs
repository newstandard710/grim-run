'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
global.window={};
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
}

(async()=>{
  const {Broodmother}=await import('../assets/campaign/brood-ambush.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  let roads=0,fights=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'caves',3,hard);
    const dt=1000/[30,60,90,120][seed%4];
    function setup(){
      const p={x:1000,grounded:true,hp:3};
      const s={player:p,width:seed%2?344:844,height:seed%2?882:390,elapsed:0,state:'playing',tips:[],
        terrain:{anchorAt:()=>310},textures:{exists:()=>true},bullets:[],ui:{arenaDirection:0,setArena(){},runNotice(){}},
        coinCount:5,goldCollected:8,refreshTrailFeedback(){},puff(){},syncWorldScroll(){},trailCounter(){},
        forestRoute:route,speed:425};
      const c=s.campaign={scene:s,hard,silkSlice:true};
      const f=c.encounter=new Broodmother(c);
      return {p,s,c,f,r:f.slice};
    }
    for(const [i,x] of route.spiders.entries()){
      const count=i===0?2:i===1?3:i===route.spiders.length-1?4:0;
      for(const mode of ['through','short','miss','partial','repeat','timeout']){
        const {p,s,c,f,r}=setup();
        p.nextSpider=i+1;p.x=x+192;
        assert(!r.begin());p.slidUnderSpider=true;
        if(!count){assert(!r.begin());break;}
        assert.equal((x-200)/12,(hard?[65,267,4020]:[65,157,4040])[count-2]);
        c.silkSlice=false;assert(!r.begin());c.silkSlice=true;
        for(const k of ['spiderHit','silkWrap','flock']){
          p[k]=true;assert(!r.begin());delete p[k];
        }
        s.bullets=[{campaignTarget:'silk-'+p.nextSpider}];assert(!r.begin());s.bullets=[];
        p.x=x+35;assert(!r.begin());p.x=x+193;assert(!r.begin());p.x=x+192;
        assert(r.begin());assert(!r.begin());
        const old=p.slice,copy=JSON.stringify(old);
        const swipe=(y,z)=>r.slash({x:-104,y},{x:104,y:z});
        const d=count===2?0:48;
        if(mode==='through'||mode==='repeat'){
          swipe(-d,d);swipe(mode==='repeat'?-d:d,mode==='repeat'?d:-d);
        }else if(mode==='short')r.slash({x:-63,y:-30},{x:-48,y:-25});
        else if(mode==='partial')r.slash({x:-94,y:count===2?0:-30},{x:-37,y:count===2?0:-30});
        else if(mode==='miss'){
          if(count===2)swipe(48,48);
          else{swipe(0,0);assert(p.slice.line.blocked);}
        }
        const reward=mode==='partial'?1:mode==='repeat'&&count===4?2:
          ['through','repeat'].includes(mode)?count:0;
        assert.equal(p.slice.cut.length,reward);
        for(let j=0;p.slice&&j<1100;j++){
          f.crossing(dt);
        }
        assert(!p.slice);assert.equal(JSON.stringify(old),copy);assert(!r.begin());
        assert.deepEqual([p.hp,s.coinCount,s.goldCollected,p.sliceGold||0],[3,5+reward,8+reward,reward]);
        const next=Math.min(...[...route.encounters.keys(),...route.spiders].filter(m=>m>x));
        assert(next-p.x>s.speed*.4,JSON.stringify({seed,hard,i,x,next,px:p.x}));
        roads++;
      }
    }
    for(const mode of ['through','partial','finish','thorn','timeout','pin']){
      const {s,c,p,f,r}=setup();f.enter();
      const b=c.guardian;
      p.sliding=true;assert(!r.begin());
      b.phase='stalk';b.pass=seed%2;
      p.sliding=false;assert(!r.begin());p.sliding=true;
      const start=b.hp=mode==='finish'?1:b.maxHp;
      assert(r.begin());assert(!r.begin());assert.equal(f.target(),null);
      const sign=p.slice.sign;
      const swipe=(y,z)=>r.slash({x:-104,y},{x:104,y:z});
      const pin=k=>{
        const at=p.slice.ready+(k<0?630:1670);
        while(p.slice.age<at)f.step(dt);
        r.pin();
      };
      if(mode==='pin'){
        pin(-sign);pin(sign);
        if(hard){pin(sign);pin(-sign);}
      }else if(mode==='thorn'){swipe(0,0);swipe(0,0);}
      else if(mode==='partial')r.slash({x:-96,y:-30*sign},{x:-38,y:-30*sign});
      else if(mode!=='timeout'){
        swipe(-48*sign,48*sign);swipe(48*sign,-48*sign);
      }
      const amount=mode==='partial'||mode==='finish'?1:mode==='thorn'||mode==='timeout'?0:hard?4:3;
      for(let j=0;p.slice&&j<1100;j++)f.step(dt);
      assert(!p.slice);assert.deepEqual([p.hp,b.hp,p.sliceDamage||0,s.goldCollected,s.coinCount],[3,start-amount,amount,8,5]);
      if(!b.hp)assert.equal(b.phase,'fall');
      else if(amount<3){assert.equal(b.phase,'coil');assert(b.ms<dt+1);}
      else assert.equal(b.phase,'molt');
      fights++;
    }
  }
  console.log('Silk Slice',roads,'trail checks and',fights,'Broodmother counters');
})().catch(error=>{console.error(error);process.exitCode=1;});
