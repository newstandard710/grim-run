import {installNotebook} from './playtest-notebook.js?v=ffa1decbd98b';

const meta = window.GRIM_META;
const pending = new Map();
let scene, current, resultAttempt;
const resultButton = document.getElementById('study-result-open');
const voluntary = row => row.decision?.kind === 'accepted' || row.decision?.kind === 'declined';
const netSouls = row => row.pickups - (row.decision?.spent || 0);

const position = () => ({
  meters: Math.max(0, Math.floor(scene.distance)),
  seconds: Math.max(0, Math.round(scene.elapsed))
});
const readWallet = () => JSON.parse(localStorage.getItem(meta.KEY) || 'null') || meta.load();

// The pickup or debit and its notebook entry commit in the same wallet write.
// Merge by run ID so another tab can contribute to the same participant.
function writeWallet(wallet, storedRows, transactionRow) {
  const rows = {...storedRows, ...Object.fromEntries(pending)};
  if (transactionRow) rows[transactionRow.id] = transactionRow;
  wallet.endlessStudy = rows;
  localStorage.setItem(meta.KEY, JSON.stringify(wallet));
  pending.clear();
  if (transactionRow) current = transactionRow;
}

function flush() {
  if (!pending.size) return;
  try {
    const wallet = readWallet();
    writeWallet(wallet, wallet.endlessStudy);
  } catch {
    // Keep observations available to the report and retry on the next write.
  }
}

function observe(patch) {
  current = {...current, ...position(), ...patch};
  pending.set(current.id, current);
  flush();
}

function hit(damage) {
  if (current) observe({hits:[...current.hits, {...damage, seconds:position().seconds}]});
}

function firstAffordable(bank, source) {
  if (current.affordable || bank < current.cost) return current.affordable;
  return {...position(), bank, source};
}

function begin(run) {
  scene = run;
  resultAttempt = null;
  resultButton.classList.add('hidden');
  const bank = run.meta.souls;
  current = {
    id: crypto.randomUUID(), startedAt: Date.now(), seed: run.seed,
    version: window.GRIM_CONFIG.version, viewport: innerWidth + '×' + innerHeight,
    cost: window.GRIM_CONFIG.reviveCost, openingBank: bank, bank, pickups: 0, unbanked: 0, hits: []
  };
  observe({affordable: firstAffordable(bank, 'run start')});
}

// These two functions only prepare rows. A failed currency write leaves the
// current observation intact for a retry or a different choice.
function pickup(before, after) {
  if (!current) return;
  const credit = after - before;
  return {...current, ...position(), bank: after, pickups: current.pickups + credit,
    unbanked: current.unbanked + (credit === 0 ? 1 : 0),
    affordable: firstAffordable(before, 'wallet update') || firstAffordable(after, 'pickup')};
}

function offer(bank) {
  if (!current || current.offer?.lastBank === bank) return;
  const shown = current.offer || {...position(), bank};
  observe({bank, affordable: firstAffordable(bank, 'revival offer'), offer: {...shown, lastBank: bank}});
}

function walletChanged(bank) {
  if (current && !current.affordable && bank >= current.cost)
    observe({bank, affordable: firstAffordable(bank, 'wallet update')});
}

function paid(before, after) {
  if (!current?.offer) return;
  return {...current, ...position(), bank: after, affordable: firstAffordable(before, 'revival offer'),
    decision: {kind: 'accepted', before, after, spent: before - after}};
}

function freeRevival() {
  if (!current) return;
  const bank = meta.load().souls;
  observe({free: position(), bank, affordable: firstAffordable(bank, 'wallet update')});
}

function finish(outcome, declined = false) {
  if (!current) return;
  const bank = meta.load().souls;
  let decision = current.decision;
  if (declined && current.offer) {
    const enabled = current.offer.lastBank >= current.cost;
    const affordable = bank >= current.cost;
    // A wallet change can precede its storage event and leave a stale button.
    let kind = affordable ? 'declined' : 'unaffordable';
    if (enabled !== affordable) kind = 'wallet changed';
    decision = {kind, before: bank};
  }
  observe({outcome, bank, decision, affordable: firstAffordable(bank, 'wallet update')});
  resultAttempt = voluntary(current) ? current.id : null;
  resultButton.classList.toggle('hidden', !resultAttempt);
  current = null;
  scene = null;
}

window.addEventListener('pagehide', () => {
  if (current) observe({bank: meta.load().souls});
  else flush();
});

function attempts() {
  flush();
  const rows = {...readWallet().endlessStudy, ...Object.fromEntries(pending)};
  return Object.values(rows).sort((a, b) => a.startedAt - b.startedAt)
    .map((r, i) => ({...r, number: i + 1}));
}

