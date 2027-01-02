'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname;
  const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();
  const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.webm':'video/webm'};
  res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});
  fs.createReadStream(file).pipe(res);
});
const key='grim-run-forest-attempt-v1';
const renderer=process.env.GRIM_RENDERER||'canvas';
const url=new URL(process.env.GRIM_BASE_URL||'http://127.0.0.1/');
url.searchParams.set('seed','33');url.searchParams.set('renderer',renderer);
const clock=1000/60;
async function boot(page){
  page.on('pageerror',error=>console.error('Browser error:',error));
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.grimRun?.scene.scenes[0]?.state==='home');
  await page.evaluate(()=>{grimRun.scene.scenes[0].sys.sceneUpdate=()=>{};});
  await page.waitForFunction(()=>{
    const m=grimRun.scene.scenes[0].motionArt;
    return m.forwardReady&&m.cutHandoffReady&&m.cutWeaponReady&&m.airReady&&m.airCutReady;
  });
}
async function openChapters(page){
  await page.locator('#home-screen').tap({position:{x:18,y:30}});
  await page.getByRole('button',{name:'CAMPAIGN',exact:true}).tap();
}
async function selectSavedForest(page){
  await openChapters(page);
  await page.getByRole('button',{name:'RESUME FOREST'}).tap();
}
async function restoreForest(page){
  await selectSavedForest(page);
  await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
}
async function start(page){
  await openChapters(page);
  await page.getByRole('button',{name:'START FOREST'}).waitFor();
  assert.equal(await page.locator('#campaign-secondary').isDisabled(),true);
  await page.getByRole('button',{name:'START FOREST'}).tap();
  await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
}
async function playingStory(page,name){
  await page.waitForFunction(name=>{
    const film=document.querySelector('#forest-story-film');
    return grimRun.scene.scenes[0].state==='forestStory'&&film.currentSrc.endsWith(name)
      &&film.videoWidth>0&&film.currentTime>0;
  },name);
  assert.equal(await page.locator('#controls').isVisible(),false);
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].cameras.main.visible),false);
}
async function openingStory(browser){
  let firstWorld;
  for(const action of ['watch','skip','reload']){
    const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
    try{
      let page=await ctx.newPage();await boot(page);await openChapters(page);
      await page.getByRole('button',{name:'START FOREST'}).tap();
      await playingStory(page,'passage-sealed.webm');
      const before=await saved(page);
      assert.equal(before.world.distance,0);
      assert.equal(await page.evaluate(()=>localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)),null);
      await advance(page,'frames',90);
      assert.deepEqual(comparable(await saved(page)),comparable(before));
      if(action==='skip')await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      if(action==='reload'){
        page=await reopen(ctx,page);assert.equal((await saved(page)).id,before.id);
        await resume(page);
      }
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      await advance(page,'meters',25);
      const current=comparable(await saved(page));
      if(firstWorld)assert.deepEqual(current,firstWorld);
      else firstWorld=current;
      assert.equal((await wallet(page)).souls,0);
    }finally{await ctx.close();}
  }
  console.log('Watching, skipping and interrupting the opening gave identical first approaches.');
}
async function advance(page,condition,n){
  return page.evaluate(({condition,n,clock})=>{
    const s=grimRun.scene.scenes[0],draw=s.drawScene;
    s.drawScene=()=>{};
    try{
      if(condition==='frames'){for(let i=0;i<n;i++)s.update(0,clock);}
      else for(let i=0;s.distance<n&&s.state==='playing'&&i<5000;i++)s.update(0,clock);
    }finally{s.drawScene=draw;}
    s.drawScene();
    if(s.campaign?.active)s.campaign.save();
    if(condition==='meters'&&s.distance<n)throw Error('Stopped at '+s.distance+' in '+s.state);
  },{condition,n,clock});
}
const saved=page=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const wallet=page=>page.evaluate(()=>GRIM_META.load());
async function soulResult(page){
  await page.locator('#campaign-souls').waitFor();
  return page.locator('#campaign-souls dt').evaluateAll(terms=>
    Object.fromEntries(terms.map(term=>[term.textContent,term.nextElementSibling.textContent])));
}
async function reopen(ctx,page){
  await page.close();
  const next=await ctx.newPage();
  await boot(next);
  await restoreForest(next);
  return next;
}
async function resume(page){await page.locator('#resume-btn').tap();}
function comparable(d){
  // Phaser's render-frame count includes time on Home before the attempt.
  const {frame,...world}=d.world;
  world.player={...world.player,visualTouchdown:world.player.visualTouchdown??null};
  return {world,run:d.run,mode:d.mode,powers:d.powers,tipped:d.tipped,terrain:d.terrain};
}
async function matched(browser,viewport,interrupt){
  const ctx=await browser.newContext({viewport,hasTouch:true});
  let page=await ctx.newPage();
  try{
    await boot(page);await start(page);
    await advance(page,'meters',200);
    await page.locator('#jump-btn').tap();
    await advance(page,'frames',5);
    const airborne=await saved(page);
    assert.equal(airborne.world.player.grounded,false);
    if(interrupt){
      page=await reopen(ctx,page);
      assert.deepEqual(comparable(await saved(page)),comparable(airborne));
      await resume(page);
    }
    await advance(page,'meters',205);
    await page.locator('#attack-btn').tap();
    await advance(page,'meters',252);
    const outcome=await saved(page);
    assert.equal(outcome.world.player.grounded,true);
    return {outcome:comparable(outcome),wallet:await wallet(page)};
  }finally{await ctx.close();}
}
async function transactions(browser){
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true});
  let page=await ctx.newPage();
  try{
    await boot(page);
    const initial=await page.evaluate(()=>{
      const m=GRIM_META.normalize({version:1,souls:8,levels:{deathDenied:1,boneheart:1,
        deathsLeap:1,graveGlide:1,graveWealth:1,fatesBargain:1}});
      GRIM_META.save(m);grimRun.scene.scenes[0].meta=m;return m;
    });
    await start(page);
    // Clean Cut, followed by the visible Soul beyond the tree.
    await advance(page,'meters',205);await page.locator('#attack-btn').tap();
    await advance(page,'meters',247);
    const bank=await wallet(page);
    assert.equal(bank.brambleSouls,1);
    page=await reopen(ctx,page);assert.deepEqual(await wallet(page),bank);await resume(page);
    // Trigger the ordinary lethal-hit path in a prepared one-HP encounter.
    const lethal=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];s.player.hp=1;s.player.invulMs=0;
      s.takeDamage(1,'rock');
    });
    await lethal();await advance(page,'frames',180);
    assert.equal((await saved(page)).run.freeLifeUsed,true);
    page=await reopen(ctx,page);await resume(page);await advance(page,'frames',400);
    await lethal();await advance(page,'frames',180);
    assert.equal((await saved(page)).mode,'revive');
    page=await reopen(ctx,page);await resume(page);
    await page.locator('#revive-yes-btn').tap();
    const paid=await wallet(page);
    assert.equal(paid.souls,bank.souls-3);
    page=await reopen(ctx,page);assert.deepEqual(await wallet(page),paid);await resume(page);
    assert.equal((await saved(page)).run.reviveUsed,true);
    await advance(page,'frames',400);await lethal();await advance(page,'frames',180);
    assert.equal(await saved(page),null);
    await page.locator('#retry-btn').tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    const retry=await saved(page);
    assert.equal(retry.world.distance,0);assert.equal(retry.run.reviveUsed,false);
    assert.equal(retry.run.freeLifeUsed,false);assert.equal(retry.run.soulCount,0);
    assert.equal(retry.world.coinCount,2);assert.deepEqual((await wallet(page)).equipped,initial.equipped);
    await page.locator('#pause-btn').tap();await page.locator('#campaign-save-menu').tap();
    await page.getByRole('button',{name:'ENDLESS',exact:true}).tap();
    assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.active),false);
    assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].forestRoute),null);
    assert.equal((await saved(page)).id,retry.id);
  }finally{await ctx.close();}
}
// Travel the generated approach at a fixed clock; menu selections use touch.
const bossMeters={forest:2460,foothills:3700,tundra:3900,caves:4100,crystals:4300,ashlands:4500,lava:4700,finalRealm:6666};

// The first stop is inspected by each chapter test. Visit the remaining shops
// through the visible controls and check every scheduled stop before the boss.
async function travelWithVendors(page,travel){
  while(true){
    await travel();
    const stop=await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];
      return {chapter:s.campaign.chapter,version:s.campaign.routeVersion,mode:s.state,boss:!!s.campaign.guardian,
        number:s.lastVendorNumber,next:s.nextVendorNumber,distance:s.distance};
    });
    const interval=stop.version===4?740:stop.chapter==='caves'?950:1000;
    if(stop.boss&&stop.version>=3){
      const end=stop.chapter==='forest'&&stop.version===3?3500:bossMeters[stop.chapter];
      assert.ok(stop.distance>=end&&stop.distance<end+1,'Boss entered at '+stop.distance);
      assert.equal(stop.number,Math.floor(end/interval));
    }
    if(!['upgrade','vendorIntro'].includes(stop.mode))return;
    if(stop.version>=3){
      const pad=await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0];
        s.vendorArt.renderWorld();
        const floor=s.vendorArt.views.get(s.lastVendorNumber)?.floor;
        return floor&&[(floor.x-s.startX)/GRIM_CONFIG.pxPerMeter,floor.texture.key];
      });
      assert.deepEqual(pad,[stop.number*interval,'sanctuary-'+(stop.number*interval>=5000?'devil':'angel')+'-floor']);
      assert.equal(stop.next,stop.number+1);
      assert.ok(Math.abs(stop.distance-stop.number*interval)<28,'Shop opened at '+stop.distance);
    }
    if(stop.number===1)return;
    if(stop.mode==='vendorIntro')await page.locator('#vendor-intro-skip').tap();
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
  }
}

async function runForest(page){return travelWithVendors(page,()=>runForestSegment(page));}
async function runForestSegment(page){
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],draw=s.drawScene;
    s.drawScene=()=>{};
    try{
      let acted,gapUsed;
      for(let tick=0;tick<18000&&s.state==='playing'&&!s.campaign.guardian;tick++){
        const p=s.player,x=p.x;
        if(p.thorn&&!p.thorn.action&&p.thorn.x-x<=141&&p.thorn.x-x>50&&p.grounded)s.attack();
        const stone=p.stone?.phase==='glide'&&s.campaign.encounter.pass.remaining()<=330;
        if(stone&&!p.holdSlide)s.startSlide();
        const ob=s.obstacles.filter(o=>!o.destroyed&&!o.dealtDamage&&o.x+o.width>x-32)
          .sort((a,b)=>a.x-b.x)[0];
        const gap=s.terrain.segments.find(z=>z.kind==='gap'&&z.start>=x&&z.start-x<s.speed*.17);
        if(p.holdSlide&&!stone&&(!ob||ob.type!=='branch'||ob.x-x>s.speed*.25))s.endSlide();
        if(gap&&p.grounded&&gap!==gapUsed){s.jump();gapUsed=gap;}
        if(ob&&ob!==acted){
          const dx=ob.x-x;
          if(['rock','fire'].includes(ob.type)&&dx<s.speed*.29&&p.grounded){s.jump();acted=ob;}
          if(ob.type==='branch'&&dx<s.speed*.18){s.startSlide();acted=ob;}
          if(ob.type==='bramble'&&dx<116&&dx>20){s.attack();acted=ob;}
        }
        s.update(0,1000/60);
      }
    }finally{s.drawScene=draw;}
    s.drawScene();
  });
}
// Advance the normal game clock between decisions, then press the visible
// controls through Chromium's touch input. Draw each approach at game scale.
async function touchApproach(page,stopMeters=Infinity){
  return travelWithVendors(page,()=>touchSegment(page,stopMeters));
}
async function touchSegment(page,stopMeters){
  const ctx=page.context(),touch=await ctx.newCDPSession(page);
  const buttons={};
  for(const key of ['jump','slide','attack']){
    const box=await page.locator('#'+key+'-btn').boundingBox();
    buttons[key]=[{x:box.x+box.width/2,y:box.y+box.height/2,id:1}];
  }
  let held=null,actedX=null;
  try{
    for(let count=0;count<750;count++){
      const event=await page.evaluate(({held,actedX,stopMeters})=>{
        const s=grimRun.scene.scenes[0],draw=s.drawScene;
        s.drawScene=()=>{};
        try{
          for(let frame=0;frame<1000;frame++){
            if(s.state!=='playing'||s.campaign.guardian||s.distance>=stopMeters)return {done:true};
            const p=s.player,x=p.x;
            if(!held&&p.grounded&&p.thorn&&!p.thorn.action&&p.thorn.x!==actedX&&p.thorn.x-x<=141&&p.thorn.x-x>50)
              return {press:'attack',x:p.thorn.x};
            if(p.gate?.phase==='warning'&&p.gate.ms>=1030&&!held){
              const id=p.gate.anchor+':'+p.gate.cycle+':'+(p.gate.sweepIndex??Number(!!p.gate.second));
              if(actedX!==id)return {press:p.gate.high?'slide':'jump',x:id};
            }
            if(held==='slide'&&p.gate?.phase==='warning'){s.update(0,1000/60);continue;}
            if(!held&&p.gate?.phase==='seal'&&s.gunCooldownMs<=0)return {shoot:true};
            if(p.ashPhase==='travel'&&!held){
              if(p.nextEmber%2===0&&s.gunCooldownMs<=0)return {shoot:true};
              if(p.ashMs>=1130&&p.grounded&&actedX!==p.nextEmber)return {press:'jump',x:p.nextEmber};
            }
            const prismCue=p.nextPrism+':'+Boolean(p.prismSecond)+':'+Boolean(p.prismRepeat);
            if(p.prismPhase==='warning'&&p.prismMs>=1010&&!held&&actedX!==prismCue){
              return {press:p.prismHigh?'slide':'jump',x:prismCue};
            }
            if(held==='slide'&&p.prismPhase==='warning'&&actedX===prismCue){s.update(0,1000/60);continue;}
            if(!held&&p.prismPhase==='open'&&s.gunCooldownMs<=0)return {shoot:true};
            if(p.stone?.phase==='glide'){
              if(!held&&s.campaign.encounter.pass.cue()?.control==='slide')
                return {press:'slide',x:'stone-'+p.stone.index};
              if(held==='slide'&&actedX==='stone-'+p.stone.index){s.update(0,1000/60);continue;}
            }
            if(!held&&p.twins){
              const cue=s.campaign.encounter.twins.cue();
              if(cue?.control==='crossbow'&&!s.gunCooldownMs)return {shoot:true};
              if(['jump','slide'].includes(cue?.control)&&actedX!=='twin-'+p.twins.index)
                return {press:cue.control,x:'twin-'+p.twins.index};
            }
            if(held==='slide'&&p.twins?.phase==='dive'){
              s.update(0,1000/60);continue;
            }
            if(!held&&p.wispMs!=null&&s.gunCooldownMs<=0)return {shoot:true};
            if(p.spiderX!=null&&!held&&p.spiderX!==actedX&&p.spiderX-x<100){
              return {press:p.nextSpider%2?'attack':'slide',x:p.spiderX};
            }
            if(held==='slide'&&p.spiderX!=null&&p.spiderX===actedX){s.update(0,1000/60);continue;}
            if(held==='jump'&&(p.grounded||p.jumpAgeMs>=540))return {release:true};
            const ob=s.obstacles.find(o=>!o.destroyed&&!o.dealtDamage&&o.x+o.width>x-32);
            if(held==='slide'&&(!ob||ob.x!==actedX))return {release:true};
            const gap=s.terrain.sequences.find(g=>g.startX>=x&&g.startX-x<s.speed*.17);
            if(!held&&p.grounded&&gap&&gap.startX!==actedX)return {press:'jump',x:gap.startX};
            if(!held&&ob&&ob.x!==actedX){
              const dx=ob.x-x;
              if(ob.type==='rock'&&dx<s.speed*.29&&p.grounded)return {press:'jump',x:ob.x};
              if(ob.type==='branch'&&dx<s.speed*.18)return {press:'slide',x:ob.x};
              if(ob.type==='bramble'&&dx<112&&dx>20)return {press:'attack',x:ob.x};
            }
            s.update(0,1000/60);
          }
          throw Error('No Forest decision for 1,000 frames at '+s.distance);
        }finally{s.drawScene=draw;s.drawScene();}
      },{held,actedX,stopMeters});
      if(event.done)return;
      if(event.shoot){await page.locator('#crossbow-btn').tap();continue;}
      if(event.release){
        await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});held=null;
      }else{
        await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:buttons[event.press]});
        actedX=event.x;
        if(event.press==='attack')await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        else held=event.press;
      }
    }
    throw Error('Forest traversal exceeded the encounter budget');
  }finally{
    if(held)await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await touch.detach();
  }
}

async function untilBossPhase(page,phase,ms=0){
  return page.evaluate(({phase,ms})=>{
    const s=grimRun.scene.scenes[0],draw=s.drawScene;
    s.drawScene=()=>{};
    try{
      for(let i=0;i<900;i++){
        const b=s.campaign.guardian;
        if(!b||s.state!=='playing')break;
        if(b.phase===phase&&b.ms>=ms)return {...b,elapsed:s.elapsed,playerHp:s.player.hp};
        s.update(0,1000/60);
      }
      throw Error('Expected '+phase+' at '+ms+' ms; got '+JSON.stringify(s.campaign.guardian)+' in '+s.state);
    }finally{s.drawScene=draw;s.drawScene();}
  },{phase,ms});
}
function stickPoint(box, x, y, id=1){
  return {id, x:box.x+box.width*(.5+.32*x), y:box.y+box.height*(.5+.32*y)};
}
async function controlPoint(page,name,id=1){
  const axes={left:[-1,0],right:[1,0],jump:[0,-1],slide:[0,1]};
  if(axes[name]){
    const stick=await page.locator('#arena-joystick').boundingBox();
    if(stick)return stickPoint(stick,...axes[name],id);
  }
  const box=await page.locator('#'+name+'-btn').boundingBox();
  assert(box,name+' control visible');
  return {id,x:box.x+box.width/2,y:box.y+box.height/2};
}
async function checkArenaLayout(page){
  assert(await page.locator('#arena-joystick').isVisible());
  assert(await page.locator('#jump-btn').isHidden());
  assert(await page.locator('#slide-btn').isHidden());
  assert(await page.locator('#attack-btn').isVisible());
  const targets=await page.locator('#arena-joystick,#controls button:visible,#pause-btn').evaluateAll(nodes=>nodes.map(el=>{
    const r=el.getBoundingClientRect(), x=r.x+r.width/2,y=r.y+r.height/2;
    return {id:el.id,left:r.left,right:r.right,top:r.top,bottom:r.bottom,
      hit:el.contains(document.elementFromPoint(x,y))};
  }));
  const {width,height}=page.viewportSize();
  for(const [i,a] of targets.entries()){
    assert(a.hit,a.id+' receives touch');
    assert(a.top>=0 && a.bottom<=height+1 && a.left>=0 && a.right<=width+1,a.id+' fits');
    assert(a.id==='arena-joystick'?a.right<=width/2:a.left>=width/2-1,a.id+' thumb side');
    for(const b of targets.slice(i+1))
      assert(a.right<=b.left||a.left>=b.right||a.bottom<=b.top||a.top>=b.bottom,a.id+' overlaps '+b.id);
  }
}
async function equippedArenaControls(page){
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];
    s.gunUnlocked=true;s.ui.showGun(true);s.powerManager.levels.graveRush=1;
    s.setGodMode(true);s.refreshHud();s.updateRewindButton();
  });
  for(const id of ['crossbow','rewind','rush','practice-slow'])
    assert(await page.locator('#'+id+'-btn').isVisible(),id+' available');
  await checkArenaLayout(page);
  const touch=await page.context().newCDPSession(page);
  const speed=await controlPoint(page,'practice-slow',2),left=await controlPoint(page,'left');
  const send=(type,...points)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:points});
  try{
    await send('touchStart',speed);
    await send('touchStart',speed,left);
    await send('touchEnd',speed);
    assert.deepEqual(await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];return [s.practiceTimeMode,s.ui.arenaDirection];
    }),[1,-1],'the joystick also works when the action thumb touches first');
    await send('touchEnd');
  }finally{await touch.detach();}
}
async function holdControl(page,name,until){
  const point=await controlPoint(page,name);
  const touch=await page.context().newCDPSession(page);
  try{
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    if(typeof until==='function')await until();
    else if(typeof until==='string')await untilBossPhase(page,until);
    else await advance(page,'frames',until);
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }finally{await touch.detach();}
}
async function defeatGuardian(page){
  if(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian?.overhaul===2)){
    const result=await pilotHart(page,true);
    assert.equal(result.remaining,0,JSON.stringify(result));
    assert.equal(result.playerHp,result.starting.hp,'Ordinary scythe-only clear without taking damage');
    return;
  }
  const overhaul=await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian?.overhaul===1);
  if(overhaul){
    const result=await pilotGuardian(page,true);
    assert.equal(result.remaining,0,'Scythe-only clear: '+JSON.stringify(result));
    assert.equal(result.state,'playing','Stop before reward settlement');
    assert.equal(result.playerHp,result.starting.hp,'All attacks have avoidable counterplay');
    return;
  }
  const start=await untilBossPhase(page,'roots');
  async function moveTo(offset){
    const dx=await page.evaluate(offset=>{
      const s=grimRun.scene.scenes[0];return s.campaign.guardian.standX+offset-s.player.x;
    },offset);
    const frames=Math.round(Math.abs(dx)/3.6);
    if(frames)await holdControl(page,dx>0?'right':'left',frames);
  }
  for(let round=0;round<3;round++){
    const mark=await untilBossPhase(page,'roots');
    await moveTo(mark.rootX-mark.standX>95?40:100);
    const warning=await page.evaluate(()=>{const c=grimRun.scene.scenes[0].campaign;return c.hard?440:730;});
    await untilBossPhase(page,'bough',warning);
    await holdControl(page,'slide','exposed');
    if(round===1){await moveTo(218);await moveTo(205);}
    else {await moveTo(92);await moveTo(106);}
    await untilBossPhase(page,'exposed',220);
    await page.locator('#attack-btn').tap();
    await untilBossPhase(page,round===2?'fall':'struck');
  }
  const final=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];return [s.campaign.guardian.hp,s.player.hp];
  });
  assert.deepEqual(final,[0,start.playerHp],'Each visible attack can be avoided');

}
async function reachGuardian(page){
  await start(page);
  await runForest(page);
  const merchant=await saved(page);
  if(merchant.mode==='vendorIntro')await page.locator('#vendor-intro-skip').tap();
  await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
  await runForest(page);
  const arrival=await saved(page);
  assert.equal(arrival.world.guardian.phase,'arrival');
  assert.ok(await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],x=s.campaign.guardian.standX;
    return Array.from({length:34},(_,i)=>s.terrain.groundAt(x+i*8)).every(y=>y!==null);
  }),'The guardian is rooted on solid terrain in either orientation');
  assert.equal(arrival.world.player.hp,arrival.world.player.maxHp);
  return arrival;
}
async function expectScore(page, section){
  await page.waitForFunction(section=>{
    const score=grimRun.scene.scenes[0].campaign.score;
    if(!section)return !score.voice;
    return score.target===section&&score.voice?.source.buffer?.duration>1;
  },section);
}
async function audibleMusic(page){
  // Sample the decoded signal after the player's music volume control.
  return page.evaluate(async()=>{
    const score=grimRun.scene.scenes[0].campaign.score;
    const analyser=score.context.createAnalyser();
    score.bus.connect(analyser);
    try{
      const samples=new Float32Array(analyser.fftSize);
      for(let i=0;i<40;i++){
        await new Promise(r=>setTimeout(r,25));
        analyser.getFloatTimeDomainData(samples);
        if(samples.some(v=>Math.abs(v)>.001))return true;
      }
      return false;
    }finally{score.bus.disconnect(analyser);analyser.disconnect();}
  });
}

async function readOpeningCues(page){
  const lessons=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];
    return [...s.forestRoute.encounters.keys()].slice(0,3).map(x=>(x-s.startX)/GRIM_CONFIG.pxPerMeter);
  });
  const labels=['ROCK AHEAD','LOW OVERHANG','BRAMBLE AHEAD'];
  for(const [i,meters] of lessons.entries()){
    // About 1.1 seconds before reaching the hazard at Forest opening speed.
    await touchApproach(page,meters-28);
    const cue=await page.evaluate(title=>{
      const s=grimRun.scene.scenes[0],tip=s.tips.find(t=>t.label.text===title);
      const box=tip.label.getBounds();
      return {visible:box.left>=s.cameraX&&box.right<=s.cameraX+s.width&&
        box.top>=s.cameraY&&box.bottom<=s.cameraY+s.height&&tip.label.alpha>.9,
        seconds:(tip.atX-s.player.x)/s.speed};
    },labels[i]);
    assert.ok(cue.visible&&cue.seconds>1,labels[i]+' must be readable before its input window');
  }
}

