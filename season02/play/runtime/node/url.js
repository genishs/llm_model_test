// node:url · node:querystring 가운데 작품이 쓰는 만큼
import { Buffer } from './buffer.js';

const unescape_ = (s) => { try { return decodeURIComponent(s); } catch { // 잘못된 % 표기는 Node 처럼 그 자리만 그대로 둔다
  const out = []; const b = Buffer.from(s); for (let i = 0; i < b.length; i++) { const h = b[i] === 37 ? /^[0-9a-f]{2}$/i.exec(String.fromCharCode(b[i + 1] || 0, b[i + 2] || 0)) : null; if (h) { out.push(parseInt(h[0], 16)); i += 2; } else out.push(b[i]); } return Buffer.from(out).toString(); } };
export function parseQuery(str, sep = '&', eq = '=', { maxKeys = 1000 } = {}) {
  const o = Object.create(null); if (typeof str !== 'string' || !str) return o;
  const parts = str.split(sep); let n = 0;
  for (const p of parts) {
    if (!p) continue; if (maxKeys > 0 && n++ >= maxKeys) break;
    const i = p.indexOf(eq), k = unescape_((i < 0 ? p : p.slice(0, i)).replace(/\+/g, ' ')), v = i < 0 ? '' : unescape_(p.slice(i + eq.length).replace(/\+/g, ' '));
    if (k in o) { if (Array.isArray(o[k])) o[k].push(v); else o[k] = [o[k], v]; } else o[k] = v;
  }
  return o;
}
const esc = (s) => encodeURIComponent(typeof s === 'string' ? s : ['number', 'bigint', 'boolean'].includes(typeof s) ? String(s) : '');
export const stringify = (o, sep = '&', eq = '=') => Object.entries(o || {}).flatMap(([k, v]) => [v].flat().map((x) => esc(k) + eq + esc(x))).join(sep);
export const querystring = { parse: parseQuery, decode: parseQuery, stringify, encode: stringify, escape: esc, unescape: unescape_ };

// 옛 방식의 url.parse. 요청 주소(/경로?물음#조각)와 http(s) 주소를 다룬다
export function parse(s, withQuery = false) {
  const m = /^(?:(https?:)\/\/(?:([^@/?#]*)@)?([^/?#:]*)(?::(\d+))?)?([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(String(s).trim()) || [], simple = /^\/\/?(?!\/)[^?\s]*(\?\S*)?$/.test(s), path = (v) => (v && !simple ? v.replace(/[ "'<>\\^`{|}]/g, (c) => (c === '\\' ? '/' : '%' + c.charCodeAt(0).toString(16).toUpperCase())) : v);
  const [, protocol, auth, hostname, port, p, search, hash] = m, pathname = path(p) || (hostname ? '/' : null), q = search ? path(search) : null;
  return { protocol: protocol?.toLowerCase() || null, slashes: protocol ? true : null, auth: auth ? decodeURIComponent(auth) : null, host: hostname ? hostname.toLowerCase() + (port ? ':' + port : '') : null, port: port || null, hostname: hostname?.toLowerCase() || null,
    hash: hash || null, search: q, query: withQuery ? parseQuery((q || '').slice(1)) : q ? q.slice(1) : null, pathname, path: pathname || q ? (pathname || '') + (q || '') : null, href: String(s).trim() };
}
export default { URL, URLSearchParams, parse, fileURLToPath: (u) => decodeURIComponent(new URL(u).pathname) };
