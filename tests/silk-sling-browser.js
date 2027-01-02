'use strict';
const assert=require('node:assert/strict');
const {observe}=require('./fixtures/run-feedback.js');

module.exports=async(browser,h)=>{
  const baseline=process.argv.includes('--before-sling');
  for(const hard of [false,true]){
    const viewport=hard?{width:344,height:882}:{width:640,height:320};
    const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL,
      reducedMotion:hard?'reduce':'no-preference'});
    ctx.setDefaultTimeout(60000);
    const errors=[];
    ctx.on('weberror',e=>errors.push(e.error().message));
    let page=await ctx.newPage();
    const tap=id=>page.locator('#'+id).tap(),frames=n=>h.advance(page,'frames',n);
    const cut=()=>hard?page.keyboard.press('a'):tap('attack-btn');
    const read=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player,c=s.campaign;
      return {on:!!c.silkSling,m:s.distance,hp:p.hp,gold:s.goldCollected,coins:s.coinCount,
        earned:p.slingGold||0,rocks:p.silkSmashes||0,wrap:p.silkWrap,a:p.sling,
        boss:c.guardian?.hp,souls:s.soulCount,phase:c.guardian?.phase};
    });
    async function shot(name){
      if(process.env.GRIM_SHOTS)await page.screenshot({path:process.env.GRIM_SHOTS+'/'+viewport.width+'-sling-'+name+'.png'});
    }
    async function open(){
      await h.openChapters(page);
      if(hard)await page.locator('#caves-hard').check();
      await tap('campaign-caves');
    }
    async function reload(){
      const old=await read();await tap('pause-btn');await page.close();page=await ctx.newPage();
      await h.boot(page);await open();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
      await h.resume(page);await frames(0);await observe(page);
      assert.deepEqual(await read(),old);
    }
    async function approach(m){
      await h.touchApproach(page,m);
      if(await page.locator('#vendor-intro-skip').isVisible()){
        await tap('vendor-intro-skip');await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
        await h.touchApproach(page,m);
      }
    }
    async function wrap(m,catchEarly=false){
      await approach(m-17);await h.advance(page,'meters',m-10);
      if(hard){
        await page.keyboard.down('ArrowDown');await frames(4);await page.keyboard.press('f');
        await page.keyboard.up('ArrowDown');
      }else{
        const session=await ctx.newCDPSession(page);
        const event=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
        try{
          const down=await h.controlPoint(page,'slide');
          await event('touchStart',down);await frames(4);await shot(m+'-low');
          await event('touchStart',down,await h.controlPoint(page,'crossbow',2));
        }finally{await event('touchEnd');await session.detach();}
      }
      if(catchEarly)await cut();
      await frames(13);await shot(m+'-catch');
      if(!catchEarly){
        assert((await read()).wrap,JSON.stringify(await read()));
        await cut();
      }
      await frames(2);await shot(m+'-pocket');
      const a=await read();console.log('Caught',m,a.m,a.a?.stage,a.gold);
      assert.equal(!!a.a,!baseline,JSON.stringify(a));
    }
    async function drag(dx,dy,cancel=false){
      const session=await ctx.newCDPSession(page);
      const f=await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.sling.frame());
      const point=k=>({id:1,x:f.x+(50-k*dx)*f.scale,y:f.y+(k*dy-35)*f.scale});
      const send=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
      try{
        await send('touchStart',point(0));await send('touchMove',point(.5));await send('touchMove',point(1));
        await frames(3);await shot('pull-'+dy);
        await send(cancel?'touchCancel':'touchEnd');
      }finally{await session.detach();}
    }
    async function fire(index){
      if(!hard){
        if(index===2){
          await drag(46,38,true);await frames(1);
          assert(!(await read()).a.shot);
        }
        await drag(...[[37,18],[61,29],[46,38],[44,55]][index]);
      }else{
        for(let i=0;i<index;i++)await cut();
        await frames(1);await shot('preset-'+index);
        await page.keyboard.press('ArrowUp');
      }
      await frames(6);
      const state=await read();
      assert(state.a.shot,JSON.stringify(state));
      await cut();await tap('jump-btn');
      assert.deepEqual((await read()).a,state.a);
    }
    try{
      await h.boot(page);
      assert.equal(await page.evaluate(()=>GRIM_CONFIG.version),baseline?'0.141.0':'0.156.0');
      assert.equal(await page.evaluate(()=>grimRun.renderer.type),process.env.GRIM_RENDERER==='webgl'?2:1);
      await page.evaluate(hard=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothills:{cleared:true},tundra:{cleared:true},cavesUnlocked:true,
        ...(hard?{caves:{cleared:true,bonus:3,bonusTotal:3}}:{})
      })),hard);
      // Let the timed introduction finish, even on slower WebGL devices.
      await open();
      await page.waitForFunction(()=>{
        const s=grimRun.scene.scenes[0];
        return s.state==='playing'&&s.campaign.active&&!s.campaign.frozen;
      });
      if(hard)await page.evaluate(()=>document.getElementById('mute-actions').click());
      await observe(page);
      const routes=[65,hard?390:398,hard?4020:4040];
      await wrap(65);
      if(baseline){
        await h.advance(page,'meters',85);console.log('Before',await read());continue;
      }
      await reload();
      for(const [i,m] of routes.entries()){
        if(i)await wrap(m,i===1);
        const start=await read();
        assert.equal(start.a.stage,i);
        await fire([2,1,3][i]);await frames(20);await shot(m+'-flight');
        if(i===2){
          const hit=await read();assert.equal(hit.a.hits,1);
          await reload();
          for(const size of [{width:viewport.height,height:viewport.width},viewport]){
            await page.setViewportSize(size);await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,size.width);
            await frames(0);assert.deepEqual(await read(),hit);
          }
        }
        await frames(45);await shot(m+'-burst');
        const end=await read();
        assert.deepEqual([end.earned,end.coins,end.gold,end.hp],
          [start.earned+i+1,start.coins+i+1,start.gold+i+1,3],JSON.stringify(end));
        const heard=await page.evaluate(()=>cueAudit.starts.some(v=>v.name==='stitch-impact'&&v.peak>0));
        assert.equal(heard,!hard);
        await frames(26);
        assert(!(await read()).a);
        // The first Hard rock is 47 metres past the spider.
        await approach(m+(hard&&i===0?36:23));
        console.log('Landed',await read());
        if(i||hard)assert.equal((await read()).rocks,start.rocks+1);
      }
      await approach();
      const arrival=await read(),bank=await h.wallet(page);
      console.log('Nest',arrival);
      assert.deepEqual([arrival.hp,arrival.boss,arrival.earned,arrival.souls],[3,hard?8:6,6,2]);
      await h.defeatBroodmother(page);await frames(96);
      await page.locator('#campaign-souls').waitFor();
      assert.match(await page.locator('#campaign-detail').innerText(),/Silk Sling 6 Gold/);
      assert.equal((await h.wallet(page)).souls,bank.souls+(hard?1:3));
      if(!hard)assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).crystalsUnlocked));
      await shot('clear');await page.getByRole('button',{name:/REPLAY CAVES/}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await read()).earned,0);
      await wrap(65);await frames(525);
      assert(!(await read()).a);
      await wrap(routes[1]);await fire(2);await frames(92);
      const missed=await read();assert.deepEqual([missed.earned,missed.rocks],[1,0],JSON.stringify(missed));
      await approach(470);
      assert.equal((await read()).hp,3);
      assert.deepEqual(errors,[]);
      console.log(hard?'Hard':'Normal','clear, replay, timeout, partial and recovery passed');
    }finally{await ctx.close();}
  }
};