async function freshClear(browser,viewport,seed){
  const ctx=await browser.newContext({viewport,hasTouch:true});
  try{
    url.searchParams.set('seed',String(seed));
    let page=await ctx.newPage();await boot(page);await start(page);
    await expectScore(page,'walk');
    assert.ok(await audibleMusic(page),'The woodland score reaches the music bus');
    await page.locator('#pause-btn').tap();
    await expectScore(page,null);
    await page.locator('#music-volume').fill('67');
    if(seed===91)await page.locator('#mute-music').check();
    await resume(page);
    await expectScore(page,seed===91?null:'walk');
    await readOpeningCues(page);
    await touchApproach(page);
    assert.equal((await saved(page)).mode,'vendorIntro');
    await expectScore(page,seed===91?null:'lantern');
    await page.locator('#vendor-intro-skip').tap();
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
    // Stop on a clear trail between phrases, reload, and finish the same seed.
    await touchApproach(page,1720);
    // The pilot skips draws between inputs. Let the regular frame loop retire
    // the last landing pose before comparing the automatic save with a reload.
    await page.evaluate(()=>grimRun.scene.scenes[0].update(0,1000/60));
    const middle=await saved(page);
    assert.ok(middle.world.distance>=1720);assert.equal(middle.world.player.hp,3);
    page=await reopen(ctx,page);assert.deepEqual(comparable(await saved(page)),comparable(middle));
    assert.equal(await page.locator('#music-volume').inputValue(),'67');
    assert.equal(await page.locator('#mute-music').isChecked(),seed===91);
    assert.equal(await page.locator('#mute-actions').isChecked(),false);
    await resume(page);
    await touchApproach(page,2300);
    const rehearsal=await saved(page);
    assert.equal(rehearsal.world.player.hp,3);
    assert.deepEqual(await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];
      return {forest:s.biomeBackdrops.forest.visible,snow:s.snowCoverAt(s.player.x),
        skin:s.obstacleBiomeFor({x:s.player.x}),gun:s.gunUnlocked,portal:s.hasTeleported,
        boss:s.campaign.guardian?.phase??null};
    }),{forest:true,snow:0,skin:'forest',gun:false,portal:false,boss:null});
    if(seed===33)await mistimedRehearsal(browser,viewport,rehearsal);
    await page.bringToFront();
    if(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.frozen))await resume(page);
    await touchApproach(page);
    const arrival=await saved(page);
    assert.equal(arrival.world.guardian.phase,'arrival');assert.equal(arrival.world.player.hp,3);
    assert.ok(arrival.world.distance>=2460&&arrival.world.distance<2461);
    assert.ok(Object.values(arrival.run.runLoadout.levels).every(rank=>rank===0));
    await expectScore(page,seed===91?null:'guardian');
    if(seed===33)assert.ok(await audibleMusic(page),'The Guardian score reaches the music bus');
    const bank=await wallet(page);
    await defeatGuardian(page);
    await expectScore(page,seed===91?null:'victory');
    const finished=await saved(page);
    const total=finished.world.elapsed+.95;
    assert.ok(total>=arrival.world.elapsed&&total<=arrival.world.elapsed+151,'Active clear took '+total+' seconds');
    console.log('Fresh Forest touch clear',seed,viewport,'approach',arrival.world.elapsed.toFixed(2),
      'fight',(total-arrival.world.elapsed).toFixed(2),'total',total.toFixed(2),'seconds');
    // A competing Campaign tab must see one credit from the winning tab.
    const spectator=await ctx.newPage();await boot(spectator);await selectSavedForest(spectator);
    await spectator.getByText('FOREST IS OPEN',{exact:true}).waitFor();
    await page.bringToFront();
    if(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.frozen))await resume(page);
    // Interrupt specifically between the chapter record and attempt cleanup.
    await page.evaluate(()=>{
      // Stop both the balance mirror and cleanup after the atomic chapter write.
      const set=Storage.prototype.setItem,remove=Storage.prototype.removeItem;
      Storage.prototype.setItem=function(k,v){
        if(k===GRIM_META.KEY)throw Error('injected wallet interruption');
        return set.call(this,k,v);
      };
      Storage.prototype.removeItem=function(k){
        if(k==='grim-run-forest-attempt-v1')throw Error('injected cleanup interruption');
        return remove.call(this,k);
      };
    });
    await advance(page,'frames',70);
    assert.equal(await page.locator('#campaign-title').innerText(),'FOREST CLEAR PENDING');
    assert.equal((await wallet(spectator)).souls,bank.souls+3);
    await spectator.close();await page.close();page=await ctx.newPage();await boot(page);
    await openChapters(page);
    await page.getByRole('button',{name:'REPLAY FOREST'}).waitFor();
    assert.match(await page.locator('#campaign-detail').innerText(),/Foothills is unlocked.*Forest Hard/);
    assert.ok(await page.locator('#forest-hard').isVisible());
    await page.getByRole('button',{name:'REPLAY FOREST'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    const replay=await saved(page);
    assert.notEqual(replay.id,arrival.id);assert.equal(replay.world.distance,0);
    assert.equal(replay.world.guardian,undefined);
    assert.deepEqual(await wallet(page),{...bank,souls:bank.souls+3,forestBonusBanked:3});
    if(seed===91){
      // Pay for a revival during the replay and finish with the same attempt.
      const replayStart=await wallet(page);
      await page.locator('#pause-btn').tap();
      await page.locator('#mute-actions').check();
      await resume(page);
      await expectScore(page,null);
      await page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.takeDamage(s.player.hp,'rock');});
      await advance(page,'frames',180);await page.locator('#revive-yes-btn').tap();
      assert.equal((await wallet(page)).souls,replayStart.souls-3);
      await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0];
        for(let i=0;i<400&&s.state!=='playing';i++)s.update(0,1000/60);
      });
      await touchApproach(page);
      await page.locator('#vendor-intro-skip').tap();
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await touchApproach(page);await defeatGuardian(page);
      const pickups=(await saved(page)).run.soulCount;
      const before=await wallet(page);
      assert.equal(before.souls,replayStart.souls-3+pickups);
      await advance(page,'frames',70);
      await playingStory(page,'passage-open.webm');
      assert.equal((await wallet(page)).souls,before.souls+1);
      await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      const result=await soulResult(page);
      assert.equal(result['Replay clear bonus'],'+1');
      assert.equal(result['Paid revival'],'−3');
      assert.equal(result.Wallet,String(before.souls+1));
      await boot(page);
      assert.equal((await wallet(page)).souls,before.souls+1);
      console.log('Replay earned',pickups,'pickups + 1 clear bonus after a paid revival.');
    }
  }finally{url.searchParams.set('seed','33');await ctx.close();}
}
// Replay the last lower obstacle from the same frame with deliberately bad
// touch timing. The following overhang still leaves time to recover.
async function mistimedRehearsal(browser,viewport,frame){
  for(const timing of ['early','late','missed']){
    const ctx=await browser.newContext({viewport,hasTouch:true});
    try{
      const page=await ctx.newPage();await boot(page);
      await page.evaluate(({key,frame})=>localStorage.setItem(key,JSON.stringify(frame)),{key,frame});
      await boot(page);await restoreForest(page);
      await resume(page);
      if(timing==='early')await page.locator('#jump-btn').tap();
      await advance(page,'meters',timing==='late'?2319:2330);
      if(timing==='late')await page.locator('#jump-btn').tap();
      await advance(page,'meters',2340);
      const after=await saved(page);
      assert.equal(after.world.player.hp,2,timing+' jump should cost one HP');
      assert.equal(after.mode,'playing');
    }finally{await ctx.close();}
  }
}
// Captured after the original guardian build's vendor, before routeVersion existed.
async function originalAttempt(browser){
  const old=require('./fixtures/forest-900m-save.json');
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true});
  try{
    const page=await ctx.newPage();await boot(page);
    await page.evaluate(({old,key})=>{
      localStorage.setItem(key,JSON.stringify(old));
      localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true,attempt:'earlier-unrewarded-clear'},foothillsUnlocked:true
      }));
    },{old,key});
    await boot(page);await openChapters(page);
    await page.getByRole('button',{name:'WATCH FOREST OPENING'}).tap();
    await playingStory(page,'passage-sealed.webm');
    await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    assert.deepEqual(await saved(page),old);
    await page.getByRole('button',{name:'RESUME FOREST'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.equal((await saved(page)).world.distance,old.world.distance);
    await resume(page);await runForest(page);
    const arrival=await saved(page);
    assert.equal(arrival.id,old.id);assert.equal(arrival.world.guardian.phase,'arrival');
    assert.ok(arrival.world.distance>=900&&arrival.world.distance<901);
    const bank=await wallet(page);await defeatGuardian(page);
    // Fail before the reward commit, then retry through the visible recovery button.
    await page.evaluate(()=>{
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(k===GRIM_META.CAMPAIGN_PROGRESS){
          Storage.prototype.setItem=set;throw Error('Interrupted victory write');
        }
        return set.call(this,k,v);
      };
    });
    await advance(page,'frames',70);
    assert.deepEqual(await wallet(page),bank);
    await page.getByRole('button',{name:'RETRY SAVE'}).tap();
    assert.equal((await wallet(page)).souls,bank.souls+3);
    await page.getByRole('heading',{name:'FOREST CLEARED'}).waitFor();
    assert.equal(await page.locator('#campaign-primary').innerText(),'CHAPTERS');
    assert.match(await page.locator('#campaign-detail').innerText(),/Foothills and Forest Hard/);
    assert.equal((await soulResult(page))['First clear bonus'],'+3');
    await page.getByRole('button',{name:'REPLAY FOREST'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    const replay=await saved(page);assert.equal(replay.routeVersion,4);
    assert.equal(replay.world.distance,0);assert.notEqual(replay.id,old.id);
    console.log('Original 900 m save cleared on its own route. Replay started the full chapter.');
  }finally{await ctx.close();}
}
async function guardianRevivals(browser){
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
  try{
    let page=await ctx.newPage();await boot(page);
    await page.evaluate(()=>GRIM_META.save(GRIM_META.normalize({souls:5,levels:{deathDenied:1}})));
    const arrival=await reachGuardian(page);
    const overhaul=await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian?.overhaul);
    if(overhaul){
      // Fixed contact fixture exercises the real combat path, not a direct HP edit.
      const contact=async()=>page.evaluate(async ()=>{
        const s=grimRun.scene.scenes[0],e=s.campaign.encounter,b=s.campaign.guardian,p=s.player;
        if(b.overhaul===2){
          const {rollingBurr}=await import('./assets/campaign/forest-hunt-art.js');
          b.phase='burr';b.ms=e.duration(b)*.48;b.hit=false;
          p.x=rollingBurr(e,b).x;
        }else{
          Object.assign(b,{phase:'live',attack:'roots',ms:0,originX:b.bossX,lockX:p.x,attackDir:1,hit:false});
          const h=e.hazards(b)[0];p.x=h.x+h.width/2;
        }
        p.y=s.terrain.anchorAt(p.x);
        p.grounded=true;p.invulMs=0;e.step(1);s.campaign.save();
      });
      await contact();assert.equal((await saved(page)).world.player.hp,arrival.world.player.hp-1);
      await contact();assert.equal((await saved(page)).world.player.hp,1);
      // A genuine Scythe swing during recovery changes the durable boss HP.
      await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],b=s.campaign.guardian,p=s.player;
        b.ms=0;
        if(b.overhaul===2){b.phase='open';b.caught=true;b.cuts=0;p.x=s.campaign.encounter.heart(b).x-52;}
        else{b.phase='rest';p.x=b.bossX-50;}
        p.y=s.terrain.anchorAt(p.x);b.facing=1;p.grounded=true;
      });
      // Finish the Reaper's hurt animation before testing the recovery Cut.
      await advance(page,'frames',22);
      await page.locator('#attack-btn').tap();await advance(page,'frames',18);
      const wounded=(await saved(page)).world.guardian.hp;
      assert.ok(wounded<arrival.world.guardian.hp,'recovery strike lands');
      await contact();await advance(page,'frames',185);
      assert.equal((await saved(page)).run.freeLifeUsed,true);
      page=await reopen(ctx,page);await resume(page);await advance(page,'frames',30);
      let d=await saved(page);assert.equal(d.id,arrival.id);assert.equal(d.world.guardian.hp,wounded);
      const forceMode=async mode=>{
        for(let i=0;i<8;i++){
          if(await page.evaluate(mode=>grimRun.scene.scenes[0].state===mode,mode))return;
          if(await page.evaluate(()=>grimRun.scene.scenes[0].state==='playing'))await contact();
          await advance(page,'frames',180);
        }
        assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].state),mode);
      };
      await forceMode('revive');const bank=await wallet(page);
      page=await reopen(ctx,page);await resume(page);await page.locator('#revive-yes-btn').tap();
      page=await reopen(ctx,page);assert.equal((await wallet(page)).souls,bank.souls-3);
      d=await saved(page);assert.equal(d.world.guardian.hp,wounded);assert.equal(d.run.reviveUsed,true);
      await resume(page);await forceMode('dead');assert.equal(await saved(page),null);
      const record=await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)));
      assert.equal(record.forest.bossStats.normalLosses,1);assert.equal(record.forest.cleared,undefined);
      assert.equal(record.foothillsUnlocked,undefined);
      await page.locator('#retry-btn').tap();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.equal((await saved(page)).world.distance,0);return;
    }
    await untilBossPhase(page,'roots',10);
    await holdControl(page,'jump',15); // Too early: lands before roots erupt.
    await untilBossPhase(page,'breath');
    assert.equal((await saved(page)).world.player.hp,arrival.world.player.hp-1);
    await untilBossPhase(page,'bough',350);await page.locator('#attack-btn').tap();
    await untilBossPhase(page,'exposed',150); // No Slide: a second hit. Early Cut cannot damage bark.
    const missed=await saved(page);
    assert.equal(missed.world.guardian.hp,3);assert.equal(missed.world.player.hp,1);
    await holdControl(page,'right',30);await page.locator('#attack-btn').tap();await untilBossPhase(page,'struck');
    await untilBossPhase(page,'roots',800);await advance(page,'frames',185);
    assert.equal((await saved(page)).run.freeLifeUsed,true);
    page=await reopen(ctx,page);await resume(page);await advance(page,'frames',390);
    let d=await saved(page);assert.equal(d.id,arrival.id);assert.equal(d.world.guardian.hp,2);
    // Let attacks finish this life. Reload the offer and buy exactly one revival.
    const waitFor=async mode=>page.evaluate(mode=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;s.drawScene=()=>{};
      try{for(let n=0;n<3200&&s.state!==mode;n++)s.update(0,1000/60);}
      finally{s.drawScene=draw;s.drawScene();}
      if(s.state!==mode)throw Error('Expected '+mode+', got '+s.state);
    },mode);
    await waitFor('revive');
    const bank=await wallet(page);
    page=await reopen(ctx,page);await resume(page);await page.locator('#revive-yes-btn').tap();
    page=await reopen(ctx,page);assert.equal((await wallet(page)).souls,bank.souls-3);
    d=await saved(page);assert.equal(d.world.guardian.hp,2);assert.equal(d.run.reviveUsed,true);
    await resume(page);await waitFor('dead');
    assert.equal(await saved(page),null);
    const record=await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)));
    assert.equal(record.forest.bossStats.normalLosses,1);
    assert.equal(record.forest.cleared,undefined);
    assert.equal(record.foothillsUnlocked,undefined);
    await page.locator('#retry-btn').tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    assert.equal((await saved(page)).world.distance,0);
  }finally{await ctx.close();}
}
async function merchantAndInterruption(browser){
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true});
  let page=await ctx.newPage();
  try{
    await boot(page);
    await page.evaluate(()=>GRIM_META.save(GRIM_META.normalize({souls:4,levels:{boneheart:3,graveWealth:3}})));
    await start(page);
    await runForest(page);
    const offered=await saved(page);
    assert.ok(['vendorIntro','upgrade'].includes(offered.mode),offered.mode+' at '+offered.world.distance);
    page=await reopen(ctx,page);await resume(page);
    if(offered.mode==='vendorIntro')await page.locator('#vendor-intro-skip').tap();
    assert.deepEqual((await saved(page)).run.pendingOffers,offered.run.pendingOffers);
    await page.locator('#reward-cards button:not([disabled])').first().tap();
    const bought=await saved(page);
    assert.equal(bought.run.vendorPurchased,true);
    page=await reopen(ctx,page);await resume(page);
    assert.deepEqual((await saved(page)).powers,bought.powers);
    assert.equal((await saved(page)).world.coinCount,bought.world.coinCount);
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
    await advance(page,'frames',30);
    // A renderer crash skips pagehide. Recover the most recently committed tick.
    const beforeCrash=await saved(page);
    // Kill the renderer of this test-owned browser directly. Chromium's
    // synthetic Page.crash command may be suppressed on a hosted runner.
    assert.deepEqual(browser.contexts().flatMap(context=>context.pages()),[page]);
    const host=await browser.newBrowserCDPSession();
    const renderers=(await host.send('SystemInfo.getProcessInfo')).processInfo.filter(p=>p.type==='renderer');
    assert.ok(renderers.length,'The isolated test browser has a renderer');
    const killed=new Set();
    for(const renderer of renderers){
      try{process.kill(renderer.id,'SIGKILL');killed.add(renderer.id);}
      catch(e){if(e.code!=='ESRCH')throw e;} // A spare renderer can exit independently.
    }
    assert.ok(killed.size>0);
    const deadline=Date.now()+10000;
    while((await host.send('SystemInfo.getProcessInfo')).processInfo.some(p=>killed.has(p.id))){
      assert.ok(Date.now()<deadline,'The killed renderer must exit before restoring the attempt');
      await new Promise(resolve=>setTimeout(resolve,50));
    }
    await host.detach();await page.close();
    page=await ctx.newPage();await boot(page);
    await restoreForest(page);
    assert.deepEqual(comparable(await saved(page)),comparable(beforeCrash));
    // A second tab cannot take over or rewrite the attempt.
    const other=await ctx.newPage();await boot(other);await selectSavedForest(other);
    await other.getByText('FOREST IS OPEN',{exact:true}).waitFor();
    assert.equal((await saved(other)).id,beforeCrash.id);await other.close();
    await resume(page);
    await runForest(page);
    const inFight=await untilBossPhase(page,'wind',340);
    await expectScore(page,'guardian');
    page=await reopen(ctx,page);
    await expectScore(page,null);
    const restored=await saved(page);
    assert.equal(restored.world.guardian.ms,inFight.ms);
    await resume(page);
    await expectScore(page,'guardian');
    await defeatGuardian(page);
    page=await reopen(ctx,page);await resume(page);await advance(page,'frames',70);
    await playingStory(page,'passage-open.webm');
    assert.equal(await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];s.drawScene();return s.biomeBackdrops.forest.visible;
    }),true,'The clearing stays in Forest after the save is closed');
    const winBalance=await wallet(page);
    // Reload during the actual ending. The chapter and wallet were settled together.
    await boot(page);await openChapters(page);
    await page.getByRole('button',{name:'REPLAY FOREST'}).waitFor();
    assert.deepEqual(await wallet(page),winBalance);
    assert.equal(await saved(page),null);
    const progress=await page.evaluate(()=>JSON.parse(localStorage.getItem('grim-run-campaign-progress-v1')));
    assert.equal(progress.foothillsUnlocked,true);assert.equal(progress.forest.attempt,bought.id);
    assert.equal(await page.locator('#campaign-secondary').innerText(),'START FOOTHILLS');
    assert.equal(await page.locator('#campaign-secondary').isEnabled(),true);
    await page.locator('#campaign-primary').tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.takeDamage(s.player.hp,'rock');});
    await advance(page,'frames',180);
    await page.locator('#revive-no-btn').tap();
    assert.equal(await saved(page),null);
    assert.equal((await wallet(page)).souls,4+Number(bought.run.soulCount)+3);
    console.log('Merchant, renderer crash, exclusive tab, guardian victory, unlock and declined revival passed.');
  }finally{await ctx.close();}
}
async function rewindSaveMigration(browser){
  return require('./rewind-save-migration.js')(browser,{boot,start,runForest,advance,saved,wallet,openChapters,comparable,reopen,resume});
}
async function saveRecovery(browser){
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true});
  try{
    let page=await ctx.newPage();
    await boot(page);await start(page);
    // Acquire a held jump again after reload without spending a second jump.
    await page.evaluate(()=>{grimRun.scene.scenes[0].powerManager.levels.ravenWings=1;
      grimRun.scene.scenes[0].powerManager.levels.skeletalWings=1;});
    const sessions=new WeakMap();
    const touch=async(page,type)=>{
      if(!sessions.has(page))sessions.set(page,await ctx.newCDPSession(page));
      const box=await page.locator('#jump-btn').boundingBox();
      await sessions.get(page).send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:
        [{x:box.x+box.width/2,y:box.y+box.height/2,id:1}]});
    };
    await touch(page,'touchStart');await advance(page,'frames',3);
    const held=await saved(page);
    page=await reopen(ctx,page);await resume(page);await touch(page,'touchStart');
    const jump=await saved(page);
    assert.equal(held.world.player.jumpHeld,true);
    assert.equal(jump.world.player.jumpsUsed,held.world.player.jumpsUsed);
    assert.equal(jump.world.player.velocityY,held.world.player.velocityY);
    await touch(page,'touchEnd');
    assert.equal((await saved(page)).world.player.jumpHeld,false);
    await page.locator('#pause-btn').tap();
    await page.locator('#quit-btn').tap();
    await page.locator('#abandon-confirm-btn').tap();
    await page.getByRole('button',{name:'CAMPAIGN',exact:true}).tap();
    await page.getByRole('button',{name:'START FOREST'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    // Stop between the single authoritative wallet write and its transfer to the fast frame slot.
    await advance(page,'meters',205);await page.locator('#attack-btn').tap();
    await page.evaluate(()=>{
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(k==='grim-run-forest-attempt-v1'&&JSON.parse(localStorage.getItem(GRIM_META.KEY)||'{}').forestRecovery)
          throw new DOMException('Injected interruption','QuotaExceededError');
        return set.call(this,k,v);
      };
      const s=grimRun.scene.scenes[0],draw=s.drawScene;s.drawScene=()=>{};
      try{for(let i=0;i<200&&!s.campaign.frozen;i++)s.update(0,1000/60);}finally{s.drawScene=draw;}
    });
    const journal=await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.KEY)));
    assert.ok(journal.forestRecovery);assert.equal(journal.brambleSouls,1);
    const observer=await ctx.newPage();
    try{
      await boot(observer);await openChapters(observer);
      await observer.getByRole('button',{name:'RESUME FOREST'}).tap();
      await observer.getByText('FOREST IS OPEN',{exact:true}).waitFor();
      assert.equal(await observer.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.KEY)).forestRecovery),
        journal.forestRecovery,'A second tab must not fold the active writer’s journal');
    }finally{await observer.close();}
    page=await reopen(ctx,page);
    assert.equal((await wallet(page)).souls,journal.souls);
    assert.equal((await saved(page)).run.brambleSoulClaimed,true);
    await resume(page);await advance(page,'meters',255);
    assert.equal((await wallet(page)).souls,journal.souls);
    // Restore a ready Rewind, including history, after changing orientation.
    await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];s.powerManager.levels.deathsReversal=1;
      s.player.invulMs=20000;
    });
    await advance(page,'frames',355);
    const w=await saved(page);assert.ok(w.history.length>49);
    await page.close();
    page=await ctx.newPage();await page.setViewportSize({width:390,height:844});await boot(page);
    await restoreForest(page);
    assert.equal((await saved(page)).history.length,w.history.length);
    await resume(page);await page.locator('#rewind-btn').tap();await advance(page,'frames',8);
    assert.equal((await saved(page)).mode,'rewinding');
    const rewind=await saved(page);
    await page.close();page=await ctx.newPage();await page.setViewportSize({width:390,height:844});await boot(page);
    await restoreForest(page);
    assert.equal((await saved(page)).playback.elapsedMs,rewind.playback.elapsedMs);
    await resume(page);await advance(page,'frames',115);
    assert.equal((await saved(page)).mode,'playing');
    assert.ok((await saved(page)).run.rewindCooldownMs>0);
    console.log('Atomic credit recovery, cross-orientation Rewind history and mid-playback reload passed.');

  }finally{await ctx.close();}
}
// The first two solo passes teach the tells. The second Cut on a planted
// wrist and the sliding Cut both go through the real touch and blade paths.
async function defeatStoneGuardian(page,keyboard=false){
  const hp=()=>page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.hp);
  const touch=await page.context().newCDPSession(page);
  const buttons={};
  for(const [id,name] of ['slide','attack'].entries()){
    const r=await page.locator('#'+name+'-btn').boundingBox();
    buttons[name]={id:id+1,x:r.x+r.width/2,y:r.y+r.height/2};
  }
  const send=(type,...keys)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:keys.map(k=>buttons[k])});
  const cut=()=>keyboard?page.keyboard.press('a'):page.locator('#attack-btn').tap();
  const slideDown=()=>keyboard?page.keyboard.down('ArrowDown'):send('touchStart','slide');
  const slideUp=()=>keyboard?page.keyboard.up('ArrowDown'):send('touchEnd');
  const initial=await hp(); let strikes=0,linked=0;
  try{
    while(await hp()>0 && strikes++<16){
      const b=await untilBossPhase(page,'strike');
      if(b.linked)linked++;
      if(b.attack==='ridge'){
        if(keyboard){
          await page.keyboard.down('ArrowUp');await advance(page,'frames',25);await page.keyboard.up('ArrowUp');
        }else await holdControl(page,'jump',25);
        if(b.follow){await untilBossPhase(page,'link');continue;}
        await untilBossPhase(page,'open',235);
        for(let i=0;i<2&&await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.phase==='open');i++){
          const before=await hp();
          await cut();await advance(page,'frames',25);
          assert.equal(await hp(),before-1,'A distinct grounded blade stroke lands on the raised wrist');
        }
      }else{
        await slideDown();
        await untilBossPhase(page,b.follow?'link':'open');
        if(!b.follow){
          const before=await hp();
          if(keyboard)await cut();
          else{await send('touchStart','slide','attack');await send('touchEnd','slide');}
          await advance(page,'frames',13);
          assert.equal(await hp(),before-1,'The sliding blade reaches the low wrist');
        }
        await slideUp();
      }
    }
    assert.equal(await hp(),0,'Scythe-only pursuit clear');
    if(initial>=8)assert.ok(linked>0,'The cracked keystone required a cued return stroke');
  }finally{await touch.detach();}
}

// Drive from the painted joints. The pilot cannot read the attack name, phase,
// timer, queued action or caption. Inputs go through the public touch/keyboard UI.
async function defeatStoneBySight(page,keyboard=false){
  const touch=await page.context().newCDPSession(page),points={};
  const keys={jump:'ArrowUp',slide:'ArrowDown',attack:'a'},held=new Set();
  if(!keyboard){
    for(const [id,name] of Object.keys(keys).entries()){
      const box=await page.locator('#'+name+'-btn').boundingBox();
      points[name]={id:id+1,x:box.x+box.width/2,y:box.y+box.height/2};
    }
  }
  async function press(name,down){
    if(held.has(name)===down)return;
    if(down)held.add(name);else held.delete(name);
    if(keyboard)await page.keyboard[down?'down':'up'](keys[name]);
    else await touch.send('Input.dispatchTouchEvent',{type:down?'touchStart':'touchEnd',touchPoints:[...held].map(k=>points[k])});
  }
  try{
    // Silence the test page and blank the entrance title as well.
    await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];s.sound.mute=true;s.campaign.encounter.art.label.setText('');
      if(getComputedStyle(document.getElementById('game'),'::after').content.includes('ROTATE'))
        throw Error('The portrait prompt covers the fight');
    });
    const sight=await page.evaluateHandle(()=>({frame:0,low:{},high:{},used:{},releaseJump:0,releaseSlide:0,nextCut:0}));
    while(true){
      const event=await page.evaluate(({memory,held})=>{
        const s=grimRun.scene.scenes[0],art=s.campaign.encounter.art,draw=s.drawScene;
        const pressed=new Set(held),actions=[];
        const key=(name,down)=>{
          if(pressed.has(name)===down)return;
          if(down)pressed.add(name);else pressed.delete(name);
          actions.push([name,down]);
        };
        // Sample both painted arms every three game frames. Render the full
        // scene at each input, without rasterizing the scenery between decisions.
        s.drawScene=()=>{};
        try{
          for(let sample=0;sample<40;sample++){
            for(let i=0;i<3&&s.campaign.guardian.hp>0;i++)s.update(0,1000/60);
            memory.frame+=3;
            if(!s.campaign.guardian.hp)return {won:true,used:Object.keys(memory.used)};
            if(s.state!=='playing'||s.player.hp!==3)throw Error('Visual pilot took a hit at frame '+memory.frame);
            if(memory.frame>2400)throw Error('The visual pilot did not finish the Stone Guardian');
            s.campaign.encounter.render();
            const pieces=art.pieces,torso=pieces.get('torso'),floor=s.terrain.anchorAt(s.player.x);
            if(memory.frame>=memory.releaseJump)key('jump',false);
            if(memory.frame>=memory.releaseSlide)key('slide',false);
            for(const [slot,bracer] of [['hand','fore'],['farHand','farFore']]){
              const hand=pieces.get(slot),fore=pieces.get(bracer),above=floor-hand.y;
              const scraping=above<hand.displayHeight*.5+2&&hand.x-s.player.x>85;
              const lifted=above>torso.displayHeight*1.27;
              if(scraping||lifted){
                const camera=s.cameras.main,screen=s.game.canvas.getBoundingClientRect();
                const cx=screen.left+(hand.x-camera.scrollX)*screen.width/s.width;
                const cy=screen.top+(hand.y-camera.scrollY)*screen.height/s.height;
                const el=document.elementFromPoint(cx,cy);
                if(!el||el.closest('button'))throw Error('The warning fist is offscreen or under a control');
              }
              if(lifted)memory.high[slot]=true;
              else if(memory.high[slot]&&above<torso.displayHeight*1.14){
                delete memory.high[slot];key('slide',true);
                memory.releaseSlide=memory.frame+39;memory.used[slot]=true;
              }
              if(scraping){memory.low[slot]=above;key('slide',false);}
              else if(slot in memory.low&&above>memory.low[slot]+18){
                delete memory.low[slot];key('slide',false);key('jump',true);
                memory.releaseJump=memory.frame+24;memory.used[slot]=true;
              }
              const gap=Math.hypot(hand.x-fore.x,hand.y-fore.y)-fore.displayWidth/2;
              if(gap>hand.displayWidth*.34&&hand.x-s.player.x<83&&memory.frame>=memory.nextCut){
                key('attack',true);key('attack',false);memory.nextCut=memory.frame+27;
              }
            }
            if(actions.length)break;
          }
          return {actions};
        }finally{s.drawScene=draw;s.drawScene();}
      },{memory:sight,held:[...held]});
      if(event.won){
        assert.deepEqual(event.used.sort(),['farHand','hand'],'Both arms delivered a readable attack');
        await sight.dispose();return;
      }
      for(const [name,down] of event.actions)await press(name,down);
    }
  }finally{
    for(const name of [...held])await press(name,false);
    await touch.detach();
  }
}

async function stoneRematches(browser,viewport){
  const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const tap=id=>page.locator('#'+id).tap();
  const snapshot=()=>page.evaluate(()=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.includes('-attempt-v1'))));
  try{
    await boot(page);await tap('home-enter-btn');await tap('bosses-btn');
    const card=page.locator('#boss-grid [data-chapter=foothills]');
    assert.equal(await card.innerText(),'???');await card.tap();assert(await page.locator('#boss-battle').isDisabled());
    await tap('boss-back');await tap('boss-back');
    // Earned saves use the actual Campaign gates; keep an interrupted run open
    // while each reward-free rematch records its own result.
    await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
      forest:{cleared:true},foothillsUnlocked:true,foothills:{cleared:true,bonus:1,bonusTotal:4}})));
    await tap('campaign-btn');await tap('campaign-secondary');await advance(page,'frames',8);
    await tap('pause-btn');await tap('campaign-save-menu');
    const before=await snapshot(),bank=(await wallet(page)).souls;
    await tap('bosses-btn');await card.tap();
    assert.equal(await page.locator('#boss-title').innerText(),'Stone Guardian');assert(await page.locator('#boss-hard').isDisabled());
    for(const hard of [false,true]){
      if(hard){
        await page.evaluate(()=>{const k=GRIM_META.CAMPAIGN_PROGRESS,r=JSON.parse(localStorage.getItem(k));
          r.foothills.hardCleared=true;localStorage.setItem(k,JSON.stringify(r));});
        await tap('boss-back');await card.tap();await page.locator('#boss-hard').check();
      }
      await tap('boss-battle');await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign?.guardian?.ridgeVersion===2);
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('stone-pursuit'));
      await checkOverhead(page,'foothills');
      await defeatStoneBySight(page,viewport.width>=1000);
      assert.deepEqual(await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0];return [s.player.hp,s.gunUnlocked,s.forestPracticeUsed,s.campaign.guardian.phase];
      }),[3,false,false,'fall']);
      await advance(page,'frames',70);
      assert.match(await page.locator('#boss-result').innerText(),/Victory/);
      assert.equal(await page.locator('#game.stone-pursuit').count(),0);
      assert.deepEqual(await snapshot(),before);
      assert.equal((await wallet(page)).souls,bank);
    }
    await tap('boss-back');await tap('boss-back');await tap('campaign-btn');await tap('campaign-secondary');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    const key='grim-run-foothills-attempt-v1';
    assert.deepEqual(comparable(JSON.parse((await snapshot())[key])),comparable(JSON.parse(before[key])));
    assert.deepEqual(errors,[]);
    console.log('Stone Guardian Normal and Hard rematches, overhead clearance, rewards and Campaign resume passed.',viewport);
  }finally{await ctx.close();}
}

async function foothillsClear(browser,viewport,seed,earnUnlock){
  const ctx=await browser.newContext({viewport,hasTouch:true});
  const attempt=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('grim-run-foothills-attempt-v1')));
  const restore=async page=>{
    const expected=await attempt(page);
    await page.close();
    const next=await ctx.newPage();await boot(next);await openChapters(next);
    await next.getByRole('button',{name:'RESUME FOOTHILLS'}).tap();
    await next.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.deepEqual(comparable(await attempt(next)),comparable(expected));
    await resume(next);return next;
  };
  try{
    url.searchParams.set('seed',String(seed));
    let page=await ctx.newPage();await boot(page);
    if(earnUnlock){
      await reachGuardian(page);await defeatGuardian(page);await advance(page,'frames',70);
      await playingStory(page,'passage-open.webm');await page.locator('#forest-story-skip').tap();
      await page.getByRole('button',{name:'CHAPTERS',exact:true}).tap();
    }else{
      // Model the unlocked record written by the previous live release.
      await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
        JSON.stringify({forest:{cleared:true,attempt:'prior-forest',bonus:3,bonusTotal:3},foothillsUnlocked:true})));
      await openChapters(page);
    }
    await page.getByRole('button',{name:'START FOOTHILLS'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    assert.equal((await attempt(page)).chapter,'foothills');
    await expectScore(page,'climb');
    assert.ok(await audibleMusic(page));
    await advance(page,'frames',8);
    await holdControl(page,'jump',5);
    const airborne=await attempt(page);assert.equal(airborne.world.player.grounded,false);
    page=await restore(page);
    await touchApproach(page);
    assert.equal((await attempt(page)).mode,'vendorIntro');
    await page.locator('#vendor-intro-skip').tap();await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
    await touchApproach(page);
    const arrival=await attempt(page);
    assert.equal(arrival.world.guardian.phase,'arrival');assert.equal(arrival.world.player.hp,3);
    assert.ok(Object.values(arrival.run.runLoadout.levels).every(n=>n===0));
    assert.deepEqual(await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];
      return [s.biomeBackdrops.foothills.visible,s.obstacleBiomeFor(s.player),s.gunUnlocked,s.hasTeleported];
    }),[true,'foothills',false,false]);
    await expectScore(page,'pursuit');assert.ok(await audibleMusic(page));
    await untilBossPhase(page,'wind',150);
    page=await restore(page);
    const start=await attempt(page);
    await defeatStoneGuardian(page);
    const end=await attempt(page),total=end.world.elapsed+1.1;
    assert.equal(end.world.player.hp,3);assert.ok(end.world.distance-start.world.distance>300);
    assert.ok(total>=135&&total<=195);
    const balance=(await wallet(page)).souls;
    await advance(page,'frames',75);
    await page.getByText('FOOTHILLS CLEARED',{exact:true}).waitFor();
    assert.equal((await wallet(page)).souls,balance+3);
    await boot(page);await openChapters(page);
    await page.getByRole('button',{name:'REPLAY FOOTHILLS'}).waitFor();
    assert.equal(await page.locator('#foothills-hard').isVisible(),true);
    await page.getByRole('button',{name:'START TUNDRA'}).waitFor();
    assert.match(await page.locator('#campaign-detail').innerText(),/Tundra is unlocked/);
    assert.equal(await attempt(page),null);
    assert.equal((await wallet(page)).souls,balance+3);
    await page.getByRole('button',{name:'REPLAY FOOTHILLS'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    const retry=await attempt(page);
    assert.notEqual(retry.id,start.id);assert.equal(retry.world.distance,0);
    console.log('Foothills touch clear',seed,viewport,'approach',arrival.world.elapsed.toFixed(2),
      'total',total.toFixed(2),'HP',end.world.player.hp,'ordinary Souls',end.run.soulCount);
    if(earnUnlock){
      // Fail the approach, decline the offer, then retry this chapter at zero metres.
      await page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.takeDamage(s.player.hp,'rock');});
      await advance(page,'frames',180);await page.locator('#revive-no-btn').tap();
      assert.equal(await attempt(page),null);
      await page.getByRole('button',{name:'RETRY FOOTHILLS'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const fresh=await attempt(page);assert.equal(fresh.world.distance,0);assert.notEqual(fresh.id,retry.id);
      await page.locator('#pause-btn').tap();await page.locator('#campaign-save-menu').tap();
      await page.getByRole('button',{name:'ENDLESS',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      assert.deepEqual(await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0];return [s.campaign.active,s.forestRoute,s.gunUnlocked,s.obstacleBiomeFor(s.player)];
      }),[false,null,false,'forest']);
      assert.equal((await attempt(page)).id,fresh.id);
      await boot(page);await openChapters(page);
      await page.getByRole('button',{name:'START TUNDRA'}).tap();
      await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      assert.equal(await page.locator('#crossbow-btn').isVisible(),true);
    }else{
      // Revisit the fight, try wrong inputs, buy a same-attempt revival and finish.
      await runForest(page);
      await page.locator('#vendor-intro-skip').tap();await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
      await runForest(page);
      await untilBossPhase(page,'wind',40);await holdControl(page,'jump',3);
      await untilBossPhase(page,'open');assert.equal((await attempt(page)).world.player.hp,2);
      await untilBossPhase(page,'wind',50);await holdControl(page,'slide',3);
      await untilBossPhase(page,'open',220);assert.equal((await attempt(page)).world.player.hp,1);
      await untilBossPhase(page,'recover',80);await page.locator('#attack-btn').tap();
      await advance(page,'frames',16);assert.equal((await attempt(page)).world.guardian.hp,8);
      const before=(await wallet(page)).souls;
      await advance(page,'frames',350);await page.locator('#revive-yes-btn').tap();
      const paid=await attempt(page);assert.equal(paid.run.reviveUsed,true);assert.equal(paid.id,retry.id);
      assert.equal((await wallet(page)).souls,before-3);
      page=await restore(page);
      await page.evaluate(()=>{const s=grimRun.scene.scenes[0];for(let i=0;i<400&&s.state!=='playing';i++)s.update(0,1000/60);});
      await defeatStoneGuardian(page);await advance(page,'frames',75);
      await page.getByText('FOOTHILLS CLEARED',{exact:true}).waitFor();
      assert.equal((await wallet(page)).souls,before-3+1);
    }
  }finally{url.searchParams.set('seed','33');await ctx.close();}
}

