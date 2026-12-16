'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');
const legs=[[332,368,502,600],[1135,1170,1302,1418],[1910,1960,2060,2170]];
const read=page=>page.evaluate(()=>{
  const s=grimRun.scene.scenes[0],p=s.player;
  return {version:GRIM_CONFIG.version,hp:p.hp,gold:s.goldCollected,souls:s.soulCount,meters:s.distance,
    time:s.elapsed,stag:s.campaign.stag,race:p.race,winds:p.tailwinds,gales:p.gales,phase:s.campaign.guardian?.phase};
});
const wait=(page,what)=>page.evaluate(what=>{
  const s=grimRun.scene.scenes[0],draw=s.drawScene;
  try{
    s.drawScene=()=>{};
    for(let i=0;i<160&&s.state==='playing';i++){
      const p=s.player;
      if(what==='jump'&&p.gale&&p.gale.x-p.x<=s.speed*(p.gale.gap ? .17 : .29))return;
      if(what==='swing'&&p.gale&&s.ui.lessonControl==='attack')return;
      if(s.ui.trailWarning?.includes(what))return;
      s.update(0,1000/60);
    }
    throw Error(what+' missing at '+s.distance+' with '+s.ui.trailWarning+' '+JSON.stringify(s.player.race));
  }finally{s.drawScene=draw;s.drawScene();}
},what);

