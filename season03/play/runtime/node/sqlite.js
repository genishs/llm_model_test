// node:sqlite 의 DatabaseSync. 공식 SQLite WebAssembly 의 C API 를 바로 불러 Node 와 같은 값·오류를 돌려준다.
import * as fs from './fs.js';
import { resolve } from './path.js';

let capi, wasm;
export function setSqlite(s) { capi = s.capi; wasm = s.wasm; }
const dec = new TextDecoder('utf-8', { ignoreBOM: true }), enc = new TextEncoder();
const gone = new FinalizationRegistry((p) => capi.sqlite3_finalize(p)); // Node 처럼 버려진 문장은 나중에 치운다
const open = new Set();
const err = (code, msg, T = Error) => Object.assign(new T(msg), { code });
function sqlErr(db, rc) { const x = capi.sqlite3_extended_errcode(db) || rc; return Object.assign(new Error(capi.sqlite3_errmsg(db)), { code: 'ERR_SQLITE_ERROR', errcode: x, errstr: capi.sqlite3_errstr(x) }); }
const num = (v) => { if (typeof v !== 'bigint') return v; const n = Number(v); if (!Number.isSafeInteger(n)) throw err('ERR_OUT_OF_RANGE', `Value is too large to be represented as a JavaScript number: ${v}`, RangeError); return n; };