// Read the painted hands to pick Jump or Slide. Fire through the public Shoot
// action and let the normal projectile travel to the wisp or chest.
async function defeatFrostCrown(page,{strategy='mixed',onBolt,keyboard=false}={}){
  const seen=new Set();
  for(let cast=0;cast<22;cast++){
    const wind=await untilBossPhase(page,'gather',420);
    const hand=await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.art.body.frame.name);
    assert.ok(['rake','halo'].includes(hand));seen.add(hand);
    const fire=()=>keyboard?page.keyboard.press('KeyF'):page.locator('#crossbow-btn').tap();
    const reflect=strategy==='reflect'||(strategy==='mixed'&&cast%3===0);
    if(reflect){
      await untilBossPhase(page,'gather',Math.max(540,wind.ms));
      await fire();
      if(onBolt){page=await onBolt();onBolt=null;}
      await untilBossPhase(page,'return',100);seen.add('reflection');
      await advance(page,'frames',25);
      const state=await page.evaluate(()=>({...grimRun.scene.scenes[0].campaign.guardian}));
      assert.equal(state.hp,wind.hp-1,'The returning wisp cracks one pip');
      if(!state.hp)return seen;
    }else{
      await untilBossPhase(page,'flight',155);
      const action=hand==='halo'?'slide':'jump';
      if(keyboard){
        const key=action==='slide'?'ArrowDown':'Space';
        await page.keyboard.down(key);await advance(page,'frames',29);await page.keyboard.up(key);
      }else await holdControl(page,action,29);
      if(wind.paired&&!wind.follow){seen.add('pair');continue;}
      await untilBossPhase(page,'open',215);
      await fire();
      const after=await untilBossPhase(page,wind.hp<=2?'fall':'struck');
      assert.equal(after.hp,Math.max(0,wind.hp-2),'The exposed heart takes two pips');
      seen.add('heart');
      if(!after.hp)return seen;
    }
  }
  throw Error('Frost Crown did not yield after 22 casts.');
}

async function frostRematches(browser,viewport){
  const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const tap=id=>page.locator('#'+id).tap(),card=page.locator('#boss-grid [data-chapter=tundra]');
  const attempt=()=>page.evaluate(()=>localStorage.getItem('grim-run-tundra-attempt-v1'));
  try{
    await boot(page);await tap('home-enter-btn');await tap('bosses-btn');
    assert.equal(await card.innerText(),'???');assert.equal(await card.locator('.silhouette.tundra-portrait').count(),1);
    await card.tap();assert(await page.locator('#boss-battle').isDisabled());
    await tap('boss-back');await tap('boss-back');
    await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
      forest:{cleared:true},foothills:{cleared:true},foothillsUnlocked:true,tundraUnlocked:true,tundra:{cleared:true,bonus:1,bonusTotal:4}
    })));
    await tap('campaign-btn');await tap('campaign-tundra');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await advance(page,'frames',10);await tap('pause-btn');await tap('campaign-save-menu');
    const suspended=await attempt(),bank=(await wallet(page)).souls;
    await tap('bosses-btn');await card.tap();assert(await page.locator('#boss-hard').isDisabled());
    assert.match(await page.locator('#boss-figure .tundra-portrait').evaluate(el=>getComputedStyle(el).backgroundImage),/frost-duel-portrait/);
    for(const hard of [false,true]){
      if(hard){
        await page.evaluate(()=>{const k=GRIM_META.CAMPAIGN_PROGRESS,r=JSON.parse(localStorage.getItem(k));
          r.tundra.hardCleared=true;localStorage.setItem(k,JSON.stringify(r));});
        await tap('boss-back');await card.tap();await page.locator('#boss-hard').check();
      }
      await tap('boss-battle');await page.waitForFunction(()=>{
        const s=grimRun.scene.scenes[0];return s.campaign.guardian?.wispDuel&&s.textures.exists('frost-duel');
      });
      await untilBossPhase(page,'gather',550);await checkOverhead(page,'tundra');
      if(viewport.width===344){
        const pose=()=>page.evaluate(()=>{const s=grimRun.scene.scenes[0],b=s.campaign.guardian;
          return [b.phase,b.ms,s.campaign.encounter.target().id,s.campaign.encounter.art.body.frame.name];});
        const before=await pose();await page.setViewportSize({width:882,height:344});
        await page.waitForFunction(()=>grimRun.scene.scenes[0].width===882);
        assert.deepEqual(await pose(),before);await page.setViewportSize(viewport);
        await page.waitForFunction(()=>grimRun.scene.scenes[0].width===344);
      }
      const strategy=hard?'evade':'reflect';
      const seen=await defeatFrostCrown(page,{strategy,keyboard:viewport.width>=1000});
      assert(seen.has(hard?'heart':'reflection'));if(hard)assert(seen.has('pair'));
      assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.hp),3);
      await advance(page,'frames',70);await page.locator('#boss-result').getByText(/Victory/).waitFor();
      assert.equal(await attempt(),suspended);assert.equal((await wallet(page)).souls,bank);
    }
    await tap('boss-back');await tap('boss-back');await tap('campaign-btn');await tap('campaign-tundra');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.deepEqual(comparable(JSON.parse(await attempt())),comparable(JSON.parse(suspended)));
    assert.deepEqual(errors,[]);
    console.log('Frost Crown earned rematches, both stock-bow paths, slide geometry and Campaign return passed',viewport,renderer);
  }finally{await ctx.close();}
}

// Captured mid-warning on e354ca3, the published build before the wisp duel.
async function originalFrostSave(browser){
  const fixture=require('./fixtures/tundra-original-crown.json');
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true});
  try{
    const page=await ctx.newPage();await boot(page);
    await page.evaluate(data=>{
      localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
        forest:{cleared:true},foothills:{cleared:true,bonusTotal:3},foothillsUnlocked:true,tundraUnlocked:true
      }));
      localStorage.setItem('grim-run-tundra-attempt-v1',JSON.stringify(data));
    },fixture);
    await openChapters(page);await page.locator('#campaign-tundra').tap();await resume(page);
    assert.deepEqual(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian),fixture.world.guardian);
    for(let i=0;i<3;i++){
      const b=await untilBossPhase(page,'warning',965);
      await holdControl(page,b.cycle%2?'slide':'jump',30);
      await untilBossPhase(page,'open',150);await page.locator('#crossbow-btn').tap();
      await untilBossPhase(page,i===2?'fall':'struck');
    }
    await advance(page,'frames',75);await page.getByText('TUNDRA CLEARED',{exact:true}).waitFor();
    console.log('Previous-release Crown save resumed and cleared.');
  }finally{await ctx.close();}
}

async function tundraClear(browser,viewport,seed){
  const ctx=await browser.newContext({viewport,hasTouch:true});
  const attempt=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('grim-run-tundra-attempt-v1')));
  let page=await ctx.newPage();
  const restore=async()=>{
    const before=await attempt(page);
    await page.close();page=await ctx.newPage();await boot(page);await openChapters(page);
    await page.getByRole('button',{name:'RESUME TUNDRA'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.deepEqual(comparable(await attempt(page)),comparable(before));
    await resume(page);
  };
  try{
    url.searchParams.set('seed',String(seed));await boot(page);
    await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
      forest:{cleared:true},foothills:{cleared:true,bonusTotal:3},foothillsUnlocked:true,tundraUnlocked:true})));
    await openChapters(page);await page.getByRole('button',{name:'START TUNDRA'}).tap();
    await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await expectScore(page,'crossing');assert.ok(await audibleMusic(page));
    await advance(page,'meters',48);
    assert.ok((await attempt(page)).world.player.wispMs>0);
    await page.locator('#crossbow-btn').tap();
    const shot=await attempt(page);assert.equal(shot.world.bullets.at(-1).kind,'frost');
    await restore();await advance(page,'frames',20);
    assert.equal((await attempt(page)).world.player.wispMs,null);
    await touchApproach(page);await page.locator('#vendor-intro-skip').tap();
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await touchApproach(page);
    const arrival=await attempt(page);
    assert.equal(arrival.world.guardian.phase,'arrival');assert.equal(arrival.world.player.hp,3);
    assert.ok(Object.values(arrival.run.runLoadout.levels).every(n=>n===0));
    await expectScore(page,'crown');assert.ok(await audibleMusic(page));
    await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('frost-duel'));
    await untilBossPhase(page,'gather',190);await restore();
    assert.deepEqual(await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];
      return [s.biomeBackdrops.tundra.visible,s.campaign.encounter.art.body.visible,s.portalSummitArt.sky.visible];
    }),[true,true,false]);
    // A blind shot before the wisp binds misses. Withhold the jump as well.
    await page.locator('#crossbow-btn').tap();await untilBossPhase(page,'open',70);
    assert.equal((await attempt(page)).world.player.hp,2);
    assert.equal((await attempt(page)).world.guardian.hp,7);
    await restore();await untilBossPhase(page,'gather',80);
    await page.locator('#crossbow-btn').tap(); // late for the previous heart
    await untilBossPhase(page,'flight',155);await holdControl(page,'slide',29);
    await untilBossPhase(page,'open',180);await page.locator('#crossbow-btn').tap();
    assert.equal((await untilBossPhase(page,'struck')).hp,5);
    const durations=await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],times=[];
      for(let i=0;i<40;i++){const start=performance.now();s.update(0,1000/60);times.push(performance.now()-start);}
      return times.sort((a,b)=>a-b);
    });
    const moves=await defeatFrostCrown(page,{onBolt:async()=>{
      assert.match((await attempt(page)).world.bullets.at(-1).campaignTarget,/^crown-wisp-/);
      await restore();return page;
    }});
    assert(moves.has('reflection')&&moves.has('heart'));
    const win=await attempt(page),balance=(await wallet(page)).souls;
    assert.equal(win.world.player.hp,2);assert.equal(win.powers.powerShot||0,0);
    assert.ok(win.world.elapsed>=141&&win.world.elapsed<=193);
    await advance(page,'frames',75);await page.getByText('TUNDRA CLEARED',{exact:true}).waitFor();
    assert.equal((await wallet(page)).souls,balance+3);
    assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)).cavesUnlocked));
    await boot(page);await openChapters(page);
    assert.equal((await wallet(page)).souls,balance+3);
    await page.getByRole('button',{name:'REPLAY TUNDRA'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    assert.equal((await attempt(page)).world.distance,0);
    console.log('Tundra touch clear',seed,viewport,'seconds',win.world.elapsed.toFixed(2),
      'boss update + draw p95 ms',durations[37].toFixed(2),'max',durations.at(-1).toFixed(2));
    if(viewport.width<viewport.height){
      const id=(await attempt(page)).id;
      await touchApproach(page);await page.locator('#vendor-intro-skip').tap();
      await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await touchApproach(page);
      const before=(await wallet(page)).souls;
      await page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.takeDamage(s.player.hp,'ice wave');});
      await advance(page,'frames',175);await page.locator('#revive-yes-btn').tap();
      assert.equal((await wallet(page)).souls,before-3);
      await restore();assert.equal((await attempt(page)).id,id);
      assert.ok((await attempt(page)).run.reviveUsed);await advance(page,'frames',310);
      await defeatFrostCrown(page);
      // Close after the progress write and before cleanup. The wallet reconciles once.
      await page.evaluate(()=>{
        const remove=Storage.prototype.removeItem;
        Storage.prototype.removeItem=function(key){
          if(key==='grim-run-tundra-attempt-v1')throw Error('simulated interrupted cleanup');
          return remove.call(this,key);
        };
      });
      await advance(page,'frames',75);await page.getByText('TUNDRA CLEAR PENDING',{exact:true}).waitFor();
      await boot(page);await openChapters(page);await page.getByRole('button',{name:'REPLAY TUNDRA'}).waitFor();
      assert.equal((await wallet(page)).souls,before-3+1);
    }else{
      // An equipped Death Denied is evaluated on a fresh start, before paid revival.
      await page.locator('#pause-btn').tap();await page.locator('#campaign-save-menu').tap();
      await page.evaluate(()=>{
        const m=GRIM_META.load();m.levels.deathDenied=1;m.equipped=['deathDenied'];GRIM_META.save(m);
      });
      await page.getByRole('button',{name:'CAMPAIGN',exact:true}).tap();
      await page.getByRole('button',{name:'RESUME TUNDRA'}).tap();await resume(page);
      await page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.takeDamage(s.player.hp,'ice wave');});
      await advance(page,'frames',175);await page.locator('#revive-no-btn').tap();
      assert.equal(await attempt(page),null);
      await page.getByRole('button',{name:'RETRY TUNDRA'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const fresh=await attempt(page);assert.equal(fresh.world.distance,0);assert.equal(fresh.run.freeLifeAvailable,true);
      await page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.takeDamage(s.player.hp,'frost wisp');});
      await advance(page,'frames',175);const free=await attempt(page);
      assert.equal(free.id,fresh.id);assert.ok(free.run.freeLifeUsed);assert.equal(free.run.reviveUsed,false);
      await restore();assert.ok((await attempt(page)).run.freeLifeUsed);
    }
  }finally{url.searchParams.set('seed','33');await ctx.close();}
}

// Steer with one thumb while the other fires. The clock is advanced at game speed.
async function moveInArena(page,goal,keyboard=false,action) {
  const x=await page.evaluate(()=>grimRun.scene.scenes[0].player.x);
  const right=goal>=x, name=right?'right':'left', key=right?'ArrowRight':'ArrowLeft';
  const touch=await page.context().newCDPSession(page);
  const travel=await controlPoint(page,name);
  const event=(type,points)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:points});
  try{
    if(keyboard)await page.keyboard.down(key);else await event('touchStart',[travel]);
    if(action){
      if(keyboard)await page.keyboard.press(action==='attack'?'a':'f');
      else await event('touchStart',[travel,await controlPoint(page,action,2)]);
    }
    await page.evaluate(({goal,right})=>{
      const s=grimRun.scene.scenes[0],draw=s.drawScene;s.drawScene=()=>{};
      try{
        for(let i=0;i<120&&s.state==='playing';i++){
          s.update(0,1000/60);
          if((right&&s.player.x>=goal)||(!right&&s.player.x<=goal))break;
        }
      }finally{s.drawScene=draw;s.drawScene();}
    },{goal,right});
  }finally{
    if(keyboard)await page.keyboard.up(key);else await event('touchEnd',[]);
    await touch.detach();
  }
}

async function nextNestOpening(page) {
  return page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],draw=s.drawScene;s.drawScene=()=>{};
    try{
      for(let i=0;i<180&&s.state==='playing';i++){
        const phase=s.campaign.guardian.phase;
        if(['pinned','vault','fall'].includes(phase))return phase;
        s.update(0,1000/60);
      }
      throw Error('No retaliation window in '+s.state);
    }finally{s.drawScene=draw;s.drawScene();}
  });
}

async function defeatBroodmother(page,{keyboard=false,strategy='mixed',onBolt}={}) {
  const startHP=await page.evaluate(()=>grimRun.scene.scenes[0].player.hp);
  const seen=new Set();
  for(let pass=0;pass<13;pass++){
    if(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.phase==='fall'))break;
    const locked=pass===0&&await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.phase==='coil');
    if(!locked)await untilBossPhase(page,'stalk');
    const plan=strategy==='scythe'?'dodge':['dodge','anchor','clutch'][pass%3];
    const goal=await page.evaluate(plan=>{
      const s=grimRun.scene.scenes[0],e=s.campaign.encounter,b=s.campaign.guardian;
      return e.world(b,plan==='clutch'?b.clutch:.42);
    },plan);
    if(!locked)await moveInArena(page,goal,keyboard);
    let opening;
    do{
      await untilBossPhase(page,'coil',260);
      const info=await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],e=s.campaign.encounter,b=s.campaign.guardian;
        const mark=e.world(b,b.mark),pod=e.world(b,b.pod),{left,right}=e.bounds(b);
        const choices=[mark-79,mark+79].filter(x=>x>=left&&x<=right);
        choices.sort((a,z)=>Math.abs(z-pod)-Math.abs(a-pod));
        return {goal:choices[0],x:s.player.x,loaded:!!e.target(),second:b.second};
      });
      assert.ok(info.loaded,'The painted knot can be shot after the web tightens');
      if(info.second)seen.add('second dive');
      if(plan==='anchor'){
        // An actual second pointer fires while the first holds Move.
        await moveInArena(page,info.x+1,keyboard,'crossbow');seen.add('anchor');
        if(onBolt){page=await onBolt();onBolt=null;}
      }else{
        assert.ok(Number.isFinite(info.goal),'There is a lane out of the committed dive');
        await moveInArena(page,info.goal,keyboard);
      }
      opening=await nextNestOpening(page);
      if(opening==='vault')await untilBossPhase(page,'coil');
    }while(opening==='vault');
    if(opening==='fall')break;
    const spot=await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],e=s.campaign.encounter,b=s.campaign.guardian;
      return {x:e.world(b,b.landing), bounds:e.bounds(b),player:s.player.x,crushed:b.crushed,severed:b.severed};
    });
    if(spot.crushed)seen.add('clutch');
    if(plan==='anchor')assert.ok(spot.severed,'The bolt broke the anchor and dropped the queen');
    let side=spot.player<spot.x?-1:1;
    if(spot.x+side*55<spot.bounds.left||spot.x+side*55>spot.bounds.right)side=-side;
    const stance=spot.x+side*43;
    await moveInArena(page,stance,keyboard);
    // Turn into the exposed breast. The swing must connect on either side.
    for(let swing=0;swing<(spot.crushed||spot.severed?2:1);swing++){
      const before=await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.hp);
      const player=await page.evaluate(()=>grimRun.scene.scenes[0].player.x);
      await moveInArena(page,player+(spot.x>player?1:-1),keyboard,'attack');
      await advance(page,'frames',26);
      const after=await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.hp);
      assert.equal(after,before-1,'A separate Scythe stroke connects with the exposed breast');
      if(!after)break;
    }
  }
  const end=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];return {hp:s.campaign.guardian.hp,phase:s.campaign.guardian.phase,player:s.player.hp};
  });
  assert.deepEqual(end,{hp:0,phase:'fall',player:startHP});
  return seen;
}

async function checkBroodContact(page) {
  const trials=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,e=c.encounter,p=s.player,base=c.guardian;
    const original={...p},damage=s.takeDamage,values={};
    try{
      for(const [name,fraction,sliding,height] of [
        ['under fangs',.50,false,0],['slide on mark',.50,true,0],
        ['clear left',.25,false,0],['clear right',.76,false,0],
        ['cocoon',.05,false,0],['jump over cocoon',.05,false,86]
      ]){
        const b=c.guardian={...base,pass:1,perch:.22,mark:.5,landing:.5,slant:true,pod:.05,phase:'dive',ms:0};
        p.x=e.world(b,fraction);p.y=s.terrain.anchorAt(p.x)-height;p.sliding=sliding;
        p.grounded=!height;p.invulMs=0;
        const hits=[];s.takeDamage=(n,source)=>hits.push(source);
        for(let i=0;i<28;i++)e.step(1000/30);
        values[name]=hits;
      }
    }finally{c.guardian=base;Object.assign(p,original);s.takeDamage=damage;}
    return {values,hard:c.hard};
  });
  assert.deepEqual(trials.values,{
    'under fangs':['Broodmother fangs'],'slide on mark':['Broodmother fangs'],
    'clear left':[],'clear right':[],'cocoon':trials.hard?['burst silk cocoon']:[],'jump over cocoon':[]
  });
}

async function broodRematches(browser,viewport) {
  const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const tap=id=>page.locator('#'+id).tap(),card=page.locator('#boss-grid [data-chapter=caves]');
  const attempt=()=>page.evaluate(()=>localStorage.getItem('grim-run-caves-attempt-v1'));
  try{
    await boot(page);await tap('home-enter-btn');await tap('bosses-btn');
    assert.equal(await card.innerText(),'???');await card.tap();assert(await page.locator('#boss-battle').isDisabled());
    await tap('boss-back');await tap('boss-back');
    await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
      cavesUnlocked:true,caves:{cleared:true,bonus:1,bonusTotal:4}})));
    await tap('campaign-btn');await tap('campaign-caves');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await advance(page,'frames',10);await tap('pause-btn');await tap('campaign-save-menu');
    const suspended=await attempt(),bank=(await wallet(page)).souls;
    await tap('bosses-btn');await card.tap();
    assert(await page.locator('#boss-hard').isDisabled());
    assert.match(await page.locator('#boss-figure .caves-portrait').evaluate(el=>getComputedStyle(el).backgroundImage),/brood-ambush-portrait/);
    for(const hard of [false,true]){
      if(hard){
        await page.evaluate(()=>{const k=GRIM_META.CAMPAIGN_PROGRESS,r=JSON.parse(localStorage.getItem(k));
          r.caves.hardCleared=true;localStorage.setItem(k,JSON.stringify(r));});
        await tap('boss-back');await card.tap();await page.locator('#boss-hard').check();
      }
      await tap('boss-battle');await page.waitForFunction(()=>{
        const s=grimRun.scene.scenes[0];return s.campaign.guardian?.silkArena&&s.textures.exists('brood-ambush');
      });
      await untilBossPhase(page,'coil',320);
      await checkBroodContact(page);
      assert(await page.locator('#crossbow-btn').isVisible());
      await checkArenaLayout(page);
      if(viewport.width===344){
        const pose=()=>page.evaluate(()=>{const s=grimRun.scene.scenes[0],b=s.campaign.guardian;
          return [b.phase,b.ms,b.mark,b.perch,s.campaign.encounter.playerFraction(b)];});
        const before=await pose();
        await page.setViewportSize({width:882,height:344});
        await page.waitForFunction(()=>grimRun.scene.scenes[0].width===882);
        const rotated=await pose();assert.deepEqual(rotated.slice(0,4),before.slice(0,4));
        assert.ok(Math.abs(rotated[4]-before[4])<.0001);
        await page.setViewportSize(viewport);await page.waitForFunction(()=>grimRun.scene.scenes[0].width===344);
      }
      const used=await defeatBroodmother(page,{keyboard:viewport.width>=1000,strategy:hard?'scythe':'mixed'});
      assert.ok(hard?used.has('second dive'):used.has('anchor')&&used.has('clutch'));
      await advance(page,'frames',70);await page.locator('#boss-result').getByText(/Victory/).waitFor();
      assert.equal(await attempt(),suspended);
      assert.equal((await wallet(page)).souls,bank);
    }
    await tap('boss-back');await tap('boss-back');await tap('campaign-btn');await tap('campaign-caves');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.deepEqual(comparable(JSON.parse(await attempt())),comparable(JSON.parse(suspended)));
    assert.deepEqual(errors,[]);
    console.log('Earned Broodmother rematches, arena controls, hit geometry and suspended Campaign passed',viewport,renderer);
  }finally{await ctx.close();}
}

// Captured during a real campaign on c6567ab, before the arena existed.
async function originalBroodSave(browser) {
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true});
  const page=await ctx.newPage(),fixture=require('./fixtures/caves-original-broodmother.json');
  try{
    await boot(page);
    await page.evaluate(data=>{
      localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({cavesUnlocked:true}));
      localStorage.setItem('grim-run-caves-attempt-v1',JSON.stringify(data));
    },fixture);
    await openChapters(page);await page.getByRole('button',{name:'RESUME CAVES'}).tap();await resume(page);
    assert.deepEqual(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian),fixture.world.guardian);
    assert.equal(await page.locator('#controls[data-arena]').count(),0);
    for(let round=0;round<3;round++){
      await untilBossPhase(page,'silk',990);await holdControl(page,'slide',45);
      if(round){await untilBossPhase(page,'rockWarning',880);await holdControl(page,'jump',39);}
      await untilBossPhase(page,'grounded',190);await page.locator('#attack-btn').tap();
      await untilBossPhase(page,round===2?'fall':'struck');
    }
    await advance(page,'frames',76);await page.getByText('CAVES CLEARED',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>localStorage.getItem('grim-run-caves-attempt-v1')),null);
    assert.equal((await wallet(page)).souls,3);
    console.log('Previous-release Broodmother resumed at the original silk tell and cleared for three Souls');
  }finally{await ctx.close();}
}

async function cavesClear(browser,viewport,seed){
  const ctx=await browser.newContext({viewport,hasTouch:true});
  const portrait=viewport.width<viewport.height;
  let page=await ctx.newPage();
  const attempt=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('grim-run-caves-attempt-v1')));
  async function restore(){
    const before=await attempt();
    await page.close();page=await ctx.newPage();await boot(page);await openChapters(page);
    await page.getByRole('button',{name:'RESUME CAVES'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.deepEqual(comparable(await attempt()),comparable(before));await resume(page);
  }
  async function approach(){
    await touchApproach(page);await page.locator('#vendor-intro-skip').tap();
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await touchApproach(page);
  }
  async function fight(reload){
    const seen=await defeatBroodmother(page,{onBolt:reload&&portrait?async()=>{
      assert.equal((await attempt()).world.bullets.at(-1).kind,'brood');
      await restore();return page;
    }:null});
    assert.ok(seen.has('anchor')&&seen.has('clutch'),'Both alternative counters work on this route');
  }
  try{
    url.searchParams.set('seed',String(seed));await boot(page);
    await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
      forest:{cleared:true},foothills:{cleared:true},foothillsUnlocked:true,tundraUnlocked:true})));
    await openChapters(page);assert.ok(await page.getByRole('button',{name:'CAVES · LOCKED'}).isDisabled());
    if(portrait){
      // Earn entry by playing the previous chapter and using its real victory screen.
      await page.getByRole('button',{name:'START TUNDRA'}).tap();
      await page.getByRole('button',{name:'SKIP',exact:true}).tap();await approach();
      await defeatFrostCrown(page);
      await advance(page,'frames',75);await page.getByRole('button',{name:'CHAPTERS',exact:true}).tap();
    }else{
      await page.evaluate(()=>{
        const r=JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS));
        Object.assign(r,{tundra:{cleared:true,bonusTotal:3},cavesUnlocked:true});
        localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify(r));
      });
      await boot(page);await openChapters(page);
    }
    await page.getByRole('button',{name:'START CAVES'}).tap();
    await page.getByText('BENEATH THE SILK',{exact:true}).waitFor();
    if(portrait)await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await expectScore(page,'descent');assert.ok(await audibleMusic(page));
    if(portrait)await page.evaluate(()=>{document.getElementById('mute-actions').click();});
    await touchApproach(page,46);assert.ok((await attempt()).world.player.spiderX>0);await restore();
    const warning=await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      return p.silkMs+(p.spiderX-p.x-38)/s.speed*1000;
    });
    assert.ok(warning>=950);await approach();
    const arrival=await attempt();assert.equal(arrival.world.guardian.phase,'arrival');
    assert.equal(arrival.world.player.hp,3);assert.ok(Object.values(arrival.run.runLoadout.levels).every(n=>!n));
    assert.deepEqual(await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];return [s.gunUnlocked,s.biomeBackdrops.caves.visible,s.hasTeleported];
    }),[true,true,false]);
    await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.encounter.art.sprite?.visible);
    await expectScore(page,'brood');assert.ok(await audibleMusic(page));
    await untilBossPhase(page,'stalk',100);await advance(page,'frames',1);await restore();
    await fight(true);
    const win=await attempt(),balance=(await wallet(page)).souls;
    assert.equal(win.world.player.hp,3);assert.ok(win.world.elapsed>=138&&win.world.elapsed<=199);
    await advance(page,'frames',76);await page.getByText('CAVES CLEARED',{exact:true}).waitFor();
    assert.equal((await wallet(page)).souls,balance+3);
    await page.getByRole('button',{name:'CHAPTERS',exact:true}).tap();
    assert.match(await page.locator('#campaign-detail').innerText(),/Crystals is unlocked/);
    await page.getByRole('button',{name:'REPLAY CAVES'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    console.log('Caves touch clear',seed,viewport,'seconds',win.world.elapsed.toFixed(2),
      'HP',win.world.player.hp,'silk warning to contact ms',Math.round(warning));
    // Try an early Cut on the first descent and a late one on the second.
    await advance(page,'meters',42);await page.locator('#attack-btn').tap();await advance(page,'meters',73);
    assert.equal((await attempt()).world.player.hp,2);
    await advance(page,'meters',161);await page.locator('#attack-btn').tap();
    assert.equal((await attempt()).world.player.hp,1);
    await advance(page,'meters',222);await advance(page,'frames',200);
    if(portrait){
      const before=(await wallet(page)).souls,id=(await attempt()).id;
      await page.locator('#revive-yes-btn').tap();await restore();
      assert.equal((await wallet(page)).souls,before-3);assert.equal((await attempt()).id,id);
      await advance(page,'frames',300);await approach();
      const bossHP=(await attempt()).world.player.hp;
      await untilBossPhase(page,'stalk',140);await page.locator('#crossbow-btn').tap();
      await untilBossPhase(page,'pinned',110);await advance(page,'frames',1); // Stay under the committed fangs.
      const missed=await attempt();assert.equal(missed.world.player.hp,bossHP-1);
      assert.equal(missed.world.guardian.hp,6);
      await untilBossPhase(page,'climb',180);await page.locator('#attack-btn').tap();
      assert.equal((await attempt()).world.guardian.hp,6);
      await fight(false);
      const beforeReward=(await wallet(page)).souls;
      await page.evaluate(()=>{
        const remove=Storage.prototype.removeItem;
        Storage.prototype.removeItem=function(k){if(k==='grim-run-caves-attempt-v1')throw Error('interrupted cleanup');return remove.call(this,k);};
      });
      await advance(page,'frames',76);await page.getByText('CAVES CLEAR PENDING',{exact:true}).waitFor();
      await boot(page);await openChapters(page);await page.getByRole('button',{name:'REPLAY CAVES'}).waitFor();
      assert.equal((await wallet(page)).souls,beforeReward+1);
      await boot(page);assert.equal((await wallet(page)).souls,beforeReward+1);
    }else{
      await page.evaluate(()=>{const m=GRIM_META.load();m.levels.deathDenied=1;m.equipped=['deathDenied'];GRIM_META.save(m);});
      await page.locator('#revive-no-btn').tap();assert.equal(await attempt(),null);
      await page.getByRole('button',{name:'RETRY CAVES'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const fresh=await attempt();assert.equal(fresh.world.distance,0);
      await page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.takeDamage(s.player.hp,'cave spider');});
      await advance(page,'frames',175);assert.ok((await attempt()).run.freeLifeUsed);
      await restore();assert.equal((await attempt()).id,fresh.id);
    }
  }finally{url.searchParams.set('seed','33');await ctx.close();}
}

