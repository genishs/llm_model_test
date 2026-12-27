// IndexedDB 의 얇은 껍데기. 작품마다 저장소 하나: files(서버의 자료 파일) · meta(쿠키)
const done = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function openStore(name) {
  const r = indexedDB.open(name, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('files'); r.result.createObjectStore('meta'); };
  const db = await done(r);
  const tx = (stores, f) => new Promise((ok, no) => { const t = db.transaction(stores, 'readwrite'); f(t); t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error); });
  return {
    async entries(s) { const o = db.transaction(s).objectStore(s); const [k, v] = await Promise.all([done(o.getAllKeys()), done(o.getAll())]); return k.map((x, i) => [x, v[i]]); },
    get: (s, k) => done(db.transaction(s).objectStore(s).get(k)),
    putAll: (s, list) => tx([s], (t) => { const o = t.objectStore(s); for (const [k, v] of list) v == null ? o.delete(k) : o.put(v, k); }),
    clear: () => tx(['files', 'meta'], (t) => { t.objectStore('files').clear(); t.objectStore('meta').clear(); }),
    close: () => db.close(),
  };
}
