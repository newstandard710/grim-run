'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','ashlands');
  h.url.searchParams.set('session','juggle');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const boss=(phase,ms)=>h.untilBossPhase(page,phase,ms);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian,f=c.encounter;
      return {version:GRIM_CONFIG.version,on:c.coalJuggle,hp:p.hp,boss:b?.hp,m:s.distance,
        phase:b?.phase,ms:b?.ms,bats:b?.bats,damage:p.juggleDamage||0,
        x:p.x,aim:b?.phase==='carry'?f.coal(b):b?.phase==='juggle'?f.flight(b):null,gold:s.goldCollected};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#ashlands-hard').check();
      await tap('campaign-ashlands');
    };
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);await observe(page);
      assert.deepEqual(await read(),before);
    };
    const toss=async i=>{
      await boss('stoke');
      const {goal,ms}=await page.evaluate(()=>{
        const c=grimRun.scene.scenes[0].campaign,b=c.guardian,f=c.encounter;
        const span=f.duration({...b,phase:'carry'}),ms=span*(b.via>=0 ? .68 : .38);
        const a=f.coal({...b,phase:'carry',ms:ms+110}),{left,right}=f.bounds(b);
        const spots=[a.x-68,a.x+68].filter(x=>x>=left&&x<=right);
        const heat=x=>Math.abs(f.hearth(b,b.hot)-x);
        if(b.hot>=0)spots.sort((x,y)=>heat(y)-heat(x));
        return {goal:spots[0],ms};
      });
      await h.moveInArena(page,goal);
      const before=await boss('carry',ms);
      await shot('throw'+i);
      await tap('attack-btn');await frames(14);
      const after=await read();
      assert.equal(after.bats,1,JSON.stringify({before,after,goal}));
      assert.equal(after.boss,before.hp);
    };
    const chase=async n=>{
      const {goal,ms}=await page.evaluate(()=>{
        const c=grimRun.scene.scenes[0].campaign,b=c.guardian,f=c.encounter;
        return {goal:f.stance(b),
          ms:.73*f.duration(b)};
      });
      await h.moveInArena(page,goal);await boss('juggle',ms);
      await shot('drop'+n);
      const before=await read();
      await tap('attack-btn');await frames(12);
      const after=await read();
      assert.equal(after.bats,n,JSON.stringify({before,after,goal}));
      assert.equal(after.boss,before.boss);
    };
    try{
      await h.boot(page);
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='ashlands'||GRIM_META.testSave)throw Error('Expected isolated Ashlands profile');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({ashlands:{cleared:true,bonus:3,bonusTotal:3}}));
      },hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).waitFor();
      await shot('intro');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await h.touchApproach(page);
      const start=await read();
      assert.deepEqual([start.boss,start.hp,start.phase,start.on],[hard?8:6,3,'arrival',true]);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('cinder-hearth'));
      await observe(page);
      for(let i=0;i<(hard?3:2);i++){
        const hp=(await read()).boss;
        await toss(i);
        if(!i){
          await shot('pop');await reload();
          if(process.argv.includes('--timing'))await timing(page);
        }
        await chase(2);
        if(i===0)await shot('crack');
        await chase(3);
        if(!i&&hard)await reload();
        await shot('spike');
        const hit=await boss(hp<=3?'fall':'struck',90);
        assert.deepEqual([hit.hp,hit.playerHp],[Math.max(0,hp-3),3]);await shot('impact'+i);
      }
      const end=await read(),bank=(await h.wallet(page)).souls;
      assert.deepEqual([end.hp,end.boss,end.damage,end.gold],[3,0,hard?8:6,start.gold]);
      const audio=await page.evaluate(()=>[...new Set(cueAudit.starts.filter(a=>a.name.startsWith('coal-')&&a.peak>0).map(a=>a.name))].sort());
      assert.deepEqual(audio,hard?[]:['coal-pop','coal-rise','coal-smash']);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.getByText(hard?'ASHLANDS HARD CLEARED':'ASHLANDS CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Coal Juggle · '+end.damage+' Keeper damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      await shot('receipt');
      await page.getByRole('button',{name:hard?'REPLAY ASHLANDS HARD':'REPLAY ASHLANDS'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const replay=await read();
      assert.deepEqual([replay.m,replay.damage],[0,0]);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear and replay',end);
    }catch(e){console.error('Last frame',await read(),errors);throw e;}
    finally{await ctx.close();}
  }
};

// Replay the live falling coal with real attack sweeps. Check both turns
// from a few pixels either side of the chevrons, including slowed time.
async function timing(page){
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,levels=s.powerManager.levels,old={...levels};
    let count=0;
    const failures=[];
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const delay of [0,85,170,255,340])
      for(const offset of [-8,0,8])for(const slow of [false,true])for(const cleave of [0,3]){
        s.applyRewindSnapshot(base);
        const p=s.player,b=c.guardian,dt=1000/hz;
        levels.soulCleave=cleave;
        if(slow){levels.deathsDelay=2;p.slowMs=9000;}
        for(const n of [2,3]){
          p.x=f.stance(b)+offset;
          const when=f.duration(b)*.6+delay;
          for(let i=0;i<hz*5&&b.phase==='juggle'&&b.ms<when;i++)s.update(0,dt);
          s.attack();
          for(let i=0;i<.23*hz;i++)s.update(0,dt);
          count++;
          if(b.bats!==n){failures.push({hz,delay,offset,slow,cleave,n});break;}
        }
      }
    }finally{
      Object.assign(levels,old);s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {count,failures};
  });
  assert.deepEqual(result,{count:360,failures:[]});
  console.log(result.count,'falling coal sweeps passed');
}
