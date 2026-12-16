'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {Mothlight}=await import('../assets/campaign/mothlight.js');
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const vm=require('node:vm'),fs=require('node:fs');
  const w=global.window={};w.window=w;
  const html=fs.readFileSync(__dirname+'/../index.html','utf8');
  for(const [,body] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
    if(body.includes('window.GRIM_CONFIG =')||body.includes('scope.GRIM_CORE ='))vm.runInNewContext(body,w);
  }
  const startX=200,unit=w.GRIM_CONFIG.pxPerMeter;
  for(const hard of [false,true])for(let seed=1;seed<=64;seed++){
    const route=forestRoute(seed,startX,unit,'forest',4,hard,true,true);
    for(const meters of [635,1095,1760]){
      const x=startX+meters*unit;
      const ob={type:route.encounters.get(x).type,x};
      assert.equal(ob.type,'bramble');
      const p={x:x-96,y:400,grounded:true};
      const s={startX,player:p,terrain:{anchorAt:()=>400},obstacles:[ob],elapsed:1,puff(){}};
      const moths=new Mothlight({s,observe(){}});
      moths.advance();
      assert.equal(p.moth.meters,meters);
      moths.release({...ob,dealtDamage:true});
      moths.release({...ob,x:x+1});
      assert.equal(p.moth.launch,undefined);
      ob.destroyed=true;moths.release(ob);
      const first=p.moth.goal;
      p.x=first;moths.release(ob);
      assert.equal(p.moth.goal,first);
      moths.advance();
      assert(!p.rescues,'standing in the low lane cannot collect');
      if(meters!==635){
        p.sliding=s.lowProfile=true;moths.advance();
        if(meters===1760){assert(!p.rescues);assert(p.moth.turned);assert(p.moth.goal>first);}
      }
      if(meters!==1095){
        p.x=p.moth.goal;p.y=280;p.sliding=s.lowProfile=p.grounded=false;p.jumpsUsed=1;
        moths.advance();
      }
      moths.advance();
      assert.equal(p.rescues,1);
      assert.equal(p.moth.done,'caught');
    }
  }

  for(const hard of [false,true])for(const width of [344,844,1280])for(const dir of [-1,1]){
    const f=Object.create(ForestGuardian.prototype);
    const s=f.scene={width,height:390,player:{x:975,y:400,rescues:1},swingSequence:15,
      terrain:{anchorAt:()=>400},elapsed:10,state:'playing',puff(){}};
    const c=f.campaign=s.campaign={hard,mothlight:true,routeVersion:4};
    f.trail={s,observe(){}};
    f.trail.moths=new Mothlight(f.trail);
    const open={standX:1000,overhaul:2,dir,facing:-dir,phase:'open',ms:440,hp:4,maxHp:7,
      pass:1,anchor:.5,armed:0,caught:true,cuts:0,flash:0,lastSwing:-1};
    c.guardian={...open};
    f.cut(()=>false);assert(!c.guardian.echoMs);
    f.strike(f.target());assert(!c.guardian.echoMs,'a ranged strike cannot spend a moth');
    c.guardian={...open};c.mothlight=false;
    f.cut(()=>true);assert(!c.guardian.echoMs,'older route');
    c.mothlight=true;
    for(const hp of [1,2,5]){
      s.player.echoHits=0;
      c.guardian={...open,hp};
      f.cut(()=>true);f.cut(()=>true);
      assert.equal(c.guardian.hp,hp-1);
      if(hp===1){assert(!c.guardian.echoMs);assert.equal(c.guardian.phase,'fall');continue;}
      f.step(100);assert.equal(c.guardian.hp,hp-1);
      const snapshot=JSON.stringify([s.player,c.guardian]);
      for(let replay=0;replay<2;replay++){
        [s.player,c.guardian]=JSON.parse(snapshot);
        f.step(84);assert.equal(c.guardian.hp,hp-1);
        f.step(1);f.step(48);
        assert.equal(c.guardian.hp,hp-2);
        assert.equal(s.player.echoHits,1);
        if(hp===2){assert.equal(c.guardian.phase,'fall');continue;}
        s.swingSequence++;f.cut(()=>true);f.step(250);
        assert.equal(c.guardian.hp,hp-3,'a single moth echoes only once');
      }
    }
  }
  console.log('Mothlight encounters, blade-only echoes, lethal hits, old rules and mid-flight saves passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
