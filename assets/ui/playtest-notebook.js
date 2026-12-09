const el = id => document.getElementById(id);
const noteKey = id => window.GRIM_META.saveKey('grim-run-' + id);

export function installNotebook({name, attempts, milestones, attemptLine, details, storageWarning = () => '',
  canExplain = () => false, compare = () => []}) {
  const dialog = el('study-dialog'), status = el('study-status');
  const fields = ['study-notes', 'study-device'];
  const drafts = new Map();
  const reasonId = row => 'study-reason-' + row.id;
  const readNote = id => drafts.get(id) ?? localStorage.getItem(noteKey(id)) ?? '';

  // A reason belongs to one attempt, independent of its wallet and of edits to
  // other attempts in another tab. Keep the text available if storage is full.
  function saveNote(id, value) {
    try {
      if (value) localStorage.setItem(noteKey(id), value);
      else localStorage.removeItem(noteKey(id));
      drafts.delete(id);
    } catch { drafts.set(id, value); }
  }
  function warning() {
    return [storageWarning(), drafts.size ? 'Some notes are only in this tab. Copy your report before closing.' : '']
      .filter(Boolean).join(' ');
  }
  function bindNote(field) {
    field.addEventListener('input', () => {
      saveNote(field.id, field.value);
      status.textContent = warning();
      el('study-export').classList.add('hidden');
    });
  }
  for (const id of fields) bindNote(el(id));

  const reviewKey = (row, index) => 'study-hit-' + row.id + '-' + index;
  const clarityLabels = {recognized:'Recognized', unclear:'Unclear', forgot:'Don’t remember'};
  function hitHeading(hit, index) {
    return 'Hit ' + (index + 1) + ' · ' + hit.meters.toLocaleString() + ' m · ' + hit.seconds + ' s · −' + hit.hp + ' HP';
  }
  function hitSource(hit) {
    // Older Forest notebooks saved the engine's hazard name.
    return hit.source || window.GRIM_CORE.damageName(hit.cause);
  }
  function hitDescription(hit) {
    return hitSource(hit) + (hit.lane ? ' (' + hit.lane + ')' : '');
  }
  function hitTotals(rows) {
    const counts = {recognized:0, unclear:0, forgot:0, unreviewed:0};
    let total = 0;
    for (const row of rows) {
      for (let i = 0; i < (row.hits?.length || 0); i++) {
        const answer = readNote(reviewKey(row, i));
        counts[Object.hasOwn(clarityLabels, answer) ? answer : 'unreviewed']++;
        total++;
      }
    }
    return total ? 'Hit recognition · ' + counts.recognized + ' recognized · ' + counts.unclear +
      ' unclear · ' + counts.forgot + ' couldn’t recall · ' + counts.unreviewed + ' unreviewed' : '';
  }
  function showTotals(rows) {
    const totals = el('study-hit-totals');
    totals.textContent = hitTotals(rows);
    totals.classList.toggle('hidden', !totals.textContent);
  }
  function hitReport(row) {
    if (!row.hits) return ['This attempt predates hit recording.'];
    if (!row.hits.length) return ['No damage recorded.'];
    return row.hits.map((hit, i) => {
      const key = reviewKey(row, i), note = readNote(key + '-note');
      const answer = readNote(key), reveal = readNote(key + '-reveal');
      return hitHeading(hit, i) + ' · ' + hitDescription(hit) + (hit.phase ? ' · Guardian phase ' + hit.phase : '') +
        ' · ' + (Object.hasOwn(clarityLabels, answer) ? clarityLabels[answer] : 'Unreviewed') +
        (note ? '\nPlayer observation · ' + note : '') +
        (reveal ? '\nNotebook cause first opened ' + reveal + ' a rating.' : '');
    });
  }
  function hitReview(row, rows) {
    if (!row.hits?.length) {
      const p = document.createElement('p');
      p.textContent = row.hits ? 'No damage recorded.' : 'This attempt predates hit recording.';
      return p;
    }
    const panel = el('study-hit-review').content.firstElementChild.cloneNode(true);
    panel.querySelector('summary').textContent = 'Review damage (' + row.hits.length +
      (row.hits.length === 1 ? ' hit)' : ' hits)');
    const picker = panel.querySelector('.hit-picker'), clarity = panel.querySelector('.hit-clarity');
    const note = panel.querySelector('.hit-note'), cause = panel.querySelector('.hit-cause');
    row.hits.forEach((hit, i) => picker.add(new Option(hitHeading(hit, i), String(i))));
    function selectHit() {
      const i = picker.selectedIndex, hit = row.hits[i];
      clarity.id = reviewKey(row, i);
      note.id = clarity.id + '-note';
      clarity.value = readNote(clarity.id);
      note.value = readNote(note.id);
      cause.open = false;
      const tip = window.GrimUI.hitCounter({...hit, source:hitSource(hit)});
      cause.querySelector('p').textContent = [hitDescription(hit), tip].filter(Boolean).join(' · ');
    }
    // Record the activation while this hit is still selected. Native toggle
    // notifications can be coalesced when the player immediately picks another hit.
    cause.querySelector('summary').addEventListener('click', () => {
      if (cause.open) return;
      const key = clarity.id + '-reveal';
      if (!readNote(key)) {
        saveNote(key, readNote(clarity.id) ? 'after' : 'before');
        status.textContent = warning();
        el('study-export').classList.add('hidden');
      }
    });
    picker.addEventListener('change', selectHit);
    bindNote(clarity);
    bindNote(note);
    clarity.addEventListener('input', () => showTotals(rows));
    selectHit();
    return panel;
  }

  function readStudy() {
    for (const [id, value] of drafts) saveNote(id, value);
    const rows = attempts();
    return {rows, summary:milestones(rows), comparison:compare(rows)};
  }
  function reportText() {
    const {rows, summary, comparison} = readStudy();
    const totals = comparison.length ? ['Net Souls by revival choice', ...comparison.map(({label, count, mean}) =>
      label + ' · ' + count + (count === 1 ? ' finished run' : ' finished runs') + ' · net Souls per run ' + mean),
      el('study-net-rule').textContent] : [];
    return [
      'Grim Run · ' + name + ' playtest', ...summary, hitTotals(rows), '',
      ...totals,
      ...rows.flatMap(r => {
        const reason = canExplain(r) && readNote(reasonId(r));
        return ['', 'Attempt ' + r.number + ' · ' + attemptLine(r), ...details(r), ...hitReport(r),
          ...(reason ? ['Player’s reason', reason] : [])];
      }),
      '', 'Player observations', readNote('study-notes') || 'None entered.',
      '', 'Device notes', readNote('study-device') || 'None entered.'
    ].join('\n');
  }

  function showNotebook(selectedId) {
    let selected;
    status.textContent = '';
    try {
      const {rows, summary, comparison} = readStudy();
      showTotals(rows);
      for (const id of fields) el(id).value = readNote(id);
      status.textContent = warning();
      el('study-empty').classList.toggle('hidden', rows.length > 0);
      el('study-milestones').replaceChildren(...(rows.length ? summary : []).map(line => {
        const p = document.createElement('p'); p.textContent = line; return p;
      }));
      el('study-choices').classList.toggle('hidden', !comparison.length);
      el('study-comparison').tBodies[0].replaceChildren(...comparison.map(({label, count, mean}) => {
        const tr = document.createElement('tr'), th = document.createElement('th');
        th.scope = 'row'; th.textContent = label; tr.append(th);
        tr.insertCell().textContent = count;
        tr.insertCell().textContent = mean;
        return tr;
      }));
      el('study-attempts').replaceChildren(...rows.map(r => {
        const item = document.createElement('li'); item.value = r.number;
        const detail = document.createElement('details'), title = document.createElement('summary');
        title.textContent = attemptLine(r);
        detail.append(title);
        for (const line of details(r)) {
          const p = document.createElement('p'); p.textContent = line; detail.append(p);
        }
        if (canExplain(r)) {
          const label = document.createElement('label'), field = document.createElement('textarea');
          field.id = reasonId(r); field.rows = 2; field.maxLength = 2000; field.value = readNote(field.id);
          label.htmlFor = field.id; label.textContent = 'Your reason for this choice (optional)';
          bindNote(field);
          detail.append(label, field);
          if (r.id === selectedId) { detail.open = true; selected = title; }
        }
        detail.append(hitReview(r, rows));
        item.append(detail); return item;
      }));
    } catch {
      status.textContent = 'The playtest save could not be read in this browser.';
    }
    el('study-export').classList.add('hidden');
    dialog.showModal();
    (selected || el('study-title')).focus();
    if (selected) selected.scrollIntoView({block:'nearest'});
  }

  for (const event of ['keydown', 'keyup']) dialog.addEventListener(event, e => e.stopPropagation());
  el('study-open').addEventListener('click', () => showNotebook());
  el('study-close').addEventListener('click', () => dialog.close());
  el('study-copy').addEventListener('click', async () => {
    let text;
    try { text = reportText(); }
    catch { status.textContent = 'The playtest save could not be read.'; return; }
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = ['Report copied.', warning()].filter(Boolean).join(' ');
    } catch {
      const output = el('study-export');
      output.value = text; output.classList.remove('hidden'); output.focus(); output.select();
      status.textContent = ['Select and copy the report below.', warning()].filter(Boolean).join(' ');
    }
  });
  function newParticipant() {
    const url = new URL(location.href);
    url.searchParams.set('session', crypto.randomUUID());
    el('study-new').href = url.href;
  }
  newParticipant();
  el('study-new').addEventListener('click', newParticipant);

  for (const id of ['home-test-save', 'menu-test-save', name === 'Forest' ? 'start-btn' : 'campaign-btn', 'bosses-btn']) el(id).classList.add('hidden');
  el('god-mode-checkbox').closest('label').classList.add('hidden');
  document.querySelector('#pause-screen .god-mode-desc').classList.add('hidden');
  el('study-open').classList.remove('hidden');
  document.querySelector('.home-edition').textContent = name.toUpperCase() + ' PLAYTEST · v' + window.GRIM_CONFIG.version;
  el('menu-edition').textContent = name.toUpperCase() + ' PLAYTEST · separate save';
  return showNotebook;
}
