class EventEmitter { constructor() { this._l = new Map(); }
  on(n, f) { (this._l.get(n) ?? this._l.set(n, []).get(n)).push(f); return this; } addListener(n, f) { return this.on(n, f); }
  once(n, f) { const g = (...a) => { this.off(n, g); f(...a); }; return this.on(n, g); }
  off(n, f) { const l = this._l.get(n); if (l) { const i = l.indexOf(f); if (i >= 0) l.splice(i, 1); } return this; } removeListener(n, f) { return this.off(n, f); }
  removeAllListeners(n) { if (n) this._l.delete(n); else this._l.clear(); return this; }
  emit(n, ...a) { const l = this._l.get(n); if (!l || !l.length) return false; for (const f of [...l]) f(...a); return true; }
  listenerCount(n) { return this._l.get(n)?.length ?? 0; } setMaxListeners() { return this; } }
module.exports = EventEmitter; module.exports.EventEmitter = EventEmitter; module.exports.default = EventEmitter;
