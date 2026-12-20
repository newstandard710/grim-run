'use strict';
const assert = require('node:assert/strict');

// Use the painted captions to choose inputs. Read boss state only to check
// what a tap actually did. No target coordinates or phase timers drive play.
module.exports = async function playGuardianCues(page, stickPoint, responseFrames=0) {
  const rematch = await page.evaluate(() => grimRun.scene.scenes[0].campaign.rematch);
  const stick = await page.locator('#arena-joystick').boundingBox();
  const touch = await page.context().newCDPSession(page);
  let axis = '', previous = null, knots = 0, wounds = 0;
  const directions = new Set();
  async function move(next) {
    if (axis === next) return;
    const x = next.includes('left') ? -1 : next.includes('right') ? 1 : 0;
    const y = next.includes('jump') ? -1 : next.includes('slide') ? 1 : 0;
    await touch.send('Input.dispatchTouchEvent', {
      type:next ? (axis ? 'touchMove' : 'touchStart') : 'touchEnd',
      touchPoints:next ? [stickPoint(stick, x, y)] : []
    });
    if (axis && next) await page.evaluate(() => new Promise(requestAnimationFrame));
    axis = next;
  }
  try {
    for (let decision = 0; decision < 240; decision++) {
      const cue = await page.evaluate(previous => {
        const s = grimRun.scene.scenes[0], draw = s.drawScene;
        try {
          s.drawScene = () => {};
          for (let frame = 0; frame < 480; frame++) {
            if (s.state !== 'playing') return {end:s.state, hp:s.player.hp};
            const fight = s.campaign.encounter;
            fight.render();
            const text = fight.grove.prompt.text;
            if (text !== document.querySelector('#arena-cue').textContent) throw Error('Caption differs from the arena status');
            if (text !== previous) {
              const control=document.querySelector('#controls').dataset.forestAim;
              if (control==='cut' && getComputedStyle(document.querySelector('#attack-btn')).outlineStyle!=='double')
                throw Error('The marked Cut needs a visible outline');
              return {text,control,dodge:s.ui.joystick.pad.dataset.dodge,bossHp:s.campaign.guardian.hp,slot:fight.target()?.slot};
            }
            s.update(0, 1000 / 60);
          }
          throw Error('Unchanged Forest cue: '+previous);
        } finally { s.drawScene = draw; draw.call(s); }
      }, previous);
      if (cue.end) {
        assert.equal(cue.end, rematch ? 'bossMenu' : 'forestStory');
        assert.equal(cue.hp, 3);
        assert(knots >= 2 && wounds >= 2, 'A Scythe-only clear should use both parts of the opening');
        assert(directions.size > 0);
        assert.equal(await page.locator('[data-forest-aim]').count(), 0);
        return {knots,wounds};
      }
      previous = cue.text;
      if (responseFrames && /^(Move |Step |Stop |Tap Cut)/.test(cue.text)) {
        await page.evaluate(n => {
          const s=grimRun.scene.scenes[0];
          for (let frame=0; frame<n; frame++) s.update(0,1000/60);
        }, responseFrames);
      }
      const walk = /^(?:Move|Step) (left|right) /.exec(cue.text);
      if (walk) {
        assert.equal(cue.control, walk[1]);
        directions.add(walk[1]);
        await move(walk[1]);
      } else if (cue.text.startsWith('Tap Cut')) {
        assert.equal(cue.control, 'cut');
        await move('');
        await page.locator('#attack-btn').tap();
        const thorn=cue.text==='Tap Cut · Fire thorn';
        const result = await page.evaluate(thorn => {
          const s = grimRun.scene.scenes[0];
          // The thorn is still in flight when a regular blade has landed.
          for (let i=0; i<(thorn?22:16); i++) s.update(0,1000/60);
          const b = s.campaign.guardian;
          return {armed:b.armed, hp:b.hp, thorn:b.bow?.hit, control:document.querySelector('#controls').dataset.forestAim};
        },thorn);
        assert.notEqual(result.control, 'cut', 'A swing on cooldown must not invite another tap');
        if (cue.text.includes('vine')) {
          assert.equal(result.armed, cue.slot, 'The swing should arm the marked vine');
          knots++;
        } else if(thorn){
          assert(result.thorn&&result.armed>=0,'The marked shot should land and keep the snare '+JSON.stringify({cue,result}));
          assert.equal(result.hp,cue.bossHp-1);
        } else {
          assert(result.hp < cue.bossHp, 'The marked swing missed the heart');
          wounds++;
        }
      } else if (cue.dodge) {
        assert(!cue.control, 'An impending dodge owns the joystick');
        await move(cue.dodge);
      } else if (!/^(Keep |Stay low)/.test(cue.text)) {
        await move('');
      }
    }
    throw Error('The Forest captions did not lead to a clear');
  } finally { await move(''); await touch.detach(); }
};