async function finishRevival(page){
  await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0];
    for(let frame=0;frame<360&&s.state!=='playing';frame++)s.update(0,1000/60);
    if(s.state!=='playing')throw Error('Revival stopped in '+s.state);
  });
}

// Drive the mirrors with the same bow and Scythe buttons used in Campaign.
// Let every bolt, banked ray and swing reach its target through the live game.
async function defeatPrism(page,{route='mixed',keyboard=false,checkpoint}={}) {
  const seen=new Set();
  await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('prism-duel'));
  const press=name=>keyboard?page.keyboard.press(name==='attack'?'KeyA':'KeyF'):page.locator('#'+name+'-btn').tap();
  async function evade(){
    const wind=await untilBossPhase(page,'align',520);
    const pose=await page.evaluate(()=>{
      const e=grimRun.scene.scenes[0].campaign.encounter,b=e.campaign.guardian;
      return [e.art.body.frame.name,e.duration(b)];
    });
    assert.equal(pose[0],wind.high?'lift':'lower');
    seen.add(pose[0]);if(wind.inverted)seen.add('inverted');
    await untilBossPhase(page,'align',pose[1]-235);
    const action=pose[0]==='lift'?'slide':'jump',key=action==='slide'?'ArrowDown':'Space';
    if(keyboard){
      await page.keyboard.down(key);await advance(page,'frames',28);await page.keyboard.up(key);
    }else await holdControl(page,action,28);
    await untilBossPhase(page,'facet',255);
    return wind;
  }
  for(let round=0;round<7;round++){
    const b=await evade();
    const twin=route==='twin'||(route==='mixed'&&round%2===1);
    if(twin){
      const follow=await evade();
      assert(follow.twin);seen.add('double reflection');
    }else seen.add('single reflection');
    if(checkpoint && round===0){
      await press('attack');await advance(page,'frames',15);
      assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.hp),b.hp);
    }
    await press('crossbow');
    if(checkpoint && round===0){
      assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].bullets.at(-1)?.kind),'prism');
      page=await checkpoint();
    }
    const bank=await untilBossPhase(page,'return',160);
    assert.equal(bank.hp,b.hp,'A bolt turns the plate without damaging the shell');
    if(checkpoint && round===1)page=await checkpoint();
    const falling=await untilBossPhase(page,'expose');
    if(checkpoint && round===2){
      page=await checkpoint();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('prism-duel'));
    }
    const wick=()=>page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],art=s.campaign.encounter.art;
      s.drawScene();
      return [art.caption.text,art.heart.alpha];
    });
    assert.deepEqual(await wick(),['',.55],'the descending wick has no Cut signal');
    await untilBossPhase(page,'expose',380);
    assert.deepEqual(await wick(),[falling.cycle<2?'EXPOSED WICK · CUT':'',1]);
    await press('attack');
    const hp=Math.max(0,b.hp-(twin?2:1));
    const struck=await untilBossPhase(page,hp?'struck':'fall');
    assert.equal(struck.hp,hp);
    if(!hp)return seen;
  }
  throw Error('The Sentinel survived seven registered heart strikes.');
}

async function missPrismWindows(page) {
  await untilBossPhase(page,'align',110);await holdControl(page,'jump',6);
  let b=await untilBossPhase(page,'facet',200);
  assert.equal(b.playerHp,2,'An early jump lands before the low beam; a pulse hurts only once');
  b=await untilBossPhase(page,'align',1035);
  assert(b.twin&&b.high);await holdControl(page,'slide',29);
  // Fire so late that the bolt cannot reach this last facet before it closes.
  await untilBossPhase(page,'facet',1340);await page.locator('#crossbow-btn').tap();
  b=await untilBossPhase(page,'align',1050);
  assert.equal(b.cycle,1);assert.equal(b.hp,b.maxHp,'A stale bolt cannot turn a later mirror');
  await holdControl(page,'slide',33);await untilBossPhase(page,'facet',245);
  await page.locator('#crossbow-btn').tap();await untilBossPhase(page,'turn',100);
  await page.locator('#attack-btn').tap(); // The heart is still in the cage.
  b=await untilBossPhase(page,'align',120);
  assert.equal(b.cycle,2);assert.equal(b.hp,b.maxHp);assert.equal(b.playerHp,2);
}

async function prismRematches(browser,viewport) {
  const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  try{
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await boot(page);
    const tap=id=>page.locator('#'+id).tap(),card=page.locator('#boss-grid [data-chapter=crystals]');
    await tap('home-enter-btn');await tap('bosses-btn');
    assert.equal(await card.innerText(),'???');assert.equal(await card.locator('.crystals-portrait.silhouette').count(),1);
    await card.tap();assert(await page.locator('#boss-battle').isDisabled());
    await tap('boss-back');await tap('boss-back');
    await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
      caves:{cleared:true},crystalsUnlocked:true,crystals:{cleared:true,bonus:1,bonusTotal:4}
    })));
    await tap('campaign-btn');await tap('campaign-crystals');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await advance(page,'frames',10);await tap('pause-btn');await tap('campaign-save-menu');
    const attempt=()=>page.evaluate(()=>localStorage.getItem('grim-run-crystals-attempt-v1'));
    const suspended=await attempt(),bank=(await wallet(page)).souls;
    await tap('bosses-btn');await card.tap();assert(await page.locator('#boss-hard').isDisabled());
    assert.match(await page.locator('#boss-figure .crystals-portrait').evaluate(n=>getComputedStyle(n).backgroundImage),/prism-duel-portrait/);
    for(const hard of [false,true]){
      if(hard){
        await page.evaluate(()=>{const k=GRIM_META.CAMPAIGN_PROGRESS,r=JSON.parse(localStorage.getItem(k));
          r.crystals.hardCleared=true;localStorage.setItem(k,JSON.stringify(r));});
        await tap('boss-back');await card.tap();await page.locator('#boss-hard').check();
      }
      await tap('boss-battle');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign.guardian?.mirrorDuel);
      await checkOverhead(page,'crystals');
      if(viewport.width===344){
        await untilBossPhase(page,'align',800);
        const state=()=>page.evaluate(()=>({...grimRun.scene.scenes[0].campaign.guardian}));
        const before=await state();await page.setViewportSize({width:882,height:344});
        await page.waitForFunction(()=>grimRun.scene.scenes[0].width===882);
        assert.deepEqual(await state(),before);await page.setViewportSize(viewport);
        await page.waitForFunction(()=>grimRun.scene.scenes[0].width===344);
      }
      const misses=!hard&&viewport.width===680;
      if(misses)await missPrismWindows(page);
      const moves=await defeatPrism(page,{route:hard?'twin':'single',keyboard:viewport.width>=1000});
      assert(moves.has(hard?'double reflection':'single reflection'));
      if(hard)assert(moves.has('inverted')&&moves.has('lift')&&moves.has('lower'));
      assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.hp),misses?2:3);
      await advance(page,'frames',82);
      assert.equal(await page.locator('#boss-result').innerText(),(hard?'Hard':'Normal')+' · Victory');
      assert.equal(await attempt(),suspended);assert.equal((await wallet(page)).souls,bank);
    }
    await tap('boss-back');await tap('boss-back');await tap('campaign-btn');await tap('campaign-crystals');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.deepEqual(comparable(JSON.parse(await attempt())),comparable(JSON.parse(suspended)));
    assert.deepEqual(errors,[]);
    console.log('Prism Sentinel earned rematches, single and double banks, overhead clearance and Campaign return passed',viewport,renderer);
  }finally{await ctx.close();}
}

// Captured on the previous live release, 59b60b8, during its first low warning.
async function originalPrismSave(browser) {
  const fixture=require('./fixtures/crystals-original-sentinel.json');
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true});
  try{
    const page=await ctx.newPage();await boot(page);
    await page.evaluate(data=>{
      localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({caves:{cleared:true},crystalsUnlocked:true}));
      localStorage.setItem('grim-run-crystals-attempt-v1',JSON.stringify(data));
    },fixture);
    await openChapters(page);await page.locator('#campaign-crystals').tap();await resume(page);
    assert.deepEqual(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian),fixture.world.guardian);
    for(let i=0;i<3;i++){
      for(let j=0;j<(i===2?2:1);j++){
        const b=await untilBossPhase(page,'warning',1020);
        await holdControl(page,b.high?'slide':'jump',31);
      }
      await untilBossPhase(page,'open',140);await page.locator('#crossbow-btn').tap();
      await untilBossPhase(page,'broken',440);await page.locator('#attack-btn').tap();
      await untilBossPhase(page,i===2?'fall':'struck');
    }
    await advance(page,'frames',100);await playingStory(page,'ashlands-passage.webm');
    await page.locator('#forest-story-skip').tap();await page.getByText('CRYSTALS CLEARED',{exact:true}).waitFor();
    console.log('Prior-release Prism Sentinel save resumed and cleared.');
  }finally{await ctx.close();}
}

async function crystalsClear(browser,viewport,seed){
  const ctx=await browser.newContext({viewport,hasTouch:true}),portrait=viewport.width<viewport.height;
  let page=await ctx.newPage();
  const attempt=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('grim-run-crystals-attempt-v1')));
  async function restore(){
    const before=await attempt();await page.close();page=await ctx.newPage();
    await boot(page);await openChapters(page);await page.getByRole('button',{name:'RESUME CRYSTALS'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.deepEqual(comparable(await attempt()),comparable(before));await resume(page);
  }
  async function route(){
    await touchApproach(page);await page.locator('#vendor-intro-skip').tap();
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await touchApproach(page);
  }
  async function fight(checkResume){
    const moves=await defeatPrism(page,{checkpoint:checkResume?async()=>{await restore();return page;}:null});
    assert(moves.has('single reflection')&&moves.has('double reflection'));
  }
  try{
    url.searchParams.set('seed',String(seed));await boot(page);
    await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
      forest:{cleared:true},foothills:{cleared:true},tundra:{cleared:true},foothillsUnlocked:true,tundraUnlocked:true,cavesUnlocked:true})));
    await openChapters(page);assert.ok(await page.getByRole('button',{name:'CRYSTALS · LOCKED'}).isDisabled());
    if(portrait){
      await page.getByRole('button',{name:'START CAVES'}).tap();await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await route();
      await defeatBroodmother(page);
      await advance(page,'frames',76);await page.getByRole('button',{name:'CHAPTERS',exact:true}).tap();
    }else{
      await page.evaluate(()=>{
        const r=JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS));
        r.caves={cleared:true,bonusTotal:3};r.crystalsUnlocked=true;
        localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify(r));
      });
      await boot(page);await openChapters(page);
    }
    await page.getByRole('button',{name:'START CRYSTALS'}).tap();
    await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await expectScore(page,'gallery');assert.ok(await audibleMusic(page));
    await touchApproach(page,58);
    assert.equal((await attempt()).world.player.prismPhase,'warning');await restore();
    await route();
    const arrival=await attempt();
    assert.ok(Object.values(arrival.run.runLoadout.levels).every(n=>!n));assert.equal(arrival.world.player.hp,3);
    assert.deepEqual(await page.evaluate(()=>{const s=grimRun.scene.scenes[0];
      return [s.gunUnlocked,s.biomeBackdrops.crystals.visible,s.hasTeleported];}),[true,true,false]);
    await expectScore(page,'sentinel');assert.ok(await audibleMusic(page));
    await fight(true);const win=await attempt(),balance=(await wallet(page)).souls;
    assert.equal(win.world.player.hp,3);assert.ok(win.world.elapsed>=152&&win.world.elapsed<=214,String(win.world.elapsed));
    await advance(page,'frames',100);await playingStory(page,'ashlands-passage.webm');
    await page.locator('#forest-story-skip').tap();await page.getByText('CRYSTALS CLEARED',{exact:true}).waitFor();
    assert.equal((await wallet(page)).souls,balance+3);
    await page.getByRole('button',{name:'CHAPTERS',exact:true}).tap();
    assert.match(await page.locator('#campaign-detail').innerText(),/Ashlands is unlocked/);
    await page.getByRole('button',{name:'START ASHLANDS'}).tap();
    await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await page.locator('#pause-btn').tap();await page.locator('#campaign-save-menu').tap();
    await page.locator('#campaign-btn').tap();
    await page.getByRole('button',{name:'REPLAY CRYSTALS'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    console.log('Crystals touch clear',viewport,seed,'seconds',win.world.elapsed.toFixed(2),'HP',win.world.player.hp);
    // Jump too early, withhold the shot, then press Slide after the next beam hits.
    await advance(page,'meters',53);await holdControl(page,'jump',45);await advance(page,'meters',100);
    assert.equal((await attempt()).world.player.hp,2);
    await advance(page,'meters',170);await holdControl(page,'slide',8);assert.equal((await attempt()).world.player.hp,1);
    await advance(page,'meters',235);await advance(page,'frames',228);
    assert.equal((await attempt()).mode,'revive');
    if(portrait){
      const before=(await wallet(page)).souls,id=(await attempt()).id;
      await page.locator('#revive-yes-btn').tap();await restore();
      assert.equal((await wallet(page)).souls,before-3);assert.equal((await attempt()).id,id);
      await finishRevival(page);
      await route();await fight(false);
      const beforeReward=(await wallet(page)).souls;
      await page.evaluate(()=>{
        const remove=Storage.prototype.removeItem;
        Storage.prototype.removeItem=function(k){if(k==='grim-run-crystals-attempt-v1')throw Error('interrupted cleanup');return remove.call(this,k);};
      });
      await advance(page,'frames',100);await page.getByText('CRYSTALS CLEAR PENDING',{exact:true}).waitFor();
      await boot(page);await openChapters(page);await page.getByRole('button',{name:'REPLAY CRYSTALS'}).waitFor();
      assert.equal((await wallet(page)).souls,beforeReward+1);await boot(page);assert.equal((await wallet(page)).souls,beforeReward+1);
    }else{
      await page.evaluate(()=>{const m=GRIM_META.load();m.levels.deathDenied=1;m.equipped=['deathDenied'];GRIM_META.save(m);});
      await page.locator('#revive-no-btn').tap();assert.equal(await attempt(),null);
      await page.getByRole('button',{name:'RETRY CRYSTALS'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const fresh=await attempt();assert.equal(fresh.world.distance,0);
      await page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.takeDamage(s.player.hp,'prism beam');});
      await advance(page,'frames',175);assert.ok((await attempt()).run.freeLifeUsed);
      await restore();assert.equal((await attempt()).id,fresh.id);
    }
  }finally{url.searchParams.set('seed','33');await ctx.close();}
}

// Move and attack with two independent pointers. Shooting pins the Keeper
// where the coal was hit; catching it at a grate earns a two-point cut.
async function defeatCinder(page,{keyboard=false,scytheOnly=false,checkpoint}={}) {
  const seen=new Set(), startHP=await page.evaluate(()=>grimRun.scene.scenes[0].player.hp);
  const press=name=>keyboard?page.keyboard.press(name==='crossbow'?'f':'a'):page.locator('#'+name+'-btn').tap();
  const save=async stage=>{if(checkpoint)page=await checkpoint(stage);};
  async function stance(x){
    const spot=await page.evaluate(x=>{
      const s=grimRun.scene.scenes[0],e=s.campaign.encounter,b=s.campaign.guardian,{left,right}=e.bounds(b);
      const choices=[x-48,x+48].filter(goal=>goal>left+4&&goal<right-4);
      choices.sort((a,z)=>Math.abs(a-s.player.x)-Math.abs(z-s.player.x));
      return choices[0];
    },x);
    assert.ok(Number.isFinite(spot));
    await moveInArena(page,spot,keyboard);
  }
  async function cutAt(x) {
    const pos=await page.evaluate(()=>grimRun.scene.scenes[0].player.x);
    await moveInArena(page,pos+Math.sign(x-pos)*2,keyboard,'attack');
    await advance(page,'frames',22);
  }
  for(let i=0;i<12;i++){
    if(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.phase==='fall'))break;
    const b=await untilBossPhase(page,'stoke');
    const plan=scytheOnly?['catch','jump'][i%2]:['bolt','catch','jump','catch'][i%4];
    if(b.hot>=0)seen.add('hot hearth');
    if(b.via>=0)seen.add('bank');
    const dest=await page.evaluate(()=>{const c=grimRun.scene.scenes[0].campaign;return c.encounter.hearth(c.guardian,c.guardian.destination);});
    // Leave last turn's smoldering grate during the physical wind-up.
    if(plan==='catch')await stance(dest);
    else await moveInArena(page,dest,keyboard);
    if(plan==='bolt'){
      await untilBossPhase(page,'carry',260);
      await press('crossbow');
      await save('bolt');
      const open=await untilBossPhase(page,'open');
      assert.ok(open.quenched);
      await save('open');
      const x=await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.art.body.x);
      await stance(x);await cutAt(x);
    }else if(plan==='catch'){
      await untilBossPhase(page,'latch',100);
      await cutAt(dest);
    }else{
      const span=await page.evaluate(()=>{const c=grimRun.scene.scenes[0].campaign;return c.encounter.duration({...c.guardian,phase:'latch'});});
      await untilBossPhase(page,'latch',span-185);
      if(keyboard){await page.keyboard.down('ArrowUp');await advance(page,'frames',34);await page.keyboard.up('ArrowUp');}
      else await holdControl(page,'jump',34);
      await untilBossPhase(page,'open');
      const x=await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.art.body.x);
      await stance(x);await cutAt(x);
    }
    const end=await page.evaluate(()=>{const s=grimRun.scene.scenes[0];return [s.campaign.guardian.hp,s.player.hp,s.campaign.guardian.phase];});
    assert.equal(end[0],Math.max(0,b.hp-(plan==='catch'?2:1)),'real '+plan+' counter on pass '+b.cycle+' in '+end[2]);
    assert.equal(end[1],startHP,'undamaged '+plan+' on pass '+b.cycle);
    seen.add(plan);
  }
  assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.hp),0);
  return seen;
}

async function missCinderOpening(page,hard) {
  const initial=await untilBossPhase(page,'stoke');
  const dest=await page.evaluate(()=>{const c=grimRun.scene.scenes[0].campaign;
    return c.encounter.hearth(c.guardian,c.guardian.destination);});
  await moveInArena(page,dest);
  // One jump rises before the blast; the other has already landed on the grate.
  await untilBossPhase(page,'latch',hard?520:65);
  const cue=()=>page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.art.caption.text);
  assert.match(await cue(),/CUT THE COAL.*OR JUMP/);
  await holdControl(page,'jump',hard?34:12);
  if(!hard){
    await untilBossPhase(page,'blast',100);await holdControl(page,'jump',0);
  }
  const open=await untilBossPhase(page,'open');
  assert.equal(open.playerHp,initial.playerHp-(hard?0:1));
  assert.equal(open.hp,initial.hp);
  await page.locator('#crossbow-btn').tap(); // The ember has gone; this is a free bolt.
  const next=await untilBossPhase(page,'stoke');
  assert.equal(next.hp,initial.hp);
  if(hard){
    assert.equal(next.hot,initial.destination);
    assert.equal(await cue(),'MOVE OFF THE HOT GRATE');
    assert.equal(next.playerHp,initial.playerHp,'the warming grate gives time to leave');
    const burned=await untilBossPhase(page,'carry',240);
    assert(burned.hotHit);assert.equal(burned.playerHp,initial.playerHp-1);
    const following=await untilBossPhase(page,'stoke');
    assert.equal(following.playerHp,burned.playerHp,'one burn and a safe next decision');
  }
}

async function cinderRematches(browser,viewport) {
  const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const tap=id=>page.locator('#'+id).tap(),card=page.locator('#boss-grid [data-chapter=ashlands]');
  const attempt=()=>page.evaluate(()=>localStorage.getItem('grim-run-ashlands-attempt-v1'));
  try{
    await boot(page);await tap('home-enter-btn');await tap('bosses-btn');await card.tap();
    assert.equal(await page.locator('#boss-title').innerText(),'???');
    assert.ok(await page.locator('#boss-figure .ashlands-portrait.silhouette').count());
    assert(await page.locator('#boss-battle').isDisabled());
    await tap('boss-back');await tap('boss-back');
    await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
      crystals:{cleared:true},ashlands:{cleared:true,bonus:1,bonusTotal:4}})));
    await tap('campaign-btn');await tap('campaign-ashlands');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await advance(page,'frames',10);await tap('pause-btn');await tap('campaign-save-menu');
    const suspended=await attempt(),bank=(await wallet(page)).souls;
    await tap('bosses-btn');await card.tap();assert(await page.locator('#boss-hard').isDisabled());
    assert.match(await page.locator('#boss-figure .ashlands-portrait').evaluate(n=>getComputedStyle(n).backgroundImage),/cinder-hearth-portrait/);
    for(const hard of [false,true]){
      if(hard){
        await page.evaluate(()=>{const k=GRIM_META.CAMPAIGN_PROGRESS,r=JSON.parse(localStorage.getItem(k));
          r.ashlands.hardCleared=true;localStorage.setItem(k,JSON.stringify(r));});
        await tap('boss-back');await card.tap();await page.locator('#boss-hard').check();
      }
      await tap('boss-battle');await page.waitForFunction(()=>{const s=grimRun.scene.scenes[0];
        return s.campaign.guardian?.hearthHunt&&s.textures.exists('cinder-hearth')&&s.textures.exists('cinder-furnace');});
      await untilBossPhase(page,'stoke',80);
      assert(await page.locator('#crossbow-btn').isVisible());
      await checkArenaLayout(page);
      if(viewport.width===344){
        const pose=()=>page.evaluate(()=>{const s=grimRun.scene.scenes[0],b=s.campaign.guardian;
          return [b.phase,b.ms,b.destination,b.source,s.campaign.encounter.fraction(b,s.player.x)];});
        await moveInArena(page,await page.evaluate(()=>grimRun.scene.scenes[0].player.x+18));
        const old=await pose();await page.setViewportSize({width:882,height:344});
        await page.waitForFunction(()=>grimRun.scene.scenes[0].width===882);
        const now=await pose();assert.deepEqual(old.slice(0,4),now.slice(0,4));assert(Math.abs(old[4]-now[4])<.0001);
        await page.setViewportSize(viewport);await page.waitForFunction(()=>grimRun.scene.scenes[0].width===344);
      }
      if(viewport.width===680)await missCinderOpening(page,hard);
      const moves=await defeatCinder(page,{keyboard:viewport.width>=1000,scytheOnly:hard});
      assert(moves.has('catch')&&moves.has('jump'));assert(hard?moves.has('hot hearth')&&moves.has('bank'):moves.has('bolt'));
      await advance(page,'frames',80);
      assert.equal(await page.locator('#boss-result').innerText(),(hard?'Hard':'Normal')+' · Victory');
      assert.equal(await attempt(),suspended);assert.equal((await wallet(page)).souls,bank);
    }
    await tap('boss-back');await tap('boss-back');await tap('campaign-btn');await tap('campaign-ashlands');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.deepEqual(comparable(JSON.parse(await attempt())),comparable(JSON.parse(suspended)));
    assert.deepEqual(errors,[]);
    console.log('Cinder Keeper earned rematches, three counters, touch targets and suspended Campaign passed',viewport,renderer);
  }finally{await ctx.close();}
}

// Captured on e8f4308 with a physical Crossbow input and the first bolt in flight.
async function originalCinderSave(browser) {
  const fixture=require('./fixtures/ashlands-original-keeper.json');
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true});
  try{
    const page=await ctx.newPage();await boot(page);
    await page.evaluate(data=>{
      localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({crystals:{cleared:true}}));
      localStorage.setItem('grim-run-ashlands-attempt-v1',JSON.stringify(data));
    },fixture);
    await openChapters(page);await page.locator('#campaign-ashlands').tap();await resume(page);
    assert.deepEqual(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian),fixture.world.guardian);
    for(let i=0;i<3;i++){
      if(i){await untilBossPhase(page,'travel',300);await page.locator('#crossbow-btn').tap();}
      await untilBossPhase(page,'stunned',340);await page.locator('#attack-btn').tap();
      await untilBossPhase(page,i===2?'fall':'struck');
    }
    await advance(page,'frames',100);await playingStory(page,'lava-passage.webm');
    await page.locator('#forest-story-skip').tap();await page.getByText('ASHLANDS CLEARED',{exact:true}).waitFor();
    assert.equal((await wallet(page)).ashlandsBonusBanked,3);
    console.log('Prior-release Ashlands attempt resumed with its bolt in flight and settled its first clear.');
  }finally{await ctx.close();}
}

async function ashlandsClear(browser,viewport,seed){
  const portrait=viewport.height>viewport.width;
  const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  let page=await ctx.newPage();
  const attempt=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('grim-run-ashlands-attempt-v1')));
  async function restore(){
    const before=await attempt();await page.close();page=await ctx.newPage();
    await boot(page);await openChapters(page);await page.getByRole('button',{name:'RESUME ASHLANDS'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.deepEqual(comparable(await attempt()),comparable(before));await resume(page);
  }
  async function route(){
    await touchApproach(page);await page.locator('#vendor-intro-skip').tap();
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await touchApproach(page);
  }
  async function fight(interrupt){
    const restored=new Set();
    const seen=await defeatCinder(page,{checkpoint:async stage=>{
      if(interrupt&&!restored.has(stage)){
        if(stage==='bolt')assert.equal((await attempt()).world.bullets.at(-1).kind,'ember');
        await restore();restored.add(stage);
      }
      return page;
    }});
    assert(seen.has('bolt')&&seen.has('jump')&&seen.has('catch'));
  }
  try{
    url.searchParams.set('seed',String(seed));await boot(page);
    await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({crystalsUnlocked:true})));
    await openChapters(page);assert.ok(await page.getByRole('button',{name:'ASHLANDS · LOCKED'}).isDisabled());
    await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({crystals:{cleared:true}})));
    await boot(page);await openChapters(page);await page.getByRole('button',{name:'START ASHLANDS'}).tap();
    await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await expectScore(page,'march');assert.ok(await audibleMusic(page));
    await touchApproach(page,58);assert.equal((await attempt()).world.player.ashPhase,'travel');await restore();
    await route();const arrival=await attempt();
    assert.ok(Object.values(arrival.run.runLoadout.levels).every(n=>!n));assert.equal(arrival.world.player.hp,3);
    assert.deepEqual(await page.evaluate(()=>{const s=grimRun.scene.scenes[0];
      return [s.gunUnlocked,s.biomeBackdrops.ashlands.visible,s.hasTeleported];}),[true,true,false]);
    await expectScore(page,'keeper');assert.ok(await audibleMusic(page));
    await page.waitForFunction(()=>grimRun.scene.scenes[0].textures.exists('cinder-hearth'));
    if(!portrait){
      await page.locator('#pause-btn').tap();await page.locator('#mute-music').check();
      await page.locator('#mute-actions').check();await resume(page);
    }
    await fight(true);const win=await attempt(),balance=(await wallet(page)).souls;
    assert.equal(win.world.player.hp,3);assert.ok(win.world.elapsed>=152&&win.world.elapsed<=214,String(win.world.elapsed));
    await advance(page,'frames',100);await playingStory(page,'lava-passage.webm');
    await page.locator('#forest-story-skip').tap();await page.getByText('ASHLANDS CLEARED',{exact:true}).waitFor();
    assert.equal((await wallet(page)).souls,balance+3);
    await page.getByRole('button',{name:'CHAPTERS',exact:true}).tap();
    assert.match(await page.locator('#campaign-detail').innerText(),/Lava is unlocked/);
    await page.getByRole('button',{name:'REPLAY ASHLANDS'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    console.log('Ashlands touch clear',viewport,seed,'seconds',win.world.elapsed.toFixed(2),'HP',win.world.player.hp);
    // An early tap lands before the first eruption. A late jump cannot undo the second.
    await advance(page,'meters',52);await holdControl(page,'jump',6);await advance(page,'meters',106);
    assert.equal((await attempt()).world.player.hp,2);
    await advance(page,'meters',208);await holdControl(page,'jump',4);assert.equal((await attempt()).world.player.hp,1);
    await advance(page,'meters',263);await advance(page,'frames',280);
    assert.equal((await attempt()).mode,'revive');
    if(portrait){
      const before=(await wallet(page)).souls,id=(await attempt()).id;
      await page.locator('#revive-yes-btn').tap();await restore();
      assert.equal((await wallet(page)).souls,before-3);assert.equal((await attempt()).id,id);
      await finishRevival(page);await route();await fight(false);
      const beforeReward=(await wallet(page)).souls;
      await page.evaluate(()=>{
        const remove=Storage.prototype.removeItem;
        Storage.prototype.removeItem=function(key){if(key==='grim-run-ashlands-attempt-v1')throw Error('interrupted cleanup');return remove.call(this,key);};
      });
      await advance(page,'frames',100);await page.getByText('ASHLANDS CLEAR PENDING',{exact:true}).waitFor();
      await boot(page);await openChapters(page);await page.getByRole('button',{name:'REPLAY ASHLANDS'}).waitFor();
      assert.equal((await wallet(page)).souls,beforeReward+1);await boot(page);assert.equal((await wallet(page)).souls,beforeReward+1);
    }else{
      await page.evaluate(()=>{const m=GRIM_META.load();m.levels.deathDenied=1;m.equipped=['deathDenied'];GRIM_META.save(m);});
      await page.locator('#revive-no-btn').tap();assert.equal(await attempt(),null);
      await page.getByRole('button',{name:'RETRY ASHLANDS'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const fresh=await attempt();assert.equal(fresh.world.distance,0);
      await page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.takeDamage(s.player.hp,'wraith eruption');});
      await advance(page,'frames',175);assert.ok((await attempt()).run.freeLifeUsed);await restore();
      assert.equal((await attempt()).id,fresh.id);
    }
  }finally{url.searchParams.set('seed','33');await ctx.close();}
}

