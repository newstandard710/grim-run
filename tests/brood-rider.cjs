'use strict';
const assert=require('node:assert/strict');
global.window={GRIM_CONFIG:{reaperXRatio:.34}};

(async()=>{
  const {Broodmother}=await import('../assets/campaign/brood-ambush.js');
  const {ambushPose}=await import('../assets/campaign/brood-ambush-art.js');
  let hits=0,misses=0,skips=0;
  for(const hard of [false,true])for(const hz of [30,60,120])for(const slow of [1,.5])
    for(const [width,height] of [[344,882],[844,390],[1600,900]])for(const u of [.06,.46,.54,.94]){
      const dt=slow*1000/hz;
      function setup(){
        const p={x:2000,y:190,grounded:false,hp:3};
        const s={width,height,player:p,elapsed:0,state:'playing',swingSequence:0,
          terrain:{anchorAt:()=>300},tips:[],ui:{arenaDirection:0,setArena(){},runNotice(){}},syncWorldScroll(){},puff(){}};
        const c={scene:s,hard,silkDraw:true,crossStitch:true,broodRider:true},f=new Broodmother(c);
        f.prepare=()=>{};f.enter();
        const b=c.guardian;
        Object.assign(b,{phase:'pinned',ms:350,landing:u,severed:true});
        p.x=f.world(b,u);f.rider.jump(b);
        const land=()=>f.rider.land(b,p.x,p.x,193,211);
        function mount(){
          p.y=land();p.grounded=true;
          assert.equal(b.phase,'broodRide');
          assert.equal(p.rides,1);
          const pose=ambushPose(f,b,0);
          assert.equal(pose.bottom-pose.h,p.y);
          assert.equal(pose.bottom,pose.floor);
        }
        function advance(until,side){
          s.ui.arenaDirection=side;
          for(let i=0;i<5*hz/slow&&b.phase==='broodRide'&&b.ms<until;i++){
            f.move(.001*dt);f.step(dt);
            const {left,right}=f.bounds(b);
            assert(p.x>=left&&p.x<=right);
          }
        }
        return {p,s,f,b,advance,land,mount};
      }
      for(const power of [1,2,3])for(const lethal of [false,true]){
        const {p,s,f,b,mount,advance}=setup();
        mount();
        if(lethal)b.hp=1;
        const hp=b.hp;
        if(power>=2)advance(f.rider.turn,b.rideSide);
        const copy={...b};
        f.resizeArena(b,p,width,height);
        f.resizeArena(b,p,height,width);
        assert.deepEqual(b,copy);
        if(power===3)advance(f.rider.duration-40,-b.rideSide);
        assert.equal(b.power,power);
        assert.equal(b.phase,'broodRide');
        s.swingSequence++;f.beginSwing(b);
        advance(b.ms+105,-b.facing); // The blade contact can be past the deadline.
        f.cut(()=>true);f.cut(()=>true);
        assert.equal(b.hp,Math.max(0,hp-power));
        assert.equal(p.rideDamage,hp-b.hp);
        assert.equal(b.phase,lethal?'fall':'buck');
        assert(!p.grounded);
        hits++;
      }
      for(const why of ['idle','wrong','no-turn','late','miss']){
        const {p,s,f,b,mount,advance}=setup();
        mount();
        const dir=b.rideSide;
        if(why==='miss'){s.swingSequence++;f.beginSwing(b);f.cut(()=>false);}
        advance(f.rider.turn,why==='idle'?0:why==='wrong'?-dir:dir);
        advance(f.rider.duration+100,why==='no-turn'?dir:-dir);
        assert.equal(b.phase,'buck',why);
        assert.equal(b.hp,b.maxHp);
        assert.equal(p.hp,3);
        assert(!p.rideDamage);
        f.step(420);
        assert.equal(b.phase,'climb');
        misses++;
      }
      for(const why of ['earlier jump','off shell','tuck','attack','belly hit','climbing']){
        const {p,b,land}=setup();
        if(why==='earlier jump')delete b.mountAt;
        if(why==='off shell')p.x+=60;
        if(why==='tuck')p.airTuck=true;
        if(why==='attack')p.attackMs=200;
        if(why==='belly hit')b.cuts=1;
        if(why==='climbing')b.phase='climb';
        assert.equal(land(),undefined);
        assert(!p.rides);
        skips++;
      }
    }
  console.log('Brood Rider passed',{hits,misses,skips});
})().catch(error=>{console.error(error);process.exitCode=1;});
