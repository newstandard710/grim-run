const el = id => document.getElementById(id);
const noteKey = id => window.GRIM_META.saveKey('grim-run-' + id);

export function installNotebook({name, attempts, milestones, attemptLine, details, storageWarning = () => ''}) {
  function report() {
    const rows = attempts();
    const summary = milestones(rows);
    return {rows, summary, text:[
      'Grim Run · ' + name + ' playtest', ...summary, '',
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
      status.textContent = storageWarning();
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

  for (const id of ['home-test-save', 'menu-test-save', name === 'Forest' ? 'start-btn' : 'campaign-btn', 'bosses-btn']) el(id).classList.add('hidden');
  el('god-mode-checkbox').closest('label').classList.add('hidden');
  document.querySelector('#pause-screen .god-mode-desc').classList.add('hidden');
  el('study-open').classList.remove('hidden');
  document.querySelector('.home-edition').textContent = name.toUpperCase() + ' PLAYTEST · v' + window.GRIM_CONFIG.version;
  el('menu-edition').textContent = name.toUpperCase() + ' PLAYTEST · separate save';
}