async function basaltPosition(page,goal) {
  return page.evaluate(goal=>{
    const s=grimRun.scene.scenes[0],draw=s.drawScene;
    s.drawScene=()=>{};
    try{
      for(let i=0;i<720;i++){
        const b=s.campaign.guardian,p=s.player;
        if(!b||s.state!=='playing')break;
        const atGap=b.phase==='break'&&p.grounded&&b.left-p.x<=43&&p.x<b.left;
        const atHand=b.phase==='bridge'&&!b.boarded&&p.grounded&&b.handX-p.x<=49;
        const onBridge=b.phase==='bridge'&&b.onArm&&p.grounded;
        if((goal==='gap'&&atGap)||(goal==='hand'&&atHand)||(goal==='aboard'&&onBridge)||
           (goal==='joint'&&onBridge&&b.elbowX-p.x<=28&&p.x<b.elbowX)||
           (goal==='shoulder'&&onBridge&&p.x>=b.elbowX+(b.hinge?46:14)))
          return {...b,pY:p.y,armY:s.campaign.encounter.armY(p.x),playerHp:p.hp};
        s.update(0,1000/60);
      }
      throw Error('Missed Basalt '+goal+' in '+JSON.stringify(s.campaign.guardian));
    }finally{s.drawScene=draw;s.drawScene();}
  },goal);
}

async function defeatBasalt(page,{keyboard=false,checkpoint}={}) {
  const moves=new Set();
  async function jump(frames){
    if(!keyboard)return holdControl(page,'jump',frames);
    await page.keyboard.down('Space');await advance(page,'frames',frames);await page.keyboard.up('Space');
  }
  const playerHp=await page.evaluate(()=>grimRun.scene.scenes[0].player.hp);
  for(let round=0;round<6;round++){
    const b=await basaltPosition(page,'gap');
    await jump(32);
    if(b.double){
      const next=await basaltPosition(page,'gap');assert.equal(next.slab,1);await jump(32);moves.add('pair');
    }
    await basaltPosition(page,'hand');await jump(32);
    const landing=await basaltPosition(page,'aboard');
    assert.ok(Math.abs(landing.pY-landing.armY)<1,'the top of the visible arm carries the player');
    const bootOffset=await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],body=s.motionArt.body[0];
      return body.visible ? body.y-s.campaign.encounter.armY(s.player.x) : null;
    });
    assert(bootOffset!==null&&Math.abs(bootOffset)<=12,'the painted Reaper lands on the arm with the collider');
    if(checkpoint)page=await checkpoint('aboard',round,page);
    const quick=round===0;
    if(!quick){
      if(b.hinge){
        await basaltPosition(page,'joint');await jump(5);moves.add('hinge');
      }
      await basaltPosition(page,'shoulder');
      if(checkpoint)page=await checkpoint('shoulder',round,page);
    }
    if(keyboard)await page.keyboard.press('a');else await page.locator('#attack-btn').tap();
    const hp=Math.max(0,b.hp-(quick?1:2));
    const hit=await untilBossPhase(page,hp?'struck':'fall');
    assert.equal(hit.hp,hp);assert.equal(hit.playerHp,playerHp);
    assert.equal(hit.hitPart,quick?'elbow':'shoulder');moves.add(hit.hitPart);
    if(!hp)return moves;
  }
  throw Error('Basalt did not fall');
}

async function basaltRematches(browser,viewport) {
  const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const tap=id=>page.locator('#'+id).tap(),card=page.locator('#boss-grid [data-chapter=lava]');
  const attempt=()=>page.evaluate(()=>localStorage.getItem('grim-run-lava-attempt-v1'));
  try{
    await boot(page);await tap('home-enter-btn');await tap('bosses-btn');await card.tap();
    assert.ok(await page.locator('#boss-figure .lava-portrait.silhouette').count());
    assert.equal(await page.locator('#boss-title').innerText(),'???');assert(await page.locator('#boss-battle').isDisabled());
    await tap('boss-back');await tap('boss-back');
    await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
      ashlands:{cleared:true},lava:{cleared:true,bonus:1,bonusTotal:4}})));
    await tap('campaign-btn');await tap('campaign-lava');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await advance(page,'frames',10);await tap('pause-btn');await tap('campaign-save-menu');
    const suspended=await attempt(),bank=(await wallet(page)).souls;
    await tap('bosses-btn');await card.tap();assert(await page.locator('#boss-hard').isDisabled());
    assert.match(await page.locator('#boss-figure .lava-portrait').evaluate(n=>getComputedStyle(n).backgroundImage),/basalt-causeway-portrait/);
    for(const hard of [false,true]){
      if(hard){
        await page.evaluate(()=>{const k=GRIM_META.CAMPAIGN_PROGRESS,r=JSON.parse(localStorage.getItem(k));
          r.lava.hardCleared=true;localStorage.setItem(k,JSON.stringify(r));});
        await tap('boss-back');await card.tap();await page.locator('#boss-hard').check();
      }
      await tap('boss-battle');
      await page.waitForFunction(()=>{const s=grimRun.scene.scenes[0];
        return s.campaign.guardian?.causeway&&['basalt-causeway','basalt-bridge-arm','basalt-river','basalt-viaduct'].every(k=>s.textures.exists(k));});
      assert.ok(await page.evaluate(()=>['jump','attack','slide','crossbow'].every(id=>{
        const el=document.getElementById(id+'-btn'),r=el.getBoundingClientRect();
        return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===el;})));
      if(viewport.width===680&&!hard){
        // Walking into the break costs one heart. A missed boarding jump and
        // a cut from beneath the painted arm cost nothing and do no boss damage.
        const miss=await untilBossPhase(page,'rescue');assert.equal(miss.playerHp,2);
        await basaltPosition(page,'gap');await holdControl(page,'jump',32);await basaltPosition(page,'hand');
        await tap('attack-btn');const missed=await untilBossPhase(page,'recover');
        assert.equal(missed.hp,missed.maxHp);assert.equal(missed.playerHp,2);assert.equal(missed.boarded,false);
      }
      const moves=await defeatBasalt(page,{keyboard:viewport.width>=1000,checkpoint:async(stage,round)=>{
        if(viewport.width===344&&stage==='aboard'&&round===1){
          const state=()=>page.evaluate(()=>{const s=grimRun.scene.scenes[0],b=s.campaign.guardian;
            return [b.phase,b.ms,b.handX,b.elbowX,b.onArm,s.player.y-s.campaign.encounter.armY(s.player.x)];});
          const before=await state();await page.setViewportSize({width:882,height:344});
          await page.waitForFunction(()=>grimRun.scene.scenes[0].width===882);assert.deepEqual(await state(),before);
          await page.setViewportSize(viewport);await page.waitForFunction(()=>grimRun.scene.scenes[0].width===344);
          assert.deepEqual(await state(),before);
        }
        return page;
      }});
      assert(moves.has('elbow')&&moves.has('shoulder'));if(hard)assert(moves.has('hinge')&&moves.has('pair'));
      await advance(page,'frames',90);assert.equal(await page.locator('#boss-result').innerText(),(hard?'Hard':'Normal')+' · Victory');
      assert.equal(await attempt(),suspended);assert.equal((await wallet(page)).souls,bank);
    }
    await tap('boss-back');await tap('boss-back');await tap('campaign-btn');await tap('campaign-lava');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.deepEqual(comparable(JSON.parse(await attempt())),comparable(JSON.parse(suspended)));assert.deepEqual(errors,[]);
    console.log('Basalt Colossus earned rematches, boarding, both targets and Campaign isolation passed',viewport,renderer);
  }finally{await ctx.close();}
}

// The original game generated this save at its first exposed wrist on v0.19.27.
async function originalBasaltSave(browser) {
  const fixture=require('./fixtures/lava-original-colossus.json');
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true});
  try{
    const page=await ctx.newPage();await boot(page);
    await page.evaluate(d=>{
      localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({ashlands:{cleared:true}}));
      localStorage.setItem('grim-run-lava-attempt-v1',JSON.stringify(d));
    },fixture);
    await openChapters(page);await page.locator('#campaign-lava').tap();await resume(page);
    assert.deepEqual(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian),fixture.world.guardian);
    for(let i=0;i<3;i++){
      if(i){await untilBossPhase(page,'split',115);await holdControl(page,'jump',32);}
      await untilBossPhase(page,'exposed',210);await page.locator('#attack-btn').tap();await untilBossPhase(page,i===2?'fall':'struck');
    }
    await advance(page,'frames',100);await playingStory(page,'final-realm-passage.webm');
    await page.locator('#forest-story-skip').tap();await page.getByText('LAVA CLEARED',{exact:true}).waitFor();
    assert.equal((await wallet(page)).lavaBonusBanked,3);console.log('The v0.19.27 Lava save finished its original fight.');
  }finally{await ctx.close();}
}

async function lavaClear(browser,viewport,seed){
  const portrait=viewport.height>viewport.width;
  const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  const errors=[];
  ctx.on('page',opened=>opened.on('pageerror',error=>errors.push(error.message)));
  let page=await ctx.newPage();
  const attempt=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('grim-run-lava-attempt-v1')));
  async function restore(){
    const before=await attempt();await page.close();page=await ctx.newPage();
    await boot(page);await openChapters(page);await page.getByRole('button',{name:'RESUME LAVA'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.deepEqual(comparable(await attempt()),comparable(before));await resume(page);
  }
  async function route(){
    await touchApproach(page);await page.locator('#vendor-intro-skip').tap();
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await touchApproach(page);
  }
  async function fight(interrupt){
    const moves=await defeatBasalt(page,{checkpoint:async(stage,round)=>{
      if(interrupt&&round===1&&stage==='aboard')await restore();
      return page;
    }});
    assert(moves.has('elbow')&&moves.has('shoulder'));
  }
  try{
    url.searchParams.set('seed',String(seed));await boot(page);
    await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({ashlandsUnlocked:true})));
    await openChapters(page);assert.ok(await page.getByRole('button',{name:'LAVA · LOCKED'}).isDisabled());
    await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({ashlands:{cleared:true}})));
    await boot(page);await openChapters(page);await page.getByRole('button',{name:'START LAVA'}).tap();
    await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await expectScore(page,'causeway');assert.ok(await audibleMusic(page));
    await advance(page,'meters',49);await restore();
    await route();const arrival=await attempt();
    assert.equal(arrival.world.player.hp,3);
    assert.ok(Object.values(arrival.run.runLoadout.levels).every(n=>!n));
    assert.deepEqual(await page.evaluate(()=>{const s=grimRun.scene.scenes[0];
      return [s.gunUnlocked,s.biomeBackdrops.lava?.visible,s.hasTeleported];}),[true,true,false]);
    await expectScore(page,'colossus');assert.ok(await audibleMusic(page));
    assert.ok(await page.evaluate(()=>grimRun.scene.scenes[0].textures.exists('basalt-causeway')));
    if(!portrait){
      await page.locator('#pause-btn').tap();await page.locator('#mute-music').check();
      await page.locator('#mute-actions').check();await resume(page);
    }
    await fight(true);
    const win=await attempt(),before=(await wallet(page)).souls;
    assert.equal(win.world.player.hp,3);assert.ok(win.world.elapsed>=161&&win.world.elapsed<=223,String(win.world.elapsed));
    console.log('Lava touch clear',viewport,seed,'seconds',win.world.elapsed.toFixed(2),'HP',win.world.player.hp);
    await advance(page,'frames',100);await playingStory(page,'final-realm-passage.webm');
    await page.locator('#forest-story-skip').tap();await page.getByText('LAVA CLEARED',{exact:true}).waitFor();
    assert.equal((await wallet(page)).souls,before+3);
    await page.getByRole('button',{name:'CHAPTERS',exact:true}).tap();
    assert.match(await page.locator('#campaign-detail').innerText(),/The Last Gate is unlocked/);
    assert.ok(await page.getByRole('button',{name:'START THE LAST GATE'}).isEnabled());
    await page.getByRole('button',{name:'REPLAY LAVA'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    // A short early jump lands before the crust. A jump after the fall cannot
    // refund the hit. A missed third jump/rock uses ordinary revival rules.
    await advance(page,'meters',35);await holdControl(page,'jump',5);
    await advance(page,'frames',145);
    assert.equal((await attempt()).world.player.hp,2);
    await finishRevival(page);
    await advance(page,'meters',169);await page.locator('#jump-btn').tap();
    await advance(page,'frames',65);assert.equal((await attempt()).world.player.hp,1);
    await finishRevival(page);
    await advance(page,'meters',246);await advance(page,'frames',275);
    assert.equal((await attempt()).mode,'revive');
    if(portrait){
      const bank=(await wallet(page)).souls,id=(await attempt()).id;
      await page.locator('#revive-yes-btn').tap();await restore();
      assert.equal((await wallet(page)).souls,bank-3);assert.equal((await attempt()).id,id);
      await finishRevival(page);await route();
      // The boss keeps its armour if the player walks into the split.
      await untilBossPhase(page,'break');await untilBossPhase(page,'rescue');
      assert.ok((await attempt()).world.guardian.missed);
      await fight(false);const reward=(await wallet(page)).souls;
      await page.evaluate(()=>{
        const remove=Storage.prototype.removeItem;
        Storage.prototype.removeItem=function(key){if(key==='grim-run-lava-attempt-v1')throw Error('interrupted cleanup');return remove.call(this,key);};
      });
      await advance(page,'frames',100);await page.getByText('LAVA CLEAR PENDING',{exact:true}).waitFor();
      await boot(page);await openChapters(page);await page.getByRole('button',{name:'REPLAY LAVA'}).waitFor();
      assert.equal((await wallet(page)).souls,reward+1);await boot(page);assert.equal((await wallet(page)).souls,reward+1);
    }else{
      await page.evaluate(()=>{const m=GRIM_META.load();m.levels.deathDenied=1;m.equipped=['deathDenied'];GRIM_META.save(m);});
      await page.locator('#revive-no-btn').tap();assert.equal(await attempt(),null);
      await page.getByRole('button',{name:'RETRY LAVA'}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const fresh=await attempt();assert.equal(fresh.world.distance,0);
      await page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.takeDamage(s.player.hp,'broken basalt');});
      await advance(page,'frames',175);assert.ok((await attempt()).run.freeLifeUsed);
      await restore();assert.equal((await attempt()).id,fresh.id);
    }
    assert.deepEqual(errors,[],'Lava renders throughout the crossing and fight');
  }finally{url.searchParams.set('seed','33');await ctx.close();}
}

// Follow the lock, blade, planted foot and visible lantern with the standard loadout.
async function breachGate(page,court,keyboard=false,checkpoint) {
  if(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian.phase)==='miss')
    await untilBossPhase(page,'approach');
  await untilBossPhase(page,'approach');
  assert(await page.locator('#arena-joystick').isHidden(),'the running breach uses the runner layout');
  assert(await page.locator('#jump-btn').isVisible() && await page.locator('#slide-btn').isVisible());
  if(keyboard)await page.keyboard.press('f');else await page.locator('#crossbow-btn').tap();
  if(checkpoint)page=await checkpoint('bolt');
  const wind=await untilBossPhase(page,'windGate');
  const wait=await page.evaluate(()=>{const e=grimRun.scene.scenes[0].campaign;return e.encounter.duration(e.guardian)-210;});
  await untilBossPhase(page,'windGate',wait);
  const key=wind.high?'ArrowDown':'Space', frames=wind.high?41:32;
  if(keyboard){await page.keyboard.down(key);await advance(page,'frames',frames);await page.keyboard.up(key);}
  else await holdControl(page,wind.high?'slide':'jump',frames);
  if(court===1){
    await untilBossPhase(page,'passing');
    await page.evaluate(()=>{const s=grimRun.scene.scenes[0],b=s.campaign.guardian;
      for(let i=0;i<120&&(!s.player.grounded||s.campaign.encounter.lantern(b).x-s.player.x>77);i++)
        s.update(0,1000/60);
    });
  }
  return page;
}

async function defeatGatekeeper(page,{keyboard=false,bellFirst=false,checkpoint}={}) {
  const moves=new Set();
  const press=async name=>keyboard?page.keyboard.press(name==='attack'?'a':'f'):page.locator('#'+name+'-btn').tap();
  const initialHP=await page.evaluate(()=>grimRun.scene.scenes[0].player.hp);
  const save=async stage=>{if(checkpoint)page=await checkpoint(stage);};
  const xAt=u=>page.evaluate(u=>{const c=grimRun.scene.scenes[0].campaign;return c.encounter.world(c.guardian,u);},u);
  page=await breachGate(page,1,keyboard,checkpoint);
  await press('attack');
  assert.equal((await untilBossPhase(page,'struck')).hp,2);moves.add('passing cut');
  for (const court of [2,3]) {
    if(court===3)page=await breachGate(page,3,keyboard);
    await untilBossPhase(page,'doors');
    await moveInArena(page,await xAt(court===3?.55:.05),keyboard);
    await untilBossPhase(page,'measure',80);
    if(court===2&&bellFirst){
      await press('crossbow');await save('bell flight');
      const locked=await untilBossPhase(page,'brace');
      assert(locked.rung&&locked.post);moves.add('bell lure');
    }
    let charge=await untilBossPhase(page,'brace');
    await save('committed');
    const hard=await page.evaluate(()=>grimRun.scene.scenes[0].campaign.hard);
    for (let lunge=0;lunge<2;lunge++){
      // Pass the stamped lane before the Keeper can turn. Both directions use
      // the same joystick as the other manual arenas.
      await moveInArena(page,await xAt(charge.dir<0?.99:.01),keyboard);
      if(hard&&court===3&&!charge.post&&!charge.returning){
        await untilBossPhase(page,'measure');charge=await untilBossPhase(page,'brace');
        assert(charge.returning);moves.add('return charge');
      }else break;
    }
    const jam=await untilBossPhase(page,'jam');
    await save('open seal');
    const stance=await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,e=c.encounter,b=c.guardian,l=e.lantern(b),body=e.world(b,b.keeper);
      const {left,right}=e.bounds(b),px=[l.x-b.dir*58,l.x+b.dir*52]
        .find(x=>x>=left+2&&x<=right-2&&(x-body)*-b.dir>9);
      return {x:px,seal:l.x};
    });
    assert(Number.isFinite(stance.x),'room behind the keeper');
    await moveInArena(page,stance.x,keyboard);
    const x=await page.evaluate(()=>grimRun.scene.scenes[0].player.x);
    await moveInArena(page,x+Math.sign(stance.seal-x)*2,keyboard,'attack');
    const hit=await untilBossPhase(page,court===2?'struck':'fall');
    assert.equal(hit.hp,3-court);assert.equal(hit.playerHp,initialHP);
    moves.add(jam.post?'brass stop':'short lunge');
  }
  return moves;
}

async function originalGatekeeperSave(browser) {
  const fixture=require('./fixtures/final-realm-original-gatekeeper.json');
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true});
  try{
    const page=await ctx.newPage();await boot(page);
    await page.evaluate(d=>{
      localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({lava:{cleared:true}}));
      localStorage.setItem('grim-run-finalRealm-attempt-v1',JSON.stringify(d));
    },fixture);
    await openChapters(page);await page.locator('#campaign-final').tap();await resume(page);
    assert.deepEqual(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian),fixture.world.guardian);
    assert(fixture.world.bullets.some(b=>b.kind==='seal'));
    for(let i=0;i<3;i++){
      if(i){
        const count=i===2?2:1;
        for(let j=0;j<count;j++){
          const wind=await untilBossPhase(page,'warning',1030);
          await holdControl(page,wind.high?'slide':'jump',33);
        }
        await untilBossPhase(page,'seal');await page.locator('#crossbow-btn').tap();
      }
      await untilBossPhase(page,'exposed');await page.locator('#attack-btn').tap();
      await untilBossPhase(page,i===2?'fall':'struck');
    }
    await advance(page,'frames',100);await playingStory(page,'souls-crossing.webm');
    await page.locator('#forest-story-skip').tap();
    await page.locator('#campaign-souls').waitFor();
    assert.match(await page.locator('#campaign-detail').innerText(),/Campaign Complete/);
    assert.equal((await soulResult(page))['First clear bonus'],'+3');
    assert.equal((await wallet(page)).finalRealmBonusBanked,3);
    console.log('v0.19.28 in-flight Gatekeeper save completed its original fight and ending.');
  }finally{await ctx.close();}
}

// Probe the actual moving edge on both sides of the player at two frame rates.
// Also verify that a frontal Cut cannot bypass the rear seal.
async function shieldContact(page) {
  const result=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,e=c.encounter,p=s.player;
    const original=c.guardian,saved={...p},damage=s.takeDamage,results=[];
    try{
      for(const dir of [-1,1])for(const dt of [1000/60,1000/30])for(const high of [false,true]){
        for(const pose of ['stand',high?'slide':'jump']){
          const b=c.guardian={...original,arena:true,phase:'rush',ms:0,from:.5,keeper:.5,stop:.5,
            dir,high,hit:false,court:2};
          const r=e.blade(b),x=r.x+r.width/2,ground=s.terrain.anchorAt(x);
          Object.assign(p,saved,{x,y:ground-(pose==='jump'?61:0),grounded:pose!=='jump',
            sliding:pose==='slide',slideRiseMs:0,invulMs:0});
          let n=0;s.takeDamage=()=>n++;
          e.step(dt);e.step(dt);
          results.push([pose,n]);
        }
      }
      const b=c.guardian={...original,arena:true,court:2,phase:'jam',keeper:.5,dir:-1,facing:1};
      p.x=e.world(b,b.keeper)-28;
      e.cut(()=>true);results.push(['front',b.hp-original.hp]);
      const stale={id:'gate-bell-1-99'};e.strike(stale);results.push(['stale bell',Number(!!b.rung)]);
    }finally{Object.assign(p,saved);c.guardian=original;s.takeDamage=damage;}
    return results;
  });
  for(const [pose,hits] of result)assert.equal(hits,pose==='stand'?1:0,pose+' shield contact');
}

async function gatekeeperRematches(browser,viewport) {
  const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const tap=id=>page.locator('#'+id).tap(),card=page.locator('#boss-grid [data-chapter=finalRealm]');
  const attempt=()=>page.evaluate(()=>localStorage.getItem('grim-run-finalRealm-attempt-v1'));
  try{
    await boot(page);await tap('home-enter-btn');await tap('bosses-btn');await card.tap();
    assert(await page.locator('#boss-figure .gatehouse-portrait.silhouette').count());
    assert.equal(await page.locator('#boss-title').innerText(),'???');assert(await page.locator('#boss-battle').isDisabled());
    await tap('boss-back');await tap('boss-back');
    await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
      lava:{cleared:true},finalRealm:{cleared:true,bonus:1,bonusTotal:4}})));
    await tap('campaign-btn');await tap('campaign-final');await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await advance(page,'frames',10);await tap('pause-btn');await tap('campaign-save-menu');
    const suspended=await attempt(),bank=(await wallet(page)).souls;
    await tap('bosses-btn');await card.tap();assert(await page.locator('#boss-hard').isDisabled());
    assert.match(await page.locator('#boss-figure .gatehouse-portrait').evaluate(n=>getComputedStyle(n).backgroundImage),/gatehouse-portrait/);
    for(const hard of [false,true]){
      if(hard){
        await page.evaluate(()=>{const k=GRIM_META.CAMPAIGN_PROGRESS,r=JSON.parse(localStorage.getItem(k));
          r.finalRealm.hardCleared=true;localStorage.setItem(k,JSON.stringify(r));});
        await tap('boss-back');await card.tap();await page.locator('#boss-hard').check();
      }
      await tap('boss-battle');
      await page.waitForFunction(()=>{const s=grimRun.scene.scenes[0];
        return s.campaign.guardian?.gatehouse&&['gatehouse-keeper','gatehouse-hall'].every(k=>s.textures.exists(k));});
      await checkOverhead(page,'finalRealm');await shieldContact(page);
      await untilBossPhase(page,'approach');
      const lockCue=()=>page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.art.label.text);
      assert.equal(await lockCue(),'IRON GATE · SHOOT THE LOCK');
      await holdControl(page,'jump',24);
      await untilBossPhase(page,'approach',4500);
      assert.equal(await lockCue(),'SHOOT THE LOCK FIRST');
      const rotated=new Set();
      const moves=await defeatGatekeeper(page,{keyboard:viewport.width>=1000,bellFirst:true,checkpoint:async stage=>{
        if(stage==='committed'&&viewport.width===344&&!rotated.has(stage)){
          rotated.add(stage);
          const state=()=>page.evaluate(()=>{const s=grimRun.scene.scenes[0],c=s.campaign,b=c.guardian;
            return [b.phase,b.ms,b.stop,b.keeper,b.dir,s.ui.arenaDirection,c.encounter.fraction(b,s.player.x)];});
          const before=await state();await page.setViewportSize({width:882,height:344});
          await page.waitForFunction(()=>grimRun.scene.scenes[0].width===882);
          const after=await state();assert.deepEqual(after.slice(0,6),before.slice(0,6));assert(Math.abs(after[6]-before[6])<1e-8);
          await page.setViewportSize(viewport);await page.waitForFunction(()=>grimRun.scene.scenes[0].width===344);
        }
        if(stage==='open seal'){
          assert(await page.locator('#crossbow-btn').isVisible());
          await checkArenaLayout(page);
        }
        return page;
      }});
      assert(moves.has('passing cut')&&moves.has('bell lure'));if(hard)assert(moves.has('return charge'));
      await advance(page,'frames',100);
      assert.equal(await page.locator('#boss-result').innerText(),(hard?'Hard':'Normal')+' · Victory');
      assert.equal(await attempt(),suspended);assert.equal((await wallet(page)).souls,bank);
    }
    await tap('boss-back');await tap('boss-back');await tap('campaign-btn');await tap('campaign-final');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.deepEqual(comparable(JSON.parse(await attempt())),comparable(JSON.parse(suspended)));
    assert.deepEqual(errors,[]);console.log('Gatekeeper earned rematches, both lures and suspended Campaign passed',viewport,renderer);
  }finally{await ctx.close();}
}

async function checkLastGateSpacing(page){
  await page.evaluate(async()=>{
    const {forestRoute}=await import(new URL('assets/campaign/route.js',document.baseURI));
    const origin=200,unit=GRIM_CONFIG.pxPerMeter;
    for(let seed=1;seed<=128;seed++){
      const route=forestRoute(seed,origin,unit,'finalRealm',3,true);
      let cursor=0;
      const gaps=[];
      route.terrain(x=>cursor=x,()=>cursor,400,gaps);
      const blocked=[...route.encounters.keys()].map(x=>[x-8*unit,x+8*unit]);
      for(const gap of gaps)blocked.push([gap.startX,gap.endX]);
      for(let n=1;n<=route.vendorCount;n++){
        const x=origin+n*route.vendorInterval*unit;
        blocked.push([x-25*unit,x+50*unit]);
      }
      if(route.end!==6666||route.vendorCount!==6||route.gates.length!==7)throw Error('Last Gate schedule');
      for(const x of route.gates){
        if(blocked.some(([left,right])=>right>=x-6*unit&&left<=x+25*unit)
          ||x+25*unit>=origin+route.end*unit)throw Error('Blocked gate at '+(x-origin)/unit+' on seed '+seed);
      }
    }
  });
}

async function lastGateClear(browser,viewport,seed,hard=false){
  const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  const portrait=viewport.height>viewport.width,errors=[];
  ctx.on('weberror',e=>errors.push(e.error().message));
  let page=await ctx.newPage();
  const label='THE LAST GATE'+(hard?' HARD':'');
  const key='grim-run-finalRealm'+(hard?'-hard':'')+'-attempt-v1';
  const attempt=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const normalAttempt=()=>page.evaluate(()=>localStorage.getItem('grim-run-finalRealm-attempt-v1'));
  let savedNormal;
  async function select(action){
    if(hard)await page.locator('#finalRealm-hard').check();
    await page.getByRole('button',{name:action+' '+label,exact:true}).tap();
  }
  async function restore(){
    const before=await attempt();
    await page.close();page=await ctx.newPage();await boot(page);await openChapters(page);
    await select('RESUME');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.deepEqual(comparable(await attempt()),comparable(before));await resume(page);
  }
  async function route(){
    await touchApproach(page);await page.locator('#vendor-intro-skip').tap();
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();await touchApproach(page);
  }
  async function fight(interrupt){
    const seen=new Set();
    await defeatGatekeeper(page,{bellFirst:portrait,checkpoint:async stage=>{
      if(interrupt&&!seen.has(stage)){
        seen.add(stage);const d=await attempt();
        if(stage==='bolt'||stage==='bell flight')assert.equal(d.world.bullets.at(-1).kind,'seal');
        await restore();
      }
      return page;
    }});
  }
  try{
    url.searchParams.set('seed',String(seed));await boot(page);
    await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({lavaUnlocked:true})));
    await openChapters(page);assert.ok(await page.getByRole('button',{name:'THE LAST GATE · LOCKED'}).isDisabled());
    await page.evaluate(flag=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,
      JSON.stringify(flag?{finalRealmUnlocked:true}:{lava:{cleared:true}})),portrait);
    await boot(page);await openChapters(page);
    assert.equal(await page.locator('#finalRealm-difficulty').isVisible(),false);
    if(hard){
      await page.evaluate(()=>{
        const record=JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS));
        record.finalRealm={cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3};
        localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify(record));
      });
      await boot(page);await openChapters(page);
      await page.getByRole('button',{name:'REPLAY THE LAST GATE',exact:true}).tap();
      await page.getByRole('button',{name:'SKIP',exact:true}).tap();
      await advance(page,'meters',35);await page.locator('#pause-btn').tap();
      await page.locator('#campaign-save-menu').tap();savedNormal=await normalAttempt();
      await page.getByRole('button',{name:'CAMPAIGN',exact:true}).tap();
      await select('PLAY');
      if(portrait)await checkLastGateSpacing(page);
    }else await select('START');
    if(!hard)await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await expectScore(page,'lastGate');assert.ok(await audibleMusic(page));
    await touchApproach(page,156);assert.ok((await attempt()).world.player.gate);await restore();
    if(!portrait){
      await page.locator('#pause-btn').tap();await page.locator('#mute-music').check();
      await page.locator('#mute-actions').check();await resume(page);
    }
    await route();
    const arrival=await attempt();assert.equal(arrival.world.player.hp,3);
    assert.equal(arrival.world.player.nextGate,7);
    assert.ok(Object.values(arrival.run.runLoadout.levels).every(n=>!n));
    assert.deepEqual(await page.evaluate(()=>{const s=grimRun.scene.scenes[0];
      return [s.gunUnlocked,s.biomeBackdrops.boss?.visible,s.hasTeleported];}),[true,true,false]);
    if(portrait){await expectScore(page,'gatekeeper');assert.ok(await audibleMusic(page));}
    await fight(true);
    const win=await attempt(),before=(await wallet(page)).souls;
    assert.equal(win.world.player.hp,3);assert.ok(win.world.elapsed>=238&&win.world.elapsed<=360,String(win.world.elapsed));
    console.log(label+' touch clear',viewport,seed,'seconds',win.world.elapsed.toFixed(2),'HP',win.world.player.hp);
    await advance(page,'frames',100);await playingStory(page,'souls-crossing.webm');
    assert.equal((await wallet(page)).souls,before+(hard?1:3));
    if(portrait){await boot(page);await openChapters(page);}
    await page.locator('#forest-story-skip').tap();
    await page.locator('#campaign-souls').waitFor();
    assert.match(await page.locator('#campaign-detail').innerText(),/Campaign Complete/);
    assert.equal((await soulResult(page))[hard?'Hard clear bonus':'First clear bonus'],hard?'+1':'+3');
    if(hard){
      assert.match(await page.locator('#finalRealm-hard-mark').innerText(),/Cleared/);
      assert.equal(await normalAttempt(),savedNormal);
    }
    await select(hard?'PLAY':'REPLAY');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await touchApproach(page,155);
    // An early jump lands before the sweep. A late press cannot refund its damage.
    await holdControl(page,'jump',8);await advance(page,'frames',160);
    assert.equal((await attempt()).world.player.hp,2);
    await finishRevival(page);await page.locator('#jump-btn').tap();
    await advance(page,'frames',650);
    assert.equal((await attempt()).mode,'revive');
    if(portrait){
      const bank=(await wallet(page)).souls,id=(await attempt()).id;
      await page.locator('#revive-yes-btn').tap();await restore();
      assert.equal((await wallet(page)).souls,bank-3);assert.equal((await attempt()).id,id);
      await finishRevival(page);await route();
      // Let the first passing Cut go by. The road opens another fully warned gate.
      await breachGate(page,1);const missed=await untilBossPhase(page,'miss');assert.equal(missed.hp,3);
      await fight(false);const beforeRepeat=(await wallet(page)).souls;
      await page.evaluate(key=>{
        const remove=Storage.prototype.removeItem;
        Storage.prototype.removeItem=function(k){if(k===key)throw Error('interrupted cleanup');return remove.call(this,k);};
      },key);
      await advance(page,'frames',100);await page.getByText(label+' CLEAR PENDING',{exact:true}).waitFor();
      await boot(page);await openChapters(page);await playingStory(page,'souls-crossing.webm');
      await page.locator('#forest-story-skip').tap();
      assert.equal((await soulResult(page))[hard?'Hard clear bonus':'Replay clear bonus'],'+1');
      assert.equal((await wallet(page)).souls,beforeRepeat+1);await boot(page);
      assert.equal((await wallet(page)).souls,beforeRepeat+1);
    }else{
      await page.evaluate(()=>{const m=GRIM_META.load();m.levels.deathDenied=1;m.equipped=['deathDenied'];GRIM_META.save(m);});
      await page.locator('#revive-no-btn').tap();assert.equal(await attempt(),null);
      await page.getByRole('button',{name:'RETRY '+label}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const fresh=await attempt();assert.equal(fresh.world.distance,0);
      await page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.takeDamage(s.player.hp,'gate sweep');});
      await advance(page,'frames',175);assert.ok((await attempt()).run.freeLifeUsed);await restore();
    }
    if(hard)assert.equal(await normalAttempt(),savedNormal);
    assert.deepEqual(errors,[]);
  }finally{url.searchParams.set('seed','33');await ctx.close();}
}

