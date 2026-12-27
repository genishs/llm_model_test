// Service Worker 의 몸통. play/<별칭>/sw.js 가 불러 쓴다. 맡는 범위는 …/play/<별칭>/app/ 아래뿐이다.
// 요청을 받아 틀 화면(host.js 를 가진 탭)에 넘기고, 받은 답을 그대로 화면에 준다. 네트워크로는 나가지 않는다.
const FRAME = new URL('./', self.location).pathname, APP = FRAME + 'app/';
const RUNTIME = new URL('../runtime/', self.location).pathname;
const ORIGIN = 'http://localhost:3000';
let hostId = null;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith(APP)) { e.respondWith(answer(e, url.pathname.slice(APP.length - 1) + url.search)); return; }
  if (url.pathname === APP.slice(0, -1)) { e.respondWith(Response.redirect(APP)); return; }
  if (e.request.mode === 'navigate' || url.pathname.startsWith(RUNTIME)) return;
  // 앞붙임을 놓친 주소: 화면이 부른 것이면 작품의 주소로 보고 답하되, 시험이 찾을 수 있게 틀에 알린다
  e.respondWith(answer(e, url.pathname + url.search, true));
});

const ask = (client, msg, transfer = []) => new Promise((ok) => {
  const ch = new MessageChannel(); let t;
  const end = (v) => { clearInterval(t); ch.port1.close(); ok(v); };
  ch.port1.onmessage = (m) => end(m.data);
  t = setInterval(async () => { if (!(await self.clients.get(client.id))) end(null); }, 1000); // 틀이 닫히면 기다리지 않는다
  client.postMessage(msg, [ch.port2, ...transfer]);
});
async function findHost() {
  for (let i = 0; i < 40; i++) {
    if (hostId) { const c = await self.clients.get(hostId); if (c) return c; hostId = null; }
    const all = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => { const p = new URL(c.url).pathname; return p === FRAME || p === FRAME + 'index.html'; });
    if (!all.length) return null;
    const who = await Promise.all(all.map((c) => ask(c, { t: 'who' }))), at = who.indexOf('host');
    if (at >= 0) { hostId = all[at].id; return all[at]; }
    await new Promise((r) => setTimeout(r, 250));
  }
  return null;
}
async function answer(e, path, stray = false) {
  const q = e.request, nav = q.mode === 'navigate';
  const body = ['GET', 'HEAD'].includes(q.method) ? null : await q.arrayBuffer();
  // 작품은 자기 주소를 http://localhost:3000 으로 알고 있으므로 Origin·Referer 도 그에 맞춘다. 다른 사이트에서 온 것은 그대로 둔다
  const headers = [...q.headers].filter(([k]) => k !== 'origin' && k !== 'referer');
  let from = null; try { from = new URL(q.referrer); } catch { /* 없음 */ }
  const by = q.headers.get('origin') || from?.origin || self.location.origin;
  if (!['GET', 'HEAD'].includes(q.method)) headers.push(['origin', by === self.location.origin ? ORIGIN : by]);
  if (from) headers.push(['referer', from.origin !== self.location.origin ? from.href : ORIGIN + (from.pathname.startsWith(APP) ? from.pathname.slice(APP.length - 1) : '/') + from.search]);
  const host = await findHost();
  const r = host && (await ask(host, { t: 'req', stray, nav, req: { method: q.method, path, headers, body } }));
  if (r?.res) {
    const { status, statusText, headers: h, body: b } = r.res;
    return new Response([204, 205, 304].includes(status) || q.method === 'HEAD' ? null : b, { status, statusText, headers: h.filter(([k]) => !/^set-cookie$/i.test(k)) });
  }
  if (!nav) return Response.error();
  if (!host) return notice('틀 화면이 닫혀 있습니다', '이 작품의 서버는 틀 화면 안에서 돕니다. 틀 화면을 다시 열면 같은 자료로 이어집니다.', `<a href="${FRAME}" target="_top">틀 화면 열기</a>`);
  if (r?.hang) return notice('서버가 응답하지 않습니다', '작품의 서버가 이 요청에 아무 답도 보내지 않고 있습니다. 원본의 결함이며, 원본을 실행했을 때는 화면이 끝없이 기다립니다.', AGAIN);
  if (r?.cut) return notice('서버가 연결을 끊었습니다', '작품의 서버가 답을 보내지 않고 연결을 끊었습니다. 원본을 실행했을 때와 같은 동작입니다(예: 너무 큰 파일을 올렸을 때).', '<a href="javascript:history.back()">뒤로 가기</a>');
  return notice('서버가 꺼졌습니다', '작품의 서버 프로그램이 멈췄습니다. 원본을 실행했을 때와 같은 동작입니다. 「다시 켜기」를 누르면 같은 자료로 다시 시작합니다.', AGAIN);
}
// 틀 화면에 다시 켜 달라고 하고, 켜지면 작품의 첫 화면으로 간다
const AGAIN = `<button type="button">다시 켜기</button> &nbsp; <a href="${APP}">다시 켜지 않고 첫 화면으로</a><script data-play-notice>(()=>{const b=document.querySelector('button'),c=new BroadcastChannel('play:${APP.slice(0, -1)}');b.onclick=()=>{b.disabled=true;b.textContent='켜는 중';c.postMessage({do:'restart'})};c.onmessage=(e)=>{if(e.data.done==='restart')location.replace('${APP}')}})()</script>`;
const notice = (title, text, link) => new Response(`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="icon" href="${RUNTIME}icon.svg"><style>:root{color-scheme:light dark}body{font:16px/1.7 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1.2rem}h1{font-size:1.25rem}a{color:LinkText}</style><h1>${title}</h1><p>${text}</p><p>${link}</p></html>`, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
