'use strict';
const assert=require('node:assert/strict');
global.window={};

(async()=>{
  const {StoneGuardian}=await import('../assets/campaign/stone-pursuit.js');
  const {pursuitPose}=await import('../assets/campaign/stone-pursuit-art.js');
  function setup(hard=false,hp=hard?10:8){
    const p={grounded:true,x:200,y:280,hp:3,attackCooldownMs:0};
    const s={player:p,terrain:{anchorAt:()=>280},elapsed:1,swingSequence:2,tips:[],
      width:640,height:320,coinCount:15,soulCount:2,state:'playing',
      swing(){this.swingSequence++;p.attackCooldownMs=405;},puff(){},refreshTrailFeedback(){},
      trailCounter(sound,msg){p.trailResult=msg;}};
    const c=s.campaign={scene:s,hard,quakeClash:true,summitStrike:true};
    const f=c.encounter=new StoneGuardian(c);
    f.enter();
    const b=c.guardian,q=f.quake;
    Object.assign(b,{phase:'open',attack:'ridge',ms:350,hp});
    assert(!q.slide(b),'Needs a wrist hit');
    f.cut(()=>false);assert(!q.slide(b),'Needs blade contact');
    f.cut(()=>true);f.cut(()=>true);
    assert.equal(b.hp,hp-1);
    return {p,s,c,b,f,q};
  }
  let rounds=0,windows=0;
  for(const hard of [false,true]){
    for(const patch of [{hit:true},{hp:0},{follow:'sweep'},{attack:'sweep'},{cast:true},
      {ridgeVersion:1},{phase:'stagger'},{phase:'recover'},{cuts:2},{lastSwing:1}]){
      const {b,q}=setup(hard);
      Object.assign(b,patch);assert(!q.slide(b));
    }
    for(const patch of [{stone:{}},{geode:{}},{grounded:false},{sliding:true},{holdSlide:true},{onSoulPlatform:true}]){
      const {b,q,p}=setup(hard);Object.assign(p,patch);assert(!q.slide(b));
    }
    const old=setup(hard);
    old.c.quakeClash=false;
    assert(!old.q.slide(old.b));
    old.c.quakeClash=true;old.s.graveRush={};assert(!old.q.slide(old.b));
    delete old.s.graveRush;
    old.s.swing();old.f.cut(()=>true);
    assert.equal(old.b.phase,'recover');assert.equal(old.b.hp,old.b.maxHp-2);
    const fracture=setup(hard,3);assert.equal(fracture.b.phase,'fracture');assert(!fracture.q.slide(fracture.b));

    // Across the entire highlighted range, a 240 ms swing with real blade
    // contact must send the pulse to the same seam the sight predicted.
    for(const second of [false,true]){
      const {b,q}=setup(hard);
      q.slide(b);b.clash={...b.clash,second};
      const spans={};
      for(let t=0;t<3700;t+=5){
        b.ms=t;
        const [text,,control]=q.cue(b);
        if(control!=='attack')continue;
        const n=Number(text.at(-1)),a=setup(hard);
        a.q.slide(a.b);a.b.clash={...a.b.clash,second};
        a.b.ms=t;a.q.swing(a.b);a.f.step(165);a.f.cut(()=>true);
        assert(a.b.clash.connected);
        while(a.b.clash.end==null)a.f.step(33);
        assert.equal(a.b.clash.damage,n);
        spans[n]=(spans[n]||0)+5;windows++;
      }
      assert(spans[1]>=600&&(!second||spans[2]>=600));
      console.log(hard?'Hard':'Normal',second?'fork':'first','Cut windows (ms)',spans);
    }

    for(const hz of [30,60,90,120])for(const rate of [.45,1]){
      for(const hp of [2,4,5,6,hard?10:8])for(const mode of ['wait','far','pin','off','miss','none','early']){
        const {s,p,b,f,q}=setup(hard,hp);
        assert(q.slide(b));assert.equal(b.scrollRate,0);
        const begin={...b},snap=JSON.stringify(begin);
        f.cut(()=>true);assert(!b.clash.connected,'The original swing cannot fire');
        const step=()=>{
          s.elapsed+=1/hz;
          p.attackCooldownMs=Math.max(0,p.attackCooldownMs-1000/hz);
          f.step(1000*rate/hz);
        };
        const until=check=>{
          for(let i=0;i<hz*12&&!check();i++)step();
          assert(check(),JSON.stringify({hard,hz,mode,b}));
        };
        for(const second of [false,true]){
          if(!b.hp)break;
          assert.equal(!!b.clash.second,second);
          const prev=b.hp;
          if(mode!=='none'){
            until(()=>b.ms>=(mode==='early'?(second?1460:400):!second?1280:mode==='wait'?2090:850));
            q.swing(b);
            const before=b.clash;
            q.swing(b);assert.equal(b.clash,before);
            assert.equal(before.swing,s.swingSequence);
            until(()=>b.ms>=before.launch-115);
            const box=target=>{
              const w=pursuitPose(s,b,0).wrist;
              assert.equal(w.x,p.x+73);
              return mode!=='miss'&&target.x<=w.x&&target.x+target.width>=w.x&&
                target.y<=w.y&&target.y+target.height>=w.y;
            };
            f.cut(box);f.cut(box);
            assert.equal(!!b.clash.connected,mode!=='miss');
            assert(!before.connected);
            if(second&&['pin','off'].includes(mode)){
              until(()=>b.ms>=before.launch+(mode==='off'?70:380));
              q.slide(b);const hold=b.clash.pin;
              assert(hold>0);step();q.slide(b);assert.equal(b.clash.pin,hold);
            }
            [s.width,s.height]=[s.height,s.width];
            b.clash=JSON.parse(JSON.stringify(b.clash));
          }
          until(()=>b.clash.end!=null);
          const damage=['miss','none','early'].includes(mode)?0:!second||mode==='far'?1:
            mode==='wait'?2:mode==='off'?0:hard?3:2;
          assert.equal(b.hp,Math.max(0,prev-damage),JSON.stringify({hard,hz,mode,hp,second,b}));
          const after=b.hp;
          q.slide(b);q.swing(b);f.cut(()=>true);
          until(()=>!b.clash||!!b.clash.second!==second);
          assert.equal(b.hp,after);
        }
        assert.equal(JSON.stringify(begin),snap,'Prior Rewind snapshot unchanged');
        assert.equal(b.scrollRate,undefined);
        assert.equal(b.phase,!b.hp?'fall':b.hp<=2?'fracture':'recover');
        assert.deepEqual([p.hp,p.quakeDamage||0,s.coinCount,s.soulCount],[3,hp-1-b.hp,15,2]);
        rounds++;
      }
    }
  }
  console.log('Quake Clash',rounds,'openings and',windows,'highlighted swings passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
