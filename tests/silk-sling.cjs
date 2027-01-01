'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
global.window={};
for(const [,src] of fs.readFileSync(__dirname+'/../index.html','utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(src.includes('window.GRIM_CONFIG =')||src.includes('scope.GRIM_CORE ='))vm.runInNewContext(src,{window});
}

(async()=>{
  const {Broodmother}=await import('../assets/campaign/brood-ambush.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  let launches=0,smashes=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'caves',3,hard);
    const hz=[30,60,90,120][seed%4],dt=1000/hz;
    for(const [i,x] of route.spiders.entries()){
      const stage=[0,2,route.spiders.length-1].indexOf(i);
      for(const mode of ['aim','drag','buffer','partial','miss','timeout','old','roll']){
        const p={x:x-110,y:300,hp:3,grounded:true,sliding:true,nextSpider:i+1,spiderX:x,silkMs:970};
        const s={player:p,terrain:{anchorAt:()=>300},renderCameraY:0,speed:425,elapsed:0,
          forestRoute:route,obstacles:Array.from(route.encounters,([x,{type}])=>({x,type,y:252})),
          coinCount:3,goldCollected:5,bullets:[],refreshTrailFeedback(){},puff(){},trailCounter(){},
          destroyObstacle(o){assert(!o.destroyed);o.destroyed=true;return true;}};
        const campaign={scene:s,hard,silkDraw:true,silkSling:mode!=='old'};
        const f=new Broodmother(campaign),r=f.sling,aim=f.target();
        assert.equal(aim.id,'silk-'+(i+1));
        s.bullets=[{campaignTarget:'wings-'+(i+1)}];assert(!r.cut());
        s.bullets[0].campaignTarget=aim.id;
        if(mode==='buffer')assert(r.cut());
        f.strike(aim);s.bullets=[];
        if(stage<0){assert(!r.cut());break;}
        assert.equal((x-200)/12,(hard?[65,390,4020]:[65,398,4040])[stage]);
        const rock=hard||stage!==0;
        let earned=0,smash=rock;
        if(mode==='old')assert(!r.cut());
        else if(mode!=='roll'){
          if(mode!=='buffer'){
            p.x+=seed%2?95:141;
            f.silk.step();
            for(const field of ['onSoulPlatform','air']){
              if(field==='air')p.grounded=false;else p.onSoulPlatform=true;
              assert(!r.cut());p.grounded=true;p.onSoulPlatform=false;
            }
            assert(r.cut());
          }
          assert(!p.silkWrap);assert.equal(p.sling.stage,stage);
          const before=p.sling,copy=JSON.stringify(before);
          const n=[2,1,3][stage];
          if(mode==='drag'){
            const [dx,dy]=[[46,38],[61,29],[44,55]][stage];
            r.launch([dx+(seed%3)-1,dy+(seed%5)*.5-1]);
          }else if(mode!=='timeout'){
            const taps=mode==='miss'?0:mode==='partial'?2:n;
            for(let k=0;k<taps;k++)assert(r.cut());
            r.launch();
          }
          if(mode==='partial'&&stage>0)assert(p.sling.shot.blocked);
          earned=mode==='timeout'?0:mode==='miss'?Number(stage===1):mode==='partial'?Number(stage!==2):stage+1;
          smash=rock&&earned===stage+1;
          let restored=false;
          for(let frame=0;p.sling&&frame<hz*10;frame++){
            if(p.sling.shot){
              const original=p.sling;r.launch([0,0]);assert(r.cut());assert.equal(p.sling,original);
            }
            if(!restored&&(p.sling.hits||p.sling.age>650)){
              p.sling=JSON.parse(JSON.stringify(p.sling));restored=true;
            }
            r.step(dt);
          }
          assert(restored&&!p.sling);
          assert.equal(JSON.stringify(before),copy);
          assert(!r.cut(),'the returning roll cannot be caught twice');
          assert.equal(Boolean(p.silkWrap),smash);
          const next=[...route.encounters.keys()].find(v=>v>x);
          assert(next-p.x>s.speed*.48,'leave a full jump after a miss');
          launches++;
        }
        for(let j=0;j<hz*3;j++){
          p.x+=s.speed/hz;s.elapsed+=1/hz;
          f.silk.step();
        }
        assert(!p.silkWrap);
        assert.equal(s.obstacles.filter(o=>o.destroyed).length,Number(smash));
        assert.deepEqual([p.slingGold||0,s.goldCollected,s.coinCount],
          [earned,5+earned+Number(smash),3+earned+Number(smash)],JSON.stringify({mode,hard,seed,stage}));
        if(smash)smashes++;
      }
    }
  }
  console.log('Silk Sling passed',{routes:256,launches,smashes});
})().catch(error=>{console.error(error);process.exitCode=1;});
