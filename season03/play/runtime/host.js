// 작품 하나의 「컴퓨터」 노릇: 원본 소스를 받아 Worker 를 켜고, 요청을 건네고, 쿠키를 보관하고, 꺼지면 다시 켠다.
// 같은 작품을 여러 탭에서 열어도 서버는 하나여야 하므로 Web Locks 로 한 탭만 켠다(그 탭이 닫히면 다른 탭이 같은 자료로 이어받는다).
import { openStore } from './store.js';

export const ORIGIN = 'http://localhost:3000'; // 작품이 알고 있는 자기 주소

// 쿠키(HttpOnly 포함)는 화면의 스크립트가 볼 수 없게 여기서만 갖는다
class Jar {
  list = [];
  constructor(store) { this.store = store; }
  async load() { this.list = (await this.store?.get('meta', 'cookies')) || []; }
  header(path) { const now = Date.now(); return this.list.filter((c) => (!c.until || c.until > now) && (path === c.path || path.startsWith(c.path.endsWith('/') ? c.path : c.path + '/'))).map((c) => `${c.name}=${c.value}`).join('; '); }
  async take(lines, path) {
    if (!lines.length) return;
    for (const l of lines) {
      const [pair, ...rest] = l.split(';').map((s) => s.trim()), i = pair.indexOf('='); if (i < 1) continue;
      const a = Object.fromEntries(rest.map((s) => { const j = s.indexOf('='); return j < 0 ? [s.toLowerCase(), ''] : [s.slice(0, j).toLowerCase(), s.slice(j + 1)]; }));
      const c = { name: pair.slice(0, i), value: pair.slice(i + 1), path: a.path?.[0] === '/' ? a.path : path.replace(/\/[^/]*$/, '') || '/' };
      if ('max-age' in a) c.until = Number(a['max-age']) > 0 ? Date.now() + a['max-age'] * 1000 : 1; else if (a.expires && !Number.isNaN(Date.parse(a.expires))) c.until = Date.parse(a.expires);
      this.list = this.list.filter((x) => x.name !== c.name || x.path !== c.path);
      if (!c.until || c.until > Date.now()) this.list.push(c);
    }
    await this.store?.putAll('meta', [['cookies', this.list]]).catch(() => {});
  }
}

// root = …/play/<별칭>/ 의 URL, app = app.json 의 내용
export function createHost({ root, app, onState = () => {}, onOutput = () => {}, lock = true }) {
  const storeName = 'play-' + app.alias, base = new URL('app', root).pathname;
  const site = { base, origin: ORIGIN, page: new URL('./page.js', import.meta.url).pathname };
  let worker = null, state = 'wait', store, jar, seq = 0, ready, assets;
  const pending = new Map();
  const set = (s, more = {}) => { state = s; onState(s, more); };

  function stop() { worker?.terminate(); worker = null; for (const p of pending.values()) p({ off: true }); pending.clear(); }
  async function fetchAssets() {
    const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; };
    const [mod, ...files] = await Promise.all([
      get(new URL('./lib/sqlite-wasm/sqlite3.wasm', import.meta.url)).then((r) => r.arrayBuffer()).then((b) => WebAssembly.compile(b)),
      ...app.files.filter((f) => f.run !== false).map(async (f) => [f.path, await (await get(new URL('source/' + f.path, root))).arrayBuffer()])]);
    return { mod, files };
  }
  function start() {
    stop(); set('boot');
    ready = (async () => {
      assets ??= fetchAssets(); let a;
      try { a = await assets; } catch (e) { assets = null; set('off', { why: '파일을 내려받지 못했습니다. ' + e.message }); return false; }
      return new Promise((ok) => {
        const w = (worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module', name: app.alias }));
        w.onerror = (e) => { if (w === worker) { stop(); set('off', { why: e.message || '실행 환경을 켜지 못했습니다' }); } ok(false); };
        w.onmessage = ({ data: m }) => {
          if (w !== worker) return;
          if (m.t === 'res') { pending.get(m.id)?.(m.res ? { res: m.res } : { cut: true }); pending.delete(m.id); }
          else if (m.t === 'out') onOutput(m.stream, m.text);
          else if (m.t === 'ready') { set('on', { ms: m.ms }); ok(true); }
          else if (m.t === 'nostore') onState(state, { nostore: m.why });
          else if (m.t === 'exit') { stop(); set('off', { why: m.error, code: m.code }); ok(false); }
        };
        w.postMessage({ t: 'boot', storeName, files: a.files, wasm: a.mod });
      });
    })();
    return ready;
  }
  // 작품에 요청 하나. raw 면 쿠키와 주소를 손대지 않고 그대로(대조 시험용)
  async function request({ method = 'GET', path = '/', headers = [], body = null }, { raw = false } = {}) {
    if (!(await ready) || !worker) return { off: true };
    const list = raw ? headers : [['host', new URL(ORIGIN).host], ['connection', 'keep-alive'], ...headers];
    const p = path.split('?')[0];
    if (!raw) { const c = jar.header(p); if (c) list.push(['cookie', c]); if (body) list.push(['content-length', String(body.byteLength)]); }
    const id = ++seq, w = worker;
    const r = await new Promise((ok) => { pending.set(id, ok); w.postMessage({ t: 'req', id, site: raw ? null : site, req: { method, url: path, headers: list, body } }); });
    if (r.res && !raw) await jar.take(r.res.headers.filter(([k]) => /^set-cookie$/i.test(k)).map(([, v]) => v), p);
    return r;
  }
  async function open() {
    try { store = await openStore(storeName); } catch { store = null; }
    jar = new Jar(store); await jar.load().catch(() => {});
    return start();
  }
  async function reset() { stop(); set('boot'); await store?.clear(); await jar.load().catch(() => { jar.list = []; }); if (!store) jar.list = []; return start(); }

  const opened = new Promise((ok) => {
    if (!lock || !navigator.locks) { ok(open()); return; }
    navigator.locks.request('play:' + base, () => { ok(open()); return new Promise(() => {}); }); // 탭이 닫힐 때까지 쥔다
  });
  return { site, base, opened, request, restart: start, reset, get state() { return state; }, get isHost() { return state !== 'wait'; } };
}
