'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ForestGuardian}=await import('../assets/campaign/forest-hunt.js');
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  function pin(width,hard,dir,side,hp=7){
    const f=Object.create(ForestGuardian.prototype);
    const b={overhaul:2,standX:1000,phase:'open',anchor:dir<0 ? .36 : .64,ms:510,hp,dir,
      facing:side,flash:0,armed:0,caught:true,cuts:0,lastSwing:-1};
    const p={grounded:true,attackMs:0,attackCooldownMs:0,y:400};
    const c=f.campaign={guardian:b,hard,routeVersion:4,heartwoodBreak:true,crosscut:true,mothlight:true};
    const s=f.scene={campaign:c,width,height:width<500?882:390,player:p,elapsed:1,ui:{arenaDirection:0},
      state:'playing',swingSequence:0,terrain:{anchorAt:()=>400},puff(){}};
    f.trail=new ThornTrail(s);
    p.x=f.crossLine(b)-side*72;
    const cues=[];
    global.window={GRIM_ACTION_AUDIO:{play:id=>cues.push(id)}};
    const tap=()=>{p.attackMs=260;s.swingSequence++;f.beginSwing(b);};
    const hit=()=>{f.cut(()=>true);f.cut(()=>true);};
    const tick=ms=>{s.elapsed+=ms/1000;f.move(ms/1000);p.attackMs=Math.max(0,p.attackMs-ms);f.step(ms);};
    const slide=()=>{p.holdSlide=p.sliding=true;s.ui.arenaDirection=side;};
    return {f,s,b,p,c,tap,hit,tick,slide,cues};
  }

  let hits=0,skips=0;
  for(const width of [344,390,680,844,1280])for(const hard of [false,true])
  for(const dir of [-1,1])for(const side of [-1,1]){
    for(const hp of [2,3,4,7])for(const age of [100,350,700]){
      const {s,f,b,p,tap,hit,tick,slide,cues}=pin(width,hard,dir,side,hp);
      b.ms=f.duration(b)-1;tap();hit();
      assert.equal(b.hp,hp-1);
      slide();
      for(let i=0;i<40&&b.crossTravel==null;i++)tick(10);
      assert.equal(b.crossTravel,0);
      tick(70);const prev=s.width;
      s.width=prev<500?844:344;s.height=prev<500?390:882;
      f.resizeArena(b,p,prev,s.width);
      assert((p.x-f.crossLine(b))*side>0);
      tick(100);assert.equal(b.facing,-side);
      assert(Math.abs(p.x-f.crossLine(b)-side*72)<.01);
      tick(b.crossUntil-b.ms-700+age);
      tap();tick(130);f.cut(()=>false);assert.equal(b.hp,hp-1);
      hit();assert.equal(b.hp,Math.max(0,hp-4));
      assert.equal(b.phase,b.hp?'rise':'fall');
      assert.equal(b.crossDamage,Math.min(hp-1,3));
      assert.equal(p.crosscuts,1);assert(!p.heartBreaks);
      assert.deepEqual(cues.filter(x=>x.startsWith('cross-')),['cross-skid','cross-turn','cross-hit']);
      hits++;
    }
    for(const mode of ['saved','untrapped','bolt','jump','wrong way','walk','late','cancel','timeout','no contact','return bolt']){
      const {s,f,b,p,c,tap,hit,tick,slide}=pin(width,hard,dir,side);
      if(mode==='saved')c.crosscut=false;
      if(mode==='untrapped')b.caught=false;
      if(mode==='bolt')f.strike(f.target());else {tap();hit();}
      if(mode==='late')tick(901);
      slide();
      if(mode==='wrong way')s.ui.arenaDirection=-side;
      if(mode==='walk')p.sliding=false;
      if(mode==='jump')p.grounded=false;
      for(let i=0;i<50;i++)tick(10);
      if(['cancel','timeout','no contact','return bolt'].includes(mode)){
        assert.equal(b.crossTravel,1);
        if(mode==='cancel'){p.grounded=false;tick(17);}
        if(mode==='timeout'){tick(701);tick(17);}
        if(mode==='return bolt')f.strike(f.target());
        if(mode==='no contact'){tap();f.cut(()=>false);}
      }else assert.equal(b.crossTravel,undefined,mode);
      assert(!p.crosscuts&&b.hp===(mode==='return bolt'?5:6),mode);
      skips++;
    }
  }
  for(const hp of [2,3,6,7]){
    const {b,p,tap,hit,slide,tick}=pin(844,false,-1,1,hp);
    p.rescues=2;tap();hit();tick(200);
    if(hp===2){assert.equal(b.phase,'fall');continue;}
    slide();for(let i=0;i<37;i++)tick(10);
    tap();hit();tick(200);
    assert.equal(b.hp,Math.max(0,hp-6));assert.equal(p.echoHits,hp>5?2:1);
    assert.equal(p.crosscuts,1);
  }
  console.log('Crosscut passed',hits,'turns,',skips,'exclusions, rotation, moths and lethal hits.');
})().catch(e=>{console.error(e);process.exitCode=1;});