async function publicGodMode(browser,viewport){
  const context=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  try{
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const tap=id=>page.locator('#'+id).tap();
    const normalRecords=()=>page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)
      .filter(([name])=>name.startsWith('grim-run-'))));
    const playing=()=>page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    async function leaveChapter(){
      await tap('pause-btn');
      await tap('campaign-save-menu');
    }
    await boot(page);
    await page.evaluate(()=>{
      GRIM_META.save(GRIM_META.normalize({souls:11,levels:{boneheart:1}}));
      localStorage.setItem('grim-run-v03-best','320');
    });
    const home=page.locator('#home-test-save');
    assert.equal(await home.getAttribute('aria-pressed'),'false');
    await tap('home-enter-btn');
    await tap('campaign-btn');
    await page.getByRole('button',{name:'START FOREST'}).tap();
    await playing();
    await advance(page,'frames',15);
    await leaveChapter();
    const before=await normalRecords();
    const original=JSON.parse(before[key]);

    await page.reload();
    await home.tap();
    assert.equal(await home.getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#home-screen').isVisible(),true);
    await tap('home-enter-btn');
    await tap('reliquary-btn');
    const ranks=page.locator('.test-rank');
    assert.equal(await ranks.count(),7);
    assert(await ranks.evaluateAll(nodes=>nodes.every(node=>{
      const control=node.getBoundingClientRect(),card=node.parentElement.getBoundingClientRect();
      return control.width>=card.width*0.75&&control.left>=card.left&&control.right<=card.right;
    })),'The rank picker spans its card at phone size');
    const ids=await ranks.evaluateAll(nodes=>nodes.map(node=>node.id));
    for(const id of ids){
      const select=page.locator('#'+id);
      await select.selectOption({index:(await select.locator('option').count())-1});
    }
    assert.equal(await page.getByRole('button',{name:'Equip SOUL REACH',exact:true}).isDisabled(),true);
    await page.locator('#test-rank-deathsLeap').selectOption('0');
    await tap('equip-soulReach');
    await page.locator('#test-rank-boneheart').selectOption('2');
    await page.locator('#test-rank-graveWealth').selectOption('1');
    assert.equal((await wallet(page)).souls,0);
    await tap('reliquary-back-btn');

    for(const chapter of ['forest','foothills','tundra','caves','crystals','ashlands','lava','finalRealm']){
      await tap('campaign-btn');
      await page.getByRole('button',{name:'START '+(chapter==='finalRealm'?'THE LAST GATE':chapter.toUpperCase()),exact:true}).tap();
      await playing();
      await page.evaluate(()=>{grimRun.scene.scenes[0].sys.sceneUpdate=()=>{};});
      const result=await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0];
        const stats=[s.player.maxHp,s.coinCount,s.freeLifeAvailable,s.runLoadout.levels.soulReach,s.godMode];
        s.takeDamage(1,'rock');
        return [s.campaign.chapter,stats,s.player.hp];
      });
      assert.deepEqual(result,[chapter,[5,2,true,1,false],4]);
      await tap('pause-btn');
      await tap('god-mode-checkbox');
      const end=bossMeters[chapter];
      assert.equal(await page.locator('#god-teleport-boss').getAttribute('value'),String(end));
      if(chapter==='forest'){
        await tap('god-abilities-btn');
        await page.locator('#god-rank-deathsReversal').selectOption('2');
        await tap('god-abilities-done');await tap('resume-btn');
        await tap('practice-slow-btn');
        assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].practiceScale()),.5);
        await advance(page,'frames',810);
        await tap('rewind-btn');await advance(page,'frames',300);
        assert.deepEqual(await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0];return [s.state,s.rewindCooldownMs,s.rewindLevel()];
        }),['playing',0,2]);
        await tap('pause-btn');await tap('campaign-save-menu');await tap('campaign-btn');
        await page.getByRole('button',{name:'RESUME FOREST'}).tap();
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
        assert.deepEqual(await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0];return [s.godMode,s.practiceScale(),s.rewindLevel()];
        }),[true,.5,2]);
        await tap('god-teleport-boss');await tap('teleport-confirm-cancel');
      }
      await tap('god-teleport-boss');await tap('teleport-confirm-yes');
      const arrival=await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0];s.player.invulMs=0;s.takeDamage(1,'rock');
        return [s.distance,s.campaign.guardian.phase,s.campaign.frozen,s.player.hp,s.gunUnlocked];
      });
      assert.deepEqual(arrival,[end,'arrival',false,4,!['forest','foothills'].includes(chapter)]);
      await tap('pause-btn');await tap('god-mode-checkbox');
      assert.equal(await page.locator('#god-teleport-panel').isVisible(),false);
      await tap('resume-btn');
      if(chapter==='ashlands'){
        // Exercise the ordinary clear transaction in the test profile.
        await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0];
          s.campaign.encounter.enter();
          s.campaign.guardian.phase='cleared';
          s.campaign.afterFrame();
        });
        await page.getByRole('button',{name:'CHAPTERS',exact:true}).tap();
        assert.equal((await wallet(page)).souls,3);
        await tap('campaign-back');
      }else await leaveChapter();
    }
    for(const chapter of ['forest','foothills','tundra','caves','crystals','ashlands','lava','finalRealm']){
      await tap('campaign-btn');
      await page.locator('#'+chapter+'-hard').check();
      await page.getByRole('button',{name:'PLAY '+(chapter==='finalRealm'?'THE LAST GATE':chapter.toUpperCase())+' HARD',exact:true}).tap();
      await playing();
      assert.deepEqual(await page.evaluate(()=>{
        const c=grimRun.scene.scenes[0].campaign;return [c.chapter,c.hard];
      }),[chapter,true]);
      await leaveChapter();
    }
    assert.deepEqual(await normalRecords(),before);
    await page.reload();
    await home.waitFor();
    await page.waitForFunction(()=>window.grimRun?.scene.scenes[0]?.state==='home');
    assert.equal(await home.getAttribute('aria-pressed'),'true');
    await tap('home-enter-btn');
    await tap('campaign-btn');
    await page.getByRole('button',{name:'RESUME CAVES'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].player.hp),4);
    await tap('campaign-save-menu');
    await tap('menu-test-save');
    assert.deepEqual(await normalRecords(),before);
    await tap('reliquary-btn');
    assert.equal(await ranks.count(),0);
    const restored=await wallet(page);
    assert.equal(restored.levels.boneheart,1);
    assert.equal(restored.souls,11);
    await tap('reliquary-back-btn');
    await tap('campaign-btn');
    assert.equal(await page.locator('#campaign-secondary').isDisabled(),true);
    await page.getByRole('button',{name:'RESUME FOREST'}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.deepEqual(await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];return [s.campaign.id,s.distance,s.player.hp,s.player.maxHp];
    }),[original.id,original.world.distance,original.world.player.hp,4]);
    assert.deepEqual(errors,[]);
    console.log('Public God Mode: eight chapter starts, seven free ranks, loadout, damage, first clear, reload and normal resume passed.',viewport);
  }finally{await context.close();}
}

async function untilRoadEmber(page,index,ms){
  await page.evaluate(({index,ms})=>{
    const s=grimRun.scene.scenes[0],p=s.player;
    for(let i=0;i<450;i++){
      if(p.nextEmber===index&&p.ashPhase==='travel'&&p.ashMs>=ms)return;
      s.update(0,1000/60);
    }
    throw Error('Missing ember '+index+' at '+ms+' ms');
  },{index,ms});
}
async function checkHardRoutes(page,chapter){
  const result=await page.evaluate(async chapter=>{
    const {forestRoute}=await import(new URL('assets/campaign/route.js',document.baseURI));
    const origin=200,unit=GRIM_CONFIG.pxPerMeter;
    // Reserve the full Ashlands eruption or the longer Crystals missed-shot sequence.
    const ash=chapter==='ashlands';
    const recovery=Math.ceil((ash?1.75:5.67)*GRIM_CONFIG.maxSpeed/unit);
    for(let seed=1;seed<=128;seed++){
      const r=forestRoute(seed,origin,unit,chapter,3,true);
      if(r.end!==(ash?4500:4300)||r.vendorCount!==4||r.gaps.length<5)return {seed,reason:'chapter or Soul layout'};
      let cursor=0;
      const gaps=[];r.terrain(to=>cursor=to,()=>cursor,400,gaps);
      const meters=x=>(x-origin)/unit;
      const bounds=[...Array.from(r.encounters.keys(),x=>[meters(x),meters(x)+8]),
        ...gaps.map(g=>[meters(g.startX),meters(g.endX)]),[r.end,r.end]];
      for(let i=1;i<=r.vendorCount;i++)bounds.push([i*r.vendorInterval-25,i*r.vendorInterval+50]);
      const markers=ash?r.embers:r.prisms.map(prism=>prism.x);
      for(const [i,x] of markers.entries()){
        const start=meters(x);
        if(ash&&i>0&&start-meters(markers[i-1])<recovery)return {seed,start,reason:'ember spacing'};
        if(bounds.some(([left,right])=>right+6>=start&&left<=start+recovery))return {seed,start,reason:'warning overlaps hazard'};
      }
    }
    return null;
  },chapter);
  assert.equal(result,null,JSON.stringify(result));
}

async function checkLavaPairs(page){
  const failure=await page.evaluate(async()=>{
    const {forestRoute}=await import(new URL('assets/campaign/route.js',document.baseURI));
    const unit=GRIM_CONFIG.pxPerMeter,origin=200;
    for(let seed=1;seed<=128;seed++){
      const route=forestRoute(seed,origin,unit,'lava',3,true);
      if(route.end!==4700||route.vendorCount!==4||route.vendorInterval!==1000)return {seed,reason:'schedule'};
      let x=0,pairs=0;
      const gaps=[],obstacles=Array.from(route.encounters.keys());
      route.terrain(to=>x=to,()=>x,400,gaps);
      for(let i=0;i<gaps.length;i++){
        const {startX,endX}=gaps[i],previous=gaps[i-1];
        if(previous&&startX-previous.startX<=32*unit){
          pairs++;
          if(startX-previous.endX<19*unit)return {seed,reason:'short landing'};
          if(obstacles.some(ob=>ob>previous.startX&&ob<startX))return {seed,reason:'blocked landing'};
        }
        const m=(startX-origin)/unit;
        if(m>route.end-35||obstacles.some(ob=>ob>=startX-20*unit&&ob<=endX+20*unit))return {seed,m,reason:'obstacle clearance'};
        for(let n=1;n<=4;n++)if(m>=1000*n-45&&m<=1000*n+50)return {seed,m,reason:'vendor clearance'};
      }
      if(pairs<12)return {seed,pairs,reason:'missing pairs'};
    }
    return null;
  });
  assert.equal(failure,null,JSON.stringify(failure));
}

async function hardChapter(browser,viewport,seed,chapter){
  const hills=chapter==='foothills',ice=chapter==='tundra',cave=chapter==='caves',crystal=chapter==='crystals',ash=chapter==='ashlands',lava=chapter==='lava',label=chapter.toUpperCase();
  const hardRadio='#'+chapter+'-hard';
  const normalKey='grim-run-'+chapter+'-attempt-v1';
  const normalSnapshot=page=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),normalKey);
  url.searchParams.set('seed',String(seed));
  const ctx=await browser.newContext({viewport,hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  const hardKey='grim-run-'+chapter+'-hard-attempt-v1';
  const snapshot=page=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),hardKey);
  async function reopenHard(page){
    await page.close();
    page=await ctx.newPage();await boot(page);await openChapters(page);
    await page.locator(hardRadio).check();
    await page.getByRole('button',{name:'RESUME ' + label + ' HARD',exact:true}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    return page;
  }
  try{
    let page=await ctx.newPage();await boot(page);await openChapters(page);
    await page.getByRole('button',{name:'START FOREST',exact:true}).waitFor();
    assert.equal(await page.locator('#'+chapter+'-difficulty').isVisible(),false);
    // An older profile with a normal clear and an interrupted Normal replay.
    await page.evaluate(chapter=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify({
      forest:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},foothillsUnlocked:true,
      ...(chapter!=='forest'?{foothills:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},tundraUnlocked:true}:{}),
      ...(['tundra','caves','crystals','ashlands','lava'].includes(chapter)?{tundra:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},cavesUnlocked:true}:{}),
      ...(['caves','crystals','ashlands','lava'].includes(chapter)?{caves:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},crystalsUnlocked:true}:{}),
      ...(['crystals','ashlands','lava'].includes(chapter)?{crystals:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},ashlandsUnlocked:true}:{}),
      ...(['ashlands','lava'].includes(chapter)?{ashlands:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},lavaUnlocked:true}:{}),
      ...(chapter==='lava'?{lava:{cleared:true,attempt:'normal-clear',bonus:3,bonusTotal:3},finalRealmUnlocked:true}:{})
    })),chapter);
    await page.locator('#campaign-back').tap();
    await page.getByRole('button',{name:'CAMPAIGN',exact:true}).tap();
    await page.getByRole('button',{name:'REPLAY ' + label,exact:true}).tap();
    if(ice||cave||crystal||ash||lava)await page.getByRole('button',{name:'SKIP',exact:true}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await advance(page,'meters',35);await page.locator('#pause-btn').tap();
    await page.locator('#campaign-save-menu').tap();
    const normal=await normalSnapshot(page);
    await page.getByRole('button',{name:'CAMPAIGN',exact:true}).tap();
    await page.getByRole('button',{name:'RESUME ' + label,exact:true}).waitFor();
    await page.locator(hardRadio).check();
    await page.getByRole('button',{name:'PLAY ' + label + ' HARD',exact:true}).tap();
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    let landingProfile;
    if(cave){
      await page.locator('#pause-btn').tap();await page.locator('#mute-actions').check();await resume(page);
      await touchApproach(page,241);
      await advance(page,'frames',1);
      const landing=await snapshot(page);
      assert.equal(landing.world.player.hp,3);
      assert.equal(landing.world.player.nextSpider,2);
      if(seed===17)landingProfile=await ctx.storageState();
      page=await reopenHard(page);
      assert.deepEqual(comparable(await snapshot(page)),comparable(landing));
      await resume(page);
    }
    if(lava){
      if(seed===17)await checkLavaPairs(page);
      await touchApproach(page,181);
      const landing=await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],p=s.player;
        for(let frame=0;!p.grounded&&frame<90;frame++)s.update(0,1000/60);
        const next=s.terrain.sequences[2];
        s.campaign.save();
        return {grounded:p.grounded,hp:p.hp,lead:next.startX-p.x,visible:next.startX<s.cameraX+s.width};
      });
      assert.ok(landing.grounded&&landing.visible&&landing.lead>100&&landing.lead<260,JSON.stringify(landing));
      assert.equal(landing.hp,3);
      const before=await snapshot(page);
      if(seed===17)landingProfile=await ctx.storageState();
      page=await reopenHard(page);
      assert.deepEqual(comparable(await snapshot(page)),comparable(before));
      await resume(page);
    }
    if(ash){
      if(seed===17)await checkHardRoutes(page,chapter);
      await touchApproach(page,168);
      await advance(page,'frames',1);
      if(seed===17)landingProfile=await ctx.storageState();
      // Fire before there is a target, then jump both separately signaled eruptions.
      await page.locator('#crossbow-btn').tap();
      assert.equal((await snapshot(page)).world.bullets.at(-1).kind,'free');
      for(const n of [2,3]){
        await untilRoadEmber(page,n,1120);await holdControl(page,'jump',33);
      }
      assert.equal((await snapshot(page)).world.player.hp,3);
    }
    if(crystal){
      if(seed===17)await checkHardRoutes(page,chapter);
      await touchApproach(page,55);
      // Save the first pair before either beam. The failure trials use this
      // position to test mistimed jumps and slides on the same geometry.
      if(seed===17)landingProfile=await ctx.storageState();
    }
    if(ice){
      await advance(page,'meters',48);
      await page.locator('#crossbow-btn').tap();
      const flying=await snapshot(page);
      assert.equal(flying.world.bullets.at(-1).kind,'frost');
      page=await reopenHard(page);
      assert.deepEqual(comparable(await snapshot(page)),comparable(flying));
      await resume(page);await advance(page,'frames',20);
      assert.equal((await snapshot(page)).world.player.wispMs,null);
      // Withhold the shot after the first shelf. Duck the high dart on its own cue.
      await touchApproach(page,244);
      await advance(page,'meters',247);
      const warning=await snapshot(page);
      assert.equal(warning.world.player.nextWisp,2);
      assert.match(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.encounter.label.text),/SLIDE/);
      await advance(page,'frames',76);await holdControl(page,'slide',38);
      assert.equal((await snapshot(page)).world.player.hp,3);
      assert.equal((await snapshot(page)).world.player.wispMs,null);
    }
    await touchApproach(page);
    await page.locator('#vendor-intro-skip').tap();
    await page.getByRole('button',{name:'CONTINUE RUN'}).tap();
    await touchApproach(page);
    const arrival=await snapshot(page);
    assert.equal(arrival.world.player.hp,3);
    assert.equal(arrival.practice.enabled,false);
    assert.ok(Object.values(arrival.run.runLoadout.levels).every(rank=>!rank));
    assert.equal(arrival.difficulty,'hard');
    const initialBank=await wallet(page);
    if(seed===17){
      const storageState=landingProfile??await ctx.storageState();
      for(const timing of ['early','late','missed']){
        const fork=await browser.newContext({viewport,hasTouch:true,storageState,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
        try{
          const trial=await fork.newPage();await boot(trial);await openChapters(trial);
          await trial.locator(hardRadio).check();
          await trial.getByRole('button',{name:'RESUME ' + label + ' HARD',exact:true}).tap();
          await trial.locator('#resume-btn').tap();
          if(lava){
            if(timing==='early')await holdControl(trial,'jump',4);
            if(timing==='late'){
              await advance(trial,'meters',206);
              await trial.locator('#jump-btn').tap();
            }
            await advance(trial,'frames',75);
            assert.equal((await snapshot(trial)).world.player.hp,2,timing+' second fracture');
            continue;
          }
          if(ash){
            for(const index of [2,3]){
              await untilRoadEmber(trial,index,70);
              if(timing==='early')await holdControl(trial,'jump',7);
              await untilRoadEmber(trial,index,1350);await advance(trial,'frames',4);
              if(timing==='late')await holdControl(trial,'jump',5);
              assert.equal((await snapshot(trial)).world.player.hp,4-index,timing+' ember '+index);
            }
            continue;
          }
          if(crystal){
            for(const [index,action] of ['jump','slide'].entries()){
              const waitFor=async ms=>trial.evaluate(({index,ms})=>{
                const s=grimRun.scene.scenes[0],p=s.player;
                for(let i=0;i<180;i++){
                  if(p.prismPhase==='warning'&&Boolean(p.prismSecond)===Boolean(index)&&p.prismMs>=ms)return;
                  s.update(0,1000/60);
                }
                throw Error('Missing gallery beam warning');
              },{index,ms});
              await waitFor(40);
              if(timing==='early')await holdControl(trial,action,12);
              await waitFor(1220);await advance(trial,'frames',5);
              if(timing==='late')await holdControl(trial,action,5);
              assert.equal((await snapshot(trial)).world.player.hp,2-index,timing+' '+action);
            }
            // Withhold the facet shot. Read the repeated high warning and escape.
            await advance(trial,'frames',155);
            await holdControl(trial,'slide',35);
            assert.equal((await snapshot(trial)).world.player.hp,1);
            assert.equal((await snapshot(trial)).world.player.prismPhase,null);
            continue;
          }
          if(cave){
            if(timing==='early')await trial.locator('#attack-btn').tap();
            await advance(trial,'meters',272);
            if(timing==='late')await trial.locator('#attack-btn').tap();
            const missed=await snapshot(trial);
            assert.equal(missed.world.player.hp,2,timing+' Cut after the rock jump');
            assert.equal(missed.world.player.spiderHit,true);
            continue;
          }
          if(ice){
            if(timing==='early')await trial.locator('#crossbow-btn').tap();
            await untilBossPhase(trial,'open',70);
            if(timing==='late'){
              await untilBossPhase(trial,'gather',60);
              await trial.locator('#crossbow-btn').tap();
            }
            const missed=await snapshot(trial);
            assert.equal(missed.world.guardian.hp,9);
            assert.equal(missed.world.player.hp,2);
            continue;
          }
          if(hills){
            await untilBossPhase(trial,'wind',20);
            if(timing==='early')await holdControl(trial,'jump',8);
            if(timing==='late'){
              await untilBossPhase(trial,'strike',515);await trial.locator('#jump-btn').tap();
            }
            await untilBossPhase(trial,'open',350);
            const missed=await snapshot(trial);
            assert.equal(missed.world.player.hp,2,timing+' ridge response costs one heart');
            assert.equal(missed.world.guardian.hp,10);
            await trial.locator('#attack-btn').tap();await advance(trial,'frames',24);
            assert.equal((await snapshot(trial)).world.guardian.hp,9,'A missed dodge still leaves a counter');
            continue;
          }
          if(await trial.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian?.overhaul===2)){
            for(const hits of await probeHartCharge(trial))assert.equal(timing==='early'?hits.held:hits.standing,timing==='early'?0:1);
            continue;
          }
          if(await trial.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian?.overhaul)){
            const result=await trial.evaluate(timing=>{
              const s=grimRun.scene.scenes[0],e=s.campaign.encounter,b=s.campaign.guardian,p=s.player;
              Object.assign(b,{phase:'live',attack:'sweep',ms:200,originX:b.bossX,attackDir:-1,hit:false});
              const h=e.hazards(b)[0];p.x=h.x+h.width/2;p.y=s.terrain.anchorAt(p.x);
              p.grounded=true;p.sliding=timing==='early';p.slideRiseMs=0;p.invulMs=0;
              const hp=p.hp;e.step(1);
              return {lost:hp-p.hp,boss:b.hp,max:b.maxHp};
            },timing);
            assert.equal(result.lost,timing==='early'?0:1,timing+' sweep contact');
            assert.equal(result.boss,result.max,'failed counter cannot damage boss');continue;
          }
          if(timing==='early'){
            await untilBossPhase(trial,'roots',10);await holdControl(trial,'jump',12);
          }else if(timing==='late'){
            await untilBossPhase(trial,'eruption',160);await holdControl(trial,'jump',0);
          }
          await untilBossPhase(trial,'bough',400);await holdControl(trial,'slide','exposed');
          assert.equal((await snapshot(trial)).world.player.hp,2,timing+' first response costs only one hit');
          await untilBossPhase(trial,'exposed',280);
          await holdControl(trial,'right',30);
          await trial.locator('#attack-btn').tap();
          assert.equal((await untilBossPhase(trial,'struck')).hp,2);
        }finally{await fork.close();}
      }
      await page.bringToFront();
      if(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.frozen))await resume(page);
    }
    async function restoreFight(){
      const before=await snapshot(page);
      page=await reopenHard(page);
      assert.deepEqual(comparable(await snapshot(page)),comparable(before));
      await resume(page);
    }
    if(lava){
      const moves=await defeatBasalt(page,{checkpoint:async(stage,round)=>{
        if(stage==='aboard'&&round===0||stage==='shoulder'&&round===1)await restoreFight();
        return page;
      }});
      assert(moves.has('pair')&&moves.has('hinge'));
    }else if(ash){
      let restored=false;
      const moves=await defeatCinder(page,{checkpoint:async stage=>{
        if(stage==='bolt'&&!restored){await restoreFight();restored=true;}
        return page;
      }});
      assert(restored && moves.has('hot hearth') && moves.has('bank'));
    }else if(crystal){
      await untilBossPhase(page,'align',620);await advance(page,'frames',1);await restoreFight();
      const moves=await defeatPrism(page,{checkpoint:async()=>{await restoreFight();return page;}});
      assert(moves.has('single reflection')&&moves.has('double reflection')&&moves.has('inverted'));
    }else if(cave){
      await untilBossPhase(page,'coil',300);await advance(page,'frames',1);await restoreFight();
      const seen=await defeatBroodmother(page,{strategy:'scythe'});assert.ok(seen.has('second dive'));
    }else if(ice){
      await untilBossPhase(page,'gather',400);await advance(page,'frames',1);await restoreFight();
      const moves=await defeatFrostCrown(page,{onBolt:async()=>{await restoreFight();return page;}});
      assert(moves.has('reflection')&&moves.has('heart')&&moves.has('pair'));
    }else if(hills){
      await untilBossPhase(page,'wind',240);await restoreFight();
      await defeatStoneGuardian(page);
    }else{
      await untilBossPhase(page,'wind',180);
      await restoreFight();
      await defeatGuardian(page);
    }
    assert.equal((await snapshot(page)).world.player.hp,3);
    if(seed===17){
      await page.evaluate(hardKey=>{
        const remove=Storage.prototype.removeItem;
        Storage.prototype.removeItem=function(k){
          if(k===hardKey)throw Error('Interrupt Hard attempt cleanup');
          return remove.call(this,k);
        };
        const write=Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v){
          if(k===GRIM_META.KEY)throw Error('Interrupt wallet mirror after clear');
          return write.call(this,k,v);
        };
      },hardKey);
    }
    await advance(page,'frames',crystal||ash||lava?100:70);
    assert.equal(await page.locator('#campaign-title').innerText(),seed===17?label + ' HARD CLEAR PENDING':label + ' HARD CLEARED');
    await page.close();page=await ctx.newPage();await boot(page);await openChapters(page);
    await page.locator(hardRadio).waitFor();
    assert.equal(await page.locator(hardRadio).isChecked(),false);
    assert.match(await page.locator(hardRadio+'-mark').innerText(),/Cleared/);
    await page.locator(hardRadio).check();
    await page.getByRole('button',{name:'PLAY ' + label + ' HARD',exact:true}).waitFor();
    assert.equal((await wallet(page)).souls,initialBank.souls+1);
    assert.deepEqual(await normalSnapshot(page),normal);
    const record=await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)));
    assert.equal(record[chapter].attempt,'normal-clear');assert.equal(record[chapter].hardAttempt,arrival.id);
    assert.equal(record[chapter].bonusTotal,4);
    assert.equal(record[chapter].bossStats.normalWins,1);
    assert.equal(record[chapter].bossStats.hardWins,1);
    if(seed===17){
      await page.locator('#campaign-back').tap();await page.locator('#bosses-btn').tap();
      await page.locator('#boss-grid [data-chapter="'+chapter+'"]').tap();
      assert.equal(await page.locator('#boss-wins').innerText(),'2');
      await page.locator('#boss-hard').check();await page.locator('#boss-battle').tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign?.guardian);
      assert.equal(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.hard),true);
      if(chapter==='forest'){
        const bank=(await wallet(page)).souls;
        await defeatGuardian(page);await advance(page,'frames',70);
        assert.equal(await page.locator('#boss-result').innerText(),'Hard · Victory');
        assert.equal((await wallet(page)).souls,bank);
      }
    }
    if(seed===91){
      await page.evaluate(()=>{
        const m=GRIM_META.load();m.levels.deathDenied=1;m.equipped.push('deathDenied');GRIM_META.save(m);
      });
      await page.getByRole('button',{name:'PLAY ' + label + ' HARD',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const fresh=await snapshot(page);
      const lethal=()=>page.evaluate(()=>{
        const s=grimRun.scene.scenes[0];s.player.invulMs=0;s.takeDamage(s.player.hp,'rock');
      });
      await lethal();await advance(page,'frames',180);await finishRevival(page);
      assert.equal((await snapshot(page)).run.freeLifeUsed,true);
      await lethal();await advance(page,'frames',180);
      const beforeRevival=await wallet(page);
      page=await reopenHard(page);await resume(page);await page.locator('#revive-yes-btn').tap();
      page=await reopenHard(page);
      assert.equal((await wallet(page)).souls,beforeRevival.souls-3);
      assert.equal((await snapshot(page)).run.reviveUsed,true);
      assert.equal((await snapshot(page)).id,fresh.id);
      await resume(page);await finishRevival(page);await lethal();await advance(page,'frames',180);
      assert.equal(await snapshot(page),null);
      await page.getByRole('button',{name:'RETRY ' + label + ' HARD',exact:true}).tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
      const retry=await snapshot(page);
      assert.equal(retry.world.distance,0);assert.equal(retry.difficulty,'hard');assert.notEqual(retry.id,fresh.id);
      assert.deepEqual(await normalSnapshot(page),normal);
    }
    console.log(label+' Hard touch clear',seed,viewport,'HP 3/3, +1 Soul, exact boss resume and separate Normal replay');
  }finally{await ctx.close();}
}

