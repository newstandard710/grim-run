'use strict';
const assert=require('node:assert/strict');
global.window={GRIM_CONFIG:{attackDurationMs:260}};

(async()=>{
  const {BasaltColossus}=await import('../assets/campaign/basalt-causeway.js');
  let cases=0,exclusions=0;
  function setup(hard,pass){
    const p={x:5000,y:300,hp:3,grounded:true,velocityY:0,titanDamage:0};
    const s={player:p,width:640,terrain:{anchorAt:()=>300},elapsed:0,puff(){},tips:[],
      gunUnlocked:true,gunCooldownMs:0,swingSequence:0,goldCollected:17};
    const c=s.campaign={scene:s,hard,slabRide:true,anvilRun:true,faultLine:true,titanFeint:true};
    const f=c.encounter=new BasaltColossus(c);f.prepare=()=>{};f.enter();
    const b=c.guardian;b.pass=pass-1;f.mark(b);
    if(b.double)f.mark(b,true);
    p.x=b.right+7;f.plant(b);p.x=b.handX-48;f.step(16);
    p.x=b.handX+58;
    p.y=f.armLanding(p.x-3,p.x,f.armY(p.x)-6,f.armY(p.x)+1);
    assert(b.boarded&&b.onArm);
    return {s,p,f,b,c,t:f.titan};
  }
  for(const hard of [false,true])for(const pass of [1,2,3]){
    for(const reason of ['old','unarmed','cooldown','cut','below','air','rush','slide','late','miss']){
      const {s,p,f,b,c,t}=setup(hard,pass);
      switch(reason){
        case 'old':c.titanFeint=false;break;
        case 'unarmed':s.gunUnlocked=false;break;
        case 'cooldown':s.gunCooldownMs=1;break;
        case 'cut':p.attackMs=1;break;
        case 'below':b.onArm=false;break;
        case 'air':p.grounded=false;break;
        case 'rush':s.graveRush={};break;
        case 'slide':p.sliding=true;break;
        case 'late':p.x=b.shoulderX+1;break;
        case 'miss':b.phase='recover';break;
      }
      assert(!t.shoot(b));assert(!b.feint);
      assert.equal(b.hp,b.maxHp);assert.equal(f.floor(),300);
      exclusions++;
    }
    for(const hz of [30,60,90,120])for(const rate of [1,.75,.45])
    for(const hp of [1,2,3,4,hard?7:5])for(const method of ['bait','wait','switch','block','late','one','two']){
      const {s,p,f,b,c,t}=setup(hard,pass);
      const x=p.x;
      b.hp=hp;
      const dt=1000*rate/hz;
      const tick=()=>{
        p.x+=320*b.scrollRate*dt/1000;s.elapsed+=1/hz;
        f.step(dt);
        if(!b.feint)return;
        assert.equal(f.groundAt(p.x),p.y);
        assert.equal(t.position(b).x,p.x);
        assert.equal(t.position(b).y,p.y);
        assert(Number.isFinite(f.art.pose(b).elbow.x));
      };
      function until(stage){
        for(let i=0;i<4000&&b.feint?.stage!==stage;i++)tick();
        assert.equal(b.feint?.stage,stage);
      }
      assert(t.shoot(b));assert(!t.shoot(b));
      until('open');
      const opening={...b},saved=JSON.stringify(opening);
      assert.equal(b.feint.up,pass%2===0);
      if(method==='late')until('drop');
      else for(let i=0;i<3&&b.hp;i++){
        if(i){
          until('track');
          if(method==='switch')t.jump(b);
          if(method!=='wait')t.cut(b);
          until('open');
          if(i===2&&method==='two'){until('drop');break;}
        }
        const hit=method!=='block'&&!(i===1&&method==='one');
        if((b.feint.up===b.feint.block)===hit){
          while(b.feint.shift)tick();
          t.jump(b);
        }
        if(i===2&&hit){
          assert.equal(t.cue(b).text.includes('2 damage'),b.hp>1);
          assert.equal(t.cue(b).text.includes('Stay'),hard);
        }
        // A queued punch is one contact, even if the button is mashed.
        const was=b.hp;
        t.cut(b);t.cut(b);t.jump(b);
        until('punch');assert.equal(b.hp,was);
        const landing=JSON.parse(JSON.stringify({p,b}));
        until('impact');
        const left=hit?Math.max(0,was-(i===2?2:1)):was;
        assert.equal(b.hp,left);
        t.cut(b);f.cut(()=>true);assert.equal(b.hp,left);
        Object.assign(b,landing.b);Object.assign(p,landing.p);
        until('impact');assert.equal(b.hp,left);
        if(!hit)break;
      }
      until(undefined);
      const amount=Math.min(hp,({late:0,block:0,one:1,two:2})[method]??4);
      assert.equal(JSON.stringify(opening),saved,'Earlier Rewind frame changed');
      assert.deepEqual([p.x,p.y,p.hp,p.titanDamage||0,s.goldCollected],[x,300,3,amount,17]);
      assert.equal(b.hp,hp-amount);
      assert.equal(b.phase,b.hp?'recover':'fall');
      for(let i=0;i<2000&&!['mark','cleared'].includes(b.phase);i++)tick();
      assert.equal(c.guardian.phase,b.hp?'mark':'cleared');
      if(b.hp)assert.equal(b.pass,pass+1);
      cases++;
    }
  }
  console.log('Titan Feint passed',cases,'rides and',exclusions,'exclusions.');
})().catch(e=>{console.error(e);process.exitCode=1;});
