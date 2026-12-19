'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

// Test real blade sweeps from a playable coil, including simultaneous thumbs.
async function timing(page){
  const count=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,levels=s.powerManager.levels,rank=levels.soulCleave;
    let checked=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const fps of [30,60,120])for(const dir of [-1,1])for(const wait of [0,50,100,150,200])
        for(const cleave of [0,3])for(const u of [.06,.34,.5,.94]){
          s.applyRewindSnapshot(base);
          const b=c.guardian,held=s.ui.holdSources[dir===1?'right':'left'];
          s.player.x=f.world(b,u);b.mark=b.landing=u;b.facing=dir;
          levels.soulCleave=cleave;
          s.attack();
          try{
            for(let i=0;i<Math.ceil(.25*fps);i++){
              if(i*1000/fps>=wait)held.add('test');
              s.update(0,1000/fps);
            }
          }finally{held.delete('test');}
          if(b.stitch==null)throw Error('Missed loop '+[fps,dir,wait,cleave,u]);
          checked++;
        }
    }finally{
      levels.soulCleave=rank;s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return checked;
  });
  assert.equal(count,240);
  console.log(count,'moving swings hooked the loop.');
}

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','caves');
  h.url.searchParams.set('session','stitch');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap();
    const frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,b=c.guardian,p=s.player;
      return {version:GRIM_CONFIG.version,on:c.crossStitch,phase:b?.phase,ms:b?.ms,stitch:b?.stitch,
        hp:p.hp,boss:b?.hp,gold:s.goldCollected,damage:p.webDamage,traps:p.webCatches,crosses:p.crosses,
        x:p.x,caption:c.encounter.art.title?.text};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#caves-hard').check();
      await tap('campaign-caves');
    };
    const reload=async()=>{
      const before=await read();
      await tap('pause-btn');await h.boot(page);await open();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);await observe(page);
      assert.deepEqual(await read(),before);
    };
    const move=async u=>{
      const x=await page.evaluate(u=>{
        const c=grimRun.scene.scenes[0].campaign;
        return c.encounter.world(c.guardian,u);
      },u);
      await h.moveInArena(page,x);
    };
    try{
      await h.boot(page);
      await page.evaluate(hard=>{
        if(GRIM_META.chapterPlaytest!=='caves'||GRIM_META.testSave)throw Error('Expected separate Caves save');
        if(hard)localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({caves:{cleared:true,bonus:3,bonusTotal:3}}));
      },hard);
      await open();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await h.touchApproach(page);await tap('vendor-intro-skip');
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await h.touchApproach(page);
      const start=await read();
      console.log('Nest',start);
      assert.deepEqual([start.on,start.hp,start.boss],[true,3,hard?8:6]);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('brood-ambush'));
      await observe(page);
      for(let i=0;i<(hard?3:2);i++){
        if(i){await h.untilBossPhase(page,'stalk');await move(.5);}
        const b=await h.untilBossPhase(page,'coil',260);
        const cross=i!==1, side=i===0?1:-1;
        if(!i&&process.argv.includes('--timing'))await timing(page);
        await shot('hook'+i);
        assert.match((await read()).caption,/CUT WEB/);
        await tap('attack-btn');await frames(14);
        await shot('pegs'+i);
        assert.equal((await read()).stitch,0);
        await move(b.mark+side*.26);
        assert.equal((await read()).stitch,side);
        await shot('turn'+i);
        if(i===0&&!hard)await reload();
        if(cross){
          await move(b.mark-side*.26);
          assert.equal((await read()).stitch,2);
          await shot('cross'+i);
        }
        const dive=await h.untilBossPhase(page,'dive',150);
        if(i===0&&hard)await reload();
        assert(!dive.severed);
        const landed=await h.untilBossPhase(page,i===2?'fall':'pinned',85);
        assert.equal(landed.hp,b.hp-(cross?2:1));
        assert.equal(landed.playerHp,3);
        assert.equal(landed.podMs>0,hard&&!cross);
        assert.equal((await read()).traps,i+1);
        await shot('impact'+i);
        if(i===2)break;
        const x=await page.evaluate(()=>{
          const c=grimRun.scene.scenes[0].campaign;
          return c.encounter.world(c.guardian,c.guardian.landing);
        });
        await h.moveInArena(page,x-43);
        for(let j=0;j<(cross?2:1);j++){
          await tap('attack-btn');await frames(26);
          assert.equal((await read()).boss,landed.hp-j-1);
        }
      }
      const end=await read(),bank=(await h.wallet(page)).souls;
      assert.deepEqual([end.hp,end.boss,end.damage,end.traps,end.crosses,end.gold],[3,0,hard?5:3,hard?3:2,hard?2:1,start.gold]);
      const heard=await page.evaluate(()=>[...new Set(cueAudit.starts.filter(a=>a.name.startsWith('stitch-')&&a.peak>0).map(a=>a.name))].sort());
      assert.deepEqual(heard,hard?[]:['stitch-cross','stitch-hook','stitch-impact','stitch-peg']);
      await frames(74);
      await page.getByText(hard?'CAVES HARD CLEARED':'CAVES CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),
        new RegExp('Web traps '+end.traps+' · Cross Stitches '+end.crosses+' · Trap damage '+end.damage));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      await shot('clear');
      await page.getByRole('button',{name:hard?'REPLAY CAVES HARD':'REPLAY CAVES'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).traps,undefined);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
      console.log(end.version,hard?'Hard':'Normal','clear and replay',end);
    }finally{await ctx.close();}
  }
};