// Put real standing, sliding, rising and airborne-entry boxes against the
// painted burr. Each trial runs the live controller at its ordinary tick size.
async function probeHartCharge(page){
  return page.evaluate(async ()=>{
    const {hartPose,chargeBurr}=await import('./assets/campaign/forest-hunt-art.js');
    const s=grimRun.scene.scenes[0],c=s.campaign,e=c.encounter,p=s.player;
    const original=c.guardian,saved={...p},takeDamage=s.takeDamage,counts=[];
    try{
      for(const dir of [-1,1])for(const delta of [1000/60,1000/30]){
        const hits={};
        for(const pose of ['standing','held','rising','entry']){
          const b=c.guardian={...original,dir,phase:'bound',ms:410,armed:-1,hit:false};
          const q=chargeBurr(e,hartPose(e,{...b,ms:b.ms+delta}));
          Object.assign(p,saved,{x:q.x,y:s.terrain.anchorAt(q.x)-(pose==='entry'?47.99:0),
            grounded:true,invulMs:0,sliding:pose==='held'||pose==='entry',slideRiseMs:pose==='rising'?22:0});
          hits[pose]=0;s.takeDamage=()=>hits[pose]++;e.step(delta);
          p.invulMs=0;e.step(1);
        }
        counts.push(hits);
      }
    }finally{c.guardian=original;Object.assign(p,saved);s.takeDamage=takeDamage;}
    return counts;
  });
}

// Exercise the actual damage window at a stationary world position. The raised
// slide box probes the four pixels above the tallest decoded entry pose.
async function checkOverhead(page,chapter){
  const warning={forest:['bough',600],foothills:['strike',0],tundra:['flight',0],
    crystals:['warning',1230],finalRealm:['warning',1260]}[chapter];
  if(!warning)return;
  if(chapter==='forest'&&await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian?.overhaul===2)){
    for(const hits of await probeHartCharge(page))
      assert.deepEqual(hits,{standing:1,held:0,rising:0,entry:0},'Both charges respect the complete slide silhouette');
    return;
  }
  if(chapter==='forest'&&await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian?.overhaul)){
    const hits=await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],c=s.campaign,e=c.encounter,p=s.player;
      const original=c.guardian,saved={...p},damage=s.takeDamage,results={};
      try{
        for(const pose of ['standing','held','rising','entry']){
          const b=c.guardian={...original,phase:'live',attack:'sweep',ms:200,originX:original.bossX,attackDir:-1,hit:false};
          const h=e.hazards(b)[0],x=h.x+h.width/2,floor=s.terrain.anchorAt(x);
          Object.assign(p,saved,{x,y:floor-(pose==='entry'?47.99:0),grounded:true,invulMs:0,
            sliding:pose==='held'||pose==='entry',slideRiseMs:pose==='rising'?22:0});
          results[pose]=0;s.takeDamage=()=>results[pose]++;
          e.step(1);
        }
      }finally{c.guardian=original;Object.assign(p,saved);s.takeDamage=damage;}
      return results;
    });
    assert.deepEqual(hits,{standing:1,held:0,rising:0,entry:0},'new overhead contact and full-sized slide clearance');
    return;
  }
  const trials=await page.evaluate(({chapter,warning})=>{
    const s=grimRun.scene.scenes[0],c=s.campaign,p=s.player;
    const saved={...p},guardian=c.guardian,damage=s.takeDamage;
    const results={};
    try{
      for(const trial of ['standing','standing at 30fps','entry clearance','held','rising']){
        const b=c.guardian={...guardian,phase:warning[0],ms:warning[1],high:true,cycle:1};
        if(chapter==='tundra')Object.assign(b,{kind:'halo',hit:false});
        if(chapter==='crystals'&&b.mirrorDuel)Object.assign(b,{phase:'pulse',ms:0,hit:false});
        if(chapter==='foothills')Object.assign(b,{ridgeVersion:2,attack:'sweep',follow:'',flash:0});
        const x=b.standX??saved.x,floor=s.terrain.anchorAt(x);
        if(chapter==='finalRealm'&&b.gatehouse)Object.assign(b,{phase:'bar',ms:0,arena:false,anchor:x,hit:false});
        Object.assign(p,saved,{x,y:floor,grounded:true,sliding:trial==='held'||trial==='entry clearance',
          slideRiseMs:trial==='rising'?22:0,invulMs:0});
        if(trial==='entry clearance')p.y-=47.99; // Probe just inside the 77px opening.
        let first=null;
        s.takeDamage=()=>{if(first===null)first=b.ms;};
        if(chapter==='forest'){
          b.ms=c.encounter.phaseLength(b)-20;
          b.rootX=x+180; // Probe the bough away from Hard's lingering roots.
        }
        const step=trial==='standing at 30fps'?1000/30:1000/60;
        for(let ms=0;ms<(chapter==='tundra'?760:chapter==='forest'?620:432);ms+=step)c.encounter.step(step);
        results[trial]=first;
      }
    }finally{Object.assign(p,saved);p.slideRiseMs=saved.slideRiseMs;c.guardian=guardian;s.takeDamage=damage;}
    return results;
  },{chapter,warning});
  assert.ok(trials.standing!==null&&trials['standing at 30fps']!==null,chapter+' standing hit at 60 and 30fps');
  for(const name of ['entry clearance','held','rising'])assert.equal(trials[name],null,chapter+' '+name);
}

async function arenaLandingsAndCuts(browser){
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,ignoreHTTPSErrors:Boolean(process.env.GRIM_BASE_URL)});
  try{
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await boot(page);
    await page.locator('#home-test-save').tap();await page.locator('#home-enter-btn').tap();
    await page.locator('#bosses-btn').tap();
    for(const chapter of ['forest','caves','ashlands','finalRealm']){
      await page.locator('#boss-grid [data-chapter="'+chapter+'"]').tap();
      await page.locator('#boss-battle').tap();
      await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign?.guardian);
      await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],b=s.campaign.guardian;
        // The full Gatekeeper pilot plays the breach. Start its arena phase here.
        if(b.gatehouse)s.campaign.encounter.startCourt(b);
        s.player.invulMs=10000;s.drawScene();
      });
      for(const [direction,frameMs] of [[-1,1000/120],[1,1000/30],[0,17]]){
        await page.evaluate(dir=>{
          const s=grimRun.scene.scenes[0],bounds=s.campaign.encounter.bounds(s.campaign.guardian);
          s.player.x=dir<0?bounds.right-8:bounds.left+8;
          s.player.y=s.terrain.groundAt(s.player.x);
        },direction);
        const key=direction<0?'ArrowLeft':'ArrowRight';
        if(direction)await page.keyboard.down(key);
        await page.keyboard.press('Space');
        const jump=await page.evaluate(dt=>{
          const s=grimRun.scene.scenes[0],p=s.player,start=p.x,fall=s.fallCount;
          const airborne=!p.grounded;
          const draw=s.drawScene;let below=0;
          try{
            s.drawScene=()=>{};
            for(let i=0;!p.grounded&&i*dt<1100;i++){
              s.update(0,dt);
              below=Math.max(below,p.y-s.terrain.groundAt(p.x));
            }
          }finally{s.drawScene=draw;s.drawScene();}
          return {airborne,landed:p.grounded,below,dx:p.x-start,extraFall:s.fallCount-fall};
        },frameMs);
        if(direction)await page.keyboard.up(key);
        assert(jump.airborne&&jump.landed&&jump.below<=.01&&jump.extraFall===0,chapter+' '+JSON.stringify(jump));
        assert.equal(Math.sign(jump.dx),direction);
      }
      await advance(page,'frames',24);
      await page.locator('#attack-btn').tap();
      const swing=await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],result=[];
        for(let i=0;i<24;i++){
          s.update(0,1000/60);
          const bodies=[...Object.values(s.visuals.reaperPoseSprites),...s.motionArt.body,
            ...s.combatArt.reaper,s.powerArt.action,s.slideArt.sprite,s.motionArt.rising.sprite,s.reactionArt.body];
          result.push({rising:s.motionArt.rising.sprite.visible,count:bodies.filter(v=>v?.visible&&v.alpha>.01).length});
        }
        return result;
      });
      assert(swing.some(f=>f.rising),chapter+' uses the registered scythe');
      assert(swing.every(f=>f.count===1),chapter+' draws exactly one Reaper through the full swing and recovery');
      const recovered=await page.evaluate(()=>{
        const s=grimRun.scene.scenes[0],frame=s.worldSnapshot(),floor=s.terrain.groundAt(s.player.x);
        Object.assign(frame.player,{grounded:false,y:floor+95,velocityY:700});
        s.applyRewindSnapshot(frame);s.update(0,17);
        return s.player.grounded&&s.player.y===floor&&s.player.x===frame.player.x&&s.player.hp===frame.player.hp;
      });
      assert(recovered,chapter+' repairs a previously saved fall at the same arena position');
      await page.locator('#pause-btn').tap();await page.locator('#campaign-save-menu').tap();
      await page.locator('#boss-back').tap();
      console.log(chapter+' left, right and standing landings and single-body Cut passed');
    }
    assert.deepEqual(errors,[]);
  }finally{await ctx.close();}
}

async function arenaInputs(page){
  await checkArenaLayout(page);
  const touch=await page.context().newCDPSession(page);
  const box=await page.locator('#arena-joystick').boundingBox();
  const stick=(x,y,id)=>stickPoint(box,x,y,id);
  const cut=await controlPoint(page,'attack',2);
  const send=async(type,...points)=>{
    await touch.send('Input.dispatchTouchEvent',{type,touchPoints:points});
    // Chromium coalesces pointer moves until the next display frame.
    if(type==='touchMove')await page.evaluate(()=>new Promise(requestAnimationFrame));
  };
  const pose=()=>page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],b=s.campaign.guardian;
    return {x:s.player.x,cam:s.cameraX,dir:s.ui.arenaDirection,mark:b.overhaul===2?s.campaign.encounter.vinePoint(b,0).x:b.overhaul?b.lockX:b.rootX,hp:s.player.hp,
      slide:s.player.holdSlide,jump:s.player.jumpHeld,grounded:s.player.grounded,cut:s.player.attackMs>0};
  });
  try{
    const overhaul=await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian?.overhaul);
    await untilBossPhase(page,overhaul?'wind':'roots',10);
    if(overhaul)await page.evaluate(()=>{grimRun.scene.scenes[0].player.invulMs=10000;});
    const start=await pose();
    const markVisible=await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],b=s.campaign.guardian,x=b.overhaul===2?s.campaign.encounter.vinePoint(b,0).x:b.overhaul?b.lockX:b.rootX;
      const elem=document.elementFromPoint(x-s.cameraX,s.terrain.anchorAt(x)-s.renderCameraY-4);
      return !elem?.closest('button,#arena-joystick');
    });
    if(overhaul!==1)assert.ok(markVisible,'The first target is clear of the touch buttons');
    await send('touchStart',stick(0,0));
    await send('touchMove',stick(.10,.08));await advance(page,'frames',2);
    const neutral=await pose();assert.equal(neutral.dir,0);assert.equal(neutral.x,start.x);
    assert(!neutral.slide&&!neutral.jump);
    await send('touchMove',stick(1,0));await advance(page,'frames',8);
    await send('touchMove',stick(1,-1));await advance(page,'frames',2);
    const jumping=await pose();assert(jumping.dir===1&&jumping.jump&&!jumping.grounded);
    await send('touchStart',stick(1,-1),cut);assert((await pose()).cut,'jump and cut together');
    await send('touchEnd',cut);
    await send('touchMove',stick(1,0));await advance(page,'frames',38);
    const moved=await pose();assert.ok(moved.x>start.x+80);
    if(!overhaul)assert.equal(moved.mark,start.mark);assert.equal(moved.cam,start.cam);
    await send('touchMove',stick(1,1));const lowRight=await pose();assert(lowRight.slide&&lowRight.dir===1);
    await send('touchMove',stick(-1,1));await advance(page,'frames',4);
    const lowLeft=await pose();assert(lowLeft.slide&&lowLeft.dir===-1&&lowLeft.x<moved.x);
    await send('touchStart',stick(-1,1),stick(1,0,3));assert.equal((await pose()).dir,-1);
    await send('touchEnd',stick(1,0,3));
    await send('touchMove',stick(0,0));const centered=await pose();assert(!centered.slide&&centered.dir===0);
    await send('touchMove',stick(-1,-1));const highLeft=await pose();assert(highLeft.jump&&highLeft.dir===-1);
    await send('touchMove',stick(0,-2)); // The captured finger has left the pad.
    await advance(page,'frames',80);
    await send('touchMove',stick(.04,-1));
    assert((await pose()).grounded,'a held up direction does not jump again on landing');
    await send('touchMove',stick(1,1));await send('touchCancel');
    const canceled=await pose();assert(!canceled.slide&&canceled.dir===0);
    assert(!await page.locator('#arena-joystick').evaluate(el=>el.hasAttribute('data-held')));
    // Releasing one source must preserve the other source of the same action.
    await page.keyboard.down('ArrowLeft');await page.keyboard.down('ArrowDown');
    await send('touchStart',stick(-1,1));await send('touchEnd');
    const keyboard=await pose();assert(keyboard.dir===-1&&keyboard.slide);
    await page.keyboard.up('ArrowLeft');await page.keyboard.up('ArrowDown');
    await send('touchStart',stick(1,1));
    const pause=await controlPoint(page,'pause',2);
    await send('touchStart',stick(1,1),pause);await send('touchEnd',pause);
    await page.locator('#pause-screen').waitFor();await send('touchEnd');
    await resume(page);const resumed=await pose();assert(!resumed.slide&&resumed.dir===0);
    await page.keyboard.down('ArrowLeft');await advance(page,'frames',3);
    await page.locator('#pause-btn').tap();await page.keyboard.up('ArrowLeft');
    await resume(page);const stopped=await pose();await advance(page,'frames',4);
    assert.equal((await pose()).x,stopped.x);
    assert.equal((await pose()).hp,start.hp);
    const view=page.viewportSize();
    await page.setViewportSize({width:view.height,height:view.width});
    await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,view.height);
    if(!overhaul){assert.equal((await pose()).mark,start.mark);assert.equal((await pose()).x,stopped.x);}
    else assert.ok(await page.evaluate(()=>{const s=grimRun.scene.scenes[0],b=s.campaign.encounter.bounds(s.campaign.guardian);return s.player.x>=b.left&&s.player.x<=b.right;}),'rotation leaves player within resized arena');
    await page.setViewportSize(view);
    await page.waitForFunction(w=>grimRun.scene.scenes[0].width===w,view.width);
  }finally{await touch.detach();}
}


async function pilotHart(page,stopAtFall=false,miss="") {
  return page.evaluate(async ({stopAtFall,miss})=>{
    const {rollingBurr}=await import('./assets/campaign/forest-hunt-art.js');
    const s=grimRun.scene.scenes[0],e=s.campaign.encounter,p=s.player,draw=s.drawScene;
    const holds=new Set(),events=[],seen=new Set(),starting={hp:p.hp,god:s.godMode};
    function hold(action,on) {
      if(on&&!holds.has(action)){holds.add(action);s.ui.pressHold(action,'forest-pilot');}
      if(!on&&holds.delete(action))s.ui.releaseHold(action,'forest-pilot');
    }
    let last='',minHp=s.campaign.guardian.hp;
    try {
      s.drawScene=()=>{};
      for(let i=0;i<60*100&&s.state==='playing';i++) {
        const b=s.campaign.guardian;if(!b)break;
        minHp=Math.min(minHp,b.hp);
        const event=[b.pass,b.phase,b.armed,b.hp,p.hp,b.second,b.returning].join('/');
        if(last!==event){
          events.push([i,event,Math.round(p.x-b.standX)]);last=event;
          if(b.phase==='land'||b.phase==='open'){
            e.render();
            if(e.grove.prompt.text==='Tap Cut · heartwood'&&!e.target())
              throw Error('Heartwood marked before it opened');
          }
        }
        if(b.phase==='fall'||b.phase==='cleared') {
          if(stopAtFall)break;
          for(const a of [...holds])hold(a,false);
          s.update(0,1000/60);continue;
        }
        const skip=miss==="all"||(miss==="first"&&b.pass===0),far=b.dir<0?0:1;
        const slot=b.armed>=0?b.armed:b.spent===far?1-far:far;
        const knot=e.vinePoint(b,slot);
        const pt=b.phase==='open'?e.heart(b):knot;
        let goal=pt.x+b.dir*51;
        if(skip&&b.phase!=='open'&&b.phase!=='land')goal=e.world(b,.5);
        let jump=false,slide=false;
        if(b.phase==='hoof'){
          const q=rollingBurr(e,{...b,phase:'burr',ms:0});
          const ahead=(p.x-q.x)*b.dir;
          jump=e.duration(b)-b.ms<120&&ahead>=-33&&ahead<86;
        }else if(b.phase==='burr'){
          const burr=rollingBurr(e,b);
          const later=rollingBurr(e,{...b,ms:b.ms+1});
          const speed=Math.abs(later.x-burr.x),distance=(p.x-burr.x)*b.dir;
          goal=p.x;
          jump=distance<41+speed*145&&distance> -55;
        }else if(b.phase==='bound'||b.phase==='wind'){
          // Approach the vine during the tell. A missed trap leaves the charge live.
          const x=e.world(b,b.dir>0?0:1),z=e.world(b,b.dir>0?1:0);
          const passMs=e.duration({...b,phase:'bound'})*Math.max(0,Math.min(1,(p.x-x)/(z-x)));
          slide=b.phase==='bound'&&Math.abs(b.ms-passMs)<370;
          if(b.phase==='wind'&&passMs<230&&e.duration(b)-b.ms<95)slide=true;
        }
        const bounds=e.bounds(b);goal=Math.max(bounds.left+1,Math.min(bounds.right-1,goal));
        hold('left',goal<p.x-6);hold('right',goal>p.x+6);
        hold('jump',jump);hold('slide',slide);
        const aim=e.target(),distance=aim?Math.abs(aim.x-p.x):Infinity;
        if((b.phase==='open'||(!skip&&b.armed<0&&b.phase!=='burr'))&&distance>=22&&distance<=92
          &&p.attackCooldownMs<=0&&Math.sign(aim.x-p.x)===b.facing)s.attack();
        if(b.returning)seen.add('return charge');
        if(b.caught)seen.add('snare');if(b.phase==='open'&&!b.caught)seen.add('missed opening');
        if(b.phase==='burr')seen.add(b.second?'second burr':'burr');
        if(b.phase==='open'&&b.cuts)seen.add('heart');if(b.armed>=0)seen.add('vine '+b.armed);
        s.update(0,1000/60);
      }
    }finally{
      for(const a of [...holds])hold(a,false);s.drawScene=draw;s.drawScene();
    }
    return {starting,remaining:s.campaign.guardian?.hp??0,minHp,playerHp:p.hp,state:s.state,
      moves:[...seen],events};
  },{stopAtFall,miss});
}

async function pilotGuardian(page,stopAtFall=false){
  return page.evaluate(stopAtFall=>{
      const s=grimRun.scene.scenes[0],e=s.campaign.encounter,p=s.player;
      const log=[],draw=s.drawScene,frames=60*150;
      const holds=new Set();
      function hold(action,on){
        if(on&&!holds.has(action)){holds.add(action);s.ui.pressHold(action,'guardian-pilot');}
        if(!on&&holds.delete(action))s.ui.releaseHold(action,'guardian-pilot');
      }
      const starting={hp:p.hp,invul:p.invulMs,god:s.godMode,loadout:s.runLoadout};
      let previous='',lastX=p.x,lastHp=p.hp,goal=p.x,lastSerial=-1,lastPhase='',minHp=s.campaign.guardian.hp;
      try{
        s.drawScene=()=>{};
        for(let i=0;i<frames&&s.state==='playing';i++){
          const b=s.campaign.guardian;
          if(!b)break;
          minHp=Math.min(minHp,b.hp);
          const event=b.phase+':'+b.attack+':'+b.serial;
          if(event!==previous){log.push([i,b.phase,b.attack,b.hp,p.hp]);previous=event;}
          if(b.phase==='fall'||b.phase==='cleared'){
            if(stopAtFall)break;
            for(const action of [...holds])hold(action,false);
            s.update(0,1000/60);continue;
          }
          const {left,right}=e.bounds(b);
          const dist=Math.abs(p.x-b.bossX);
          const tier=e.tier(b);
          const danger=['wind','live'].includes(b.phase)&&b.attack!=='advance';
          // Determine a reachable refuge from the committed, future geometry,
          // not from a collision bypass. All actual damage still goes through
          // the same game loop, ordinary player movement and weapon animation.
          if(lastSerial!==b.serial||lastPhase!==b.phase){
            const candidates=[];
            for(let x=left;x<=right;x+=8)candidates.push(x);
            candidates.push(right);
            const guard=b.phase==='wind'||b.phase==='live';
            const threat=[];
            if(guard&&b.attack!=='advance'){
              const live={...b,phase:'live'};
              for(let j=0;j<=20;j++){
                live.ms=e.length(live)*j/20;
                if(b.phase==='live'&&live.ms<b.ms)continue;
                for(const h of e.hazards(live))threat.push(h);
              }
            }
            const safe=x=>!threat.some(h=>x+24>h.x&&x-24<h.x+h.width);
            const cost=x=>Math.abs(Math.abs(x-b.bossX)-50)+Math.abs(x-p.x)*.36;
            const safePositions=candidates.filter(safe).sort((a,z)=>cost(a)-cost(z));
            goal=safePositions[0]??candidates.sort((a,z)=>cost(a)-cost(z))[0];
            lastSerial=b.serial;lastPhase=b.phase;
          }
          if(!danger){
            const side=Math.sign(p.x-b.bossX)||-1;
            goal=Math.max(left,Math.min(right,b.bossX+side*50));
          }
          const delta=goal-p.x;
          hold('left',delta< -10);hold('right',delta>10);
          const overhead=danger&&['sweep','lash'].includes(b.attack);
          const low=danger&&['roots','slam'].includes(b.attack);
          const imminent=b.phase==='live'||(b.phase==='wind'&&e.length(b)-b.ms<220);
          hold('slide',overhead&&imminent);
          const nearGroundThreat=low&&imminent&&e.hazards({...b,phase:'live',ms:b.phase==='live'?b.ms:0})
            .some(h=>p.x+30>h.x&&p.x-30<h.x+h.width);
          if(p.grounded&&!nearGroundThreat)hold('jump',false);
          if(nearGroundThreat&&p.grounded&&!holds.has('slide'))hold('jump',true);
          // Get the face direction from movement, including an occasional step
          // back toward the boss if the safe refuge has turned the Reaper away.
          const facing=Math.sign(b.bossX-p.x)||b.facing;
          if(!danger&&dist<95&&dist>22&&b.facing!==facing){
            hold('left',facing<0);hold('right',facing>0);
          }
          if(dist<105&&dist>12&&b.facing===facing&&p.attackCooldownMs<=0)s.attack();
          s.update(0,1000/60);
          lastX=p.x;lastHp=p.hp;
        }
      }finally{
        for(const action of [...holds])hold(action,false);
        s.drawScene=draw;s.drawScene();
      }
      return {starting,remaining:s.campaign.guardian?.hp??0,minHp,playerHp:p.hp,state:s.state,
        elapsedFrames:log.at(-1)?.[0],events:log.slice(-80)};
    },stopAtFall);
}

async function guardianOverhaul(browser,viewport,hard){
  const ctx=await browser.newContext({viewport,hasTouch:true});
  const page=await ctx.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const tap=id=>page.locator('#'+id).tap();
  const capture=async name=>{
    const dir=path.join(root,'test-results','guardian-overhaul');
    fs.mkdirSync(dir,{recursive:true});
    await page.screenshot({path:path.join(dir,viewport.width+'x'+viewport.height+'-'+(hard?'hard':'normal')+'-'+name+'.png')});
  };
  try{
    await boot(page);await tap('home-test-save');await tap('home-enter-btn');await tap('bosses-btn');
    await page.locator('#boss-grid [data-chapter="forest"]').tap();
    if(hard)await tap('boss-hard');
    await tap('boss-battle');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign?.guardian?.overhaul===2);
    const start=await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],b=s.campaign.guardian;
      return {hp:b.hp,maxHp:b.maxHp,hard:s.campaign.hard,god:s.godMode,width:s.width,playerHp:s.player.hp};
    });
    assert.equal(start.hard,hard);assert.equal(start.god,false);assert.equal(start.hp,start.maxHp);
    // Touch coverage uses temporary invulnerability to isolate input from combat.
    // A separate fresh rematch below runs without invulnerability.
    await page.evaluate(()=>{grimRun.scene.scenes[0].player.invulMs=20000;});
    await holdControl(page,'right',180);
    const right=await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],b=s.campaign.guardian;
      return {x:s.player.x,bound:s.campaign.encounter.bounds(b).right,screen:s.player.x-s.cameraX};
    });
    assert.ok(Math.abs(right.x-right.bound)<1,'right edge reached by touch');
    await holdControl(page,'left',180);
    const left=await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0],b=s.campaign.guardian;
      return {x:s.player.x,bound:s.campaign.encounter.bounds(b).left,screen:s.player.x-s.cameraX,dir:s.ui.arenaDirection};
    });
    assert.ok(Math.abs(left.x-left.bound)<1,'left edge reached by touch');
    assert.ok(right.screen-left.screen>=start.width-50,'full-width movement');
    assert.equal(left.dir,0);
    await capture('arena');
    await page.waitForFunction(()=>{
      const s=grimRun.scene.scenes[0];return ['forest-hart','forest-grove','forest-glade'].every(k=>s.textures.exists(k));
    });
    await arenaInputs(page);
    await tap('pause-btn');
    await tap('campaign-save-menu');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='bossMenu');
    assert.equal(await page.locator('#boss-hard').isChecked(),hard,'return to the same boss keeps the difficulty');
    await tap('boss-battle');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign?.guardian?.overhaul===2);
    await checkOverhead(page,'forest');
    const result=await pilotHart(page,false,hard?'first':'');
    assert.equal(result.playerHp,result.starting.hp,'All tested exchanges have a damage-free answer');
    for(const move of ['snare','burr','vine 0','vine 1','heart',...(hard?['missed opening','second burr']:[])])
      assert(result.moves.includes(move),move+' played through');
    await capture('pilot');
    console.log('Guardian pilot',viewport,hard,JSON.stringify(result));
    assert.equal(result.starting.god,false);
    assert.equal(result.starting.hp,start.playerHp);
    assert.ok(result.minHp<start.hp,'real Scythe contact reduced boss health');
    assert.equal(result.remaining,0,'Scythe-only pilot completed the boss');
    assert.equal(result.state,'bossMenu','ordinary victory returned to Bosses');
    assert.match(await page.locator('#boss-result').innerText(),/Victory/);
    if(hard&&viewport.width===344){
      assert(await page.locator('#boss-hard').isChecked());
      await tap('boss-battle');
      await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign?.guardian?.overhaul===2);
      const evaded=await pilotHart(page,false,'all');
      assert.deepEqual([evaded.state,evaded.playerHp],['bossMenu',3]);
      assert(evaded.moves.includes('return charge')&&!evaded.moves.includes('snare'),'Scythe-only victory through missed openings');
    }
    await tap('boss-battle');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign?.guardian?.overhaul===2);
    await require('./guardian-dodge-cues-browser.js')(page,stickPoint);
    await tap('pause-btn');await tap('campaign-save-menu');
    await tap('boss-battle');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign?.guardian?.overhaul===2);
    const guided=await require('./guardian-scythe-cues-browser.js')(page,stickPoint,hard?9:0);
    console.log('Forest caption-led touch clear',viewport,hard?'Hard':'Normal',guided);
    assert.deepEqual(errors,[],'no uncaught browser errors');
  }finally{await ctx.close();}
}

// A mid-wind Campaign snapshot captured on 23ec997, before the hart shipped.
async function originalForestArena(browser){
  const fixture=require('./fixtures/forest-trunk-arena.json');
  const ctx=await browser.newContext({viewport:{width:fixture.width,height:fixture.height},hasTouch:true});
  try{
    const page=await ctx.newPage();await boot(page);
    await page.evaluate(({key,fixture})=>localStorage.setItem(key,JSON.stringify(fixture)),{key,fixture});
    await restoreForest(page);await resume(page);
    assert.deepEqual(await page.evaluate(()=>grimRun.scene.scenes[0].campaign.guardian),fixture.world.guardian);
    await defeatGuardian(page);await advance(page,'frames',70);
    await playingStory(page,'passage-open.webm');await page.locator('#forest-story-skip').tap();
    await page.getByText('FOREST CLEARED',{exact:true}).waitFor();
    console.log('Previous Forest trunk fight resumed, cleared and awarded its Campaign victory.');
  }finally{await ctx.close();}
}

async function bossGallery(browser, viewport){
  const ctx=await browser.newContext({viewport,hasTouch:true});
  const page=await ctx.newPage();
  const tap=id=>page.locator('#'+id).tap();
  const detail=chapter=>page.locator('#boss-grid [data-chapter="'+chapter+'"]').tap();
  async function battle(){
    await tap('boss-battle');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign?.guardian);
  }
  const text=id=>page.locator('#'+id).innerText();
  const chapterKeys=Object.keys(bossMeters);
  const records=()=>page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)
    .filter(([k])=>k.includes('-attempt-v1'))));
  async function leave(){
    await tap('pause-btn');await tap('campaign-save-menu');
    assert.equal(await page.locator('#boss-detail').isVisible(),true);
  }
  try{
    await boot(page);
    assert.match(await text('home-test-save'),/Admin Mode/);
    await tap('home-enter-btn');await tap('bosses-btn');
    await page.locator('#boss-grid button').first().waitFor();
    assert.equal(await page.locator('#boss-grid .silhouette').count(),8);
    await detail('forest');assert.equal(await text('boss-title'),'???');
    assert(await page.locator('#boss-battle').isDisabled());
    await tap('boss-back');await tap('boss-back');

    // Create a genuine suspended run, then supply older chapter records.
    await tap('campaign-btn');await tap('campaign-primary');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
    await advance(page,'frames',8);
    await tap('pause-btn');await tap('campaign-save-menu');
    const before=await records();
    const progress=await page.evaluate(()=>{
      const record={forest:{cleared:true,bonus:1,bonusTotal:4},foothills:{cleared:true,bonus:3,bonusTotal:3},
        tundra:{cleared:true,hardCleared:true,bonus:1,bonusTotal:6}};
      localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify(record));
      return record;
    });
    await tap('bosses-btn');await detail('foothills');
    assert.equal(await text('boss-wins'),'1');assert.match(await text('boss-lore'),/cairns/);
    assert(await page.locator('#boss-battle').isDisabled());
    await tap('boss-back');await detail('tundra');
    assert.equal(await text('boss-wins'),'4');assert.match(await text('boss-earlier'),/1$/);
    assert.equal(await text('boss-normal-record'),'2 wins · 0 losses');
    assert.equal(await page.locator('#boss-hard').isEnabled(),true);
    await tap('boss-back');await detail('forest');
    assert.equal(await text('boss-wins'),'2');
    assert(await page.locator('#boss-hard').isDisabled());
    await battle();await defeatGuardian(page);await advance(page,'frames',75);
    assert.equal(await text('boss-result'),'Normal · Victory');assert.equal(await text('boss-wins'),'3');
    assert(await page.locator('#boss-hard').isDisabled());
    assert.deepEqual(await records(),before);
    const bank=(await wallet(page)).souls;
    // Simulate interruption between the atomic wallet write and its Campaign
    // slot mirror, then buy a revival from a separate gallery fight.
    await page.evaluate(key=>{
      GRIM_META.save(GRIM_META.load());
      const wallet=JSON.parse(localStorage.getItem(GRIM_META.KEY));
      wallet.forestRecovery=localStorage.getItem(key);
      localStorage.setItem(GRIM_META.KEY,JSON.stringify(wallet));localStorage.removeItem(key);
    },key);
    await battle();
    const lethal=()=>page.evaluate(()=>{const s=grimRun.scene.scenes[0];s.player.hp=1;s.player.invulMs=0;s.takeDamage(1,'boss');});
    await lethal();await advance(page,'frames',160);await tap('revive-yes-btn');await finishRevival(page);
    assert.equal((await wallet(page)).souls,bank-3);
    await lethal();await advance(page,'frames',160);
    assert.equal(await text('boss-result'),'Normal · Defeat');assert.equal(await text('boss-losses'),'1');
    assert.deepEqual(await records(),before);assert.equal((await wallet(page)).souls,bank-3);
    const normal=await page.evaluate(()=>JSON.parse(localStorage.getItem(GRIM_META.CAMPAIGN_PROGRESS)));
    const {bossStats,...legacy}=normal.forest;
    assert.deepEqual({...normal,forest:legacy},progress);
    await page.reload();await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='home');
    await page.evaluate(()=>{grimRun.scene.scenes[0].sys.sceneUpdate=()=>{};});
    await tap('home-test-save');await tap('home-enter-btn');await tap('bosses-btn');
    await page.locator('#boss-grid button').first().waitFor();
    assert.equal(await page.locator('#boss-grid .silhouette').count(),0);
    for(const chapter of chapterKeys){
      await detail(chapter);
      assert.equal(await text('boss-wins'),'0');assert(await page.locator('#boss-hard').isEnabled());
      for(const hard of [false,true]){
        if(hard)await tap('boss-hard');
        await battle();
        const fight=await page.evaluate(()=>{
          const s=grimRun.scene.scenes[0],c=s.campaign;
          return [c.chapter,c.hard,c.guardian?.phase,s.distance,s.player.hp===s.player.maxHp,s.godMode];
        });
        assert.deepEqual(fight,[chapter,hard,'arrival',bossMeters[chapter],true,false]);
        const manual=['forest','caves','ashlands'].includes(chapter);
        assert.equal(await page.locator('#arena-joystick').isVisible(),manual,chapter+' arrival layout');
        assert.equal(await page.locator('#jump-btn').isVisible(),!manual);
        assert.equal(await page.locator('#slide-btn').isVisible(),!manual);
        await checkOverhead(page,chapter);
        if(chapter==='forest')await arenaInputs(page);
        await advance(page,'frames',6);await leave();
      }
      await tap('boss-back');
    }
    await tap('boss-back');await tap('menu-test-save');await tap('bosses-btn');await detail('forest');
    assert.equal(await text('boss-wins'),'3');assert.equal(await text('boss-losses'),'1');
    assert(await page.locator('#boss-hard').isDisabled());
    assert.deepEqual(await records(),before);
    await tap('boss-back');await tap('boss-back');await tap('campaign-btn');await tap('campaign-primary');
    await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='paused');
    assert.deepEqual(comparable(await saved(page)),comparable(JSON.parse(before[key])));
    console.log('Boss gallery: silhouettes, legacy records, gates, win/loss, 16 direct fights, Admin isolation and Campaign resume passed.',viewport);
  }finally{await ctx.close();}
}

