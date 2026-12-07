'use strict';
const assert = require('node:assert/strict');
const {observe,readable} = require('./fixtures/run-feedback.js');

const frame=1000/60;
const tap=(page,id)=>page.locator('#'+id).tap();
const hp=page=>page.evaluate(()=>grimRun.scene.scenes[0].player.hp);
const sounds=new Set(['chasm-warn','chasm-land','fire-warn','fire-clear','fire-block','fire-reflect',
  'imp','ember-quench','silk-warn','silk-pass','silk-cut','damage','fallen']);

async function hear(page,muted,...names){
  const audio=await page.evaluate(()=>({calls:cueAudit.calls.splice(0),starts:cueAudit.starts.splice(0)}));
  assert.deepEqual(audio.calls.filter(n=>sounds.has(n)),names);
  const actual=audio.starts.filter(v=>sounds.has(v.name));
  assert.deepEqual(actual.map(v=>v.name),muted?[]:names);
  for(const v of actual)assert(v.peak>.07&&v.peak<1&&v.duration>=.12&&v.duration<.65,v.name);
}

async function until(page,id,message){
  await page.evaluate(({id,message,frame})=>{
    const s=grimRun.scene.scenes[0],draw=s.drawScene;
    s.drawScene=()=>{};
    let current='';
    try{
      for(let i=0;i<540;i++){
        if(id==='road'){
          const fight=s.campaign.encounter;fight.render();
          current=fight.label?.visible?fight.label.text:'';
        }else current=document.getElementById(id).textContent;
        if(current===message)return;
        if(s.state!=='playing')break;
        s.update(0,frame);
      }
      throw Error('Expected '+message+' at '+s.distance.toFixed(1)+' m. Read '+current+' in '+s.state);
    }finally{s.drawScene=draw;s.drawScene();}
  },{id,message,frame});
  if(id!=='road')return readable(page,id,message);
  const visible=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],label=s.campaign.encounter.label,r=label.getBounds();
    const x=r.x-s.cameraX,y=r.y-s.renderCameraY;
    return {x,y,w:r.width,h:r.height,width:s.width,height:s.height,visible:label.visible};
  });
  assert(visible.visible&&visible.x>=0&&visible.y>=0&&visible.x+visible.w<=visible.width+1&&visible.y+visible.h<=visible.height+1,
    message+' fits the playfield '+JSON.stringify(visible));
}

async function chapter(page,h,name,hard){
  await h.openChapters(page);
  if(hard)await page.locator('#'+name+'-hard').check();
  await tap(page,'campaign-'+name);
  if(await page.getByRole('button',{name:'SKIP',exact:true}).isVisible())
    await page.getByRole('button',{name:'SKIP',exact:true}).tap();
  await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
}

async function resumeAtWarning(page,h,name,hard,muted){
  const position=()=>page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],p=s.player;
    return [p.x,p.y,p.hp,p.silkMs,p.ashMs,p.trailWarning,p.warnedGapStart,s.meta.souls];
  });
  const before=await position();
  await tap(page,'pause-btn');await tap(page,'campaign-save-menu');
  const {width,height}=page.viewportSize();await page.setViewportSize({width:height,height:width});
  await h.boot(page);await observe(page);await h.openChapters(page);
  if(hard)await page.locator('#'+name+'-hard').check();
  await tap(page,'campaign-'+name);await h.resume(page);
  const after=await position();
  // Ground Y follows the new viewport. All horizontal coordinates and clocks stay exact.
  assert.deepEqual(after.filter((_,i)=>i!==1),before.filter((_,i)=>i!==1));
  assert.equal(after[1]-before[1],Math.round(width*.79)-Math.round(height*.79));
  await hear(page,muted);
}

