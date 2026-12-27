// node:http 의 서버 쪽. 진짜 소켓 대신 worker.js 가 dispatch() 로 요청 하나를 넣고 응답 하나를 받는다.
import { Buffer, toBytes } from './buffer.js';
import { EventEmitter } from './events.js';

export const STATUS_CODES = { 200: 'OK', 201: 'Created', 204: 'No Content', 301: 'Moved Permanently', 302: 'Found', 303: 'See Other', 304: 'Not Modified', 307: 'Temporary Redirect', 308: 'Permanent Redirect', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict', 413: 'Payload Too Large', 415: 'Unsupported Media Type', 422: 'Unprocessable Entity', 429: 'Too Many Requests', 500: 'Internal Server Error', 503: 'Service Unavailable' };
const CHUNK = 65536; // Node 가 소켓에서 한 번에 읽는 크기
let guard = (f) => f(); // 처리되지 않은 예외를 「프로세스가 죽는 일」로 바꾸는 함수(worker.js 가 넣는다)
export const setGuard = (g) => { guard = g; };
// setTimeout 은 겹쳐 부르면 4ms 씩 늦어지므로 MessageChannel 로 「다음 차례」를 만든다
const turn = new MessageChannel(), queue = [];
turn.port1.onmessage = () => { const f = queue.shift(); guard(f); };
const later = (f) => { queue.push(f); turn.port2.postMessage(0); };
const err = (code, msg, T = Error) => Object.assign(new T(msg), { code });

class Socket extends EventEmitter {
  remoteAddress = '127.0.0.1'; remotePort = 50000; localPort = 3000; encrypted = false; destroyed = false;
  destroy() { if (!this.destroyed) { this.destroyed = true; later(() => this.emit('close')); } return this; }
  setTimeout() { return this; } setNoDelay() { return this; } setKeepAlive() { return this; }
}
export class IncomingMessage extends EventEmitter {
  #chunks = []; #flowing = false; #busy = false; #enc = null;
  httpVersion = '1.1'; complete = false; aborted = false; destroyed = false; readableEnded = false; trailers = {};
  constructor(socket, { method, url, headers, body }) {
    super(); this.socket = this.connection = socket; this.method = method; this.url = url; this.headers = {}; this.rawHeaders = [];
    for (const [k, v] of headers) { const l = k.toLowerCase(); this.rawHeaders.push(k, v); this.headers[l] = l in this.headers ? this.headers[l] + (l === 'cookie' ? '; ' : ', ') + v : v; }
    for (let i = 0; i < body.length; i += CHUNK) this.#chunks.push(body.subarray(i, i + CHUNK));
  }
  on(n, f) { super.on(n, f); if (n === 'data') this.resume(); return this; }
  setEncoding(e) { this.#enc = new TextDecoder(e); return this; }
  resume() { this.#flowing = true; this.#pump(); return this; }
  pause() { this.#flowing = false; return this; }
  #pump() {
    if (this.#busy) return; this.#busy = true;
    later(() => {
      this.#busy = false;
      if (!this.#flowing || this.destroyed || this.readableEnded) return;
      if (this.#chunks.length) { const c = this.#chunks.shift(); this.emit('data', this.#enc ? this.#enc.decode(c, { stream: true }) : c); if (!this.destroyed) this.#pump(); return; }
      this.complete = this.readableEnded = true; this.emit('end'); this.emit('close');
    });
  }
  destroy(e) {
    if (this.destroyed) return this; this.destroyed = true;
    if (!this.readableEnded) { this.aborted = true; this.emit('aborted'); this.socket.destroy(); } // Node 와 같이 다 읽기 전에 버리면 연결이 끊긴다
    later(() => { if (e) this.emit('error', e); this.emit('close'); });
    return this;
  }
  setTimeout() { return this; }
  async *[Symbol.asyncIterator]() {
    const q = []; let wake; const kick = () => wake?.();
    this.on('data', (d) => { q.push(d); kick(); }).on('end', kick).on('close', kick);
    for (;;) { if (q.length) yield q.shift(); else if (this.readableEnded || this.destroyed) return; else await new Promise((r) => { wake = r; }); }
  }
}
const BAD = /[^\t\x20-\x7e\x80-\xff]/;
export class ServerResponse extends EventEmitter {
  #h = new Map(); #body = []; #sent = null;
  statusCode = 200; statusMessage = undefined; sendDate = true; finished = false; writableEnded = false; writableFinished = false;
  constructor(req) { super(); this.req = req; this.socket = this.connection = req.socket; }
  get headersSent() { return !!this.#sent; }
  #check(name, v) { if (this.#sent) throw err('ERR_HTTP_HEADERS_SENT', 'Cannot set headers after they are sent to the client'); if (v === undefined) throw err('ERR_HTTP_INVALID_HEADER_VALUE', `Invalid value "undefined" for header "${name}"`, TypeError); for (const x of [v].flat()) if (BAD.test(String(x))) throw err('ERR_INVALID_CHAR', `Invalid character in header content ["${name}"]`, TypeError); }
  setHeader(n, v) { this.#check(n, v); this.#h.set(n.toLowerCase(), [n, v]); return this; }
  appendHeader(n, v) { const o = this.getHeader(n); return this.setHeader(n, o === undefined ? v : [o, v].flat()); }
  getHeader(n) { return this.#h.get(n.toLowerCase())?.[1]; }
  hasHeader(n) { return this.#h.has(n.toLowerCase()); }
  removeHeader(n) { if (this.#sent) throw err('ERR_HTTP_HEADERS_SENT', 'Cannot remove headers after they are sent to the client'); this.#h.delete(n.toLowerCase()); }
  getHeaders() { return Object.fromEntries([...this.#h].map(([k, [, v]]) => [k, v])); }
  getHeaderNames() { return [...this.#h.keys()]; }
  writeHead(code, reason, headers) {
    if (this.#sent) throw err('ERR_HTTP_HEADERS_SENT', 'Cannot write headers after they are sent to the client');
    if (typeof reason !== 'string') { headers = headers ?? reason; reason = undefined; }
    code |= 0; if (code < 100 || code > 999) throw err('ERR_HTTP_INVALID_STATUS_CODE', `Invalid status code: ${code}`, RangeError);
    const list = Array.isArray(headers) ? (Array.isArray(headers[0]) ? headers : headers.reduce((a, x, i) => (i % 2 ? a.at(-1).push(x) : a.push([x]), a), [])) : Object.entries(headers || {});
    for (const [k, v] of list) if (k) this.setHeader(k, v);
    this.statusCode = code; this.statusMessage = reason ?? this.statusMessage ?? STATUS_CODES[code] ?? 'unknown';
    this.#sent = { status: code, statusText: this.statusMessage, headers: [...this.#h.values()].flatMap(([k, v]) => [v].flat().map((x) => [k, String(x)])) };
    return this;
  }
  flushHeaders() { if (!this.#sent) this.writeHead(this.statusCode); }
  write(d, e, cb) {
    if (typeof e === 'function') { cb = e; e = undefined; }
    if (this.writableEnded) { const x = err('ERR_STREAM_WRITE_AFTER_END', 'write after end'); later(() => { cb?.(x); this.emit('error', x); }); return false; }
    this.flushHeaders();
    if (typeof d !== 'string' && !(d instanceof Uint8Array)) throw err('ERR_INVALID_ARG_TYPE', 'The "chunk" argument must be of type string or an instance of Buffer or Uint8Array.', TypeError);
    this.#body.push(Buffer.from(toBytes(d, e))); if (cb) later(cb); return true;
  }
  end(d, e, cb) {
    if (typeof d === 'function') { cb = d; d = undefined; } else if (typeof e === 'function') { cb = e; e = undefined; }
    if (this.writableEnded) return this;
    if (d != null) { if (!this.#sent && !this.hasHeader('content-length')) this.setHeader('Content-Length', String(toBytes(d, e).length)); this.write(d, e); } else this.flushHeaders();
    this.writableEnded = this.finished = true;
    later(() => { if (this.socket.destroyed) { this.emit('close'); return; } this.writableFinished = true; cb?.(); this.emit('finish'); this.emit('close'); this.emit('\0done', { ...this.#sent, body: Buffer.concat(this.#body) }); });
    return this;
  }
  destroy() { this.socket.destroy(); return this; }
  setTimeout() { return this; }
}
let current = null;
class Server extends EventEmitter {
  listening = false; #port = 0;
  listen(port, ...rest) { if (typeof port === 'object' && port) port = port.port; const cb = rest.find((x) => typeof x === 'function'); this.#port = Number(port) || 3000; if (cb) this.once('listening', cb); later(() => { this.listening = true; current = this; this.emit('listening'); }); return this; }
  address() { return this.listening ? { address: '::', family: 'IPv6', port: this.#port } : null; }
  close(cb) { this.listening = false; if (current === this) current = null; later(() => { this.emit('close'); cb?.(); }); return this; }
  closeAllConnections() {} closeIdleConnections() {} setTimeout() { return this; }
}
export function createServer(o, h) { const s = new Server(); const f = typeof o === 'function' ? o : h; if (f) s.on('request', f); return s; }
export const isListening = () => !!current;
// 요청 하나 → { status, statusText, headers, body } 또는 null(서버가 답하지 않고 연결을 끊음)
export function dispatch(r) {
  return new Promise((resolve) => {
    if (!current) { resolve(null); return; }
    const socket = new Socket(), req = new IncomingMessage(socket, r), res = new ServerResponse(req);
    res.on('\0done', resolve); socket.on('close', () => { resolve(null); if (!res.writableFinished) res.emit('close'); });
    guard(() => current.emit('request', req, res));
  });
}
export default { createServer, Server, IncomingMessage, ServerResponse, STATUS_CODES, METHODS: ['DELETE', 'GET', 'HEAD', 'OPTIONS', 'PATCH', 'POST', 'PUT'] };
