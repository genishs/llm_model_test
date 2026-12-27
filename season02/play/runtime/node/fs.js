// node:fs 가운데 작품이 쓰는 만큼. 파일은 메모리에 두고, 바뀐 파일의 이름을 dirty 에 모아 worker.js 가 IndexedDB 에 저장한다.
import { Buffer, toBytes } from './buffer.js';
import { resolve, dirname, basename } from './path.js';
import { EventEmitter } from './events.js';

const nodes = new Map([['/', { dir: true, mtime: Date.now() }]]);
export const dirty = new Set();
const ERR = { ENOENT: [-2, 'no such file or directory'], EEXIST: [-17, 'file already exists'], EISDIR: [-21, 'illegal operation on a directory'], ENOTDIR: [-20, 'not a directory'], ENOTEMPTY: [-39, 'directory not empty'], EROFS: [-30, 'read-only file system'] };
function fail(code, syscall, p) { const [errno, msg] = ERR[code]; throw Object.assign(new Error(`${code}: ${msg}, ${syscall} '${p}'`), { code, errno, syscall, path: p }); }
const get = (p) => nodes.get(resolve(String(p)));
const kids = (d) => { const pre = d === '/' ? '/' : d + '/'; return [...nodes.keys()].filter((k) => k !== '/' && k.startsWith(pre) && !k.slice(pre.length).includes('/')); };
function put(p, n, syscall) {
  const full = resolve(String(p)), up = nodes.get(dirname(full));
  if (!up) fail('ENOENT', syscall, p);
  if (nodes.get(full)?.dir) fail('EISDIR', syscall, p);
  if (nodes.get(full)?.ro) fail('EROFS', syscall, p);
  nodes.set(full, { mtime: Date.now(), ...n }); dirty.add(full);
}
const bytesOf = (n) => (n.live ? n.live() : n.data);

// ---- 런타임 쪽에서 쓰는 것 ----
export function mount(p, data, ro = false) { mkdirSync(dirname(p), { recursive: true }); nodes.set(p, { data: toBytes(data), mtime: Date.now(), ro }); }
export const has = (p) => nodes.has(p);
export const raw = (p) => { const n = nodes.get(p); return n && !n.dir ? bytesOf(n) : null; };
// DB 파일: 내용은 읽거나 저장할 때 SQLite 에서 꺼낸다
export function mountLive(p, live) { put(p, { live }, 'open'); return () => dirty.add(resolve(p)); }

