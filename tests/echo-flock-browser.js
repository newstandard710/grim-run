'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','caves');
  h.url.searchParams.set('session','echo');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL),
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap();
    const frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return {version:GRIM_CONFIG.version,enabled:s.campaign.echoFlock,m:s.distance,hp:p.hp,
        gold:s.goldCollected,souls:s.soulCount,hits:p.echoHits||0,clears:p.echoClears||0,bonus:p.echoGold||0,
        f:p.flock,lock:s.bullets.at(-1)?.campaignTarget,cue:s.ui.trailWarning,control:s.ui.lessonControl};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#caves-hard').check();
      await tap('campaign-caves');
    };
    const heard=new Set();
    const collect=async()=>{
      const cues=await page.evaluate(()=>cueAudit.starts.filter(a=>
        ['flock-clear','bat-dive','flock-rise'].includes(a.name)&&a.peak>0).map(a=>a.name));
      for(const cue of cues)heard.add(cue);
    };
    const reload=async()=>{
      await collect();
      const before=await read();
      await tap('pause-btn');await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);await observe(page);
      assert.deepEqual(await read(),before);
    };
    const wait=control=>page.evaluate(control=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<170;i++){
          if(s.ui.lessonControl===control)return;
          s.update(0,1000/60);
        }
        throw Error('Missing '+control+' at '+s.distance+' '+JSON.stringify([s.player.hp,s.player.flock,s.ui.trailWarning,s.player.echoHits]));
      }finally{s.drawScene=draw;s.drawScene();}
    },control);
    try{
      await h.boot(page);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({caves:{cleared:true,bonus:3,bonusTotal:3}})));
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      const roosts=await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0];
        return [...s.forestRoute.roosts.keys()].map(x=>(x-s.startX)/GRIM_CONFIG.pxPerMeter);
      });
      assert.equal(roosts.length,5);
      let hits=0;
      for(const [row,m] of roosts.entries()){
        await h.touchApproach(page,m-17);
        if(await page.locator('#vendor-intro-skip').isVisible()){
          await tap('vendor-intro-skip');await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
          await h.touchApproach(page,m-17);
        }
        const before=await read();
        console.log('Roost',m,before);
        assert(before.enabled&&before.hp===3);
        if(process.argv.includes('--timing'))await timing(page,row,m);
        if(!row)await observe(page);
        await h.advance(page,'meters',m-12);await shot('roost-'+row);
        await tap('attack-btn');await frames(13);
        assert.equal((await read()).f?.row,row,JSON.stringify(await read()));
        if(row>=2){
          await wait('jump');await frames(4);await shot('jump-'+row);
          await h.holdControl(page,'jump',16);
        }
        for(const [i,control] of [['crossbow'],['attack','crossbow'],['crossbow','attack'],
          ['crossbow','attack','crossbow'],['crossbow','attack','attack']][row].entries()){
          await wait(control);await frames(6);await shot(row+'-'+i);
          assert.equal((await read()).control,control);
          await tap(control+'-btn');
          if(control==='crossbow')assert.equal((await read()).lock,'echo-'+row+'-'+i);
          if(!row||row===4&&i===1)await reload();
          await frames(15);
          const after=await read();
          assert.equal(after.hits,++hits,JSON.stringify(after));
          assert.equal(after.hp,3);
        }
        const result=await read();
        assert.equal(result.clears,row+1);
        assert.equal(result.bonus,[1,2,3,5,7][row]);
        await shot('hit-'+row);
      }
      await collect();
      assert.deepEqual([...heard].sort(),hard?[]:['bat-dive','flock-clear','flock-rise']);
      await h.touchApproach(page);
      console.log('Arrival',hard,await read());
      assert.equal((await read()).hp,3);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('brood-ambush'));
      await h.defeatBroodmother(page);
      const bank=(await h.wallet(page)).souls;
      await frames(76);
      await page.getByText(hard?'CAVES HARD CLEARED':'CAVES CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),/Bats 11 · Flocks 5 · 7 Gold/);
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      await shot('clear');
      await page.getByRole('button',{name:hard?'REPLAY CAVES HARD':'REPLAY CAVES'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await h.advance(page,'meters',53);await tap('attack-btn');await frames(16);
      assert.equal((await read()).f.row,0);
      await tap('attack-btn');await frames(68);
      const miss=await read();
      assert.deepEqual([miss.hits,miss.clears,miss.bonus,miss.hp,miss.f],[0,0,0,3,undefined]);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
      console.log('Clear, replay and missed flock',hard,miss);
    }finally{await ctx.close();}
  }
};

// Start at the real approach. Each trial uses the live blade sweep, bolt
// travel and generated rock. An escaped last bat must not grant partial Gold.
async function timing(page,row,m){
  const report=await page.evaluate(({row,m})=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,draw=s.drawScene,save=c.save;
    const base=s.worldSnapshot(),powers=s.powerManager.levels,old={...powers};
    const leap=s.runLoadout.levels.deathsLeap,errors=[];
    let runs=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const rank of [0,3])for(const lag of [0,125,260])
        for(const mode of ['complete','miss','delay']){
          s.applyRewindSnapshot(base);
          const p=s.player,dt=1000/hz,step=()=>s.update(0,dt);
          powers.soulCleave=rank;powers.rapidFire=rank;s.runLoadout.levels.deathsLeap=rank;
          powers.deathsDelay=mode==='delay'?4:0;
          const before=p.echoHits||0,gold=p.echoGold||0;
          const n=[1,2,2,3,3][row],want=mode==='miss'?n-1:n;
          while(s.distance<m-12)step();
          s.attack();
          if(mode==='delay')s.activateSlowTime();
          let attempted=-1,jumped=false;
          for(let i=0;i<hz*7;i++){
            step();
            const f=p.flock,control=s.ui.lessonControl;
            if(!f){if(i>hz*.4)break;continue;}
            if(control==='jump'&&!jumped){
              for(let j=0;j<Math.round(65/dt);j++)step();
              s.jump();jumped=true;
            }else if(f.index!==attempted&&f.index<want&&['attack','crossbow'].includes(control)){
              attempted=f.index;
              for(let j=0;j<Math.round(lag/dt);j++)step();
              if(control==='attack')s.attack();else s.fireCrossbow();
            }
          }
          s.jumpEnd();runs++;
          if((p.echoHits||0)-before!==want||p.hp!==3||p.flock||
              (p.echoGold||0)-gold!==(mode==='miss'?0:n===3?2:1))
            errors.push({hz,rank,lag,mode,attempted,want,hits:(p.echoHits||0)-before,hp:p.hp,m:s.distance});
        }
    }finally{
      Object.assign(powers,old);s.runLoadout.levels.deathsLeap=leap;
      s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return {runs,failed:errors.length,examples:errors.slice(0,8)};
  },{row,m});
  console.log('Flock timing',row,JSON.stringify(report));
  assert.equal(report.failed,0);
}