async function road(page,h,name,hard,muted){
  await chapter(page,h,name,hard);
  const silk=name==='caves';
  const meters=await page.evaluate(silk=>{
    const s=grimRun.scene.scenes[0];
    return (silk?s.forestRoute.spiders:s.forestRoute.embers).slice(0,3).map(x=>(x-s.startX)/GRIM_CONFIG.pxPerMeter);
  },silk);
  for(const [i,m] of meters.entries()){
    await h.touchApproach(page,m-(silk?38:4));
    await until(page,'road',silk?'SILK AHEAD':'SHOOT THE EMBER');
    await hear(page,muted,silk?'silk-warn':'fire-warn');
    if(i===0){
      await resumeAtWarning(page,h,name,hard,muted);
      await until(page,'road',silk?'SILK AHEAD':'SHOOT THE EMBER');
    }
    if(silk)await until(page,'road','CUT OR HOLD SLIDE');
    if(i===0){
      await tap(page,silk?'attack-btn':'crossbow-btn');
      await until(page,'trail-result',silk?'Silk cut':'Ember quenched');
      await hear(page,muted,silk?'silk-cut':'ember-quench');
    }else if(i===1){
      if(!silk)await until(page,'road','JUMP THE ERUPTION');
      await h.holdControl(page,silk?'slide':'jump',()=>until(page,'trail-result',silk?'Slid under silk':'Eruption cleared'));
      await hear(page,muted,silk?'silk-pass':'fire-clear');
    }else{
      await until(page,'health-notice',silk?'Cave spider · −1 HP':'Wraith eruption · −1 HP');
      await h.advance(page,'frames',17);
      await hear(page,muted,'damage');
    }
    assert.equal(await hp(page),i===2?2:3);
  }
}

async function gaps(page,h,hard,muted){
  await chapter(page,h,'lava',hard);
  await until(page,'trail-warning','Chasm ahead');await hear(page,muted,'chasm-warn');
  await resumeAtWarning(page,h,'lava',hard,muted);
  await until(page,'trail-warning','Chasm · hold Jump');
  await h.holdControl(page,'jump',()=>until(page,'trail-result','Chasm cleared'));
  await hear(page,muted,'chasm-land');
  assert.equal(await hp(page),3);
  await until(page,'trail-warning','Chasm ahead');
  await until(page,'health-notice','Broken basalt · −1 HP');
  await hear(page,muted,'chasm-warn','damage');assert.equal(await hp(page),2);
  await h.advance(page,'frames',100);
  assert.notEqual(await page.locator('#trail-result').innerText(),'Chasm cleared');
  // On Hard the recovery runway approaches a third split at 203 m.
  await hear(page,muted,...(hard?['chasm-warn']:[]));
}

// Put repeatable Endless encounters on the flat opening runway. The collision,
// projectiles, fire shield, geometry and inputs all use the ordinary game scene.
async function firePatch(page,shield=false){
  await page.evaluate(shield=>{
    const s=grimRun.scene.scenes[0],p=s.player;
    p.x=s.startX;p.y=s.terrain.groundAt(p.x);p.grounded=true;p.invulMs=0;p.velocityY=0;
    s.enemies=[];s.fireballs=[];p.fireproofCooldownMs=0;
    s.powerManager.levels.infernalBoots=shield?1:0;
    s.obstacles=[GRIM_CORE.obstacle('fire',p.x+345,p.y)];
    s.nextEncounterX=p.x+2000;
  },shield);
}

