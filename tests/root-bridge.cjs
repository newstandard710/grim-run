'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {RootBridge}=await import('../assets/campaign/root-bridge.js');
  const cues=[];
  global.window={GRIM_CONFIG:{pxPerMeter:12},GRIM_ACTION_AUDIO:{play:id=>cues.push(id)}};
  let count=0;
  for(const m of [1170,1630,1960])for(const width of [92,103,114])
    for(const hz of [30,60,90,120])for(const rate of [1,.48])for(const dx of [1,35,65]){
      cues.length=0;
      const start=200+m*12,end=start+width,gap={start,end,y0:300,kind:'gap'};
      const p={grounded:true,x:start-384,sliding:m===1630,attackCooldownMs:0};
      const s={startX:200,speed:320,player:p,campaign:{},get distance(){return (p.x-200)/12;},
        terrain:{sectionAt:()=>gap,anchorAt:()=>gap.y0,groundAt:x=>x>=start&&x<end?null:gap.y0}};
      const bridge=new RootBridge({s,worldMs:ms=>rate*ms,bite:{hit:()=>{}},observe:()=>{}});
      gap.kind='rubble';assert.equal(bridge.bud(),undefined);gap.kind='gap';
      const bud=bridge.bud();
      p.x=bud.x-117-320*rate*.155+dx;
      assert.equal(bridge.cue()?.control,'attack');
      const strike=()=>bridge.cut(()=>true);
      p.grounded=false;strike();p.grounded=true;
      p.sliding=!p.sliding;strike();p.sliding=!p.sliding;
      s.graveRush=true;strike();s.graveRush=false;
      bridge.cut(()=>false);
      assert.equal(p.rootBridge,undefined);
      assert.equal(bridge.groundAt(start+4),null);
      p.x+=rate*48;
      strike();strike();
      const old=p.rootBridge;
      assert.equal(old.m,m);
      const grow=()=>{
        while(p.x<start){p.x+=320*rate/hz;bridge.tick();}
        assert(p.rootBridge.locked);
        assert.equal(bridge.groundAt(p.x),gap.y0);
        assert.equal(p.rootBridges,1);
      };
      grow();
      assert.deepEqual(cues,['bridge-sprout','bridge-lock']);
      assert(!old.locked);
      // Restore mid-growth, rotate the screen, cross, and restore on the deck.
      cues.length=0;
      p.rootBridge=JSON.parse(JSON.stringify(old));p.x=old.from;delete p.rootBridges;
      gap.y0+=157;grow();
      p.rootBridge=JSON.parse(JSON.stringify(p.rootBridge));
      for(;p.x<end;p.x+=320*rate/hz){
        bridge.tick();
        assert.equal(bridge.groundAt(p.x),457);
        assert.equal(s.terrain.groundAt(p.x),null);
      }
      assert.equal(bridge.groundAt(end),457);
      assert.deepEqual(cues,['bridge-lock']);
      p.x=end+481;bridge.tick();
      assert.equal(p.rootBridge,undefined);
      assert.equal(bridge.groundAt(start+1),null);
      count++;
    }
  console.log(count,'Root Bridge cases passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
