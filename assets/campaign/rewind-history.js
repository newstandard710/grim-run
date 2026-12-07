function referencedIds(attempt) {
  const ids = new Set(attempt?.history);
  if (attempt?.playback) {
    for (const id of attempt.playback.frames) ids.add(id);
    ids.add(attempt.playback.target);
  }
  for (const id of ids) {
    if (!Number.isSafeInteger(id) || id < 0) throw Error('Invalid saved Rewind frame.');
  }
  return ids;
}

// Run under the Campaign lock. Older releases left up to 256 records per slot.
// Enumerate names only, including writes left behind by an interrupted save.
export function pruneRewindSlot(slot, attempt) {
  const prefix = slot + '-rewind-';
  const keep = referencedIds(attempt);
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(prefix)) continue;
    const suffix = key.slice(prefix.length);
    if (/^(0|[1-9]\d*)$/.test(suffix) && !keep.has(Number(suffix))) localStorage.removeItem(key);
  }
}

export class RewindHistoryStore {
  constructor(slot, attempt) {
    this.prefix = slot + '-rewind-';
    this.committed = referencedIds(attempt);
    this.nextId = Number.isSafeInteger(attempt?.nextHistory) && attempt.nextHistory >= 0 ? attempt.nextHistory : 0;
    this.ids = new WeakMap();
    this.pending = new Map();
  }

  load(id) {
    const raw = localStorage.getItem(this.prefix + id);
    if (raw === null) throw Error('A saved Rewind frame is missing.');
    const [frame, offset] = JSON.parse(raw);
    this.ids.set(frame, id);
    return [frame, offset];
  }

  write(frame, offsets) {
    if (this.ids.has(frame)) return this.ids.get(frame);
    let id = this.nextId++ % 256;
    if (this.committed.has(id) || this.pending.has(id)) {
      // A resize can replace the whole window. Its old coordinates must still
      // be readable until the new attempt (or its wallet journal) is durable.
      id = 0;
      while (this.committed.has(id) || this.pending.has(id)) id++;
    }
    localStorage.setItem(this.prefix + id, JSON.stringify([frame, offsets?.get(frame) || 0]));
    this.pending.set(id, frame);
    this.ids.set(frame, id);
    return id;
  }

  commit(attempt) {
    // Between samples the live timeline holds the same distinct frame objects.
    if (!this.pending.size && !attempt.playback && this.committed.size === attempt.history.length) return;
    const previous = this.committed;
    this.committed = referencedIds(attempt);
    this.pending.clear();
    for (const id of previous) {
      if (!this.committed.has(id)) localStorage.removeItem(this.prefix + id);
    }
  }

  rollback() {
    for (const [id, frame] of this.pending) {
      this.ids.delete(frame);
      // A blocked store may also reject cleanup. Uncommitted keys are ignored
      // on restore and pruned the next time the slot is opened.
      try { localStorage.removeItem(this.prefix + id); } catch {}
    }
    this.pending.clear();
  }
}