async function endless(page,h,muted){
  await tap(page,'home-enter-btn');await tap(page,'start-btn');
  await page.waitForFunction(()=>grimRun.scene.scenes[0].state==='playing');
  for(const action of ['jump','shield','hit']){
    await firePatch(page,action==='shield');
    await until(page,'trail-warning','Flames ahead');
    await until(page,'trail-warning','Fire · hold Jump');
    if(action==='jump'){
      await h.holdControl(page,'jump',()=>until(page,'trail-result','Flames cleared'));
      await h.advance(page,'frames',40);
    }else if(action==='shield'){
      await until(page,'trail-result','Fire shield held');await h.advance(page,'frames',25);
    }else{
      await until(page,'health-notice','Fire · −1 HP');await h.advance(page,'frames',25);
    }
    await hear(page,muted,'fire-warn',({jump:'fire-clear',shield:'fire-block',hit:'damage'})[action]);
    assert.equal(await hp(page),action==='hit'?2:3);
  }
  for(const [distance,reflect] of [[240,true],[415,true],[340,false]]){
    await page.evaluate(distance=>{
      const s=grimRun.scene.scenes[0],p=s.player;
      p.x=s.startX;p.y=s.terrain.groundAt(p.x);p.invulMs=0;p.attackCooldownMs=0;
      s.gunUnlocked=true;s.enemies=[];s.fireballs=[];s.obstacles=[];
      s.nextEncounterX=s.nextEnemySpawnX=s.nextGroundSpawnX=p.x+2500;
      if(!s.trySpawnCombat(p.x+distance,'imp'))throw Error('Imp placement failed');
      s.enemies[0].fireMs=1;
    },distance);
    await until(page,'trail-warning','Imp charging');
    if(distance===415)await until(page,'trail-warning','Fireball incoming');
    await until(page,'trail-warning','Fireball · cut to reflect');
    if(reflect){
      await tap(page,'attack-btn');await until(page,'trail-result','Fireball reflected');
    }else await until(page,'health-notice','Fireball · −1 HP');
    await h.advance(page,'frames',24);await hear(page,muted,'imp',reflect?'fire-reflect':'damage');
    assert.equal(await hp(page),reflect?2:1);
  }

  const bridged=await page.evaluate(()=>{
    const s=grimRun.scene.scenes[0],g=s.terrain.sequences[0],p=s.player;
    s.terrain.fillGaps(g.startX,g.endX);
    p.x=g.startX-60;p.y=s.terrain.groundAt(p.x);p.grounded=true;
    s.enemies=[];s.fireballs=[];s.nextVendorNumber=2;s.nextEncounterX=g.endX+2000;
    s.nextGroundSpawnX=s.nextEnemySpawnX=g.endX+2500;
    for(let i=0;i<50;i++)s.update(0,1000/60);
    return [s.terrain.sectionAt(g.startX+2).kind,p.x>g.endX,p.grounded,p.hp];
  });
  assert.deepEqual(bridged,['rubble',true,true,1]);await hear(page,muted);
}

module.exports=async function(browser,h){
  for(const muted of [false,true])for(const name of ['caves','ashlands','lava','endless']){
    const hard=muted,viewport=muted?{width:768,height:832}:{width:344,height:882};
    const ctx=await browser.newContext({viewport,hasTouch:true,reducedMotion:'reduce',ignoreHTTPSErrors:!!process.env.GRIM_BASE_URL});
    const errors=[];ctx.on('weberror',e=>errors.push(e.error().message));
    try{
      await ctx.addInitScript(muted=>{
        if(!location.protocol.startsWith('http'))return;
        localStorage.setItem('grimRun.musicMuted','1');localStorage.setItem('grimRun.actionSoundsMuted',muted?'1':'0');
      },muted);
      const page=await ctx.newPage();await h.boot(page);await observe(page);
      await page.evaluate(()=>localStorage.setItem(GRIM_META.CAMPAIGN_PROGRESS,JSON.stringify(
        Object.fromEntries(['forest','foothills','tundra','caves','crystals','ashlands','lava'].map(n=>[n,{cleared:true}])))));
      assert.equal(await page.evaluate(()=>grimRun.renderer.type===Phaser.WEBGL?'webgl':'canvas'),process.env.GRIM_RENDERER||'canvas');
      if(name==='lava')await gaps(page,h,hard,muted);
      else if(name==='endless')await endless(page,h,muted);
      else await road(page,h,name,hard,muted);
      assert.deepEqual(errors,[]);
      console.log(name,muted?'muted':'audible',name==='endless'?'':hard?'Hard':'Normal','passed');
    }finally{await ctx.close();}
  }
};
