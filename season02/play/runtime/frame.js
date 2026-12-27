// 틀 화면: 안내 줄, 주소 칸, 작품 화면(iframe), 휴대폰용 겹친 창
import { createHost } from './host.js';
const $ = (id) => document.getElementById(id);
const root = new URL('./', location.href);
const main = $('app'), STATE = { wait: '다른 탭에서 켜 둔 서버를 함께 씁니다', boot: '서버를 켜는 중', on: '서버 켜짐', off: '서버 꺼짐' };

function unsupported(why) { $('wait').hidden = true; main.hidden = true; $('off').hidden = false; $('offwhy').textContent = why; setState('off'); for (const id of ['restart', 'addr', 'reset']) $(id).hidden = true; }
function setState(s, more = {}) {
  if (more.nostore) { $('nostore').hidden = false; return; }
  $('state').dataset.s = s; $('state').textContent = (s === 'on' ? '● ' : s === 'off' ? '■ ' : '○ ') + STATE[s];
  $('restart').hidden = s !== 'off'; $('state').title = more.why || '';
}

// ---- 휴대폰이거나 새 창이 막혔을 때 쓰는 겹친 창 ----
const over = $('over'), body = over.querySelector('.body');
let win = null, size = { w: 900, h: 600 }, fit = true, back = null;
function layout() {
  if (!win) return;
  const W = body.clientWidth, H = body.clientHeight, k = fit ? Math.min(1, W / size.w) : 1, w = Math.max(size.w, W / k), h = Math.max(fit ? 0 : size.h, H / k);
  win.style.cssText = `width:${w}px;height:${h}px;transform:scale(${k})`; win.parentNode.style.cssText = `width:${w * k}px;height:${h * k}px`;
  $('ovfit').textContent = fit ? '원래 크기로' : '화면에 맞추기'; $('ovfit').hidden = size.w <= W; $('ovhint').hidden = !fit || size.w <= W;
}
function openOverlay(url, features) {
  const f = Object.fromEntries(String(features).split(',').map((s) => s.trim().split('=')));
  size = { w: parseInt(f.width, 10) || 900, h: parseInt(f.height, 10) || 600 };
  if (!win) { back = document.activeElement; win = document.createElement('iframe'); win.title = '작품이 연 새 창'; win.addEventListener('load', () => { try { $('ovtitle').textContent = win.contentDocument.title || '새 창'; } catch { /* */ } }); const d = document.createElement('div'); d.append(win); body.append(d); }
  over.hidden = false; layout(); win.src = url; $('ovclose').focus();
  return win.contentWindow;
}
function closeOverlay() { if (!win) return; win.parentNode.remove(); win = null; over.hidden = true; back?.focus?.(); }
$('ovclose').onclick = closeOverlay; $('ovfit').onclick = () => { fit = !fit; layout(); };
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !over.hidden) closeOverlay(); });
addEventListener('resize', layout);

const frame = (window.__playFrame = { get overlay() { return matchMedia('(max-width: 820px), (pointer: coarse) and (max-height: 820px)').matches; }, openOverlay, strays: [] });

// ---- 주소 칸 ----
const base = new URL('app', root).pathname;
const here = () => { try { const l = main.contentWindow.location; return l.pathname.startsWith(base) ? (l.pathname.slice(base.length) || '/') + l.search : null; } catch { return null; } };
const go = (p) => { main.contentWindow.location.href = base + (p[0] === '/' ? p : '/' + p); };
$('addr').onsubmit = (e) => { e.preventDefault(); go($('url').value.trim().replace(/^https?:\/\/localhost(:\d+)?/, '') || '/'); };
$('goback').onclick = () => history.back();
$('reload').onclick = () => main.contentWindow.location.reload();
let retried = false;
main.addEventListener('load', () => {
  const d = main.contentDocument, p = here(); if (p === null || !d) return;
  // 강제 새로 고침처럼 브라우저가 Service Worker 를 건너뛴 경우: 한 번 더 부르면 이어진다
  if (d.contentType === 'text/html' && !d.querySelector('script[data-base],[data-play-notice]') && !retried) { retried = true; main.contentWindow.location.reload(); return; }
  retried = false; $('wait').hidden = true; $('url').value = p; history.replaceState(null, '', p === '/' ? location.pathname + location.search : '#' + p);
});
addEventListener('hashchange', () => { const p = location.hash.slice(1); if (p[0] === '/' && p !== here()) go(p); });

