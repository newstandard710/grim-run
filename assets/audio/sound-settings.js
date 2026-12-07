// The preview and game use the same two output gains and the same Forest recording.
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const forestWalk = new URL('forest-walk.ogg', document.currentScript.src);
  const testButton = el('test-mix'), message = el('sound-message');
  const dialog = el('sound-dialog'), panel = el('sound-controls');
  let preview = null;

  function read(key) {
    try { return localStorage.getItem('grimRun.' + key); } catch { return null; }
  }
  function write(key, value) {
    try { localStorage.setItem('grimRun.' + key, value); } catch {}
  }
  // Early versions used the effects mute for both channels.
  if (read('musicMuted') === null) write('musicMuted', read('actionSoundsMuted') === '1' ? '1' : '0');

  function channel(id, muteKey, volumeKey, fullGain) {
    const mute = el('mute-' + id), slider = el(id + '-volume'), percent = el(id + '-percent');
    mute.checked = read(muteKey) === '1';
    const saved = read(volumeKey);
    if (saved !== null && saved.trim() && Number.isFinite(Number(saved))) slider.value = saved;
    let bus;
    function gain() { return mute.checked ? 0 : fullGain * slider.valueAsNumber / 100; }
    function label() {
      percent.value = slider.value + '%';
      slider.setAttribute('aria-valuetext', percent.value);
    }
    function update() {
      label();
      if (bus) bus.gain.setTargetAtTime(gain(), bus.context.currentTime, .008);
      updateTestButton();
    }
    mute.addEventListener('change', () => { write(muteKey, mute.checked ? '1' : '0'); update(); });
    slider.addEventListener('input', () => { write(volumeKey, slider.value); update(); });
    label();
    return {
      get enabled() { return gain() > 0; },
      output(context) {
        if (!bus) {
          bus = context.createGain();
          bus.gain.value = gain();
          bus.connect(context.destination);
        }
        return bus;
      }
    };
  }
  const effects = channel('actions', 'actionSoundsMuted', 'actionSoundsVolume', .68);
  const music = channel('music', 'musicMuted', 'musicVolume', .48);
  const recordings = new Map();
  function loadTrack(url, context) {
    const key = url.href;
    if (!recordings.has(key)) {
      const loading = fetch(url).then(response => {
        if (!response.ok) throw Error('Score unavailable');
        return response.arrayBuffer();
      }).then(bytes => context.decodeAudioData(bytes)).catch(() => {
        // An approaching scene can request this track every frame. Share failures briefly too.
        setTimeout(() => recordings.delete(key), 4000);
        return null;
      });
      recordings.set(key, loading);
    }
    return recordings.get(key);
  }

  function updateTestButton() {
    if (!effects.enabled && !music.enabled && preview) stopPreview();
    testButton.disabled = !effects.enabled && !music.enabled;
  }
  function stopPreview() {
    if (preview) {
      clearTimeout(preview.timer);
      for (const source of preview.sources) source.stop();
      preview = null;
      window.GRIM_SOUND_MIX?.score?.refresh();
    }
    if (testButton.textContent !== 'Test mix') testButton.textContent = 'Test mix';
    if (message.textContent) message.textContent = '';
  }
  testButton.addEventListener('click', async event => {
    if (preview) { stopPreview(); return; }
    const audio = window.GRIM_ACTION_AUDIO, context = audio?.unlock(event);
    if (!context) { message.textContent = 'Audio unavailable.'; return; }
    const check = preview = {sources:[], timer:0};
    window.GRIM_SOUND_MIX?.score?.refresh();
    testButton.textContent = 'Stop test';
    message.textContent = '';
    try {
      if (context.state !== 'running') await context.resume();
      const buffer = music.enabled ? await loadTrack(forestWalk, context) : null;
      if (check !== preview) return;
      if (document.hidden || context.state !== 'running') { stopPreview(); return; }
      const now = context.currentTime, length = 2.6;
      if (buffer && music.enabled) {
        const source = context.createBufferSource(), envelope = context.createGain();
        source.buffer = buffer;
        envelope.gain.setValueAtTime(0, now);
        envelope.gain.linearRampToValueAtTime(1, now + .08);
        envelope.gain.setValueAtTime(1, now + length - .2);
        envelope.gain.linearRampToValueAtTime(0, now + length);
        source.connect(envelope).connect(music.output(context));
        source.onended = () => { source.disconnect(); envelope.disconnect(); };
        source.start(now, 1, length);
        check.sources.push(source);
      } else if (music.enabled) {
        message.textContent = 'Music sample unavailable.';
      }
      if (effects.enabled) {
        for (const offset of [.35, 1.55]) check.sources.push(audio.previewSwing(now + offset));
      }
      if (check.sources.length) check.timer = setTimeout(stopPreview, length * 1000 + 30);
      else { stopPreview(); message.textContent = 'Music sample unavailable.'; }
    } catch {
      if (check === preview) { stopPreview(); message.textContent = 'Audio unavailable.'; }
    }
  });

  el('menu-sound').addEventListener('click', () => {
    el('menu-sound-host').append(panel);
    dialog.showModal();
  });
  el('sound-done').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    stopPreview();
    el('pause-sound-host').append(panel);
    el('menu-sound').focus({preventScroll:true});
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopPreview(); });
  window.addEventListener('blur', stopPreview);
  window.addEventListener('pagehide', stopPreview);
  updateTestButton();
  window.GRIM_SOUND_MIX = {effects, music, loadTrack, stopPreview, get previewing() { return preview !== null; }};
})();
