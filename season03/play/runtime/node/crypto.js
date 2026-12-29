// node:crypto 가운데 작품이 쓰는 만큼: SHA-256, HMAC, PBKDF2(SHA-256), scrypt, 난수, 상수 시간 비교.
// 브라우저의 WebCrypto 는 비동기라 scryptSync·createHash 처럼 바로 값을 돌려줘야 하는 함수에 쓸 수 없어 직접 계산한다.
// 규격: FIPS 180-4(SHA-256), RFC 2104(HMAC), RFC 8018(PBKDF2), RFC 7914(scrypt)
import { Buffer, toBytes } from './buffer.js';

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);

class Sha256 {
  constructor() { this.h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]); this.b = new Uint8Array(64); this.n = 0; this.total = 0; this.w = new Uint32Array(64); }
  update(d) {
    this.total += d.length;
    for (let i = 0; i < d.length;) { const k = Math.min(64 - this.n, d.length - i); this.b.set(d.subarray(i, i + k), this.n); this.n += k; i += k; if (this.n === 64) { this.block(this.b); this.n = 0; } }
    return this;
  }
  block(p) {
    const w = this.w, H = this.h;
    for (let i = 0; i < 16; i++) w[i] = (p[i * 4] << 24) | (p[i * 4 + 1] << 16) | (p[i * 4 + 2] << 8) | p[i * 4 + 3];
    for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = (((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10)) + w[i - 7] + (((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3)) + w[i - 16]; }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  copy() { const c = new Sha256(); c.h.set(this.h); c.b.set(this.b); c.n = this.n; c.total = this.total; return c; }
  digest() {
    const bits = this.total * 8, pad = new Uint8Array(((this.n < 56 ? 56 : 120) - this.n) + 8); pad[0] = 0x80;
    const v = new DataView(pad.buffer); v.setUint32(pad.length - 8, Math.floor(bits / 4294967296)); v.setUint32(pad.length - 4, bits >>> 0);
    this.update(pad);
    const o = new Uint8Array(32), ov = new DataView(o.buffer); this.h.forEach((x, i) => ov.setUint32(i * 4, x)); return o;
  }
}
function hmacInit(key) {
  if (key.length > 64) key = new Sha256().update(key).digest();
  const i = new Uint8Array(64).fill(0x36), o = new Uint8Array(64).fill(0x5c);
  key.forEach((x, j) => { i[j] ^= x; o[j] ^= x; });
  return { i: new Sha256().update(i), o: new Sha256().update(o) };
}
function pbkdf2(pass, salt, rounds, len) {
  const st = hmacInit(pass), out = new Uint8Array(len), n = new Uint8Array(4);
  // 둘째 차례부터는 늘 32바이트만 넣으므로 블록 두 개로 끝난다. 10만 번씩 되풀이하는 작품이 있어 버퍼를 다시 쓴다
  const again = new Sha256(), b = new Uint8Array(64), bv = new DataView(b.buffer); b[32] = 0x80; b[62] = 3; // (64+32)×8 = 768비트
  const next = (u) => { b.set(u); for (const s of [st.i.h, st.o.h]) { again.h.set(s); again.block(b); for (let j = 0; j < 8; j++) bv.setUint32(j * 4, again.h[j]); } u.set(b.subarray(0, 32)); };
  const mac = (...parts) => { const a = st.i.copy(); for (const p of parts) a.update(p); return st.o.copy().update(a.digest()).digest(); };
  for (let k = 1, at = 0; at < len; k++, at += 32) {
    new DataView(n.buffer).setUint32(0, k);
    const u = mac(salt, n), t = u.slice();
    for (let r = 1; r < rounds; r++) { next(u); for (let j = 0; j < 32; j++) t[j] ^= u[j]; }
    out.set(t.subarray(0, len - at), at);
  }
  return out;
}

// x[xi..] 의 16워드에 b[bi..] 를 XOR 한 뒤 Salsa20/8 을 거쳐 out[oi..] 와 x 에 남긴다
function salsaXor(x, b, bi, out, oi) {
  const s0 = (x[0] ^= b[bi]), s1 = (x[1] ^= b[bi + 1]), s2 = (x[2] ^= b[bi + 2]), s3 = (x[3] ^= b[bi + 3]), s4 = (x[4] ^= b[bi + 4]), s5 = (x[5] ^= b[bi + 5]), s6 = (x[6] ^= b[bi + 6]), s7 = (x[7] ^= b[bi + 7]);
  const s8 = (x[8] ^= b[bi + 8]), s9 = (x[9] ^= b[bi + 9]), s10 = (x[10] ^= b[bi + 10]), s11 = (x[11] ^= b[bi + 11]), s12 = (x[12] ^= b[bi + 12]), s13 = (x[13] ^= b[bi + 13]), s14 = (x[14] ^= b[bi + 14]), s15 = (x[15] ^= b[bi + 15]);
  let a0 = s0, a1 = s1, a2 = s2, a3 = s3, a4 = s4, a5 = s5, a6 = s6, a7 = s7, a8 = s8, a9 = s9, a10 = s10, a11 = s11, a12 = s12, a13 = s13, a14 = s14, a15 = s15, t;
  for (let i = 0; i < 4; i++) {
    t = (a0 + a12) | 0; a4 ^= (t << 7) | (t >>> 25); t = (a4 + a0) | 0; a8 ^= (t << 9) | (t >>> 23); t = (a8 + a4) | 0; a12 ^= (t << 13) | (t >>> 19); t = (a12 + a8) | 0; a0 ^= (t << 18) | (t >>> 14);
    t = (a5 + a1) | 0; a9 ^= (t << 7) | (t >>> 25); t = (a9 + a5) | 0; a13 ^= (t << 9) | (t >>> 23); t = (a13 + a9) | 0; a1 ^= (t << 13) | (t >>> 19); t = (a1 + a13) | 0; a5 ^= (t << 18) | (t >>> 14);
    t = (a10 + a6) | 0; a14 ^= (t << 7) | (t >>> 25); t = (a14 + a10) | 0; a2 ^= (t << 9) | (t >>> 23); t = (a2 + a14) | 0; a6 ^= (t << 13) | (t >>> 19); t = (a6 + a2) | 0; a10 ^= (t << 18) | (t >>> 14);
    t = (a15 + a11) | 0; a3 ^= (t << 7) | (t >>> 25); t = (a3 + a15) | 0; a7 ^= (t << 9) | (t >>> 23); t = (a7 + a3) | 0; a11 ^= (t << 13) | (t >>> 19); t = (a11 + a7) | 0; a15 ^= (t << 18) | (t >>> 14);
    t = (a0 + a3) | 0; a1 ^= (t << 7) | (t >>> 25); t = (a1 + a0) | 0; a2 ^= (t << 9) | (t >>> 23); t = (a2 + a1) | 0; a3 ^= (t << 13) | (t >>> 19); t = (a3 + a2) | 0; a0 ^= (t << 18) | (t >>> 14);
    t = (a5 + a4) | 0; a6 ^= (t << 7) | (t >>> 25); t = (a6 + a5) | 0; a7 ^= (t << 9) | (t >>> 23); t = (a7 + a6) | 0; a4 ^= (t << 13) | (t >>> 19); t = (a4 + a7) | 0; a5 ^= (t << 18) | (t >>> 14);
    t = (a10 + a9) | 0; a11 ^= (t << 7) | (t >>> 25); t = (a11 + a10) | 0; a8 ^= (t << 9) | (t >>> 23); t = (a8 + a11) | 0; a9 ^= (t << 13) | (t >>> 19); t = (a9 + a8) | 0; a10 ^= (t << 18) | (t >>> 14);
    t = (a15 + a14) | 0; a12 ^= (t << 7) | (t >>> 25); t = (a12 + a15) | 0; a13 ^= (t << 9) | (t >>> 23); t = (a13 + a12) | 0; a14 ^= (t << 13) | (t >>> 19); t = (a14 + a13) | 0; a15 ^= (t << 18) | (t >>> 14);
  }
  out[oi] = x[0] = (a0 + s0) | 0; out[oi + 1] = x[1] = (a1 + s1) | 0; out[oi + 2] = x[2] = (a2 + s2) | 0; out[oi + 3] = x[3] = (a3 + s3) | 0;
  out[oi + 4] = x[4] = (a4 + s4) | 0; out[oi + 5] = x[5] = (a5 + s5) | 0; out[oi + 6] = x[6] = (a6 + s6) | 0; out[oi + 7] = x[7] = (a7 + s7) | 0;
  out[oi + 8] = x[8] = (a8 + s8) | 0; out[oi + 9] = x[9] = (a9 + s9) | 0; out[oi + 10] = x[10] = (a10 + s10) | 0; out[oi + 11] = x[11] = (a11 + s11) | 0;
  out[oi + 12] = x[12] = (a12 + s12) | 0; out[oi + 13] = x[13] = (a13 + s13) | 0; out[oi + 14] = x[14] = (a14 + s14) | 0; out[oi + 15] = x[15] = (a15 + s15) | 0;
}
function blockMix(b, y, r) {
  const x = b.slice((2 * r - 1) * 16, 2 * r * 16);
  for (let i = 0; i < 2 * r; i++) salsaXor(x, b, i * 16, y, ((i >> 1) + (i & 1 ? r : 0)) * 16);
}
function scryptRaw(pass, salt, len, { N = 16384, r = 8, p = 1, maxmem = 32 * 1024 * 1024, cost, blockSize, parallelization } = {}) {
  N = cost ?? N; r = blockSize ?? r; p = parallelization ?? p;
  if (N < 2 || N & (N - 1) || 128 * N * r > maxmem) { const e = new RangeError('Invalid scrypt params: memory limit exceeded'); e.code = 'ERR_CRYPTO_INVALID_SCRYPT_PARAMS'; throw e; }
  const words = 32 * r, B = pbkdf2(pass, salt, 1, p * 128 * r), dv = new DataView(B.buffer);
  const V = new Int32Array(N * words); let X = new Int32Array(words), Y = new Int32Array(words);
  for (let k = 0; k < p; k++) {
    for (let i = 0; i < words; i++) X[i] = dv.getInt32((k * words + i) * 4, true);
    for (let i = 0; i < N; i++) { V.set(X, i * words); blockMix(X, Y, r); [X, Y] = [Y, X]; }
    for (let i = 0; i < N; i++) { const j = (X[words - 16] & (N - 1)) * words; for (let q = 0; q < words; q++) X[q] ^= V[j + q]; blockMix(X, Y, r); [X, Y] = [Y, X]; }
    for (let i = 0; i < words; i++) dv.setInt32((k * words + i) * 4, X[i], true);
  }
  return pbkdf2(pass, B, 1, len);
}
const buf = (u) => Buffer.from(u.buffer, u.byteOffset, u.byteLength);
const only256 = (n) => { if (String(n).toLowerCase().replace('-', '') !== 'sha256') { const e = new Error(`Digest method not supported: ${n}`); e.code = 'ERR_CRYPTO_INVALID_DIGEST'; throw e; } };
const out = (u, encoding) => (encoding ? buf(u).toString(encoding) : buf(u));

export const scryptSync = (pass, salt, len, opts) => buf(scryptRaw(toBytes(pass), toBytes(salt), len, opts));
export function scrypt(pass, salt, len, opts, cb) { if (typeof opts === 'function') { cb = opts; opts = undefined; } setTimeout(() => { let v, err = null; try { v = scryptSync(pass, salt, len, opts); } catch (e) { err = e; } cb(err, v); }); }
export const pbkdf2Sync = (pass, salt, rounds, len, name) => { only256(name); return buf(pbkdf2(toBytes(pass), toBytes(salt), rounds, len)); };
export function pbkdf2Async(pass, salt, rounds, len, name, cb) { setTimeout(() => { let v, err = null; try { v = pbkdf2Sync(pass, salt, rounds, len, name); } catch (e) { err = e; } cb(err, v); }); }
export function randomBytes(n, cb) { const b = new Buffer(n); for (let i = 0; i < n; i += 65536) crypto.getRandomValues(b.subarray(i, i + 65536)); if (cb) { setTimeout(() => cb(null, b)); return undefined; } return b; }
export const randomUUID = () => { const b = randomBytes(16); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; return b.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-'); };
// 치우치지 않게, 범위로 나누어떨어지지 않는 끝부분이 나오면 다시 뽑는다
export function randomInt(min, max, cb) {
  if (max === undefined || typeof max === 'function') { cb = max; max = min; min = 0; }
  const range = max - min; if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || range <= 0 || range > 2 ** 48 - 1) { const e = new RangeError(`The value of "max" is out of range. It must be greater than the value of "min" (${min}). Received ${max}`); e.code = 'ERR_OUT_OF_RANGE'; throw e; }
  const top = 2 ** 48 - (2 ** 48 % range), w = new Uint16Array(3); let x; do { crypto.getRandomValues(w); x = w[0] * 2 ** 32 + w[1] * 2 ** 16 + w[2]; } while (x >= top);
  const v = min + (x % range); if (cb) { setTimeout(() => cb(null, v)); return undefined; } return v;
}
export function timingSafeEqual(a, b) {
  if (a.byteLength !== b.byteLength) { const e = new RangeError('Input buffers must have the same byte length'); e.code = 'ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH'; throw e; }
  let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0;
}
export function createHash(name) { only256(name); const h = new Sha256(); return { update(d, e) { h.update(toBytes(d, e)); return this; }, digest(e) { return out(h.digest(), e); } }; }
export function createHmac(name, key) { only256(name); const st = hmacInit(toBytes(key)); return { update(d, e) { st.i.update(toBytes(d, e)); return this; }, digest(e) { return out(st.o.update(st.i.digest()).digest(), e); } }; }
export default { scrypt, scryptSync, pbkdf2: pbkdf2Async, pbkdf2Sync, randomBytes, randomInt, randomUUID, timingSafeEqual, createHash, createHmac };
