// Apply the player's display preferences before the title screen paints.
(() => {
  'use strict';
  const query = '(prefers-reduced-motion: reduce)';
  const device = window.matchMedia(query);
  // Reading matches during a draw can consume the pending change on that query in Chromium.
  const deviceChanges = window.matchMedia(query);

  function preference(name) {
    const key = 'grimRun.visual.' + name;
    const setting = new EventTarget();
    let choice = 'device';
    let select, lastApplied;

    // A cutscene can draw before the browser delivers its media-query change event.
    Object.defineProperty(setting, 'matches', {
      get: () => choice === 'device' ? device.matches : choice === 'reduced'
    });

    function read() {
      try {
        const stored = localStorage.getItem(key);
        choice = stored === 'full' || stored === 'reduced' ? stored : 'device';
      } catch {}
    }
    function apply() {
      const reduced = setting.matches;
      document.documentElement.dataset[name] = reduced ? 'reduced' : 'full';
      if (select) {
        select.options[0].textContent = 'Device · ' + (device.matches ? 'Reduced' : 'Full');
        select.value = choice;
      }
      if (lastApplied === reduced) return;
      lastApplied = reduced;
      setting.dispatchEvent(new Event('change'));
    }
    read();
    apply();
    deviceChanges.addEventListener('change', apply);
    window.addEventListener('storage', event => {
      if (event.key === key || event.key === null) { read(); apply(); }
    });
    document.addEventListener('DOMContentLoaded', () => {
      select = document.getElementById('visual-' + name);
      select.addEventListener('change', () => {
        choice = select.value;
        try {
          if (choice === 'device') localStorage.removeItem(key);
          else localStorage.setItem(key, choice);
        } catch {}
        apply();
      });
      apply();
    });
    return setting;
  }
  window.GRIM_VISUAL_SETTINGS = {motion: preference('motion'), flashes: preference('flashes')};

  document.addEventListener('DOMContentLoaded', () => {
    const dialog = document.getElementById('visual-dialog');
    let opener;
    for (const id of ['menu-visual', 'pause-visual']) {
      document.getElementById(id).addEventListener('click', event => {
        opener = event.currentTarget;
        dialog.showModal();
      });
    }
    document.getElementById('visual-done').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => opener?.focus({preventScroll: true}));
  });
})();
