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
      'Grim Run · ' + name + ' playtest', ...summary, '',
      ...totals,
      ...rows.flatMap(r => {
        const reason = canExplain(r) && readNote(reasonId(r));
        return ['', 'Attempt ' + r.number + ' · ' + attemptLine(r), ...details(r),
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
