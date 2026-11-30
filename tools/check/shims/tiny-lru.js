export function lru(max = 1000) {
  const m = new Map();
  return {
    get(k) { if (!m.has(k)) return undefined; const v = m.get(k); m.delete(k); m.set(k, v); return v; },
    set(k, v) { m.delete(k); m.set(k, v); if (m.size > max) m.delete(m.keys().next().value); return this; },
    has: (k) => m.has(k), delete: (k) => m.delete(k), clear: () => m.clear(), get size() { return m.size; },
  };
}