// ---- Node API ----
const encOf = (o) => (typeof o === 'string' ? o : o?.encoding);
export function readFileSync(p, o) { const n = get(p); if (!n) fail('ENOENT', 'open', p); if (n.dir) fail('EISDIR', 'read', p); const b = Buffer.from(bytesOf(n)); return encOf(o) ? b.toString(encOf(o)) : b; }
export function writeFileSync(p, d, o) { if (o?.flag === 'wx' && get(p)) fail('EEXIST', 'open', p); if (o?.flag === 'a') return appendFileSync(p, d, o); put(p, { data: Buffer.from(toBytes(typeof d === 'string' ? d : ArrayBuffer.isView(d) ? d : String(d), encOf(o))) }, 'open'); }
export function appendFileSync(p, d, o) { const n = get(p), add = toBytes(d, encOf(o)); put(p, { data: n && !n.dir ? Buffer.concat([n.data, add]) : Buffer.from(add) }, 'open'); }
export const existsSync = (p) => { try { return !!get(p); } catch { return false; } };
export function mkdirSync(p, o) {
  const full = resolve(String(p)), n = nodes.get(full);
  if (n) { if (o?.recursive && n.dir) return undefined; fail('EEXIST', 'mkdir', p); }
  if (!nodes.get(dirname(full))) { if (!o?.recursive) fail('ENOENT', 'mkdir', p); mkdirSync(dirname(full), o); }
  nodes.set(full, { dir: true, mtime: Date.now() }); return full;
}
export function statSync(p, o) {
  const n = get(p); if (!n) { if (o?.throwIfNoEntry === false) return undefined; fail('ENOENT', 'stat', p); }
  const t = new Date(n.mtime); return { size: n.dir ? 0 : bytesOf(n).length, mode: n.dir ? 0o40755 : 0o100644, mtimeMs: n.mtime, mtime: t, ctime: t, birthtime: t, isFile: () => !n.dir, isDirectory: () => !!n.dir, isSymbolicLink: () => false };
}
export function readdirSync(p, o) { const n = get(p); if (!n) fail('ENOENT', 'scandir', p); if (!n.dir) fail('ENOTDIR', 'scandir', p); return kids(resolve(String(p))).sort().map((k) => (o?.withFileTypes ? { name: basename(k), isFile: () => !nodes.get(k).dir, isDirectory: () => !!nodes.get(k).dir } : basename(k))); }
export function unlinkSync(p) { const n = get(p); if (!n) fail('ENOENT', 'unlink', p); if (n.dir) fail('EISDIR', 'unlink', p); if (n.ro) fail('EROFS', 'unlink', p); nodes.delete(resolve(String(p))); dirty.add(resolve(String(p))); }
export function rmSync(p, o = {}) { const n = get(p), full = resolve(String(p)); if (!n) { if (o.force) return; fail('ENOENT', 'rm', p); } if (n.dir) { if (!o.recursive) fail('EISDIR', 'rm', p); for (const k of kids(full)) rmSync(k, o); nodes.delete(full); } else unlinkSync(p); }
export function rmdirSync(p) { const full = resolve(String(p)); if (!nodes.get(full)) fail('ENOENT', 'rmdir', p); if (kids(full).length) fail('ENOTEMPTY', 'rmdir', p); nodes.delete(full); }
export function renameSync(a, b) { const n = get(a); if (!n) fail('ENOENT', 'rename', a); put(b, n, 'rename'); nodes.delete(resolve(String(a))); dirty.add(resolve(String(a))); }
export function copyFileSync(a, b) { writeFileSync(b, readFileSync(a)); }
export function accessSync(p) { if (!get(p)) fail('ENOENT', 'access', p); }
export function createWriteStream(p, o = {}) {
  const s = new EventEmitter(); let open = true;
  if (o.flags !== 'a') writeFileSync(p, ''); else if (!get(p)) appendFileSync(p, '');
  return Object.assign(s, { path: p, write(d, e, cb) { if (typeof e === 'function') { cb = e; e = undefined; } if (open) appendFileSync(p, d, e); if (cb) queueMicrotask(cb); return true; }, end(d, e, cb) { if (typeof d === 'function') { cb = d; d = undefined; } if (d != null) this.write(d); open = false; queueMicrotask(() => { s.emit('finish'); s.emit('close'); cb?.(); }); return s; }, destroy() { open = false; } });
}
// 읽는 흐름: 한 번에 64KB 씩 건네고, pipe 로 응답에 잇는다
export function createReadStream(p, o) {
  const s = new EventEmitter(), next = (f) => setTimeout(f); let b, at = 0, on = false, over = false;
  const step = () => { if (!on || over) return; if (at < b.length) { const c = b.subarray(at, at + 65536); at += c.length; s.emit('data', s.enc ? c.toString(s.enc) : c); next(step); } else { over = true; s.emit('end'); s.emit('close'); } };
  const start = () => { if (!on) { on = true; if (b) next(step); } return s; };
  const add = s.on; s.on = function on_(n, f) { add.call(s, n, f); if (n === 'data') start(); return s; };
  next(() => { try { b = readFileSync(p); } catch (e) { over = true; s.emit('error', e); s.emit('close'); return; } s.emit('open'); s.emit('ready'); if (on) step(); });
  return Object.assign(s, { path: p, enc: encOf(o), resume: start, pause() { on = false; return s; }, setEncoding(e) { s.enc = e; return s; }, destroy() { over = true; return s; }, pipe(to) { s.on('end', () => to.end()); s.on('data', (d) => to.write(d)); return to; } });
}
const sync = { readFile: readFileSync, writeFile: writeFileSync, appendFile: appendFileSync, mkdir: mkdirSync, stat: statSync, readdir: readdirSync, unlink: unlinkSync, rm: rmSync, rename: renameSync, copyFile: copyFileSync, access: accessSync };
const cb = {}, promises = {};
for (const [k, f] of Object.entries(sync)) {
  promises[k] = async (...a) => f(...a);
  cb[k] = (...a) => { const done = a.pop(); let v, err = null; try { v = f(...a); } catch (e) { err = e; } setTimeout(() => (err ? done(err) : done(null, v))); };
}
export { promises };
export default { ...cb, promises, readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync, statSync, lstatSync: statSync, readdirSync, unlinkSync, rmSync, rmdirSync, renameSync, copyFileSync, accessSync, createWriteStream, createReadStream, constants: { F_OK: 0, R_OK: 4, W_OK: 2 } };
