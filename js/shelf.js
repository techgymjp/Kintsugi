// 棚：直した器をこの端末に残す（IndexedDB）。使えない時は、開いている間だけ覚えておく
let db = null; const mem = [];
const open = () => db || (db = new Promise(ok => { try { const r = indexedDB.open('kintsugi', 1); r.onupgradeneeded = () => r.result.createObjectStore('shelf', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null); } catch { ok(null); } }));
const run = async (mode, f) => { const d = await open(); if (!d) return null; return new Promise(ok => { try { const t = d.transaction('shelf', mode), q = f(t.objectStore('shelf')); t.oncomplete = () => ok(q.result ?? true); t.onerror = t.onabort = () => ok(null); } catch { ok(null); } }); };
export async function save(item) { if (!await run('readwrite', s => s.put(item))) mem.push(item); }
export async function remove(id) { const i = mem.findIndex(x => x.id === id); if (i >= 0) mem.splice(i, 1); await run('readwrite', s => s.delete(id)); }
export async function list() { const a = await run('readonly', s => s.getAll()); return [...(Array.isArray(a) ? a : []), ...mem].sort((x, y) => y.id - x.id); }
