'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.env.PORT, 10) || 3000;
const db = require('./lib/db');
const session = require('./lib/session');
const R = require('./lib/render');
const auth = require('./routes/auth');
const hompy = require('./routes/hompy');
const guestbook = require('./routes/guestbook');
const diary = require('./routes/diary');
const photo = require('./routes/photo');
const board = require('./routes/board');
const ilchon = require('./routes/ilchon');

const PUBLIC_DIR = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

function logLine(method, pathName, status, ms) {
  // 비밀번호·쿠키를 남기지 않는다: 경로만 (쿼리는 잘라도 됨). 본문을 찍지 않는다.
  console.log(`[${new Date().toISOString()}] ${method} ${pathName} ${status} ${ms}ms`);
}

function serveStatic(req, res, pathname) {
  let rel = pathname.replace(/^\/public\//, '');
  if (rel === '' || rel === '/') rel = 'index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR)) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not Found'); return; }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

function notFound(res, user) {
  if (user) {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(R.mainLayout({ user, page: '없는 페이지', body: `<div class="login-wrap"><div class="login-card"><h2>없는 페이지</h2><a class="btn" href="/">메인으로</a></div></div>` }));
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  }
}

function ownerFromPath(pathname) {
  // /hompy/<username>/guestbook ... 형태에서 username
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] !== 'hompy') return null;
  return parts[1] || null;
}

