const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { openDb } = require('./lib/db');
const { send } = require('./lib/util');
const h = require('./lib/handlers');

const db = openDb();
const port = Number(process.env.PORT || 3000);

async function route(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');
  const p = url.pathname;
  let m;
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.headers.origin) {
    try { if (new URL(req.headers.origin).host !== req.headers.host) return send(res, 403, '잘못된 요청입니다', 'text/plain; charset=utf-8'); } catch { return send(res, 403, '잘못된 요청입니다', 'text/plain; charset=utf-8'); }
  }
  if (req.method === 'GET' && p === '/healthz') {
    db.prepare('SELECT 1').get();
    return send(res, 200, 'ok', 'text/plain; charset=utf-8');
  }
  if (req.method === 'GET' && p === '/static/style.css') {
    try { return send(res, 200, fs.readFileSync(path.join(__dirname, 'public', 'style.css')), 'text/css; charset=utf-8'); } catch { return send(res, 404, 'not found', 'text/plain'); }
  }
  if (req.method === 'GET' && p === '/static/app.js') {
    try { return send(res, 200, fs.readFileSync(path.join(__dirname, 'public', 'app.js')), 'text/javascript; charset=utf-8'); } catch { return send(res, 404, 'not found', 'text/plain'); }
  }
  if (req.method === 'GET' && p === '/') return h.renderMain(db, req, res);
  if (req.method === 'GET' && p === '/ilchon') return h.handleIlchon(db, req, res);
  if (req.method === 'POST' && (m = p.match(/^\/ilchon\/(\d+)\/(accept|reject)$/))) return h.handleIlchonDecision(db, req, res, m[1], m[2] === 'accept');
  if (req.method === 'GET' && p === '/signup') {
    const { signupPage } = require('./lib/views');
    return send(res, 200, signupPage());
  }
  if (req.method === 'POST' && p === '/signup') return h.handleSignup(db, req, res);
  if (req.method === 'POST' && p === '/login') return h.handleLogin(db, req, res);
  if (req.method === 'POST' && p === '/logout') return h.handleLogout(db, req, res);
  if (req.method === 'GET' && (m = p.match(/^\/hompy\/([a-z0-9_]+)$/))) return h.handleHompy(db, req, res, decodeURIComponent(m[1]), url);
  if (req.method === 'POST' && (m = p.match(/^\/hompy\/([a-z0-9_]+)\/guestbook$/))) return h.handleGuestbookPost(db, req, res, decodeURIComponent(m[1]), url);
  if (req.method === 'POST' && (m = p.match(/^\/hompy\/([a-z0-9_]+)\/guestbook\/(\d+)\/delete$/))) return h.handleGuestbookDelete(db, req, res, decodeURIComponent(m[1]), m[2], url);
  if (req.method === 'GET' && (m = p.match(/^\/hompy\/([a-z0-9_]+)\/(diary|photo|board)\/(\d+)$/))) return h.handleHompy(db, req, res, decodeURIComponent(m[1]), new URL(`http://localhost/hompy/${encodeURIComponent(m[1])}?tab=${m[2]}&id=${m[3]}`));
  if (req.method === 'POST' && (m = p.match(/^\/hompy\/([a-z0-9_]+)\/ilchon$/))) return h.handleIlchonRequest(db, req, res, decodeURIComponent(m[1]));
  if (req.method === 'POST' && (m = p.match(/^\/hompy\/([a-z0-9_]+)\/diary$/))) return h.handleDiaryPost(db, req, res, decodeURIComponent(m[1]));
  if (req.method === 'POST' && (m = p.match(/^\/hompy\/([a-z0-9_]+)\/board$/))) return h.handleBoardPost(db, req, res, decodeURIComponent(m[1]));
  if (req.method === 'POST' && (m = p.match(/^\/hompy\/([a-z0-9_]+)\/photo$/))) return h.handlePhotoPost(db, req, res, decodeURIComponent(m[1]));
  if (req.method === 'POST' && (m = p.match(/^\/hompy\/([a-z0-9_]+)\/(diary|photo|board)\/(\d+)\/delete$/))) return h.handleEntryDelete(db, req, res, decodeURIComponent(m[1]), m[2], m[3]);
  if (req.method === 'GET' && (m = p.match(/^\/uploads\/([^/]+)$/))) return h.handleUploadFile(req, res, decodeURIComponent(m[1]));
  return send(res, 404, '찾을 수 없습니다', 'text/plain; charset=utf-8');
}

const server = http.createServer((req, res) => {
  const start = Date.now();
  res.on('finish', () => {
    try { console.log(`${new Date().toISOString()} ${req.method} ${new URL(req.url || '/', 'http://localhost').pathname} ${res.statusCode} ${Date.now() - start}ms`); } catch {}
  });
  route(req, res).catch(() => { if (!res.headersSent) send(res, 500, '서버 오류가 발생했습니다', 'text/plain; charset=utf-8'); else res.end(); });
});
server.listen(port, '0.0.0.0', () => console.log(`짭이월드 listening on ${port}`));
