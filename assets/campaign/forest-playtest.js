// Loaded only by the opt-in Forest link. The game owns every wallet and attempt
// transaction. The notebook travels with those saves, including an interrupted frame.
const meta = window.GRIM_META;
const el = id => document.getElementById(id);
const read = key => JSON.parse(localStorage.getItem(key) || 'null');
const startingRanks = meta.DEFINITIONS.map(item => ({
  name: item.name, price: (item.costs || meta.COSTS)[0]
}));
const lowestPrice = Math.min(...startingRanks.map(rank => rank.price));
const progress = () => read(meta.CAMPAIGN_PROGRESS) || {};
const meters = distance => Math.max(0, Math.floor(distance));
const seconds = time => Math.max(0, Math.round(time));
const noteKey = id => meta.saveKey('grim-run-' + id);

function savedAttempt() {
  const pending = read(meta.KEY)?.forestRecovery;
  const frame = pending && JSON.parse(pending);
  return frame || read(meta.saveKey('grim-run-forest-attempt-v1'));
}

function begin(saved, wallet) {
  if (saved) return saved.study || null;
  const record = progress();
  if (record.forest?.cleared && wallet.firstStudyPurchase) return null;
  return {
    number: (record.forestStudy?.length || 0) + 1,
    version: window.GRIM_CONFIG.version,
    viewport: window.innerWidth + '×' + window.innerHeight,
    openingBank: wallet.souls, hits: []
  };
}

function afford(study, bank, distance, source) {
  if (study.affordable || bank < lowestPrice) return;
  study.affordable = {bank, meters:meters(distance), source};
}

function hit(scene, kind, lost) {
  scene.campaign.study.hits.push({
    cause:kind, hp:lost, meters:meters(scene.distance), seconds:seconds(scene.elapsed),
    ...(scene.campaign.guardian ? {phase:scene.campaign.guardian.phase} : {})
  });
}

function guardian(study, boss, elapsed) {
  study.guardianAt ??= seconds(elapsed);
  if (boss.overhaul !== 2) return;
  if (boss.armed >= 0) study.vineAt ??= seconds(elapsed);
  if (boss.cuts > 0) study.heartAt ??= seconds(elapsed);
}

function row(study, id, seed, outcome, distance, elapsed, run, bonus, bank) {
  return {...study, id, seed, outcome, meters:meters(distance), seconds:seconds(elapsed),
    pickups:run.soulCount, bonus, paid:Boolean(run.reviveUsed), free:Boolean(run.freeLifeUsed), bank};
}

// The terminal row and the chapter result share a write. An interruption
// between settlement and deleting the original attempt cannot add another row.
function finish(record, campaign, outcome, bonus = 0) {
  const rows = record.forestStudy ||= [];
  if (rows.some(attempt => attempt.id === campaign.id)) return false;
  const scene = campaign.scene;
  const bank = (campaign.walletDirty ? scene.meta : meta.load()).souls + bonus;
  const result = row(campaign.study, campaign.id, scene.seed, outcome, scene.distance,
    scene.elapsed, scene, bonus, bank);
  if (bonus) afford(result, bank, scene.distance, 'clear bonus');
  rows.push(result);
  return true;
}

function attempts() {
  const rows = progress().forestStudy || [];
  const frame = savedAttempt();
  if (!frame?.study || rows.some(r => r.id === frame.id)) return rows;
  return [...rows, row(frame.study, frame.id, frame.seed, 'In progress', frame.world.distance,
    frame.world.elapsed, frame.run, 0, meta.load().souls)];
}

function purchase(name, cost, remaining) {
  const rows = attempts();
  return {name, cost, remaining, attempt:rows.at(-1)?.number || 0};
}

function milestones(rows, firstPurchase) {
  const eligible = rows.find(r => r.affordable);
  const cleared = rows.find(r => r.outcome === 'Cleared');
  const lines = [];
  if (eligible) {
    const {bank, meters, source} = eligible.affordable;
    const options = startingRanks.filter(rank => rank.price <= bank).map(rank => rank.name);
    lines.push('First affordable upgrade on attempt ' + eligible.number + ' at ' + meters +
      ' m (' + source + ', ' + bank + ' Souls). You could buy ' + options.join(', ') + '.');
  } else lines.push('First affordable upgrade pending.');
  lines.push(firstPurchase
    ? 'First purchase was ' + firstPurchase.name + ' for ' + firstPurchase.cost + ' Souls, with ' +
      firstPurchase.attempt + (firstPurchase.attempt === 1 ? ' attempt' : ' attempts') + ' started and ' + firstPurchase.remaining + ' Souls left.'
    : 'First purchase pending.');
  lines.push(cleared ? 'First Forest clear on attempt ' + cleared.number + ' (+' + cleared.bonus +
    ' Souls).' : 'First Forest clear pending.');
  return lines;
}

