// node:path (POSIX 규칙)
let cwd = '/';
export const setCwd = (d) => { cwd = d; };
export const sep = '/', delimiter = ':';
const str = (p) => { if (typeof p !== 'string') { const e = new TypeError(`The "path" argument must be of type string. Received ${p === null ? 'null' : typeof p}`); e.code = 'ERR_INVALID_ARG_TYPE'; throw e; } return p; };
export function normalize(p) {
  str(p); if (!p) return '.';
  const abs = p[0] === '/', out = [];
  for (const s of p.split('/')) { if (!s || s === '.') continue; if (s === '..') { if (out.length && out.at(-1) !== '..') out.pop(); else if (!abs) out.push('..'); } else out.push(s); }
  let r = out.join('/'); if (p.endsWith('/') && r) r += '/';
  return abs ? '/' + r : r || '.';
}
export const isAbsolute = (p) => str(p)[0] === '/';
export function join(...a) { const s = a.map(str).filter(Boolean).join('/'); return s ? normalize(s) : '.'; }
export function resolve(...a) { let r = ''; for (const p of a.map(str).reverse()) { if (!p) continue; r = r ? p + '/' + r : p; if (p[0] === '/') break; } if (r[0] !== '/') r = cwd + '/' + r; r = normalize(r); return r.length > 1 && r.endsWith('/') ? r.slice(0, -1) : r; }
export function dirname(p) { const t = str(p).replace(/(.)\/+$/, '$1'), i = t.lastIndexOf('/'); return i < 0 ? '.' : i === 0 ? '/' : t.slice(0, i); }
export function basename(p, ext) { const b = str(p).replace(/\/+$/, '').split('/').pop(); return ext && b !== ext && b.endsWith(ext) ? b.slice(0, -ext.length) : b; }
export function extname(p) { const b = basename(p), i = b.lastIndexOf('.'); return i <= 0 || b === '..' ? '' : b.slice(i); }
export function relative(a, b) { const x = resolve(a).split('/').filter(Boolean), y = resolve(b).split('/').filter(Boolean); let i = 0; while (i < x.length && i < y.length && x[i] === y[i]) i++; return [...x.slice(i).map(() => '..'), ...y.slice(i)].join('/'); }
export function parse(p) { const root = p[0] === '/' ? '/' : '', base = basename(p), ext = extname(p), d = dirname(p); return { root, dir: d === '.' && !p.startsWith('.') ? '' : d, base, ext, name: ext ? base.slice(0, -ext.length) : base }; }
const path = { sep, delimiter, normalize, isAbsolute, join, resolve, dirname, basename, extname, relative, parse };
path.posix = path;
export default path;