function milestones(rows) {
  const choices = {accepted: 0, declined: 0, unaffordable: 0, unanswered: 0, 'wallet changed': 0};
  for (const row of rows) {
    if (row.offer) choices[row.decision?.kind || 'unanswered']++;
  }
  const lines = ['Paid revival offers · ' + choices.accepted + ' accepted · ' + choices.declined +
    ' declined while affordable · ' + choices.unaffordable + ' unaffordable at decision · ' +
    choices.unanswered + ' unanswered' + (choices['wallet changed'] ? ' · ' + choices['wallet changed'] + ' changed before input' : '') + '.'];
  const first = rows.find(r => r.affordable);
  if (first) lines.push('First affordable revival on attempt ' + first.number + ' at ' + when(first.affordable) + '.');
  return lines;
}

const signed = n => n > 0 ? '+' + n : String(n);
const when = event => event.meters + ' m (' + event.seconds + ' s)';

function compare(rows) {
  const finished = rows.filter(row => row.outcome && voluntary(row));
  if (!finished.length) return [];
  return [['accepted', 'Paid to revive'], ['declined', 'Kept Souls']].map(([kind, label]) => {
    const group = finished.filter(row => row.decision.kind === kind);
    const total = group.reduce((sum, row) => sum + netSouls(row), 0);
    const mean = group.length ? signed(Number((total / group.length).toFixed(2))) : '—';
    return {label, count:group.length, mean};
  });
}
function attemptLine(r) {
  const choices = {accepted: 'Paid revival', declined: 'Kept Souls', unaffordable: 'Revival unaffordable',
    'wallet changed': 'Offer changed'};
  const choice = r.offer ? (choices[r.decision?.kind] || 'Unanswered offer') + ' · ' : '';
  return (r.outcome || 'Unfinished') + ' · ' + r.meters + ' m · ' + choice +
    (r.outcome ? 'Final wallet ' : 'Last recorded wallet ') + r.bank + ' · ' + signed(netSouls(r)) + ' Souls from the run';
}

function details(r) {
  const lines = ['Game v' + r.version + ' · ' + r.viewport + ' CSS px at start · seed ' + r.seed,
    'Opening wallet ' + r.openingBank + ' · ' + r.pickups + ' banked from pickups' +
    (r.unbanked ? ' · ' + r.unbanked + ' score-only' : '') + '.'];
  if (r.affordable) {
    const a = r.affordable;
    lines.push('First affordable at ' + when(a) + ' · ' + a.bank + ' Souls · ' + a.source + '.');
  } else lines.push('The wallet never reached the revival price during the recorded run.');
  if (r.free) lines.push('Death Denied revived the Reaper for free at ' + when(r.free) + '.');
  if (r.offer) {
    const d = r.decision;
    lines.push('Offered at ' + when(r.offer) + ' · price ' + r.cost + ' · wallet ' + r.offer.bank + '.');
    if (d?.kind === 'accepted') lines.push('Accepted · paid ' + d.spent + ' Souls · wallet ' + d.before + ' → ' + d.after + '.');
    else if (d?.kind === 'declined') lines.push('Declined with ' + d.before + ' Souls available · spent 0.');
    else if (d?.kind === 'unaffordable') lines.push('Could not afford revival with ' + d.before + ' Souls · spent 0.');
    else if (d?.kind === 'wallet changed') lines.push('Accepted death as the wallet changed · offer showed ' +
      r.offer.lastBank + ' Souls · saved wallet ' + d.before + ' · spent 0.');
    else lines.push('No decision recorded · last offered with ' + r.offer.lastBank + ' Souls.');
  } else lines.push('No paid revival offer recorded.');
  const outside = r.bank - r.openingBank - r.pickups + (r.decision?.spent || 0);
  if (outside) lines.push('Other wallet changes during the run · ' + signed(outside) + ' Souls.');
  return lines;
}

document.getElementById('study-title').textContent = 'Endless playtest';
document.getElementById('study-intro').textContent = 'Play Endless on a separate save. Your attempts and notes stay in this browser.';
document.getElementById('study-attempts-title').textContent = 'Endless attempts';
document.getElementById('study-empty').textContent = 'Your first Endless run will appear here.';
document.getElementById('study-prompt').textContent = 'Anything else you noticed while playing Endless?';
const showNotebook = installNotebook({name: 'Endless', attempts, milestones, attemptLine, details, compare, canExplain:voluntary,
  storageWarning: () => pending.size ? 'Some observations are only in this tab. Copy your report before closing.' : ''});
resultButton.addEventListener('click', () => showNotebook(resultAttempt));
window.GRIM_ENDLESS_STUDY = {begin, hit, offer, paid, pickup, freeRevival, walletChanged, finish, writeWallet};
