// Opt-in diagnostics. Sample completed Phaser frames without changing its clock.
const el = id => document.getElementById(id);
const afterReturn = 'First 2 s after return';
const bucketCount = 252; // Milliseconds, rounded up. The last bin holds intervals over 250 ms.

function newSeries() {
  return {bins: Array(bucketCount).fill(0), count: 0, elapsed: 0, slow: 0, worst: 0};
}

function record(series, ms) {
  series.bins[Math.min(bucketCount - 1, Math.ceil(ms))]++;
  series.count++;
  series.elapsed += ms;
  if (ms > 50) series.slow++;
  series.worst = Math.max(series.worst, ms);
}

function percentile(series, fraction) {
  let remaining = Math.ceil(series.count * fraction);
  for (let ms = 0; ms < series.bins.length; ms++) {
    remaining -= series.bins[ms];
    if (remaining <= 0) return ms === bucketCount - 1 ? '>250 ms' : '≤' + ms + ' ms';
  }
}

function section(scene) {
  const recovery = scene.state === 'respawning';
  if (!recovery && scene.state !== 'playing' && scene.state !== 'rewinding') return '';
  if (!scene.campaign?.active) {
    if (recovery) return 'Endless · Abyss recovery';
    return scene.hasTeleported ? 'Endless · Underworld' : 'Endless · Surface';
  }
  const chapter = scene.campaign.chapter;
  const name = chapter === 'finalRealm' ? 'The Last Gate' : chapter[0].toUpperCase() + chapter.slice(1);
  if (recovery) return name + ' · Abyss recovery';
  return name + (scene.campaign.guardian ? ' · Boss' : ' · Approach');
}

export function installFramePacing(game) {
  const renderer = game.renderer.type === Phaser.CANVAS ? 'Canvas' : 'WebGL';
  const version = GRIM_CONFIG.version;
  const storageKey = 'grim-run-pacing/' + version + '/' + renderer;
  let series = new Map(), layouts = new Set(), remaining = 0, hidden = false;
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    if (saved) {
      series = new Map(saved.rows.filter(([, row]) => row.bins?.length === bucketCount && row.count > 0));
      layouts = new Set(saved.layouts);
      if (saved.awaitingReturn) remaining = 2000;
    }
  } catch {}
  let lastSection = '', lastTime = 0, width = 0, height = 0;
  function add(label, ms) {
    let row = series.get(label);
    if (!row) { row = newSeries(); series.set(label, row); }
    record(row, ms);
  }
  function sample() {
    const scene = game.scene.scenes[0];
    const current = scene && !document.hidden ? section(scene) : '';
    const now = performance.now();
    if (current && (width !== scene.width || height !== scene.height)) {
      width = scene.width; height = scene.height;
      if (layouts.size < 12) layouts.add(width + '×' + height);
      lastSection = '';
    }
    if (current && current === lastSection) {
      const ms = now - lastTime;
      add(current, ms);
      if (remaining > 0) {
        add(afterReturn, ms);
        remaining -= ms;
      }
    }
    lastSection = current;
    lastTime = now;
  }
  function store(awaitingReturn) {
    try { sessionStorage.setItem(storageKey, JSON.stringify({rows: [...series], layouts: [...layouts], awaitingReturn})); }
    catch {}
  }
  function suspend() {
    if (hidden) return;
    hidden = true;
    lastSection = '';
    store(series.size > 0);
  }
  function returned() {
    if (!hidden || document.hidden) return;
    hidden = false;
    lastSection = '';
    if (series.size) remaining = 2000;
  }
  document.addEventListener('visibilitychange', () => document.hidden ? suspend() : returned());
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', returned);
  // A blur can pause the game and return to focus between two rendered frames.
  window.addEventListener('blur', () => { lastSection = ''; });
  game.events.on('postrender', sample);

  const dialog = el('pacing-dialog'), status = el('pacing-status'), output = el('pacing-export');
  let report = '';
  function openReport() {
    lastSection = '';
    store(false);
    const info = 'v' + version + ' · ' + renderer + (layouts.size ? ' · ' + [...layouts].join(', ') : '');
    el('pacing-device').textContent = info;
    const rows = [], lines = ['Grim Run frame pacing', info];
    for (const [name, row] of series) {
      const values = [name, String(row.count), percentile(row, .95), percentile(row, .99), String(row.slow)];
      const tr = document.createElement('tr');
      for (const [i, value] of values.entries()) {
        const cell = document.createElement(i ? 'td' : 'th');
        if (!i) cell.scope = 'row';
        cell.textContent = value;
        tr.append(cell);
      }
      rows.push(tr);
      lines.push(name + ' — ' + row.count + ' intervals over ' + (row.elapsed / 1000).toFixed(1) +
        ' s · p95 ' + values[2] + ' · p99 ' + values[3] + ' · ' + row.slow + ' over 50 ms · longest ' + row.worst.toFixed(1) + ' ms');
    }
    el('pacing-rows').replaceChildren(...rows);
    el('pacing-table').hidden = !rows.length;
    el('pacing-copy').disabled = !rows.length;
    status.textContent = rows.length ? '' : 'Play a Campaign or Endless run to record frame intervals.';
    report = lines.join('\n');
    output.hidden = true;
    dialog.showModal();
  }
  for (const id of ['menu-pacing', 'pause-pacing']) {
    const button = el(id);
    button.classList.remove('hidden');
    button.addEventListener('click', openReport);
  }
  for (const key of ['keydown', 'keyup']) dialog.addEventListener(key, event => event.stopPropagation());
  el('pacing-done').addEventListener('click', () => dialog.close());
  el('pacing-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(report); status.textContent = 'Report copied.'; }
    catch {
      output.value = report; output.hidden = false; output.focus(); output.select();
      status.textContent = 'Select and copy your report below.';
    }
  });
}