function attemptLine(r) {
  return r.outcome + ' · ' + r.meters + ' m · ' + r.seconds + ' s on the run clock · ' +
    r.pickups + ' Souls collected · ' + r.openingBank + ' → ' + r.bank + ' banked' +
    (r.bonus ? ' · +' + r.bonus + ' clear bonus' : '') +
    (r.paid ? ' · 3 Souls spent on revival' : '') + (r.free ? ' · free revival' : '');
}

function details(r) {
  const lines = ['Game v' + r.version + ' · ' + r.viewport + ' CSS px at start · seed ' + r.seed];
  if (r.guardianAt != null) {
    lines.push('Guardian reached at ' + r.guardianAt + ' s. First vine cut: ' +
      (r.vineAt == null ? 'unobserved' : r.vineAt - r.guardianAt + ' s into fight') +
      '. First heart cut: ' + (r.heartAt == null ? 'unobserved' : r.heartAt - r.guardianAt + ' s into fight') + '.');
  }
  if (r.hits.length) lines.push('Damage: ' + r.hits.map(h =>
    h.cause + ' (−' + h.hp + ' HP, ' + h.meters + ' m, ' + h.seconds + ' s' +
    (h.phase ? ', ' + h.phase : '') + ')').join(' / '));
  return lines;
}

function report() {
  const rows = attempts();
  const summary = milestones(rows, meta.load().firstStudyPurchase);
  return {rows, summary, text:[
    'Grim Run · Forest playtest', ...summary, '',
    ...rows.flatMap(r => ['Attempt ' + r.number + ' · ' + attemptLine(r), ...details(r)]),
    '', 'Player observations', el('study-notes').value || 'None entered.',
    '', 'Device notes', el('study-device').value || 'None entered.'
  ].join('\n')};
}

const dialog = el('study-dialog');
const status = el('study-status');
const fields = ['study-notes', 'study-device'];
function showNotebook() {
  status.textContent = '';
  try {
    for (const id of fields) el(id).value = localStorage.getItem(noteKey(id)) || '';
    const {rows, summary} = report();
    el('study-empty').classList.toggle('hidden', rows.length > 0);
    el('study-milestones').replaceChildren(...(rows.length ? summary : []).map(line => {
      const p = document.createElement('p'); p.textContent = line; return p;
    }));
    el('study-attempts').replaceChildren(...rows.map(r => {
      const item = document.createElement('li'); item.value = r.number;
      const detail = document.createElement('details'), title = document.createElement('summary');
      title.textContent = attemptLine(r);
      detail.append(title);
      for (const line of details(r)) {
        const p = document.createElement('p'); p.textContent = line; detail.append(p);
      }
      item.append(detail); return item;
    }));
  } catch {
    status.textContent = 'The playtest save could not be read in this browser.';
  }
  el('study-export').classList.add('hidden');
  dialog.showModal();
  el('study-title').focus();
}

for (const id of fields) el(id).addEventListener('input', () => {
  try { localStorage.setItem(noteKey(id), el(id).value); }
  catch { status.textContent = 'Browser storage is full. Copy your report before closing.'; }
});
for (const event of ['keydown', 'keyup']) dialog.addEventListener(event, e => e.stopPropagation());
el('study-open').addEventListener('click', showNotebook);
el('study-close').addEventListener('click', () => dialog.close());
el('study-copy').addEventListener('click', async () => {
  let text;
  try { text = report().text; }
  catch { status.textContent = 'The playtest save could not be read.'; return; }
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = 'Report copied.';
  } catch {
    const output = el('study-export');
    output.value = text; output.classList.remove('hidden'); output.focus(); output.select();
    status.textContent = 'Select and copy the report below.';
  }
});
function newParticipant() {
  const url = new URL(location.href);
  url.searchParams.set('session', crypto.randomUUID());
  el('study-new').href = url.href;
}
newParticipant();
el('study-new').addEventListener('click', newParticipant);

for (const id of ['home-test-save', 'menu-test-save', 'start-btn', 'bosses-btn']) el(id).classList.add('hidden');
el('god-mode-checkbox').closest('label').classList.add('hidden');
document.querySelector('#pause-screen .god-mode-desc').classList.add('hidden');
el('study-open').classList.remove('hidden');
document.querySelector('.home-edition').textContent = 'FOREST PLAYTEST · v' + window.GRIM_CONFIG.version;
el('menu-edition').textContent = 'FOREST PLAYTEST · separate save';
window.GRIM_FOREST_STUDY = {begin, hit, guardian, afford, finish, purchase};
