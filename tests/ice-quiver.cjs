'use strict';
const assert=require('node:assert/strict');
global.window={GRIM_CONFIG:{reaperXRatio:.32}};

(async()=>{
  const {FrostCrown}=await import('../assets/campaign/frost-duel.js');
  function game(hard=false,enabled=true){
    const p={x:200,y:310,hp:3,grounded:true};
    const s={player:p,width:hard?344:844,height:hard?882:390,terrain:{anchorAt:()=>310},
      forestRoute:{twins:[]},elapsed:0,state:'playing',bullets:[],tips:[],swingSequence:0,
      coinCount:0,goldCollected:0,powerManager:{level:()=>0},puff(){},trailCounter(){}};
    const c=s.campaign={scene:s,hard,iceQuiver:enabled,frostwheel:true,piercingBolt:true};
    const f=c.encounter=new FrostCrown(c);
    f.prepare=()=>{};
    function split(high){
      p.grounded=high;
      p.twins={phase:'choose',index:1,bonusHigh:true,ms:320};
      const aim=f.target();
      f.twins.onShot(aim);f.strike(aim);
      assert.equal(p.twins.high,high);
      p.grounded=true;
      return p.twins;
    }
    return {p,s,c,f,split};
  }
  let captures=0,volleys=0;
  for(const high of [true,false]){
    for(const ms of [289,290,430,565,566])for(const miss of ['none','blade','air','slide','rush','stale','old']){
      const {p,s,f,split}=game(false,miss!=='old');
      const a=split(high);
      a.ms=ms;s.swingSequence++;
      s.lowProfile=miss==='slide';p.grounded=miss!=='air';s.graveRush=miss==='rush';
      f.cast();
      if(miss==='stale')s.swingSequence++;
      a.ms+=140;
      for(let i=0;i<3;i++)f.cut(box=>{
        assert.equal(box.y+box.height/2,310-(high?88:36));
        return miss!=='blade';
      });
      const ok=miss==='none'&&ms>=290&&ms<=565;
      assert.deepEqual([a.phase,p.iceStock||0,p.twinFinishes||0,s.coinCount],
        [ok?'caught':'dive',+ok,+ok,0],high+' '+ms+' '+miss);
      if(ok)captures++;
    }
    const {s,f,p,split}=game();
    for(let i=1;i<=4;i++){
      const a=split(high);a.ms=345;
      s.swingSequence++;f.cast();f.cut(()=>true);
      assert.equal(p.iceStock,Math.min(3,i));
      assert.equal(p.twinFinishes,Math.min(3,i));
      assert.equal(f.target(),null);
      if(i===4)assert(!a.spindle);
    }
    f.twins.reset(0);assert.equal(p.iceStock,undefined);
    // Missing a Frostwheel curve must leave the original dodge intact.
    p.twins={phase:'choose',index:1,ms:200};
    f.cast();f.twins.step(1000);
    assert.equal(p.twins.phase,'dive');assert(!p.twins.spindle);
  }

  for(const hard of [false,true])for(const pierced of [false,true])for(const stock of [1,2,3])
    for(const hp of [1,3,4,5,6,7,9])for(const hz of [2,30,60,90,120]){
      const {f,p,c,s}=game(hard);
      p.iceStock=stock;f.enter();
      const b=c.guardian;
      b.phase='gather';b.ms=850;
      f.strike(f.target());
      assert.equal(b.phase,'return');assert.equal(p.iceStock,stock);
      Object.assign(b,{phase:'open',hp,ms:350});
      f.strike({id:'stale'},pierced);assert.equal(b.hp,hp);
      const aim=f.target();
      f.strike(aim,pierced);f.strike(aim,pierced);
      const damage=Math.min(hp,pierced?4:2),extra=Math.min(hp-damage,stock);
      assert.equal(b.hp,hp-damage);
      if(extra){
        assert.equal(p.iceStock,undefined);assert.equal(f.target(),null);
        f.step(319);assert.equal(b.hp,hp-damage);
        const save=JSON.stringify(b);
        for(let repeat=0;repeat<2;repeat++){
          if(repeat){Object.assign(b,JSON.parse(save));delete p.iceDamage;}
          s.width=repeat?740:344;
          for(let i=0;i<hz+2&&b.phase==='quiver';i++)f.step(1000/hz);
          assert.equal(p.iceDamage,extra);
          assert.equal(b.hp,hp-damage-extra);
          assert.equal(b.shards,undefined);
          assert.equal(b.landed,undefined);
        }
        volleys++;
      }else assert.equal(b.phase,'fall');
      assert.equal(p.pierceDamage||0,pierced?damage:0);
      assert.equal(s.goldCollected,0);
    }
  console.log('Ice Quiver:',captures,'edge captures,',volleys,'volleys with restores, misses, old rules, cap, stale shots and lethal impacts passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
