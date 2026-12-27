// 작품 화면에 함께 들어가는 작은 스크립트. 실행할 때 정해지는 주소에 앞붙임을 더하고, 새 창을 맡는다.
(() => {
  const { base, origin } = document.currentScript.dataset;
  // 작품이 쓴 주소 → 실제 주소
  const real = (u) => {
    let s = String(u);
    for (const o of [origin, window.location.origin]) if (s.startsWith(o) && /^([/?#]|$)/.test(s.slice(o.length))) s = s.slice(o.length) || '/';
    return s[0] === '/' && s[1] !== '/' && s !== base && !s.startsWith(base + '/') ? base + s : s;
  };
  const strip = (p) => (p.startsWith(base) ? p.slice(base.length) || '/' : p);
  const L = window.location;
  // 화면 스크립트의 location 은 rewrite.js 가 이것으로 바꿔 둔다
  const loc = {
    get pathname() { return strip(L.pathname); }, set pathname(v) { L.pathname = real(v); },
    get href() { return L.origin + strip(L.pathname) + L.search + L.hash; }, set href(v) { L.href = real(v); },
    get search() { return L.search; }, set search(v) { L.search = v; }, get hash() { return L.hash; }, set hash(v) { L.hash = v; },
    get origin() { return L.origin; }, get host() { return L.host; }, get hostname() { return L.hostname; }, get port() { return L.port; }, get protocol() { return L.protocol; },
    assign: (u) => L.assign(real(u)), replace: (u) => L.replace(real(u)), reload: () => L.reload(), toString() { return this.href; },
  };
  Object.defineProperty(window, '__playLocation', { get: () => loc, set: (v) => { L.href = real(v); } });

  const wrap = (o, k, f) => { const old = o?.[k]; if (old) o[k] = f(old); };
  wrap(window, 'fetch', (old) => function fetch(u, o) { return old.call(this, u instanceof Request ? u : real(u), o); });
  wrap(XMLHttpRequest.prototype, 'open', (old) => function open(m, u, ...a) { return old.call(this, m, real(u), ...a); });
  wrap(Navigator.prototype, 'sendBeacon', (old) => function sendBeacon(u, d) { return old.call(this, real(u), d); });
  for (const k of ['pushState', 'replaceState']) wrap(History.prototype, k, (old) => function state(s, t, u) { return old.call(this, s, t, u == null ? u : real(u)); });

  // 폼과 링크: 스크립트가 나중에 만든 것까지
  const fixForm = (f, by) => { const a = f.getAttribute('action'); if (a) f.setAttribute('action', real(a)); const b = by?.getAttribute?.('formaction'); if (b) by.setAttribute('formaction', real(b)); };
  wrap(HTMLFormElement.prototype, 'submit', (old) => function submit() { fixForm(this); return old.call(this); });
  addEventListener('submit', (e) => fixForm(e.target, e.submitter), true);

  // 틀 화면(같은 출처의 부모)이 있으면 새 창을 맡길 수 있다
  let frame = null; try { if (window.parent !== window) frame = window.parent.__playFrame || null; } catch { /* 다른 곳에 끼워진 경우 */ }
  const open = window.open.bind(window);
  window.open = (u = '', name = '_blank', features = '') => {
    const url = u ? new URL(real(u), L.href).href : '';
    if (/^_(self|top|parent)$/.test(name)) { L.href = url; return window; }
    if (frame?.overlay && url) return frame.openOverlay(url, features); // 휴대폰: 뒤로 간 탭은 멈추므로 틀 안에 겹친 창으로
    const w = open(url, name, features);
    if (!w && frame && url) return frame.openOverlay(url, features); // 새 창이 막힌 경우
    return w;
  };
  addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]'); if (!a) return;
    const h = a.getAttribute('href'), r = real(h); if (r !== h) a.setAttribute('href', r);
    if (a.target === '_blank' && frame?.overlay && a.origin === L.origin && !e.defaultPrevented) { e.preventDefault(); frame.openOverlay(a.href, ''); }
  }, true);

  // 「처음 상태로」를 누르면 열려 있던 새 창을 닫는다(닫을 수 없는 탭이면 첫 화면으로)
  if (window.top === window && window.BroadcastChannel) new BroadcastChannel('play:' + base).onmessage = ({ data }) => { if (data.done === 'reset') { window.close(); setTimeout(() => { L.href = base + '/'; }, 300); } };

  // 브라우저가 스스로 찾는 /favicon.ico 는 사이트 맨 위로 나가므로, 작품이 아이콘을 정하지 않았으면 우리 것을 알려 준다
  document.addEventListener('DOMContentLoaded', () => { if (!document.querySelector('link[rel~="icon"]')) { const l = document.createElement('link'); l.rel = 'icon'; l.href = base.replace(/\/[^/]+\/app$/, '/runtime/icon.svg'); document.head.append(l); } });
})();