// Follow the existing touch pilots and inspect the Web Audio sources they start.
// Gameplay frames are accelerated; audio-source clocks still use real time.
async function bossFoley(browser, chosen) {
  const reduced=process.argv.includes('--reduce-effects');
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,ignoreHTTPSErrors:true,
    reducedMotion:reduced?'reduce':'no-preference'});
  const page=await ctx.newPage(), errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const fights={
    forest:[defeatGuardian,'hart-release','forest-hart'],
    foothills:[defeatStoneGuardian,'stone-break','stone-pursuit'],
    tundra:[defeatFrostCrown,'frost-break','frost-duel'],
    caves:[defeatBroodmother,'brood-fall','brood-ambush'],
    crystals:[defeatPrism,'prism-break','prism-duel'],
    ashlands:[defeatCinder,'cinder-fall','cinder-hearth'],
    lava:[defeatBasalt,'basalt-fall','basalt-causeway'],
    finalRealm:[defeatGatekeeper,'gate-release','gatehouse-keeper']
  };
  try {
    await boot(page);
    if(reduced)assert(await page.evaluate(()=>{
      const s=grimRun.scene.scenes[0];return s.reducedMotion&&s.reducedFlashes;
    }));
    await page.evaluate(()=>{
      const Base=window.GrimBossFoley;
      window.GrimBossFoley=class extends Base {
        constructor(...args) { super(...args); window.testFoley=this; }
        play(name,position) {
          if (!this.cues.has(name)) throw Error('Missing boss cue: '+name);
          window.testCues.push(name);
          return super.play(name,position);
        }
      };
      const start=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args) {
        if (this.buffer && this.buffer===window.testFoley?.buffer) window.testStarts.push(args[1]);
        return start.apply(this,args);
      };
      window.testCues=[]; window.testStarts=[];
    });
    await page.locator('#home-test-save').tap();
    await page.locator('#home-enter-btn').tap();
    await page.locator('#bosses-btn').tap();
    for (const [chapter,[win,ending,texture]] of Object.entries(fights)) {
      if (chosen && !chosen.includes(chapter)) continue;
      await page.locator('#boss-grid [data-chapter="'+chapter+'"]').tap();
      for (const hard of [false,true]) {
        if (hard) await page.locator('#boss-hard').check();
        await page.evaluate(()=>{window.testCues=[];window.testStarts=[];});
        await page.waitForFunction(key=>window.testFoley?.chapter===key && !!testFoley.buffer,chapter);
        await page.locator('#boss-battle').tap();
        await page.waitForFunction(key=>{const s=grimRun.scene.scenes[0];return s.campaign?.guardian && s.textures.exists(key);},texture);
        await page.evaluate(()=>grimRun.scene.scenes[0].drawScene());
        await win(page);
        const report=await page.evaluate(()=>({cues:[...new Set(testCues)],starts:testStarts.length,
          voices:testFoley.voices.size,rate:GRIM_ACTION_AUDIO.context.sampleRate}));
        assert.ok(report.cues.includes(ending),chapter+' defeat must sound: '+report.cues);
        assert.ok(report.cues.length>=5 && report.starts>=5,chapter+' audible attack sequence');
        assert.ok(report.voices<=4);
        await advance(page,'frames',150);
        await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='bossMenu');
        assert.equal(await page.evaluate(()=>testFoley.voices.size),0);
        console.log(chapter,hard?'Hard':'Normal',report.starts+' sample starts:',report.cues.join(', '));
      }
      await page.locator('#boss-back').tap();
    }
    assert.deepEqual(errors,[]);
  } finally { await ctx.close(); }
}

(async()=>{
  if(!process.env.GRIM_BASE_URL){
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    url.port=String(server.address().port);
  }
  const browser=await chromium.launch({executablePath:process.env.GRIM_CHROME||undefined,
    args:[...(renderer==='canvas'?['--disable-webgl']:[]),'--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader']});
  try{
    if(['--campaign-souls','--loadout-economy','--endless-wallet'].some(flag=>process.argv.includes(flag))){
      await require('./campaign-souls-browser.js')(browser,{boot,wallet,advance,touchApproach,finishRevival,soulResult,
        fights:{forest:defeatGuardian,foothills:defeatStoneGuardian,tundra:defeatFrostCrown,caves:defeatBroodmother,
          crystals:defeatPrism,ashlands:defeatCinder,lava:defeatBasalt,finalRealm:defeatGatekeeper}});
      return;
    }
    if(process.argv.includes('--frame-pacing')){
      await require('./frame-pacing-browser.js')(browser,{url,boot,start,runForest,untilBossPhase,saved,comparable,
        wallet,resume,restoreForest,advance},process.argv.includes('--baseline'));
      return;
    }
    if(process.argv.includes('--rewind-saves')){
      await rewindSaveMigration(browser);
      return;
    }
    if(process.argv.includes('--rewind-feedback')){
      await require('./rewind-feedback-browser.js')(browser,{boot,openChapters,advance,resume});
      return;
    }
    if(process.argv.includes('--rapid-fire-and-boots')){
      await require('./rapid-fire-and-boots-browser.js')(browser,{boot,openChapters,resume});
      return;
    }
    if(process.argv.includes('--visual-settings')){
      await require('./visual-settings-browser.js')(browser,{boot,advance,saved,comparable,wallet,reopen,resume,untilBossPhase});
      return;
    }
    if(process.argv.includes('--health-feedback')){
      await require('./health-feedback-browser.js')(browser,{boot,start,restoreForest,resume,wallet,advance});
      return;
    }
    if(process.argv.includes('--hazard-feedback')){
      await require('./hazard-feedback-browser.js')(browser,{boot,openChapters,resume,advance,holdControl,touchApproach});
      return;
    }
    if(process.argv.includes('--terrain-audio')){
      await require('./terrain-audio-browser.js')(browser,{boot,openChapters,resume,advance,holdControl});
      return;
    }
    if(process.argv.includes('--crossbow-feedback')){
      await require('./crossbow-feedback-browser.js')(browser,{boot,openChapters,resume,advance,touchApproach});
      return;
    }
    if(process.argv.includes('--rush-and-bones')){
      await require('./rush-and-bones-browser.js')(browser,{boot,openChapters,resume,advance});
      return;
    }
    if(process.argv.includes('--wing-flight')){
      await require('./wing-flight-browser.js')(browser,{boot,openChapters,resume,advance,holdControl});
      return;
    }
    if(process.argv.includes('--delay-and-cleave')){
      await require('./delay-and-cleave-browser.js')(browser,{boot,openChapters,resume,advance,holdControl});
      return;
    }
    if(process.argv.includes('--enemy-feedback')){
      await require('./enemy-feedback-browser.js')(browser,{boot,resume,advance});
      return;
    }
    if(process.argv.includes('--victory-audio')){
      await require('./victory-audio-browser.js')(browser,{boot,openChapters,advance,wallet,soulResult,defeatGatekeeper,defeatGuardian});
      return;
    }
    if(process.argv.includes('--menu-audio')){
      await require('./menu-audio-browser.js')(browser,{url,boot,advance,wallet});
      return;
    }
    if(process.argv.includes('--endless-score')){
      await require('./endless-score-browser.js')(browser,{boot,advance});
      return;
    }
    if(process.argv.includes('--transition-audio')){
      await require('./transition-audio-browser.js')(browser,{boot,runForest,saved,comparable,wallet,reopen,resume});
      return;
    }
    if(process.argv.includes('--road-feedback')){
      await require('./road-feedback-browser.js')(browser,{boot,openChapters,resume,advance,holdControl,touchApproach});
      return;
    }
    if(process.argv.includes('--run-feedback')){
      await require('./run-feedback-browser.js')(browser,{boot,openChapters,wallet,advance});
      return;
    }
    if(process.argv.includes('--sound-settings')){
      await require('./sound-settings-browser.js')(browser,{boot,start,runForest,untilBossPhase,stickPoint,advance,
        saved,comparable,wallet,reopen,resume,expectScore});
      return;
    }
    if(process.argv.includes('--endless-playtest')){
      await require('./endless-playtest-browser.js')(browser,{url,boot,advance,finishRevival,wallet});
      return;
    }
    if(process.argv.includes('--summit-strike')){
      await require('./summit-strike-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--silk-sling')){
      await require('./silk-sling-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,controlPoint,defeatBroodmother,wallet});
      return;
    }
    if(process.argv.includes('--silk-spring')){
      await require('./silk-spring-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        holdControl,untilBossPhase,wallet,checkArenaLayout});
      return;
    }
    if(process.argv.includes('--blindside')){
      await require('./blindside-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,holdControl,untilBossPhase,wallet,checkArenaLayout,moveInArena});
      return;
    }
    if(process.argv.includes('--silk-spool')){
      await require('./silk-spool-browser.js')(browser,{boot,advance,openChapters,touchApproach,resume,controlPoint,untilBossPhase,wallet,checkArenaLayout});
      return;
    }
    if(process.argv.includes('--twin-wings')){
      await require('./twin-wings-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--silk-slice')){
      await require('./silk-slice-browser.js')(browser,{boot,advance,openChapters,touchApproach,resume,holdControl,controlPoint,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--bat-recall')){
      await require('./bat-recall-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--pack-hunt')){
      await require('./pack-hunt-browser.js')(browser,{boot,advance,openChapters,touchApproach,resume,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--ice-curl')){
      await require('./ice-curl-browser.js')(browser,{boot,advance,openChapters,touchApproach,resume,controlPoint,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--frost-flip')){
      await require('./frost-flip-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--snowball')){
      await require('./snowball-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--ice-quiver')){
      await require('./ice-quiver-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--crown-saw')){
      await require('./crown-saw-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--piercing-bolt')){
      await require('./piercing-bolt-browser.js')(browser,{url,controlPoint,boot,advance,openChapters,touchApproach,resume,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--frostline')){
      await require('./frostline-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        controlPoint,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--icefall')){
      await require('./icefall-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        controlPoint,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--frost-echo')){
      await require('./frost-echo-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        controlPoint,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--millstone')){
      await require('./millstone-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--shale-tilt')){
      await require('./shale-tilt-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--geode-split')){
      await require('./geode-split-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--gravebreaker')){
      await require('./gravebreaker-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--stone-sling')){
      await require('./stone-sling-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--skystone')){
      await require('./skystone-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,holdControl,untilBossPhase,defeatStoneGuardian});
      return;
    }
    if(process.argv.includes('--cliffbound')){
      await require('./cliffbound-browser.js')(browser,{boot,advance,openChapters,touchApproach,resume,
        holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--lodestone')){
      await require('./lodestone-browser.js')(browser,{boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,controlPoint,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--orbit-break')){
      await require('./orbit-break-browser.js')(browser,{boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--cairn-break')){
      await require('./cairn-break-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,controlPoint,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--polar-shift')){
      await require('./polar-shift-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--quake-clash')){
      await require('./quake-clash-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--soul-rescue')){
      await require('./soul-rescue-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,breachGate,wallet});
      return;
    }
    if(process.argv.includes('--bolt-ladder')){
      await require('./bolt-ladder-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        controlPoint,holdControl,untilBossPhase,breachGate,wallet});
      return;
    }
    if(process.argv.includes('--iron-pinball')){
      await require('./iron-pinball-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        controlPoint,holdControl,untilBossPhase,breachGate,wallet});
      return;
    }
    if(process.argv.includes('--blade-theft')){
      await require('./blade-theft-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--ghost-step')){
      await require('./ghost-step-browser.js')(browser,{boot,advance,openChapters,touchApproach,resume,
        controlPoint,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--ceiling-run')){
      await require('./ceiling-run-browser.js')(browser,{boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--shadow-duel')){
      await require('./shadow-duel-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,breachGate,controlPoint,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--key-shuffle')){
      await require('./key-shuffle-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,breachGate,controlPoint,wallet});
      return;
    }
    if(process.argv.includes('--tripwire')){
      await require('./tripwire-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,breachGate,controlPoint,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--time-fracture')){
      await require('./time-fracture-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,breachGate,controlPoint,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--shield-turn')){
      await require('./shield-turn-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,breachGate,controlPoint,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--bell-drop')){
      await require('./bell-drop-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,breachGate,controlPoint,wallet});
      return;
    }
    if(process.argv.includes('--meteor-hammer')){
      await require('./meteor-hammer-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        basaltPosition,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--titan-feint')){
      await require('./titan-feint-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,basaltPosition,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--anvil-run')){
      await require('./anvil-run-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,basaltPosition,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--death-knell')){
      await require('./death-knell-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,basaltPosition,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--fault-line')){
      await require('./fault-line-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,basaltPosition,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--furnace-dash')){
      await require('./furnace-dash-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        basaltPosition,holdControl,controlPoint,wallet});
      return;
    }
    if(process.argv.includes('--airburst')){
      await require('./airburst-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        basaltPosition,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--magma-volley')){
      await require('./magma-volley-browser.js')(browser,{boot,advance,openChapters,touchApproach,resume,
        basaltPosition,controlPoint,wallet});
      return;
    }
    if(process.argv.includes('--basalt-stack')){
      await require('./basalt-stack-browser.js')(browser,{boot,advance,openChapters,touchApproach,resume,
        basaltPosition,controlPoint,wallet});
      return;
    }
    if(process.argv.includes('--chain-haul')){
      await require('./chain-haul-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,basaltPosition,controlPoint,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--forge-wheel')){
      await require('./forge-wheel-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,basaltPosition,controlPoint,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--slab-ride')){
      await require('./slab-ride-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,basaltPosition,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--fireline')){
      await require('./fireline-browser.js')(browser,{boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,untilRoadEmber,controlPoint,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--raven-guard')){
      await require('./raven-guard-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,untilRoadEmber,controlPoint,wallet});
      return;
    }
    if(process.argv.includes('--skyfire')){
      await require('./skyfire-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,untilRoadEmber,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--cinder-skip')){
      await require('./cinder-skip-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,untilRoadEmber,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--ash-burrow')){
      await require('./ash-burrow-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,untilRoadEmber,controlPoint,wallet});
      return;
    }
    if(process.argv.includes('--bank-shot')){
      await require('./bank-shot-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,untilRoadEmber,controlPoint,wallet});
      return;
    }
    if(process.argv.includes('--wildfire')){
      await require('./wildfire-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,untilRoadEmber,controlPoint,moveInArena,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--furnace-pin')){
      await require('./furnace-pin-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,stickPoint,moveInArena,wallet});
      return;
    }
    if(process.argv.includes('--frost-bolt')){
      await require('./frost-bolt-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,untilRoadEmber,holdControl,controlPoint,moveInArena,wallet});
      return;
    }
    if(process.argv.includes('--coal-juggle')){
      await require('./coal-juggle-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,moveInArena,wallet});
      return;
    }
    if(process.argv.includes('--backdraft')){
      await require('./backdraft-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,untilRoadEmber,holdControl,moveInArena,wallet});
      return;
    }
    if(process.argv.includes('--cinder-vise')){
      await require('./cinder-vise-browser.js')(browser,{boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,checkArenaLayout,moveInArena,wallet});
      return;
    }
    if(process.argv.includes('--chain-reaction')){
      await require('./chain-reaction-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--glassfall')){
      await require('./glassfall-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--mirror-relay')){
      await require('./mirror-relay-browser.js')(browser,{boot,advance,openChapters,touchApproach,resume,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--shardflight')){
      await require('./shardflight-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,controlPoint,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--star-snare')){
      await require('./star-snare-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--facet-guard')){
      await require('./facet-guard-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--forked-light')){
      await require('./forked-light-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--light-rail')){
      await require('./light-rail-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,holdControl,controlPoint,wallet});
      return;
    }
    if(process.argv.includes('--prism-sweep')){
      await require('./prism-sweep-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,holdControl,controlPoint,wallet});
      return;
    }
    if(process.argv.includes('--prism-rally')){
      await require('./prism-rally-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,holdControl,controlPoint,wallet});
      return;
    }
    if(process.argv.includes('--soul-hook')){
      await require('./soul-hook-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,controlPoint,wallet});
      return;
    }
    if(process.argv.includes('--glass-twin')){
      await require('./glass-twin-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,holdControl,controlPoint,wallet});
      return;
    }
    if(process.argv.includes('--light-thief')){
      await require('./light-thief-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,holdControl,wallet});
      return;
    }
    if(process.argv.includes('--silk-switch')){
      await require('./silk-switch-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        holdControl,controlPoint,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--fang-shot')){
      await require('./fang-shot-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        holdControl,untilBossPhase,moveInArena,wallet});
      return;
    }
    if(process.argv.includes('--brood-rider')){
      await require('./brood-rider-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,holdControl,moveInArena,wallet});
      return;
    }
    if(process.argv.includes('--cross-stitch')){
      await require('./cross-stitch-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,moveInArena,wallet});
      return;
    }
    if(process.argv.includes('--echo-flock')){
      await require('./echo-flock-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        defeatBroodmother,holdControl,controlPoint,wallet});
      return;
    }
    if(process.argv.includes('--silk-draw')){
      await require('./silk-draw-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,
        untilBossPhase,controlPoint,moveInArena,wallet});
      return;
    }
    if(process.argv.includes('--frostwheel')){
      await require('./frostwheel-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,holdControl,untilBossPhase,wallet});
      return;
    }
    if(process.argv.includes('--rime-twins')){
      await require('./rime-twins-browser.js')(browser,{url,boot,advance,openChapters,touchApproach,resume,holdControl});
      return;
    }
    const forestTools={url,boot,openChapters,checkArenaLayout,
      restoreForest,runForest,touchApproach,advance,holdControl,resume,saved,untilBossPhase,defeatGuardian,soulResult};
    if(process.argv.includes('--heart-run')){await require('./heart-run-browser.js')(browser,{...forestTools,wallet});return;}
    if(process.argv.includes('--antler-lock')){await require('./antler-lock-browser.js')(browser,{...forestTools,wallet});return;}
    if(process.argv.includes('--shell-flip')){
      await require('./shell-flip-browser.js')(browser,{...forestTools,controlPoint});return;
    }
    if(process.argv.includes('--shell-spike')){await require('./shell-spike-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--burr-billiards')){await require('./burr-billiards-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--burr-skip')){await require('./burr-skip-browser.js')(browser,{...forestTools,controlPoint});return;}
    if(process.argv.includes('--owl-flight')){await require('./owl-flight-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--bloom-trap')){await require('./bloom-trap-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--wall-kick')){await require('./wall-kick-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--time-step')){await require('./time-step-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--time-cast')){await require('./time-cast-browser.js')(browser,{...forestTools,controlPoint});return;}
    if(process.argv.includes('--burr-ram')){await require('./burr-ram-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--dive-slide')){await require('./dive-slide-browser.js')(browser,{...forestTools,controlPoint});return;}
    if(process.argv.includes('--boulder-rush')){await require('./boulder-rush-browser.js')(browser,{...forestTools,controlPoint});return;}
    if(process.argv.includes('--gold-braid')){await require('./gold-braid-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--barkfall')){await require('./barkfall-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--root-bridge')){await require('./root-bridge-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--timberfall')){await require('./timberfall-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--burr-bounce')){await require('./burr-bounce-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--thorn-pendulum')){await require('./thorn-pendulum-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--moth-lure')){await require('./moth-lure-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--shard-chase')){await require('./shard-chase-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--trunk-split')){await require('./trunk-split-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--branch-spring')){await require('./branch-spring-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--snare-slam')){await require('./snare-slam-browser.js')(browser,{...forestTools,controlPoint});return;}
    if(process.argv.includes('--moss-run')){await require('./moss-run-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--brake-cut')){await require('./brake-cut-browser.js')(browser,{...forestTools,controlPoint});return;}
    if(process.argv.includes('--timber-kick')){await require('./timber-kick-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--wraith-loop')){await require('./wraith-loop-browser.js')(browser,{...forestTools,controlPoint});return;}
    if(process.argv.includes('--backcut')){await require('./backcut-browser.js')(browser,{...forestTools,controlPoint});return;}
    if(process.argv.includes('--burr-guard')){await require('./burr-guard-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--briar-bow')){await require('./briar-bow-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--close-shave')){await require('./close-shave-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--heart-reap')){await require('./heart-reap-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--hare-step')){await require('./hare-step-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--scythe-bite')){await require('./scythe-bite-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--leaf-sail')||process.argv.includes('--sail-flare')){
      await require('./leaf-sail-browser.js')(browser,forestTools,process.argv.includes('--sail-flare'));return;
    }
    if(process.argv.includes('--crosscut')){await require('./crosscut-browser.js')(browser,{...forestTools,stickPoint,wallet});return;}
    if(process.argv.includes('--reaping-wave')){await require('./reaping-wave-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--vine-swing')||process.argv.includes('--vine-lash')){await require('./vine-swing-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--last-thread')){await require('./last-thread-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--heartwood-break')){await require('./heartwood-break-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--thorn-vault')){await require('./thorn-vault-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--chase-cut')){await require('./chase-cut-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--shadow')){await require('./shadow-run-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--root-rush')){await require('./root-rush-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--root-timing')){await require('./root-rush-browser.js').timing(browser,forestTools);return;}
    if(process.argv.includes('--stag')){await require('./ghost-stag-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--stag-timing')){await require('./ghost-stag-browser.js').timing(browser,forestTools);return;}
    if(process.argv.includes('--mothlight')){await require('./mothlight-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--mothlight-timing')){await require('./mothlight-browser.js').timing(browser,forestTools);return;}
    if(process.argv.includes('--gale')){await require('./gale-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--gale-timing')){await require('./gale-browser.js').timing(browser,forestTools);return;}
    if(process.argv.includes('--gale-rematches')){await require('./gale-browser.js').rematches(browser,forestTools);return;}
    if(process.argv.includes('--canopy')){await require('./canopy-browser.js')(browser,forestTools);return;}
    if(process.argv.includes('--canopy-timing')){await require('./canopy-browser.js').timing(browser,forestTools);return;}
    const checkThornTrail=()=>require('./thorn-trail-browser.js')(browser,forestTools);
    const checkBorrowedTime=()=>require('./borrowed-time-browser.js')(browser,forestTools);
    if(process.argv.includes('--borrowed-timing')){
      await require('./borrowed-time-browser.js').timing(browser,forestTools);return;
    }
    if(process.argv.includes('--borrowed-time')){await checkBorrowedTime();return;}
    if(process.argv.includes('--thorn-trail')){await checkThornTrail();return;}
    if(process.argv.includes('--forest-playtest')){
      await require('./forest-playtest-browser.js')(browser,{url,boot,start,runForest,touchApproach,defeatGuardian,advance});
      return;
    }
    if(process.argv.includes('--boss-foley')){
      await bossFoley(browser,process.env.GRIM_AUDIO_CHAPTERS?.split(','));
      return;
    }
    const chapter=['forest','foothills','tundra','caves','crystals','ashlands','lava'].find(name=>process.argv.includes('--'+name+'-hard'));
    if(chapter){
      await hardChapter(browser,{width:390,height:844},17,chapter);
      await hardChapter(browser,{width:844,height:390},91,chapter);
      return;
    }
    if(process.argv.includes('--gatekeeper-rematches')){
      for(const viewport of [{width:344,height:882},{width:768,height:832},{width:680,height:320},{width:1280,height:720}])
        await gatekeeperRematches(browser,viewport);
      await originalGatekeeperSave(browser);return;
    }
    if(process.argv.includes('--basalt-rematches')){
      for(const viewport of [{width:344,height:882},{width:768,height:832},{width:680,height:320},{width:1280,height:720}])
        await basaltRematches(browser,viewport);
      await originalBasaltSave(browser);return;
    }
    if(process.argv.includes('--cinder-rematches')){
      for(const viewport of [{width:344,height:882},{width:768,height:832},{width:680,height:320},{width:1280,height:720}])
        await cinderRematches(browser,viewport);
      await originalCinderSave(browser);return;
    }
    if(process.argv.includes('--prism-rematches')){
      for(const viewport of [{width:344,height:882},{width:768,height:832},{width:680,height:320},{width:1280,height:720}])
        await prismRematches(browser,viewport);
      await originalPrismSave(browser);return;
    }
    if(process.argv.includes('--frost-rematches')){
      for(const viewport of [{width:344,height:882},{width:768,height:832},{width:680,height:320},{width:1280,height:720}])
        await frostRematches(browser,viewport);
      await originalFrostSave(browser);return;
    }
    if(process.argv.includes('--brood-rematches')){
      for(const viewport of [{width:344,height:882},{width:768,height:832},{width:680,height:320},{width:1280,height:720}])
        await broodRematches(browser,viewport);
      await originalBroodSave(browser);return;
    }
    if(process.argv.includes('--stone-rematches')){
      for(const viewport of [{width:344,height:882},{width:768,height:832},{width:680,height:320},{width:1280,height:720}])
        await stoneRematches(browser,viewport);
      return;
    }
    if(process.argv.includes('--guardian-overhaul')){
      for(const viewport of [{width:344,height:882},{width:390,height:844},{width:844,height:390}])
        for(const hard of [false,true])await guardianOverhaul(browser,viewport,hard);
      await originalForestArena(browser);return;
    }
    if(process.argv.includes('--forest-arena')){
      await arenaLandingsAndCuts(browser);
      for(const viewport of [{width:344,height:882},{width:768,height:832},{width:680,height:320}]){
        const ctx=await browser.newContext({viewport,hasTouch:true});
        try{
          const page=await ctx.newPage();await boot(page);
          await page.locator('#home-test-save').tap();await page.locator('#home-enter-btn').tap();
          await page.locator('#bosses-btn').tap();await page.locator('#boss-grid [data-chapter="forest"]').tap();
          await page.locator('#boss-battle').tap();await page.waitForFunction(()=>grimRun.scene.scenes[0].campaign?.guardian);
          await arenaInputs(page);
          await equippedArenaControls(page);
        }finally{await ctx.close();}
      }
      return;
    }
    if(process.argv.includes('--bosses')){
      for(const viewport of [{width:390,height:844},{width:844,height:390}])await bossGallery(browser,viewport);
      return;
    }
    if(process.argv.includes('--public-god-mode')){
      url.search='';
      for(const viewport of [{width:390,height:844},{width:844,height:390}])await publicGodMode(browser,viewport);
      return;
    }
    const lastGateHard=process.argv.includes('--last-gate-hard');
    if(lastGateHard||process.argv.includes('--last-gate')){
      await lastGateClear(browser,{width:390,height:844},17,lastGateHard);
      await lastGateClear(browser,{width:844,height:390},91,lastGateHard);
      return;
    }
    if(process.argv.includes('--lava')){
      await lavaClear(browser,{width:390,height:844},17);
      await lavaClear(browser,{width:844,height:390},91);
      return;
    }
    if(process.argv.includes('--ashlands')){
      await ashlandsClear(browser,{width:390,height:844},17);
      await ashlandsClear(browser,{width:844,height:390},91);
      return;
    }
    if(process.argv.includes('--crystals')){
      await crystalsClear(browser,{width:390,height:844},17);
      await crystalsClear(browser,{width:844,height:390},91);
      return;
    }
    if(process.argv.includes('--caves')){
      await cavesClear(browser,{width:390,height:844},17);
      await cavesClear(browser,{width:844,height:390},91);
      return;
    }
    if(process.argv.includes('--tundra')||process.argv.includes('--muted-cues')){
      const audit=process.argv.includes('--muted-cues');
      await require('./muted-cues-browser.js')(browser,{boot,advance,holdControl,touchApproach,openChapters,resume},
        audit?undefined:[[344,882]]);
      if(!audit){
        await tundraClear(browser,{width:390,height:844},17);
        await tundraClear(browser,{width:844,height:390},91);
      }
      return;
    }
    if(process.argv.includes('--foothills')){
      await foothillsClear(browser,{width:390,height:844},91,false);
      await foothillsClear(browser,{width:844,height:390},33,true);
      return;
    }
    for(const viewport of [{width:844,height:390},{width:390,height:844}]){
      const a=await matched(browser,viewport,false),b=await matched(browser,viewport,true);
      assert.deepEqual(a,b);console.log('Matched jump, Cut and landing:',viewport,a.outcome.world.distance);
    }
    await openingStory(browser);
    await transactions(browser);
    console.log('Forest pickup, revivals, retry, loadout and Endless passed.');
    await merchantAndInterruption(browser);
    await saveRecovery(browser);
    await rewindSaveMigration(browser);
    await freshClear(browser,{width:844,height:390},33);
    await freshClear(browser,{width:390,height:844},91);
    await guardianRevivals(browser);
    await originalAttempt(browser);
    console.log('Scythe-only clears, interrupted victory, missed counters and both boss revivals passed.');
    await checkThornTrail();
    await checkBorrowedTime();
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