async function enter(page,h,hard,shot){
  await h.boot(page);
  if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
    JSON.stringify({forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
  await h.openChapters(page);
  if(hard)await page.locator('#forest-hard').check();
  await page.locator('#stag-race').waitFor();await shot('entry');
  await page.getByRole('button',{name:hard?'RACE THE STAG · HARD':'RACE THE STAG',exact:true}).tap();
  if(!hard)await page.locator('#forest-story-skip').tap();
  await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
}
async function approach(page,h,m){
  await h.touchApproach(page,m);
  if(await page.locator('#vendor-intro-skip').isVisible()){
    await page.locator('#vendor-intro-skip').tap();
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
    await h.touchApproach(page,m);
  }
}
async function gale(page,h,shot){
  const touch=await page.context().newCDPSession(page);
  const point=async(id,key)=>{
    const b=await page.locator('#'+key+'-btn').boundingBox();
    return {id,x:b.x+b.width/2,y:b.y+b.height/2};
  };
  const jump=await point(1,'jump'),cut=await point(2,'attack');
  const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
  try{
    await wait(page,'jump');await send('touchStart',jump);await wait(page,'swing');await h.advance(page,'frames',7);
    await send('touchStart',jump,cut);await send('touchEnd',jump);
    await h.advance(page,'frames',12);await shot('air-'+(await read(page)).race.index);await send('touchEnd');
  }finally{await touch.detach();}
}

module.exports=async(browser,h)=>{
  const original=h.url.search;
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({hasTouch:true,viewport,reducedMotion:hard?'reduce':'no-preference',
      ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
    const page=await ctx.newPage(),errors=[],sounds=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{
      if(r.status()>=400&&r.url().includes('reliquary-stone.webp'))errors.push(r.url());
    });
    const tap=id=>page.locator('#'+id+'-btn').tap();
    const frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-stag-'+name+'.png'});
    };
    const collect=async()=>sounds.push(...await page.evaluate(()=>cueAudit.starts.filter(c=>c.name.startsWith('stag-')&&c.peak>0).map(c=>c.name)));
    try{
      if(!hard){h.url.searchParams.set('playtest','forest');h.url.searchParams.set('session','stag-test');}
      await enter(page,h,hard,shot);
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      for(const [i,[bell,air,fork,finish]] of legs.entries()){
        if(i===1){
          // The sprint result must yield before the marked tree's swing.
          await h.touchApproach(page,620);
          await wait(page,'Cut to free the moth');await frames(7);await tap('attack');
          await wait(page,'Hold Jump for the moth');await frames(9);await h.holdControl(page,'jump',25);
          assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.rescues),1);
        }
        await approach(page,h,bell-16);
        await wait(page,'Cut now for speed');await frames(6);await shot('bell-'+i);
        await tap('attack');await frames(14);await shot('surge-'+i);
        const before=await read(page);
        assert(before.race.rang&&before.meters<before.race.coast,JSON.stringify(before));
        if(!i){
          await collect();await tap('pause');await h.boot(page);
          await h.openChapters(page);if(hard)await page.locator('#forest-hard').check();
          assert(await page.locator('#stag-race').isHidden());
          await page.locator('#campaign-primary').tap();
          await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
          await h.resume(page);assert.deepEqual(await read(page),before);
          await observe(page);
        }
        await h.touchApproach(page,air-14);await gale(page,h,shot);
        await h.touchApproach(page,fork-2);
        const flight=await read(page);assert.equal(flight.gales,i+1,JSON.stringify(flight));
        assert(flight.race.gust);
        await h.holdControl(page,'jump',34);await frames(6);
        await wait(page,i===1?'Slide for wind':'Cut now for wind');await frames(7);
        if(i===1)await h.holdControl(page,'slide',31);
        else{await tap('attack');await frames(14);}
        await h.advance(page,'meters',finish-7);await shot('flag-'+i);
        await frames(27);await shot('result-'+i);
        const after=await read(page);console.log('Split',hard,i,after);
        assert.equal(after.race.wins,i+1);assert.equal(after.winds,i+1);assert.equal(after.hp,3);
      }
      await collect();
      if(hard)assert.deepEqual(sounds,[]);
      else for(const cue of ['go','bell','wind','win'])assert(sounds.includes('stag-'+cue),JSON.stringify(sounds));
      await h.runForest(page);
      const arrival=await read(page);console.log('Arrival',hard,arrival);
      assert.deepEqual([arrival.phase,arrival.hp,arrival.gold,arrival.souls],['arrival',3,26,2]);
      assert(await page.locator('#stag-split').isHidden());
      await h.defeatGuardian(page);await frames(90);
      if(await page.locator('#forest-story-skip').isVisible())await page.locator('#forest-story-skip').tap();
      await shot('clear');
      const text=await page.locator('#campaign-detail').innerText();
      assert.match(text,/Stag beaten · 3\/3/);assert.match(text,/New race best/);
      const progress=await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)));
      assert.equal(progress.forest.stagBest[hard?'hard':'normal'].wins,3);
      assert(progress.foothillsUnlocked);
      if(!hard){
        assert.equal((await h.soulResult(page)).Wallet,'5');
        assert.equal(progress.forestStudy[0].choices.filter(c=>c.action==='Blue bell').length,3);
      }
      await page.locator('#stag-race').tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read(page)).race,undefined);
      if(!hard){
        await h.touchApproach(page,403);
        await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0];
          s.powerManager.levels.deathsReversal=1;
          s.resetRewindHistory();s.captureRewind();
        });
      }
      await h.touchApproach(page,606);
      const missed=await read(page);
      assert.deepEqual([missed.hp,missed.race.finished,missed.race.wins],[3,1,0]);
      if(!hard){
        // Reverse through the lost finish, reload mid-clip and change the result.
        await tap('rewind');await frames(12);
        await tap('pause');await h.boot(page);await h.openChapters(page);
        await page.getByRole('button',{name:'RESUME FOREST · STAG RACE'}).tap();
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
        await h.resume(page);
        const remaining=await page.evaluate(()=>{
          const r=grimRun.scene.scenes[0].rewindPlayback;
          return Math.ceil((r.durationMs-r.elapsedMs)*60/1000);
        });
        await frames(remaining);
        const back=await read(page);
        assert.equal(back.race.finished,0);assert.equal(back.race.splits,'');
        await page.setViewportSize({width:390,height:844});
        await page.waitForFunction(()=>grimRun.scene.scenes[0].width===390);
        await h.touchApproach(page,500);await h.holdControl(page,'jump',34);await frames(6);
        await wait(page,'Cut now for wind');await frames(7);await tap('attack');
        await h.advance(page,'meters',606);
        const redo=await read(page);
        assert.deepEqual([redo.hp,redo.race.finished,redo.race.splits],[3,1,'W']);
        await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0];s.takeDamage(s.player.hp,'rock');
        });
        await frames(180);await page.locator('#revive-no-btn').tap();
        await page.getByRole('button',{name:'RETRY STAG RACE'}).tap();
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
        const retry=await read(page);
        assert.deepEqual([retry.stag,retry.meters,retry.race],[true,0,undefined]);
        const record=await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)));
        assert.deepEqual(record.forest.stagBest,progress.forest.stagBest);
      }
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
    }finally{h.url.search=original;await ctx.close();}
  }
};