export class DatabaseSync {
  #p = 0; #path; #touch = () => {};
  constructor(path, o = {}) { this.#path = String(path); this.opts = o; if (o.open !== false) this.open(); }
  get isOpen() { return !!this.#p; }
  get isTransaction() { return !capi.sqlite3_get_autocommit(this.#db()); }
  #db() { if (!this.#p) throw err('ERR_INVALID_STATE', 'database is not open'); return this.#p; }
  open() {
    if (this.#p) throw err('ERR_INVALID_STATE', 'database is already open');
    const st = wasm.pstack.pointer;
    try { const pp = wasm.pstack.allocPtr(); const rc = capi.sqlite3_open_v2(':memory:', pp, capi.SQLITE_OPEN_READWRITE | capi.SQLITE_OPEN_CREATE, null); this.#p = wasm.peekPtr(pp); if (rc) throw sqlErr(this.#p, rc); } finally { wasm.pstack.restore(st); }
    if (this.#path !== ':memory:' && this.#path !== '') {
      const full = resolve(this.#path), old = fs.raw(full);
      if (old?.length) {
        const b = new Uint8Array(old); if (b[18] === 2) b[18] = b[19] = 1; // 메모리에서는 WAL 을 쓰지 않으므로 파일 머리의 WAL 표시만 보통으로
        const m = wasm.allocFromTypedArray(b);
        const rc = capi.sqlite3_deserialize(this.#p, 'main', m, b.length, b.length, capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE);
        if (rc) throw sqlErr(this.#p, rc);
      }
      const p = this.#p; this.#touch = fs.mountLive(full, () => (this.#p === p ? capi.sqlite3_js_db_export(p) : this.#last)); open.add(this);
    }
    this.#run(`PRAGMA foreign_keys = ${this.opts.enableForeignKeyConstraints === false ? 'OFF' : 'ON'}`);
    const dqs = this.opts.enableDoubleQuotedStringLiterals ? 1 : 0;
    capi.sqlite3_db_config(this.#p, capi.SQLITE_DBCONFIG_DQS_DML, dqs, 0); capi.sqlite3_db_config(this.#p, capi.SQLITE_DBCONFIG_DQS_DDL, dqs, 0);
  }
  #last = new Uint8Array(0);
  close() { const p = this.#db(); this.#last = capi.sqlite3_js_db_export(p); this.#touch(); open.delete(this); this.#p = 0; capi.sqlite3_close_v2(p); }
  #run(sql) { const rc = capi.sqlite3_exec(this.#db(), sql, 0, 0, 0); if (rc) throw sqlErr(this.#p, rc); }
  exec(sql) { this.#touch(); this.#run(String(sql)); }
  prepare(sql) {
    const db = this.#db(), st = wasm.pstack.pointer;
    // 긴 SQL 도 있으므로 힙에 올린다
    const u = enc.encode(String(sql) + '\0'), m = wasm.allocFromTypedArray(u);
    try { const pp = wasm.pstack.allocPtr(); const rc = capi.sqlite3_prepare_v2(db, m, u.length, pp, null); if (rc) throw sqlErr(db, rc); return new StatementSync(db, wasm.peekPtr(pp), String(sql), this.#touch); } finally { wasm.dealloc(m); wasm.pstack.restore(st); }
  }
  static busy() { return [...open].some((d) => d.isTransaction); }
}
export class StatementSync {
  #db; #p; #touch; #cols; #big = false;
  constructor(db, p, sql, touch) { this.#db = db; this.#p = p; this.sourceSQL = sql; this.#touch = capi.sqlite3_stmt_readonly(p) ? () => {} : touch; gone.register(this, p); }
  setReadBigInts(v) { this.#big = v; }
  setAllowBareNamedParameters() {} setAllowUnknownNamedParameters() {}
  #bindOne(i, v) {
    const p = this.#p; let rc;
    if (v === null) rc = capi.sqlite3_bind_null(p, i);
    else if (typeof v === 'number') rc = capi.sqlite3_bind_double(p, i, v); // Node 도 숫자를 double 로 넘긴다
    else if (typeof v === 'bigint') rc = capi.sqlite3_bind_int64(p, i, v);
    else if (typeof v === 'string') { const u = enc.encode(v), m = wasm.alloc(u.length + 1); wasm.heap8u().set(u, m); rc = capi.sqlite3_bind_text(p, i, m, u.length, capi.SQLITE_WASM_DEALLOC); }
    else if (v instanceof Uint8Array) { const m = wasm.alloc(v.length || 1); wasm.heap8u().set(v, m); rc = capi.sqlite3_bind_blob(p, i, m, v.length, capi.SQLITE_WASM_DEALLOC); }
    else throw err('ERR_INVALID_ARG_TYPE', `Provided value cannot be bound to SQLite parameter ${i}.`, TypeError);
    if (rc) throw sqlErr(this.#db, rc);
  }
  #bind(a) {
    capi.sqlite3_reset(this.#p); capi.sqlite3_clear_bindings(this.#p);
    let i = 1; const o = a[0];
    if (o && typeof o === 'object' && !ArrayBuffer.isView(o)) {
      for (const [k, v] of Object.entries(o)) { const at = [k, ':' + k, '$' + k, '@' + k].map((n) => capi.sqlite3_bind_parameter_index(this.#p, n)).find(Boolean); if (!at) throw err('ERR_INVALID_STATE', `Unknown named parameter '${k}'`); this.#bindOne(at, v); }
      a = a.slice(1);
    }
    for (const v of a) { while (capi.sqlite3_bind_parameter_name(this.#p, i)?.match(/^[:$@]/)) i++; this.#bindOne(i++, v); }
    this.#touch();
  }
  #step() { const rc = capi.sqlite3_step(this.#p); if (rc === capi.SQLITE_ROW) return true; if (rc === capi.SQLITE_DONE) return false; const e = sqlErr(this.#db, rc); capi.sqlite3_reset(this.#p); throw e; }
  #row() {
    const p = this.#p; this.#cols ??= Array.from({ length: capi.sqlite3_column_count(p) }, (_, i) => capi.sqlite3_column_name(p, i));
    const r = Object.create(null);
    this.#cols.forEach((c, i) => {
      switch (capi.sqlite3_column_type(p, i)) {
        case capi.SQLITE_INTEGER: { const v = capi.sqlite3_column_int64(p, i); r[c] = this.#big ? BigInt(v) : num(v); break; }
        case capi.SQLITE_FLOAT: r[c] = capi.sqlite3_column_double(p, i); break;
        case capi.SQLITE_NULL: r[c] = null; break;
        case capi.SQLITE_TEXT: { const m = capi.sqlite3_column_blob(p, i), n = capi.sqlite3_column_bytes(p, i); r[c] = n ? dec.decode(wasm.heap8u().slice(m, m + n)) : ''; break; }
        default: { const m = capi.sqlite3_column_blob(p, i), n = capi.sqlite3_column_bytes(p, i); r[c] = wasm.heap8u().slice(m, m + n); }
      }
    });
    return r;
  }
  get(...a) { this.#bind(a); try { return this.#step() ? this.#row() : undefined; } finally { capi.sqlite3_reset(this.#p); } }
  all(...a) { this.#bind(a); const out = []; try { while (this.#step()) out.push(this.#row()); } finally { capi.sqlite3_reset(this.#p); } return out; }
  *iterate(...a) { this.#bind(a); try { while (this.#step()) yield this.#row(); } finally { capi.sqlite3_reset(this.#p); } }
  run(...a) { this.#bind(a); try { this.#step(); } finally { capi.sqlite3_reset(this.#p); } return { changes: num(capi.sqlite3_changes64(this.#db)), lastInsertRowid: num(capi.sqlite3_last_insert_rowid(this.#db)) }; }
}
export default { DatabaseSync, StatementSync };
