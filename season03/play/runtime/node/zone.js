// 서버의 시간대. 작품 가운데 몇은 「서버가 놓인 곳의 현지 시각」을 그대로 쓰므로, 방문자가 어느 나라에 있든 서버는 한국 시간(UTC+9)에 있는 것으로 한다.
// 방문자의 시간대가 이미 한국이면 아무것도 바꾸지 않는다. 한국은 서머타임이 없으므로 9시간을 더하고 빼는 것으로 충분하다.
const SHIFT = 9 * 3600000;
export function useSeoul(scope) {
  const N = scope.Date, num = Number.prototype.toLocaleString;
  Number.prototype.toLocaleString = function toLocaleString(l = 'en-US', o = undefined) { return num.call(this, l, o); }; // 숫자 표기(1,234)도 방문자의 언어를 따라가지 않게
  if (Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Seoul') return;
  const up = (d) => new N(d.getTime() + SHIFT);
  // 시간대가 적히지 않은 글자(2026-12-27T10:00, 2026/12/27 …)는 현지 시각으로 읽는다. 날짜만 적힌 2026-12-27 은 규칙대로 UTC
  const local = (s) => !/(?:[zZ]|GMT|UTC|[+-]\d\d:?\d\d)\s*(?:\(.*\))?$/.test(s) && !/^\s*[+-]?\d{4,6}(-\d\d){0,2}\s*$/.test(s);
  const read = (s) => { const t = N.parse(s); if (Number.isNaN(t) || !local(s)) return t; const d = new N(t); return N.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()) - SHIFT; };
  class Date extends N {
    constructor(...a) { if (!a.length) super(); else if (a.length > 1) super(N.UTC(...a) - SHIFT); else { const v = a[0] instanceof N ? a[0].getTime() : a[0]?.[Symbol.toPrimitive]?.('default') ?? a[0]; super(typeof v === 'string' ? read(v) : v); } }
    static parse(s) { return read(String(s)); }
    static [Symbol.hasInstance](v) { return Function.prototype[Symbol.hasInstance].call(N, v); }
    getTimezoneOffset() { return Number.isNaN(this.getTime()) ? NaN : -540; }
    getYear() { return this.getFullYear() - 1900; }
    toString() { return Number.isNaN(this.getTime()) ? 'Invalid Date' : `${this.toDateString()} ${this.toTimeString()}`; }
    toDateString() { return Number.isNaN(this.getTime()) ? 'Invalid Date' : up(this).toUTCString().replace(/^(\w+), (\d+) (\w+) (\d+).*/, '$1 $3 $2 $4'); }
    toTimeString() { return Number.isNaN(this.getTime()) ? 'Invalid Date' : up(this).toISOString().slice(11, 19) + ' GMT+0900 (Korean Standard Time)'; }
  }
  for (const k of ['FullYear', 'Month', 'Date', 'Day', 'Hours', 'Minutes', 'Seconds', 'Milliseconds']) {
    Date.prototype['get' + k] = function get() { return up(this)['getUTC' + k](); };
    if (k !== 'Day') Date.prototype['set' + k] = function set(...a) { const d = up(this); d['setUTC' + k](...a); return this.setTime(d.getTime() - SHIFT); };
  }
  for (const k of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) Date.prototype[k] = function toLocale(l, o) { return N.prototype[k].call(this, l, { timeZone: 'Asia/Seoul', ...o }); };
  scope.Date = new Proxy(Date, { apply: () => new Date().toString() });
  Date.prototype.constructor = scope.Date;
}