// Branch from real approaches on both difficulties. Use the same inputs at
// multiple frame rates, including a bell swing slowed by the stored hourglass.
module.exports.timing=async(browser,h)=>{
  let failures=0;
  for(const hard of [false,true]){
    const ctx=await browser.newContext({viewport:{width:680,height:320},hasTouch:true});
    const page=await ctx.newPage();
    try{
      await enter(page,h,hard,async()=>{});
      await page.evaluate(()=>document.getElementById('mute-actions').click());
      for(const [i,[bell,,fork,finish]] of legs.entries()){
        await approach(page,h,bell-16);
        for(const fps of [30,60,120]){
          const result=await page.evaluate(({fork,finish,i,fps})=>{
            const s=grimRun.scene.scenes[0],snapshot=s.worldSnapshot(),draw=s.drawScene;
            const save=s.campaign.save;
            const levels=s.runLoadout.levels,rank=levels.deathsLeap;
            const errors=[],leads={};
            let count=0;
            try{
              s.drawScene=()=>{};
              // Each branch is disposable. The touch suite covers storage and reload.
              s.campaign.save=()=>true;
              for(const leap of [0,3])for(const slow of [false,true])
                for(const delay of [0,110,210])for(const route of ['low','bell','gale','combo','canopy','all']){
                  s.applyRewindSnapshot(snapshot);
                  levels.deathsLeap=leap;
                  const p=s.player,dt=1000/fps;
                  const ring=['bell','combo','all'].includes(route);
                  const fly=['gale','combo','all'].includes(route);
                  const climb=['canopy','all'].includes(route);
                  const frame=()=>s.update(0,dt);
                  const until=check=>{
                    for(let k=0;k<4*fps&&s.state==='playing';k++){
                      if(check())return;
                      frame();
                    }
                    throw Error('Missed '+check.toString());
                  };
                  const fail=why=>errors.push({fps,leap,slow,route,delay,why,m:s.distance,hp:p.hp,race:p.race});
                  try{
                    if(slow)s.campaign.encounter.trail.spend();
                    if(ring){
                      until(()=>s.ui.trailWarning==='Cut now for speed');
                      for(let k=0;k<Math.round(delay/dt);k++)frame();
                      s.attack();
                    }
                    until(()=>p.gale&&p.gale.x-p.x<=s.speed*(p.gale.gap ? .17 : .29));
                    if(!!p.race.rang!==ring)throw Error('bell');
                    if(s.campaign.encounter.trail.stag.speed()!==1)throw Error('takeoff still boosted');
                    s.jump();
                    if(fly){
                      until(()=>s.ui.lessonControl==='attack'&&p.gale);
                      for(let k=0;k<Math.round(110/dt);k++)frame();
                      s.attack();
                    }
                    until(()=>p.grounded);
                    if(!fly){
                      until(()=>p.gale.gate-p.x<s.speed*.18);
                      s.startSlide();
                      until(()=>!p.gale||p.x>p.gale.gate+105);
                      s.endSlide();
                    }
                    // Hard keeps a second overhang after the first Gale gate.
                    if(i===0&&s.campaign.hard){
                      until(()=>s.distance>=440.5);
                      if(p.hp!==3)throw Error('first overhang');
                      s.startSlide();until(()=>s.distance>=456);s.endSlide();
                    }
                    until(()=>p.thorn?.meters===fork&&p.thorn.x-p.x<=141);
                    if(!!p.race.gust!==fly)throw Error('gale');
                    s.attack();until(()=>p.thorn.path==='open'&&s.distance>=fork-2);
                    if(climb){
                      s.jump();until(()=>p.thorn.path==='high');
                      until(()=>s.ui.lessonControl===(i===1?'slide':'attack'));
                      for(let k=0;k<Math.round(110/dt);k++)frame();
                      if(i===1)s.startSlide();else s.attack();
                      until(()=>p.thorn.path==='wind');if(i===1)s.endSlide();
                    }else{
                      until(()=>p.thorn.gate-p.x<100);
                      if(i===0)s.startSlide();else if(i===1)s.jump();else s.attack();
                    }
                    until(()=>s.distance>=finish+1);
                    if(p.hp!==3||p.race.finished!==i+1)throw Error('finish '+JSON.stringify(s.lastDamage));
                    const m=p.race.lead;
                    if(route==='all'&&m<=0||route==='low'&&m>0)throw Error('result');
                    const range=leads[route]??=[Infinity,-Infinity];
                    range[0]=Math.min(range[0],m);range[1]=Math.max(range[1],m);
                    count++;
                  }catch(e){fail(e.message);}
                }
            }finally{
              levels.deathsLeap=rank;s.campaign.save=save;
              s.applyRewindSnapshot(snapshot);s.drawScene=draw;s.drawScene();
            }
            return {count,leads,failed:errors.length,examples:errors.slice(0,2)};
          },{fork,finish,i,fps});
          console.log(JSON.stringify({hard,bell,fps,...result}));failures+=result.failed;
        }
      }
    }finally{await ctx.close();}
  }
  assert.equal(failures,0);
};
