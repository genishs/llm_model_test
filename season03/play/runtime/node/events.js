// node:events 의 EventEmitter
export class EventEmitter {
  #l = new Map();
  on(n, f) { const a = this.#l.get(n); a ? a.push(f) : this.#l.set(n, [f]); return this; }
  addListener(n, f) { return this.on(n, f); }
  prependListener(n, f) { this.#l.set(n, [f, ...(this.#l.get(n) || [])]); return this; }
  once(n, f) { const g = (...a) => { this.off(n, g); return f.apply(this, a); }; g.listener = f; return this.on(n, g); }
  off(n, f) { const a = this.#l.get(n); if (a) { const i = a.findLastIndex((x) => x === f || x.listener === f); if (i >= 0) this.#l.set(n, a.toSpliced(i, 1)); } return this; }
  removeListener(n, f) { return this.off(n, f); }
  removeAllListeners(n) { n === undefined ? this.#l.clear() : this.#l.delete(n); return this; }
  listenerCount(n) { return this.#l.get(n)?.length || 0; }
  listeners(n) { return (this.#l.get(n) || []).map((f) => f.listener || f); }
  setMaxListeners() { return this; }
  emit(n, ...a) {
    const l = this.#l.get(n);
    if (!l?.length) { if (n === 'error') throw a[0] instanceof Error ? a[0] : new Error('Unhandled error. (' + a[0] + ')'); return false; }
    for (const f of [...l]) f.apply(this, a);
    return true;
  }
}
EventEmitter.EventEmitter = EventEmitter;
export default EventEmitter;
