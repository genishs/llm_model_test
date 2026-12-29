// 작품의 서버가 도는 곳(Web Worker). 원본 소스를 Node 의 규칙(CommonJS, ES 모듈)대로 불러 server.js 를 실행하고, 요청을 하나씩 넣어 응답을 받는다.
import { Buffer } from './node/buffer.js';
import crypto from './node/crypto.js';
import { EventEmitter } from './node/events.js';
import * as pathMod from './node/path.js';
import fs, { dirty, raw, mount } from './node/fs.js';
import http, { dispatch, setGuard, isListening } from './node/http.js';
import sqlite, { setSqlite, DatabaseSync } from './node/sqlite.js';
import urlMod, { querystring } from './node/url.js';
import { useSeoul } from './node/zone.js';
import { isModule, runModule } from './node/esm.js';
import { openStore } from './store.js';
import { rewriteHtml, rewriteCss, rewriteJs, appUrl } from './rewrite.js';

useSeoul(self);
const APP = '/app', DATA = '/data';
const post = (m, t) => self.postMessage(m, t);
const say = (stream, text) => post({ t: 'out', stream, text });

// ---- process · console ----
class Exit extends Error {}
let dead = false;
function die(code, error) {
  if (dead) return; dead = true;
  if (error) say('stderr', (error?.stack || String(error)) + '\n');
  save().catch(() => {}).then(() => post({ t: 'exit', code, error: error ? String(error?.message || error) : '' }));
}
// 콜백에서 난 처리되지 않은 예외는 Node 에서처럼 프로세스를 죽인다
function guard(f) {
  try { return f(); } catch (e) {
    if (e instanceof Exit) return undefined;
    if (process.listenerCount('uncaughtException')) { process.emit('uncaughtException', e); return undefined; }
    die(1, e); return undefined;
  }
}
setGuard(guard);
self.addEventListener('error', (e) => { e.preventDefault(); if (!(e.error instanceof Exit)) guard(() => { throw e.error || new Error(e.message); }); });
self.addEventListener('unhandledrejection', (e) => { e.preventDefault(); if (e.reason instanceof Exit) return; if (process.listenerCount('unhandledRejection')) process.emit('unhandledRejection', e.reason, e.promise); else guard(() => { throw e.reason instanceof Error ? e.reason : new Error(String(e.reason)); }); });

const t0 = performance.now();
const stream = (name) => ({ isTTY: false, write(s) { say(name, typeof s === 'string' ? s : Buffer.from(s).toString()); return true; }, on() { return this; }, once() { return this; } });
const process = Object.assign(new EventEmitter(), {
  env: { PORT: '3000', DATA_DIR: DATA }, argv: ['/usr/local/bin/node', APP + '/server.js'], argv0: 'node', execArgv: [], pid: 1, ppid: 0, platform: 'linux', arch: 'x64', title: 'node',
  version: 'v24.18.0', versions: { node: '24.18.0' }, stdout: stream('stdout'), stderr: stream('stderr'),
  cwd: () => APP, exit(code) { die(code ?? process.exitCode ?? 0); throw new Exit('exit'); }, nextTick: (f, ...a) => queueMicrotask(() => guard(() => f(...a))),
  uptime: () => (performance.now() - t0) / 1000, hrtime: Object.assign((p) => { const n = performance.now() - t0, s = Math.floor(n / 1000), ns = Math.floor((n % 1000) * 1e6); if (!p) return [s, ns]; const d = (s - p[0]) * 1e9 + ns - p[1]; return [Math.floor(d / 1e9), d % 1e9]; }, { bigint: () => BigInt(Math.floor((performance.now() - t0) * 1e6)) }),
  memoryUsage: () => ({ rss: 0, heapTotal: 0, heapUsed: 0, external: 0 }), emitWarning(w) { say('stderr', `(node) Warning: ${w?.message || w}\n`); }, umask: () => 0o22,
});
const show = (v) => (typeof v === 'string' ? v : v instanceof Error ? v.stack : typeof v === 'object' && v ? JSON.stringify(v) : String(v));
const line = (name) => (...a) => { let f = a[0]; if (typeof f === 'string' && /%[sdifoOj%]/.test(f)) { let i = 1; f = f.replace(/%([sdifoOj%])/g, (m, k) => (k === '%' ? '%' : i < a.length ? (k === 'd' || k === 'i' || k === 'f' ? String(Number(a[i++])) : show(a[i++])) : m)); a = [f, ...a.slice(i)]; } say(name, a.map(show).join(' ') + '\n'); };
const console_ = { log: line('stdout'), info: line('stdout'), debug: line('stdout'), error: line('stderr'), warn: line('stderr'), trace: line('stderr') };

