'use strict';
const assert=require('node:assert/strict');

(async()=>{
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {readFileSync}=require('node:fs');
  const html=readFileSync(require.resolve('../index.html'),'utf8');
  const core=html.match(/<script>\s*(\/\/ Deterministic, engine-independent [\s\S]+?)<\/script>/)[1];
  global.window={};
  require('node:vm').runInNewContext(core,{window});
  const {GRIM_CORE:physics}=window;
  let count=0;
  for(const hard of [false,true]){
    const route=forestRoute(33,200,12,'forest',4,hard,true,true);
    const p={grounded:true,y:400,attackCooldownMs:0};
    const receipts=[];
    const s={campaign:{hard,burrGuard:true,study:{}},forestRoute:route,
      player:p,terrain:{anchorAt:()=>400},elapsed:0,speed:320,
      width:344,powerManager:{attackBonus:()=>0,slowEffect:()=>({multiplier:.5})},
      trailCounter:name=>receipts.push(name)};
    const t=new ThornTrail(s),g=t.guard;
    assert.deepEqual(route.snares.filter(k=>g.marked(k)).map(k=>k.meters),[294,1302,2400]);
    const hit=target=>physics.overlaps(physics.attackBox(p.x,p.y,0,s.lowProfile),target);
    for(const k of route.snares.filter(k=>g.marked(k))){
      // On a cover display the Slow Time offer has only a short lead
      // before the knot enters reach. Preserve both original routes.
      Object.assign(s.campaign,{manualFocus:true,rootRush:true});
      p.thorn={...k};p.focusReady=true;p.x=k.x-202;
      assert.match(t.cue().text,/Cut to refill/);
      p.focusMs=900;p.focusReady=false;p.x=k.x-125;
      assert.match(t.cue().text,/Cut now or hold Slide/);
      p.focusMs=0;p.sliding=p.holdSlide=true;
      assert.match(t.cue().text,/Keep sliding/);
      p.sliding=p.holdSlide=false;
      for(const rate of [1,.75,.65,.55,.45]){
        s.powerManager.slowEffect=()=>({multiplier:rate});
        p.slowCooldownMs=0;
        p.x=k.x-300;
        while(p.x<k.x&&g.cue(k)?.control!=='slide')p.x++;
        const lead=k.x-p.x;
        assert(lead-37>s.speed*.28,'time to respond before the knot touches the hood');
        p.slowMs=rate<1?700:0;
        p.x+=s.speed*rate*.85;
        while(p.x<k.x+44){
          assert(g.crossing(k),'a held slide can finish the slowed crossing');
          p.x+=s.speed*rate/60;
        }
        p.slowMs=0;
        assert(!g.crossing(k));
      }
      const a={...k,action:'evade'};
      p.x=k.x+124;
      for(const state of [{grounded:false},{burrGuard:false},{graveRush:true},{action:'rush'},
        {action:'cut'},{action:'miss'},{burr:'hit'},{action:undefined}]){
        const [key,value]=Object.entries(state)[0];
        const obj=key==='grounded'?p:key==='burrGuard'?s.campaign:key==='graveRush'?s:a;
        const old=obj[key];obj[key]=value;
        g.cut(a,hit);assert(!p.guardShell,key);obj[key]=old;
      }
      g.cut(a,()=>false);assert(!p.guardShell);
      for(const kind of ['rock','branch','bramble','thorn snare','rolling seed','guardian charge','guardian thorn burr']){
        const target={...a};
        g.cut(target,hit);g.cut(target,hit);
        assert.equal(target.burr,'guard');
        const saved=p.guardShell;
        assert(saved);
        const second={...a};
        g.cut(second,hit);
        assert.equal(second.burr,undefined);
        assert.equal(p.guardShell,saved);
        assert(!g.block('abyss'));
        assert(!g.block('lava'));
        assert.equal(p.guardShell,saved);
        p.invulMs=1100;
        assert(g.block(kind));
        assert.equal(p.invulMs,0);
        assert(!g.block(kind));
        assert.equal(p.guardShell,undefined);
        assert.deepEqual(receipts.splice(0),['burr-catch','burr-block']);
        s.elapsed++;
        count++;
      }
    }
    assert.equal(p.guardsCaught,21);
    assert.equal(p.guardsBroken,21);
    t.reset(p);
    for(const key of ['guardShell','guardsCaught','guardsBroken','guardBreak'])assert.equal(p[key],undefined);
  }
  console.log(count,'Forest guard blocks, non-stacking catches, legacy rules, falls and resets passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
