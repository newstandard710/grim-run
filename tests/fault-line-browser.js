'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','lava');
  h.url.searchParams.set('session','fault');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player,b=c.guardian;
      return {version:GRIM_CONFIG.version,hp:p.hp,m:s.distance,on:c.faultLine,phase:b?.phase,
        boss:b?.hp,pass:b?.pass,brace:b?.brace,slipped:b?.slipped,part:b?.hitPart,ms:b?.ms,
        dx:b?.ramp?b.sweepX-p.x:b?.left-p.x,y:p.y,gold:s.goldCollected,damage:p.faultDamage||0};
    });
    const audio=()=>page.evaluate(()=>cueAudit.starts
      .filter(a=>a.name.startsWith('fault-')&&a.peak>0).map(a=>a.name));
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#lava-hard').check();
      await tap('campaign-lava');
    };
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);await observe(page);
      assert.deepEqual(await read(),before);
    };
    const approach=async dx=>page.evaluate(dx=>{
      const s=grimRun.scene.scenes[0],b=s.campaign.guardian;
      for(let i=0;i<240&&b.phase==='ramp';i++){
        if(b.sweepX-s.player.x<=dx){s.drawScene();return;}
        s.update(0,1000/60);
      }
      throw Error('Missed '+dx+' on '+JSON.stringify(b));
    },dx);
    const brace=async i=>{
      let b=await h.untilBossPhase(page,'mark',250);
      if(b.double){
        await h.basaltPosition(page,'gap');await h.holdControl(page,'jump',32);
        b=await h.untilBossPhase(page,'mark',210);
        assert.equal(b.slab,1);
      }
      await frames(0);await shot('brace'+i);
      await tap('attack-btn');await frames(13);
      const hit=await read();
      assert.equal(hit.brace,'cut',JSON.stringify(hit));
      await shot('snap'+i);
      await h.untilBossPhase(page,'ramp',300);await frames(0);await shot('ramp'+i);
    };
    const heart=async i=>{
      const before=await read();
      await approach(79);await shot('guard'+i);
      await h.holdControl(page,'slide',async()=>{
        await approach(0);await shot('slide'+i);await approach(-24);
      });
      assert.equal((await read()).slipped,true);
      if(i===1)await reload();
      await approach(-84);await shot('heart'+i);
      await tap('attack-btn');await frames(15);
      const after=await read();
      assert.deepEqual([after.part,after.hp,after.boss,after.damage],
        ['heart',3,Math.max(0,before.boss-3),before.damage+Math.min(before.boss,3)]);
      await shot('impact'+i);
    };
    try{
      await h.boot(page);
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='lava'||GRIM_META.testSave)throw Error('Expected isolated Lava profile');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({lava:{cleared:true,bonus:3,bonusTotal:3}}));
      },hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).waitFor();
      await shot('intro');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await h.touchApproach(page);
      const start=await read();
      console.log('Arrival',start);
      assert.deepEqual([start.on,start.boss,start.hp,start.phase],[true,hard?7:5,3,'arrival']);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('basalt-causeway'));
      if(process.argv.includes('--timing'))await timing(page);
      await observe(page);
      await brace(0);
      assert.deepEqual(await audio(),hard?[]:['fault-snap']);
      await reload();
      await heart(0);
      assert.deepEqual(await audio(),hard?[]:['fault-sweep','fault-open','fault-break']);
      await brace(1);await heart(1);
      if(hard){
        await brace(2);await approach(76);await tap('attack-btn');await frames(16);
        assert.equal((await read()).part,'guard');
      }
      const end=await read(),bank=(await h.wallet(page)).souls;
      assert.deepEqual([end.phase,end.boss,end.damage,end.hp,end.gold],['fall',0,hard?7:5,3,start.gold]);
      await frames(90);
      if(!hard)await tap('forest-story-skip');
      await page.getByText(hard?'LAVA HARD CLEARED':'LAVA CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Fault Line · '+end.damage+' damage'));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));await shot('receipt');
      await page.getByRole('button',{name:hard?'REPLAY LAVA HARD':'REPLAY LAVA'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const retry=await read();
      assert.deepEqual([retry.m,retry.damage],[0,0]);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear and replay',end);
    }catch(e){console.error('Last frame',await read(),errors);await shot('failure');throw e;}
    finally{await ctx.close();}
  }
};

// Start each attempt from the same live arrival. Exercise real blade sweeps
// and movement, including the slider's automatic slow time and its expiry.
async function timing(page){
  const report=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,base=s.worldSnapshot(),save=c.save,draw=s.drawScene;
    const levels=s.powerManager.levels,old={...levels};
    const counts={heart:0,guard:0,blocked:0,late:0},failures=[];
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const slow of [0,2,4])for(const cleave of [0,3])
      for(const goal of ['heart','guard','blocked','late'])for(const n of [0,1,2,3,4]){
        s.applyRewindSnapshot(base);
        const b=c.guardian,p=s.player,dt=1000/hz;
        levels.soulCleave=cleave;levels.deathsDelay=slow;
        let swung=false,decided=false,cut=false;
        for(let i=0;i<hz*10;i++){
          if(b.phase==='mark'&&!swung&&b.left-p.x<=154-n*14){s.attack();swung=true;}
          if(b.phase==='ramp'){
            const dx=b.sweepX-p.x;
            if(!decided&&dx<=(goal==='guard'?87-n*9:83-n*12)){
              if(goal==='guard')s.attack();
              else if(goal!=='blocked')s.startSlide();
              decided=true;
            }
            if(p.holdSlide&&dx<=-24)s.endSlide();
            if(goal==='heart'&&!cut&&dx<=-64-n*16){s.attack();cut=true;}
          }
          if(['recover','struck','break','fall'].includes(b.phase))break;
          s.update(0,dt);
        }
        const expected=goal==='heart'?3:goal==='guard'?1:0;
        if(b.hp!==base.guardian.hp-expected||(p.faultDamage||0)!==expected||p.hp!==3||
          b.phase!==(expected?'struck':'recover')||b.slipped!==(goal==='heart'||goal==='late')){
          failures.push({hz,slow,cleave,goal,n,hp:b.hp,phase:b.phase,dx:b.sweepX-p.x,sliding:p.sliding});
        }else counts[goal]++;
      }
    }finally{
      Object.assign(levels,old);s.applyRewindSnapshot(base);s.drawScene=draw;c.save=save;s.drawScene();
    }
    return {counts,failed:failures.length,examples:failures.slice(0,8)};
  });
  console.log('Timing',JSON.stringify(report));
  assert.equal(report.failed,0);
}