// ---- require ----
const path = pathMod.default;
const builtin = { http, fs, path, crypto, sqlite, events: EventEmitter, buffer: { Buffer }, process, 'fs/promises': fs.promises, 'path/posix': path, url: urlMod, querystring };
const cache = Object.create(null);
function find(id, from) {
  const p = path.resolve(id[0] === '/' ? id : path.join(from, id));
  for (const x of [p, p + '.js', p + '.json', p + '/index.js']) if (fs.existsSync(x) && fs.statSync(x).isFile()) return x;
  throw Object.assign(new Error(`Cannot find module '${id}'`), { code: 'MODULE_NOT_FOUND' });
}
function load(file) {
  if (cache[file]) return cache[file].exports;
  const module = (cache[file] = { id: file, filename: file, exports: {}, loaded: false, children: [], paths: [] });
  const src = fs.readFileSync(file, 'utf8');
  if (file.endsWith('.json')) module.exports = JSON.parse(src);
  else {
    const dir = path.dirname(file), require = Object.assign((id) => {
      const name = id.replace(/^node:/, ''); if (Object.hasOwn(builtin, name) && (id.startsWith('node:') || name !== 'sqlite')) return builtin[name];
      if (/^(\.{0,2}\/|\.{1,2}$)/.test(id)) return load(find(id, dir));
      throw Object.assign(new Error(`Cannot find module '${id}' (이 실행 환경에 없는 모듈입니다)`), { code: 'MODULE_NOT_FOUND' });
    }, { cache, resolve: (id) => find(id, dir), main: cache[Object.keys(cache)[0]] });
    // 원본을 한 글자도 바꾸지 않고 Node 와 같은 다섯 가지(exports, require, module, __filename, __dirname)와 전역만 건넨다
    // 전역은 바깥 함수로 건넨다. 그래야 원본이 `const { Buffer } = require('node:buffer')` 처럼 같은 이름을 다시 정해도 Node 에서처럼 괜찮다
    const f = new Function('process', 'Buffer', 'console', 'global', 'setImmediate', `return function (exports, require, module, __filename, __dirname) {${src.replace(/^#!.*/, '')}\n}\n//# sourceURL=${self.name || 'app'}${file}`)(process, Buffer, console_, self, (g, ...a) => setTimeout(() => g(...a)));
    f.call(module.exports, module.exports, require, module, file, dir);
  }
  module.loaded = true; return module.exports;
}

// ---- 저장 ----
let store = null, saving = Promise.resolve();
function save() {
  saving = saving.then(async () => {
    if (!store || !dirty.size || DatabaseSync.busy()) return;
    const names = [...dirty].filter((p) => p.startsWith(DATA + '/')); dirty.clear();
    const list = names.map((p) => { const b = raw(p); return [p, b && new Uint8Array(b)]; });
    try { await store.putAll('files', list); post({ t: 'saved', bytes: list.reduce((n, [, b]) => n + (b?.length || 0), 0) }); } catch (e) { post({ t: 'nostore', why: String(e?.message || e) }); store = null; }
  });
  return saving;
}

// ---- 응답 바꾸기 ----
const utf8 = new TextDecoder(), toUtf8 = new TextEncoder();
function outgoing(r, site) {
  const type = r.headers.find(([k]) => /^content-type$/i.test(k))?.[1] || '';
  let body = r.body;
  if (body.length) {
    if (/^text\/html/i.test(type)) body = toUtf8.encode(rewriteHtml(utf8.decode(body), site));
    else if (/^text\/css/i.test(type)) body = toUtf8.encode(rewriteCss(utf8.decode(body), site));
    else if (/javascript/i.test(type)) body = toUtf8.encode(rewriteJs(utf8.decode(body)));
  }
  // 작품 화면은 틀 화면의 iframe 안에서 열린다. 「다른 화면 안에 넣지 말라」는 머리말(m5n)이 있으면 하얗게 막히므로 그 지시만 뺀다. 나머지 보안 규칙은 그대로 둔다
  const unframe = (k, v) => (/^content-security-policy$/i.test(k) ? v.split(';').filter((d) => !/^\s*frame-ancestors\b/i.test(d)).join(';') : v);
  const headers = r.headers.filter(([k]) => !/^(content-length|connection|keep-alive|transfer-encoding|x-frame-options)$/i.test(k)).map(([k, v]) => [k, /^location$/i.test(k) ? appUrl(v, site) : unframe(k, v)]);
  return { ...r, headers, body: new Uint8Array(body) };
}

async function boot({ storeName, files, wasm }) {
  try { store = await openStore(storeName); } catch (e) { post({ t: 'nostore', why: String(e?.message || e) }); }
  self.sqlite3ApiConfig = { log() {}, debug() {}, warn() {}, error() {} };
  const { default: init } = await import('./lib/sqlite-wasm/index.mjs');
  const sq = await init({ instantiateWasm(imports, done) { WebAssembly.instantiate(wasm, imports).then((i) => done(i, wasm)); return {}; }, print() {}, printErr() {} });
  setSqlite(sq);
  for (const [name, data] of files) mount(APP + '/' + name, new Uint8Array(data), true);
  fs.mkdirSync(DATA, { recursive: true });
  if (store) for (const [name, data] of await store.entries('files')) if (data) mount(name, data);
  dirty.clear(); pathMod.setCwd(APP);
  if (isModule(APP + '/server.js')) await runModule(APP + '/server.js', { builtin, load, globals: { process, Buffer, console: console_, global: self, setImmediate: (g, ...a) => setTimeout(() => g(...a)) } }).catch((e) => guard(() => { throw e; }));
  else guard(() => load(APP + '/server.js'));
  for (let i = 0; i < 2000 && !dead && !isListening(); i++) await new Promise((r) => setTimeout(r, i < 50 ? 1 : 10));
  if (dead) return;
  await save();
  post({ t: 'ready', ms: Math.round(performance.now() - t0) });
}

self.onmessage = async ({ data: m }) => {
  if (m.t === 'boot') { boot(m).catch((e) => die(1, e)); return; }
  if (m.t === 'req') {
    let r = await dispatch({ ...m.req, body: m.req.body ? Buffer.from(m.req.body) : Buffer.alloc(0) });
    await save(); // 저장이 끝난 뒤에 답한다: 답을 받은 화면을 바로 새로 고쳐도 자료가 남아 있다
    if (dead) return;
    if (!r) { post({ t: 'res', id: m.id, res: null }); return; }
    if (m.site) r = outgoing(r, m.site); else r.body = new Uint8Array(r.body);
    if (m.req.method === 'HEAD') r.body = new Uint8Array(0);
    post({ t: 'res', id: m.id, res: r }, [r.body.buffer]);
  }
};
