// Node 의 Buffer 가운데 작품이 쓰는 만큼. Uint8Array 를 넓힌 것이라 메모리를 함께 쓰는 slice/subarray 동작이 같다.
const enc = new TextEncoder();
const utf8 = new TextDecoder('utf-8', { ignoreBOM: true });
const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));

const norm = (e) => String(e ?? 'utf8').toLowerCase().replace('utf-8', 'utf8').replace('binary', 'latin1');

function fromString(s, encoding) {
  switch (norm(encoding)) {
    case 'utf8': return enc.encode(s);
    case 'latin1': case 'ascii': { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
    case 'hex': {
      // Node 와 같이 짝이 맞지 않거나 16진수가 아닌 글자를 만나면 거기서 멈춘다
      const out = [];
      for (let i = 0; i + 1 < s.length; i += 2) { const p = s.slice(i, i + 2); if (!/^[0-9a-f]{2}$/i.test(p)) break; out.push(parseInt(p, 16)); }
      return Uint8Array.from(out);
    }
    case 'base64': case 'base64url': {
      const t = s.replace(/-/g, '+').replace(/_/g, '/').replace(/=[\s\S]*$/, '').replace(/[^A-Za-z0-9+/]/g, '');
      const b = atob(t.length % 4 === 1 ? t.slice(0, -1) : t);
      const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u;
    }
    default: { const e = new TypeError(`Unknown encoding: ${encoding}`); e.code = 'ERR_UNKNOWN_ENCODING'; throw e; }
  }
}

export class Buffer extends Uint8Array {
  static from(v, a, b) {
    if (typeof v === 'string') return wrap(fromString(v, a));
    if (v instanceof ArrayBuffer) return new Buffer(v, a ?? 0, b ?? v.byteLength - (a ?? 0));
    if (ArrayBuffer.isView(v) || Array.isArray(v)) { const o = new Buffer(v.length); o.set(v); return o; }
    if (v?.type === 'Buffer' && Array.isArray(v.data)) return Buffer.from(v.data);
    const e = new TypeError('The first argument must be of type string or an instance of Buffer, ArrayBuffer, or Array or an Array-like Object.');
    e.code = 'ERR_INVALID_ARG_TYPE'; throw e;
  }
  static alloc(n, fill, encoding) { const b = new Buffer(n); return fill === undefined ? b : b.fill(fill, 0, n, encoding); }
  static allocUnsafe(n) { return new Buffer(n); }
  static isBuffer(v) { return v instanceof Buffer; }
  static byteLength(v, encoding) { return typeof v === 'string' ? fromString(v, encoding).length : v.byteLength; }
  static concat(list, total) {
    total ??= list.reduce((n, b) => n + b.length, 0);
    const out = new Buffer(total); let at = 0;
    for (const b of list) { if (at >= total) break; out.set(at + b.length > total ? b.subarray(0, total - at) : b, at); at += b.length; }
    return out;
  }
  static compare(a, b) { for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; return Math.sign(a.length - b.length); }

  toString(encoding, start = 0, end = this.length) {
    const v = this.subarray(Math.max(0, start), Math.min(this.length, end));
    switch (norm(encoding)) {
      case 'utf8': return utf8.decode(v);
      case 'hex': { let s = ''; for (const x of v) s += HEX[x]; return s; }
      case 'latin1': { let s = ''; for (let i = 0; i < v.length; i += 8192) s += String.fromCharCode(...v.subarray(i, i + 8192)); return s; }
      case 'ascii': { let s = ''; for (const x of v) s += String.fromCharCode(x & 127); return s; }
      case 'base64': return btoa(v.toString('latin1'));
      case 'base64url': return btoa(v.toString('latin1')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      default: { const e = new TypeError(`Unknown encoding: ${encoding}`); e.code = 'ERR_UNKNOWN_ENCODING'; throw e; }
    }
  }
  toJSON() { return { type: 'Buffer', data: Array.from(this) }; }
  slice(a, b) { return this.subarray(a, b); }
  equals(o) { return Buffer.compare(this, o) === 0; }
  compare(o) { return Buffer.compare(this, o); }
  copy(target, at = 0, start = 0, end = this.length) { const v = this.subarray(start, Math.min(end, start + target.length - at)); target.set(v, at); return v.length; }
  write(s, at = 0, len, encoding) { if (typeof at === 'string') { encoding = at; at = 0; } else if (typeof len === 'string') { encoding = len; len = undefined; } const v = fromString(s, encoding).subarray(0, Math.min(len ?? Infinity, this.length - at)); this.set(v, at); return v.length; }
  fill(v, a = 0, b = this.length, encoding) {
    if (typeof a === 'string') { encoding = a; a = 0; }
    if (typeof v === 'number') return super.fill(v, a, b);
    const p = typeof v === 'string' ? fromString(v, encoding) : v;
    if (!p.length) return super.fill(0, a, b);
    for (let i = a; i < b; i++) this[i] = p[(i - a) % p.length];
    return this;
  }
  indexOf(v, from = 0, encoding) {
    if (typeof from === 'string') { encoding = from; from = 0; }
    if (typeof v === 'number') return super.indexOf(v & 255, from);
    const p = typeof v === 'string' ? fromString(v, encoding) : v;
    if (from < 0) from = Math.max(0, this.length + from);
    if (!p.length) return Math.min(from, this.length);
    const last = this.length - p.length;
    outer: for (let i = super.indexOf(p[0], from); i !== -1 && i <= last; i = super.indexOf(p[0], i + 1)) {
      for (let j = 1; j < p.length; j++) if (this[i + j] !== p[j]) continue outer;
      return i;
    }
    return -1;
  }
  includes(v, from, encoding) { return this.indexOf(v, from, encoding) !== -1; }
}
// 정수·실수 읽고 쓰기(readUInt32BE, writeInt16LE …). DataView 에 맡긴다
for (const [name, size] of [['Uint8', 1], ['Int8', 1], ['Uint16', 2], ['Int16', 2], ['Uint32', 4], ['Int32', 4], ['Float32', 4], ['Float64', 8], ['BigUint64', 8], ['BigInt64', 8]]) for (const end of size === 1 ? [''] : ['BE', 'LE']) {
  const label = { Float32: 'Float', Float64: 'Double', BigUint64: 'BigUInt64' }[name] || name.replace('Uint', 'UInt');
  const at = (b, i) => { if (!Number.isInteger(i) || i < 0 || i + size > b.length) throw Object.assign(new RangeError(size > b.length ? 'Attempt to access memory outside buffer bounds' : `The value of "offset" is out of range. It must be ${Number.isInteger(i) ? `>= 0 and <= ${b.length - size}` : 'an integer'}. Received ${i}`), { code: size > b.length ? 'ERR_BUFFER_OUT_OF_BOUNDS' : 'ERR_OUT_OF_RANGE' }); return new DataView(b.buffer, b.byteOffset, b.length); };
  const add = (n, f) => { for (const k of new Set([n, n.replace('UInt', 'Uint')])) Object.defineProperty(Buffer.prototype, k, { value: f, writable: true, configurable: true }); };
  add('read' + label + end, function (i = 0) { return at(this, i)['get' + name](i, end === 'LE'); });
  add('write' + label + end, function (v, i = 0) { at(this, i)['set' + name](i, v, end === 'LE'); return i + size; });
}
const wrap = (u) => new Buffer(u.buffer, u.byteOffset, u.byteLength);
export const toBytes = (v, encoding) => (typeof v === 'string' ? Buffer.from(v, encoding) : v instanceof Buffer ? v : Buffer.from(v.buffer ?? v, v.byteOffset, v.byteLength));