// ---- 켜기 ----
async function run() {
  if (!isSecureContext) return unsupported('안전한 주소(https)로 연 화면에서만 작품을 돌릴 수 있습니다.');
  if (!navigator.serviceWorker) return unsupported('이 브라우저 또는 사생활 보호 모드에서는 작품을 돌리는 데 필요한 기능(Service Worker)을 쓸 수 없습니다. 보통 창에서 다시 열어 주세요.');
  if (typeof WebAssembly !== 'object') return unsupported('이 브라우저에서는 데이터베이스를 돌리는 데 필요한 기능(WebAssembly)이 꺼져 있습니다.');
  let app; try { app = await (await fetch('app.json')).json(); } catch { return unsupported('작품 파일을 내려받지 못했습니다. 연결을 확인하고 새로 고쳐 주세요.'); }
  const bc = 'BroadcastChannel' in window ? new BroadcastChannel('play:' + base) : { postMessage() {} };
  let last = 'wait', shared = 'wait';
  const host = (frame.host = createHost({ root, app, onState(s, more) { last = s; setState(s, more); bc.postMessage({ state: s, why: more?.why }); if (s === 'off' && $('wait').hidden === false) $('wait').hidden = true; } }));
  const fresh = () => { closeOverlay(); go('/'); };
  bc.onmessage = ({ data: m }) => {
    if (m.state && last === 'wait') { shared = m.state; setState(shared === 'on' ? 'wait' : shared, m); }
    if (m.ask && host.isHost) bc.postMessage({ state: last });
    if (m.do && host.isHost) host[m.do]().then(() => bc.postMessage({ done: m.do }));
    if (m.done === 'reset') fresh();
  };
  const act = async (what) => { if (host.isHost) { await host[what](); bc.postMessage({ done: what }); if (what === 'reset') fresh(); else main.contentWindow.location.reload(); } else bc.postMessage({ do: what }); };
  $('restart').onclick = () => act('restart');
  $('reset').onclick = () => { if (confirm('지금까지 쓴 글과 사진, 로그인 정보를 모두 지우고 처음 상태로 되돌릴까요?')) act('reset'); };
  $('reset').disabled = false; bc.postMessage({ ask: 1 });

  navigator.serviceWorker.addEventListener('message', async ({ data: m, ports: [port] }) => {
    if (!port) return;
    if (m.t === 'who') port.postMessage(host.isHost ? 'host' : 'wait');
    if (m.t === 'req') { if (m.stray) frame.strays.push(m.req.path); const r = await host.request(m.req); port.postMessage(r, r.res ? [r.res.body.buffer] : []); }
  });
  navigator.serviceWorker.startMessages();
  try {
    const reg = await navigator.serviceWorker.register('sw.js', { scope: './app/', updateViaCache: 'none' });
    const sw = reg.installing || reg.waiting || reg.active;
    if (sw.state !== 'activated') await new Promise((ok, no) => { sw.addEventListener('statechange', () => { if (sw.state === 'activated') ok(); if (sw.state === 'redundant') (reg.active ? ok : no)(new Error('설치 실패')); }); });
  } catch (e) { return unsupported('이 브라우저 설정에서는 작품을 돌리는 데 필요한 기능(Service Worker)을 켤 수 없습니다. (' + e.message + ')'); }
  const p = location.hash.slice(1); main.src = base + (p[0] === '/' ? p : '/');
}
setState('boot'); run();
