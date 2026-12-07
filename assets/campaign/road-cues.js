// Obstacles use world time. A jump or slide still uses player time during Death's Delay.
export function dodgeTiming(scene, high, worldMs) {
  const p = scene.player;
  // Starting a slide can itself trigger Death's Delay. Account for that before
  // advertising the slide so its maximum hold still covers the sweep.
  const effect = scene.powerManager.slowEffect();
  const slow = p.slowMs || (high && p.slowCooldownMs <= 0 ? effect.durationMs : 0);
  let ms = worldMs;
  if (slow > 0 && ms > 0) {
    const rate = effect.multiplier;
    ms += Math.min(slow, ms / rate) * (1 - rate);
  }
  if (ms > (high ? 450 : 410)) return 'forming';
  // Allow a full input frame and enough rise to clear the top of a low lane.
  return ms >= (high ? 0 : 90) ? 'act' : 'passing';
}

export function dodgeCaption(high, lane, timing, held=false) {
  const name = (high ? 'HIGH ' : 'LOW ') + lane;
  if (timing === 'forming') return name + ' FORMING';
  if (timing === 'act' || held) return name + (high ? ' · HOLD SLIDE' : ' · HOLD JUMP');
  return name;
}

export function soundDodge(scene, high, before, after) {
  if (scene.player.roadDodgeCalled || dodgeTiming(scene, high, before) !== 'forming' ||
      dodgeTiming(scene, high, after) !== 'act') return;
  scene.player.roadDodgeCalled = true;
  window.GRIM_ACTION_AUDIO?.play(high ? 'road-slide' : 'road-jump');
}

// The widest moving target is the Frost Crown. Reserve the last 300 ms for
// the bolt already in flight, including the frame that closes the target.
export function canCueShot(scene, remainingMs) {
  return scene.gunUnlocked && scene.gunCooldownMs <= 0 && remainingMs >= 300;
}

export function drawShotBrackets(g, x, y, radius) {
  for (const [width, color] of [[4.5, 0x142238], [2, 0xffedb3]]) {
    g.lineStyle(width, color, 1).beginPath();
    for (const dx of [-radius, radius]) for (const dy of [-radius, radius]) {
      g.moveTo(x + dx * .53, y + dy).lineTo(x + dx, y + dy).lineTo(x + dx, y + dy * .53);
    }
    g.strokePath();
  }
}