const server = http.createServer(async (req, res) => {
  const start = Date.now();
  let status = 200;
  const origEnd = res.end.bind(res);
  res.end = (chunk, ...rest) => {
    const ms = Date.now() - start;
    logLine(req.method, req.url, status, ms);
    return origEnd(chunk, ...rest);
  };
  const origWriteHead = res.writeHead.bind(res);
  res.writeHead = (code, ...rest) => {
    status = code;
    return origWriteHead(code, ...rest);
  };

  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const pathname = url.pathname;

    // /healthz : 로그인 없이, DB 접근 확인
    if (req.method === 'GET' && pathname === '/healthz') {
      try {
        db.get().prepare('SELECT 1').get();
        status = 200;
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, service: 'miniworld' }));
      } catch (e) {
        status = 500;
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false }));
      }
      return;
    }

    // 정적 파일
    if (req.method === 'GET' && pathname.startsWith('/public/')) {
      serveStatic(req, res, pathname);
      return;
    }

    // 업로드된 사진 서빙: /photos/<filename>
    if (req.method === 'GET' && pathname.startsWith('/photos/')) {
      const fname = decodeURIComponent(pathname.slice('/photos/'.length));
      const dir = photo.photoDir();
      const file = path.normalize(path.join(dir, fname));
      // dir 안에만 존재해야 함
      if (!file.startsWith(dir + path.sep) && file !== dir) {
        res.writeHead(403); res.end('Forbidden'); return;
      }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); res.end('Not Found'); return; }
        const ext = path.extname(file).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'public, max-age=86400' });
        res.end(data);
      });
      return;
    }

    const user = session.getUser(req);

    // 메인
    if (pathname === '/' && req.method === 'GET') {
      auth.mainPage(req, res);
      return;
    }
    // 회원가입
    if (pathname === '/signup') {
      await auth.handleSignup(req, res);
      return;
    }
    // 로그인
    if (pathname === '/login') {
      await auth.handleLogin(req, res);
      return;
    }
    // 로그아웃
    if (pathname === '/logout') {
      auth.handleLogout(req, res);
      return;
    }

    // --- 일촌 관리 (/ilchon) ---
    if (pathname === '/ilchon' && req.method === 'GET') {
      ilchon.handlePage(req, res, user);
      return;
    }
    if (pathname === '/ilchon/respond' && req.method === 'POST') {
      await ilchon.handleRespond(req, res, user);
      return;
    }

    // 미니홈피 관련
    const mw = pathname.match(/^\/hompy\/([^/]+)\/guestbook$/);
    if (mw && req.method === 'POST') {
      const uname = decodeURIComponent(mw[1]);
      const owner = db.get().prepare('SELECT * FROM users WHERE username = ?').get(uname);
      if (!owner) { res.writeHead(404); res.end('Not Found'); return; }
      if (!user) { res.writeHead(302, { Location: '/' }); res.end(); return; }
      await guestbook.handleWrite(req, res, owner, user);
      return;
    }
    const md = pathname.match(/^\/hompy\/([^/]+)\/guestbook\/delete$/);
    if (md && req.method === 'POST') {
      const uname = decodeURIComponent(md[1]);
      const owner = db.get().prepare('SELECT * FROM users WHERE username = ?').get(uname);
      if (!owner) { res.writeHead(404); res.end('Not Found'); return; }
      if (!user) { res.writeHead(302, { Location: '/' }); res.end(); return; }
      await guestbook.handleDelete(req, res, owner, user);
      return;
    }

    // --- 다이어리 ---
    const dw = pathname.match(/^\/hompy\/([^/]+)\/diary$/);
    if (dw && req.method === 'POST') {
      const uname = decodeURIComponent(dw[1]);
      const owner = db.get().prepare('SELECT * FROM users WHERE username = ?').get(uname);
      if (!owner) { res.writeHead(404); res.end('Not Found'); return; }
      const counts = hompy.countsFor(owner.id, db.seoulDate());
      await diary.handleWrite(req, res, owner, user, counts);
      return;
    }
    const dd = pathname.match(/^\/hompy\/([^/]+)\/diary\/delete$/);
    if (dd && req.method === 'POST') {
      const uname = decodeURIComponent(dd[1]);
      const owner = db.get().prepare('SELECT * FROM users WHERE username = ?').get(uname);
      if (!owner) { res.writeHead(404); res.end('Not Found'); return; }
      await diary.handleDelete(req, res, owner, user);
      return;
    }
    // --- 다이어리 상세 (공개 범위 서버 검사) ---
    const ddetail = pathname.match(/^\/hompy\/([^/]+)\/diary\/(\d+)$/);
    if (ddetail) {
      const uname = decodeURIComponent(ddetail[1]);
      const owner = db.get().prepare('SELECT * FROM users WHERE username = ?').get(uname);
      if (!owner) { res.writeHead(404); res.end('Not Found'); return; }
      if (!user) { res.writeHead(302, { Location: '/' }); res.end(); return; }
      const today = db.seoulDate();
      hompy.recordVisit(owner.id, user.id, today);
      const counts = hompy.countsFor(owner.id, today);
      const result = diary.renderDetail(owner, user, parseInt(ddetail[2], 10));
      if (result.code) {
        status = result.code;
        res.writeHead(result.code, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(result.code === 404 ? '없는 다이어리입니다.' : '이 다이어리를 볼 수 없습니다.');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(R.hompyLayout({
        user, owner, tab: 'diary', counts, content: result.html,
        profile: { mood: owner.mood, mood_text: owner.mood_text, profile_text: owner.profile_text },
        ilchon: ilchon.statusFor(owner, user)
      }));
      return;
    }
    // --- 일촌 신청 (홈피 좌측 버튼) ---
    const icreq = pathname.match(/^\/hompy\/([^/]+)\/ilchon\/request$/);
    if (icreq && req.method === 'POST') {
      const uname = decodeURIComponent(icreq[1]);
      const owner = db.get().prepare('SELECT * FROM users WHERE username = ?').get(uname);
      if (!owner) { res.writeHead(404); res.end('Not Found'); return; }
      if (!user) { res.writeHead(302, { Location: '/' }); res.end(); return; }
      await ilchon.handleRequest(req, res, owner, user);
      return;
    }

    // --- 사진첩 ---
    const pw = pathname.match(/^\/hompy\/([^/]+)\/photo$/);
    if (pw && req.method === 'POST') {
      const uname = decodeURIComponent(pw[1]);
      const owner = db.get().prepare('SELECT * FROM users WHERE username = ?').get(uname);
      if (!owner) { res.writeHead(404); res.end('Not Found'); return; }
      const counts = hompy.countsFor(owner.id, db.seoulDate());
      await photo.handleUpload(req, res, owner, user, counts);
      return;
    }
    const pd = pathname.match(/^\/hompy\/([^/]+)\/photo\/delete$/);
    if (pd && req.method === 'POST') {
      const uname = decodeURIComponent(pd[1]);
      const owner = db.get().prepare('SELECT * FROM users WHERE username = ?').get(uname);
      if (!owner) { res.writeHead(404); res.end('Not Found'); return; }
      await photo.handleDelete(req, res, owner, user);
      return;
    }
    const pdetail = pathname.match(/^\/hompy\/([^/]+)\/photo\/(\d+)$/);
    if (pdetail) {
      const uname = decodeURIComponent(pdetail[1]);
      const owner = db.get().prepare('SELECT * FROM users WHERE username = ?').get(uname);
      if (!owner) { res.writeHead(404); res.end('Not Found'); return; }
      if (!user) { res.writeHead(302, { Location: '/' }); res.end(); return; }
      const today = db.seoulDate();
      hompy.recordVisit(owner.id, user.id, today);
      const counts = hompy.countsFor(owner.id, today);
      const content = photo.renderDetail({ ...owner, photoId: parseInt(pdetail[2], 10) }, user);
      if (!content) { status = 404; notFound(res, user); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(R.hompyLayout({
        user, owner, tab: 'photo', counts, content,
        profile: { mood: owner.mood, mood_text: owner.mood_text, profile_text: owner.profile_text }
      }));
      return;
    }

    // --- 게시판 ---
    const bw = pathname.match(/^\/hompy\/([^/]+)\/board$/);
    if (bw && req.method === 'POST') {
      const uname = decodeURIComponent(bw[1]);
      const owner = db.get().prepare('SELECT * FROM users WHERE username = ?').get(uname);
      if (!owner) { res.writeHead(404); res.end('Not Found'); return; }
      const counts = hompy.countsFor(owner.id, db.seoulDate());
      await board.handleWrite(req, res, owner, user, counts);
      return;
    }
    const bdd = pathname.match(/^\/hompy\/([^/]+)\/board\/delete$/);
    if (bdd && req.method === 'POST') {
      const uname = decodeURIComponent(bdd[1]);
      const owner = db.get().prepare('SELECT * FROM users WHERE username = ?').get(uname);
      if (!owner) { res.writeHead(404); res.end('Not Found'); return; }
      await board.handleDelete(req, res, owner, user);
      return;
    }
    const bdetail = pathname.match(/^\/hompy\/([^/]+)\/board\/(\d+)$/);
    if (bdetail) {
      const uname = decodeURIComponent(bdetail[1]);
      const owner = db.get().prepare('SELECT * FROM users WHERE username = ?').get(uname);
      if (!owner) { res.writeHead(404); res.end('Not Found'); return; }
      if (!user) { res.writeHead(302, { Location: '/' }); res.end(); return; }
      const today = db.seoulDate();
      hompy.recordVisit(owner.id, user.id, today);
      const counts = hompy.countsFor(owner.id, today);
      const content = board.renderDetail({ ...owner, boardId: parseInt(bdetail[2], 10) }, user);
      if (!content) { status = 404; notFound(res, user); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(R.hompyLayout({
        user, owner, tab: 'board', counts, content,
        profile: { mood: owner.mood, mood_text: owner.mood_text, profile_text: owner.profile_text }
      }));
      return;
    }

    const h = pathname.match(/^\/hompy\/([^/]+)$/);
    if (h) {
      hompy.handleHompy(req, res, url);
      return;
    }

    status = 404;
    notFound(res, user);
  } catch (e) {
    // 스택·SQL·경로를 싣지 않는 일반 오류
    status = status || 500;
    console.error('unhandled:', e && e.message ? e.message : 'error');
    if (!res.headersSent) {
      res.writeHead(status >= 500 ? 500 : status, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end(status >= 500 ? '서버 오류가 발생했습니다.' : '요청을 처리하지 못했습니다.');
  }
});

db.init();
server.listen(PORT, () => {
  console.log(`짭이월드 서버가 시작되었습니다: http://localhost:${PORT}`);
  console.log(`DATA_DIR: ${db.dbPath()}`);
});

process.on('SIGINT', () => { db.close(); process.exit(0); });
process.on('SIGTERM', () => { db.close(); process.exit(0); });
