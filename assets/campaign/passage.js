// The ending bookmark belongs to a particular clear. It never changes chapter progress or the wallet.
const duration = 6;
const bookmarkKey = () => window.GRIM_META.saveKey('grim-run-final-ending-position-v1');
function readBookmark(attempt) {
  if (!attempt) return 0;
  try {
    const mark = JSON.parse(localStorage.getItem(bookmarkKey()));
    if (mark?.attempt === attempt && Number.isFinite(mark.seconds) && mark.seconds >= 0 && mark.seconds <= duration)
      return mark.seconds;
  } catch {}
  return 0;
}

export function forgetEndingPosition(attempt) {
  if (!attempt) return;
  try {
    if (JSON.parse(localStorage.getItem(bookmarkKey()))?.attempt === attempt)
      localStorage.removeItem(bookmarkKey());
  } catch {}
}

export function playPassage(campaign, passage, description, done, attempt) {
  const scene = campaign.scene, score = campaign.score;
  const film = document.getElementById('forest-story-film'), still = document.getElementById('forest-story-still');
  const caption = document.getElementById('forest-story-caption'), skip = document.getElementById('forest-story-skip');
  const ending = passage === 'souls-crossing';
  const events = new AbortController(), options = {signal:events.signal};
  const camera = scene.cameras.main, wasVisible = camera.visible;
  let seconds = readBookmark(attempt), saved = seconds, lastFrame = performance.now();
  let timer, frame, suspended = false, showingStill = false, closed = false;
  let moving = false, lastProgress = lastFrame, clipURL;
  const startAt = seconds;
  let seekingBookmark = ending && startAt > 0;

  scene.state = 'forestStory';
  scene.ui.setMode(scene.state);
  camera.visible = false;
  document.getElementById('forest-story').setAttribute('aria-label',description);
  caption.textContent = description;
  caption.hidden = !ending;
  skip.focus({preventScroll:true});

  function bookmark(force = false) {
    if (!attempt || (!force && seconds - saved < .5)) return;
    try {
      localStorage.setItem(bookmarkKey(), JSON.stringify({attempt,seconds}));
      saved = seconds;
    } catch { /* The committed clear can still open the ending from the beginning. */ }
  }
  function advance(next) {
    const before = seconds;
    seconds = Math.min(duration, Math.max(seconds, next));
    if (before < .35 && seconds >= .35) window.GRIM_ACTION_AUDIO?.feedback('ending-gate');
    if (before < 2.6 && seconds >= 2.6) window.GRIM_ACTION_AUDIO?.feedback('ending-souls');
    const line = seconds < 2.6 ? 'The Reaper steps aside. The iron gate opens.' : 'The freed Souls cross into the dawn.';
    if (caption.textContent !== line) caption.textContent = line;
    score.select('soulsCrossing', seconds);
    bookmark();
  }
  function tick(now) {
    if (closed || suspended) return;
    if (showingStill) {
      advance(seconds + Math.max(0, now - lastFrame) / 1000);
      if (seconds >= duration) { finish(); return; }
    } else if (moving && !film.paused && !film.seeking) {
      if (film.currentTime > seconds) lastProgress = now;
      if (now - lastProgress > 3000) showStill();
      else advance(film.currentTime);
    }
    lastFrame = now;
    frame = requestAnimationFrame(tick);
  }
  function stopFilm() {
    film.pause();
    if (film.hasAttribute('src')) { film.removeAttribute('src'); film.load(); }
    if (clipURL) { URL.revokeObjectURL(clipURL); clipURL = null; }
  }
  function finish() {
    if (closed) return;
    campaign.stopStory();
    done();
  }
  function showStill() {
    if (closed || showingStill) return;
    if (ending && moving && !suspended) advance(film.currentTime);
    showingStill = true;
    clearTimeout(timer);
    stopFilm();
    film.hidden = true;
    still.querySelector('img').src = new URL('./' + passage + '-still.webp', import.meta.url).href;
    still.hidden = false;
    caption.hidden = false;
    skip.textContent = 'CONTINUE';
    lastFrame = performance.now();
    if (!ending) timer = setTimeout(finish, 5000);
  }
  function visualChange() { if (scene.steadyCues) showStill(); }
  function play() {
    if (seekingBookmark || suspended || showingStill || closed) return;
    film.play().catch(() => {
      if (!closed && !showingStill && !suspended && film.paused) (ending ? showStill : finish)();
    });
  }
  function waitForFilm() {
    if (closed || suspended || showingStill) return;
    moving = false;
    if (score.section === 'soulsCrossing') score.select(null);
    clearTimeout(timer);
    timer = setTimeout(showStill, 3000);
  }
  function suspend() {
    if (closed || suspended) return;
    suspended = true;
    if (!showingStill && moving) seconds = Math.max(seconds, film.currentTime);
    bookmark(true);
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    film.pause();
    score.select(null);
    window.GRIM_ACTION_AUDIO?.setPlaying(false);
  }
  function resume() {
    if (closed || !suspended || document.hidden) return;
    suspended = false;
    lastFrame = performance.now();
    if (!showingStill) { waitForFilm(); play(); }
    frame = requestAnimationFrame(tick);
  }

  campaign.finishStory = finish;
  campaign.stopStory = () => {
    closed = true;
    campaign.finishStory = campaign.stopStory = campaign.suspendEnding = campaign.resumeEnding = null;
    events.abort();
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    if (ending) {
      score.select(null);
      window.GRIM_ACTION_AUDIO?.setPlaying(false);
    }
    stopFilm();
    camera.visible = wasVisible;
    still.hidden = caption.hidden = true;
    film.hidden = false;
    skip.textContent = 'SKIP';
  };
  const prefs = window.GRIM_VISUAL_SETTINGS;
  prefs?.motion.addEventListener('change', visualChange, options);
  prefs?.flashes.addEventListener('change', visualChange, options);
  film.addEventListener('ended', () => { if (!showingStill) finish(); }, options);
  film.addEventListener('error', () => { if (!showingStill) (ending ? showStill : finish)(); }, options);
  if (ending) {
    score.prepare('soulsCrossing');
    campaign.suspendEnding = suspend;
    campaign.resumeEnding = resume;
    film.addEventListener('loadedmetadata', () => {
      if (seekingBookmark) film.currentTime = startAt;
    }, options);
    film.addEventListener('seeked', () => {
      if (!seekingBookmark) return;
      seekingBookmark = false;
      if (Math.abs(film.currentTime - startAt) > .1) showStill();
      else play();
    }, options);
    film.addEventListener('waiting', waitForFilm, options);
    film.addEventListener('playing', () => {
      if (suspended || showingStill) return;
      moving = true;
      lastProgress = performance.now();
      clearTimeout(timer);
    }, options);
    document.addEventListener('grimaudiointerruption', suspend, options);
    const audio = window.GRIM_ACTION_AUDIO?.context;
    audio?.addEventListener('statechange', () => {
      if (audio.state === 'running' && document.hasFocus()) resume();
    }, options);
    frame = requestAnimationFrame(tick);
  }
  if (scene.steadyCues) {
    showStill();
    if (ending && document.hidden) suspend();
    return;
  }
  const url = new URL('./' + passage + '.webm', import.meta.url);
  if (ending && document.hidden) suspend();
  if (ending) waitForFilm();
  else timer = setTimeout(finish, 8000);
  if (seekingBookmark) {
    // A streaming response can accept a seek at loadedmetadata and still start
    // at zero. The small complete clip is seekable even without HTTP byte ranges.
    fetch(url, {signal:events.signal}).then(response => {
      if (!response.ok) throw Error('Ending film unavailable');
      return response.blob();
    }).then(blob => {
      if (closed || showingStill) return;
      clipURL = URL.createObjectURL(blob);
      film.src = clipURL;
      film.load();
    }).catch(() => { if (!closed) showStill(); });
  } else {
    film.src = url.href;
    play();
  }
}
