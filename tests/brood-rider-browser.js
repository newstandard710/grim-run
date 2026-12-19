'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  h.url.searchParams.set('playtest','caves');
  h.url.searchParams.set('session','rider');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:844,height:390};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tap=id=>page.locator('#'+id).tap();
    const frames=n=>h.advance(page,'frames',n);
    const shot=async name=>{
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-'+name+'.png'});
    };
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,b=c.guardian,p=s.player;
      return {version:GRIM_CONFIG.version,on:c.broodRider,phase:b.phase,ms:b.ms,lean:b.lean,
        hp:p.hp,boss:b.hp,gold:s.goldCollected,damage:p.rideDamage||0,rides:p.rides||0,
        x:p.x,y:p.y,side:b.rideSide,power:b.power,caption:c.encounter.art.title?.text};
    });
    const open=async()=>{
      await h.openChapters(page);
      if(hard)await page.locator('#caves-hard').check();
      await tap('campaign-caves');
    };
    const heard=new Set();
    const collect=async()=>{
      const cues=await page.evaluate(()=>cueAudit.starts.filter(a=>a.name.startsWith('rider-')&&a.peak>0).map(a=>a.name));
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
    const mount=async i=>{
      await h.untilBossPhase(page,'coil',300);
      await tap('crossbow-btn');
      const b=await h.untilBossPhase(page,'pinned',100);
      assert(b.severed);
      const x=await page.evaluate(()=>{
        const c=grimRun.scene.scenes[0].campaign;
        return c.encounter.world(c.guardian,c.guardian.landing);
      });
      await h.moveInArena(page,x);
      await shot('pin'+i);
      if(!i&&process.argv.includes('--timing'))await timing(page);
      await h.holdControl(page,'jump',39);
      const a=await read();
      console.log('Landed',i,a);
      await shot('mount'+i);
      assert.equal(a.phase,'broodRide');
      return a;
    };
    try{
      await h.boot(page);
      if(hard)await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({caves:{cleared:true,bonus:3,bonusTotal:3}})));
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
      for(const [i,power] of (hard?[0,2,3,3]:[0,1,2,3]).entries()){
        const a=await mount(i);
        if(!power){
          await frames(78);
          const slip=await read();
          assert.equal(slip.phase,'buck');
          assert.deepEqual([slip.boss,slip.hp,slip.damage],[a.boss,3,0]);
          continue;
        }
        if(power>1){

          await h.holdControl(page,a.side===1?'right':'left',()=>h.untilBossPhase(page,'broodRide',hard?1220:1380));
          if(i===2)await reload();
          await shot('turn'+i);
          assert.equal((await read()).power,2);
        }
        if(power>2){
          await h.holdControl(page,a.side===1?'left':'right',()=>h.untilBossPhase(page,'broodRide',hard?2320:2640));
          await shot('finish'+i);
          assert.equal((await read()).power,3);
        }
        await tap('attack-btn');
        if(i===3){await frames(2);await reload();await frames(10);}
        else await frames(12);
        const hit=await read();
        await shot('hit'+i);
        console.log('Strike',power,hit);
        assert.deepEqual([hit.hp,hit.damage,hit.boss],[3,a.damage+power,a.boss-power]);
      }
      const end=await read(),bank=(await h.wallet(page)).souls;
      assert.deepEqual([end.hp,end.boss,end.damage,end.rides,end.gold],[3,0,start.boss,4,start.gold]);
      await collect();
      assert.deepEqual([...heard].sort(),hard?[]:['rider-mount','rider-ready','rider-slip','rider-strike','rider-turn']);
      await frames(74);
      await page.getByText(hard?'CAVES HARD CLEARED':'CAVES CLEARED',{exact:true}).waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),new RegExp('Rides 4 · Ride damage '+start.boss));
      assert.equal((await h.wallet(page)).souls,bank+(hard?1:3));
      await shot('clear');
      await page.getByRole('button',{name:hard?'REPLAY CAVES HARD':'REPLAY CAVES'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.rides),undefined);
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      assert.deepEqual(errors,[]);
      console.log(end.version,hard?'Hard':'Normal','clear and replay',end);
    }finally{await ctx.close();}
  }
};

// Replay the first real pin at several frame rates and both wall positions.
// Use the game's jump integration, drawn blade contact and snapshot machinery.
async function timing(page){
  const count=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,f=c.encounter,base=s.worldSnapshot();
    const draw=s.drawScene,save=c.save,levels=s.powerManager.levels,rank=levels.soulCleave;
    const left=s.ui.holdSources.left,right=s.ui.holdSources.right;
    let count=0;
    try{
      s.drawScene=()=>{};c.save=()=>true;
      for(const hz of [30,60,120])for(const u of [.06,.94])for(const cleave of [0,3])
        for(const power of [0,1,2,3])for(const delay of [0,180]){
          s.applyRewindSnapshot(base);
          const b=c.guardian,hp=b.hp,dt=1000/hz;
          s.player.x=f.world(b,u);b.landing=u;levels.soulCleave=cleave;
          s.jump();
          for(let i=0;i<hz*.7;i++)s.update(0,dt);
          s.jumpEnd();
          if(b.phase!=='broodRide')throw Error('Missed shell '+[hz,u,cleave,power,delay]);
          const hold=b.rideSide>0?right:left,turn=b.rideSide>0?left:right;
          for(let i=0;i<hz*5&&b.phase==='broodRide';i++){
            if(power&&b.power===power&&b.strikeAt==null)s.attack();
            if(power&&b.ms>460+delay)hold.add('pilot');
            if(b.ms>f.rider.turn+delay){hold.delete('pilot');turn.add('pilot');}
            s.update(0,dt);
          }
          left.delete('pilot');right.delete('pilot');
          if(b.phase!=='buck'||hp-b.hp!==power||s.player.hp!==3)
            throw Error('Ride '+[hz,u,cleave,power,delay,b.phase,hp-b.hp]);
          count++;
        }
    }finally{
      left.delete('pilot');right.delete('pilot');
      levels.soulCleave=rank;s.applyRewindSnapshot(base);c.save=save;s.drawScene=draw;s.drawScene();
    }
    return count;
  });
  assert.equal(count,96);
  console.log(count,'shell landings and finishes passed.');
}
