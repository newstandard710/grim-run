'use strict';
const assert = require('node:assert/strict');

// Place the Reaper for a particular crossing, then follow only the visible
// prompt with a touch. Each dangerous placement also runs once without input.
module.exports = async function guardianDodgeCues(page, stickPoint) {
  const pad = page.locator('#arena-joystick');
  const touch = await page.context().newCDPSession(page);
  await page.evaluate(() => {
    for (const id of ['mute-actions','mute-music']) {
      const box = document.getElementById(id);
      if (!box.checked) box.click();
    }
  });
  const trials = [
    {attack:'burr', position:.14, dir:-1},
    {attack:'charge', position:.28, dir:-1},
    {attack:'burr', position:.86, dir:1, second:true},
    {attack:'burr', position:'hoof', dir:-1},
    {attack:'charge', position:.50, dir:1, delay:true},
    {attack:'charge', position:.50, dir:-1, armed:0},
    {attack:'charge', position:.02, dir:-1, armed:0, safe:true}
  ];
  try {
    for (const trial of trials) {
      for (const follow of [false,true]) {
        await page.evaluate(async trial => {
          const s=grimRun.scene.scenes[0], f=s.campaign.encounter, b=s.campaign.guardian;
          const jump=trial.attack==='burr', {left,right}=f.bounds(b), dir=trial.dir;
          Object.assign(b, {phase:jump?'hoof':'wind', ms:0, dir, anchor:dir>0?0:1,
            armed:trial.armed??-1, spent:-1, caught:false, returning:false, second:!!trial.second,
            hit:false, pass:1, flash:0});
          let x=left+(right-left)*trial.position;
          if (trial.position==='hoof') {
            const {rollingBurr}=await import('./assets/campaign/forest-hunt-art.js');
            x=rollingBurr(f,{...b,phase:'burr'}).x;
          }
          s.powerManager.levels.deathsDelay=trial.delay?4:0;
          Object.assign(s.player,{x,y:s.terrain.anchorAt(x),grounded:true,onSoulPlatform:false,
            hp:3,invulMs:0,velocityY:0,slowMs:0,slowCooldownMs:0,jumpHeld:false,sliding:false,
            holdSlide:false,slideConsumed:false,slideMs:0,slideRiseMs:0,airTuck:false});
          s.drawScene();
        },trial);
        const advance = stopAtCue => page.evaluate(({attack,stopAtCue}) => {
          const s=grimRun.scene.scenes[0], f=s.campaign.encounter, b=s.campaign.guardian;
          const phases=attack==='burr'?['hoof','burr']:['wind','bound'];
          const draw=s.drawScene;
          try {
            s.drawScene=()=>{};
            for (let i=0; i<400 && phases.includes(b.phase); i++) {
              f.render();
              if (stopAtCue && s.ui.joystick.pad.dataset.dodge) break;
              s.update(0,1000/60);
            }
          } finally { s.drawScene=draw; s.drawScene(); }
          return {hp:s.player.hp, phase:b.phase, cue:f.grove.prompt.text,
            action:s.ui.joystick.pad.dataset.dodge || '', complete:!phases.includes(b.phase)};
        },{attack:trial.attack,stopAtCue});
        const read=await advance(follow);
        if (!follow || trial.safe) {
          assert(read.complete);
          assert.equal(read.hp,trial.safe?3:2,JSON.stringify(trial));
          if (trial.safe) assert.equal(read.action,'','The snare intercepts the charge first');
          continue;
        }
        assert.equal(read.hp,3);
        assert.match(read.cue,trial.attack==='burr'?/Jump .*now/:/Slide .*now/);
        assert.equal(await page.locator('#arena-cue').textContent(),read.cue);
        if (trial.position==='hoof') assert.equal(read.phase,'hoof','A point-blank burr needs its cue before release');
        const [move,side]=read.action.split('-');
        const marker=pad.locator('.stick-'+move);
        assert.equal(await marker.evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
        const box=await pad.boundingBox(), point=stickPoint(box,side==='left'?-1:side==='right'?1:0,move==='jump'?-1:1);
        await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
        try {
          assert(await page.evaluate(move=>{
            const p=grimRun.scene.scenes[0].player;
            return move==='jump'?p.jumpHeld:p.holdSlide;
          },move),'The visible joystick direction starts the requested action');
          const end=await advance(false);
          assert(end.complete);
          assert.equal(end.hp,3,JSON.stringify({trial,read,end}));
        } finally {
          await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        }
      }
    }
  } finally { await touch.detach(); }
};
