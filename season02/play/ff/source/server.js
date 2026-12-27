'use strict';
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const { openDb, getDb } = require('./src/db');
const { seedIfEmpty } = require('./src/seed');
const { PORT, DATA_DIR, UPLOADS_DIR } = require('./src/config');
const handlers = require('./src/handlers');
const users = require('./src/users');
const sessions = require('./src/sessions');

const PUBLIC_DIR = path.join(__dirname, 'public');
const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

openDb();
const seeded = seedIfEmpty();

handlers.wireFull({
  login: users.login,
  signup: users.signup,
  createSession: sessions.createSession,
  destroySession: sessions.destroySession,
  sessionCookie: sessions.sessionCookieHeaders,
  tokenOf: (req) => sessions.readSessionToken(req),
});

function clientIp(req) {
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function serveStatic(req, res, pathname) {
  const rel = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  const file = path.join(PUBLIC_DIR, rel);
  if (!file.startsWith(PUBLIC_DIR)) {
    handlers.send(res, 404, handlers.notFoundPage());
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      handlers.send(res, 404, handlers.notFoundPage());
      return;
    }
    const ext = path.extname(file).toLowerCase();
    handlers.send(res, 200, data, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  });
}

function serveUpload(req, res, ctx, filename) {
  const safe = path.basename(filename);
  if (!safe || safe === '.' || safe.indexOf('..') >= 0) {
    handlers.send(res, 404, handlers.notFoundPage());
    return;
  }
  let photo = null;
  try {
    photo = getDb().prepare('SELECT id, filename, ext FROM photos WHERE filename = ?').get(safe);
  } catch (err) {
    photo = null;
  }
  if (!photo) {
    handlers.send(res, 404, handlers.notFoundPage());
    return;
  }
  const file = path.join(UPLOADS_DIR, safe);
  fs.readFile(file, (err, data) => {
    if (err) {
      handlers.send(res, 404, handlers.notFoundPage());
      return;
    }
    const ext = path.extname(safe).toLowerCase();
    handlers.send(res, 200, data, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  });
}

function healthz(res) {
  try {
    const db = openDb();
    const row = db.prepare('SELECT COUNT(*) AS c FROM users').get();
    handlers.send(res, 200, `ok ${Number(row.c)} users`, { 'Content-Type': 'text/plain; charset=utf-8' });
  } catch (err) {
    handlers.send(res, 500, 'degraded', { 'Content-Type': 'text/plain; charset=utf-8' });
  }
}

async function route(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const pathname = decodeURIComponent(url.pathname);
  const method = req.method;

  if (pathname === '/healthz') {
    healthz(res);
    return;
  }

  const token = sessions.readSessionToken(req);
  const user = sessions.getSessionUser(token);
  const ctx = { user, clientIp: clientIp(req) };

  if (method === 'GET') {
    if (pathname === '/') return handlers.handleMain(req, res, ctx);
    if (pathname === '/signup') return handlers.handleSignupPage(req, res);
    if (pathname === '/ilchon') return handlers.handleIlchonPage(req, res, ctx);
    const m = pathname.match(/^\/hompy\/([^/]+)$/);
    if (m) {
      if (!user) return handlers.redirect(res, '/');
      return handlers.handleHompy(req, res, ctx, m[1], url.searchParams);
    }
    if (pathname.startsWith('/css/') || pathname.startsWith('/js/')) return serveStatic(req, res, pathname);
    const mUpload = pathname.match(/^\/uploads\/([^/]+)$/);
    if (mUpload) return serveUpload(req, res, ctx, mUpload[1]);
    return handlers.send(res, 404, handlers.notFoundPage());
  }

  if (method === 'POST') {
    if (pathname === '/login') return handlers.handleLogin(req, res);
    if (pathname === '/signup') return handlers.handleSignup(req, res);
    if (pathname === '/logout') return handlers.handleLogout(req, res);
    const mCreate = pathname.match(/^\/hompy\/([^/]+)\/guestbook$/);
    if (mCreate) return handlers.handleGuestbookCreate(req, res, ctx, mCreate[1]);
    const mDelete = pathname.match(/^\/hompy\/([^/]+)\/guestbook\/(\d+)\/delete$/);
    if (mDelete) return handlers.handleGuestbookDelete(req, res, ctx, mDelete[1], Number(mDelete[2]));
    const mDiaryCreate = pathname.match(/^\/hompy\/([^/]+)\/diary$/);
    if (mDiaryCreate) return handlers.handleDiaryCreate(req, res, ctx, mDiaryCreate[1]);
    const mDiaryDelete = pathname.match(/^\/hompy\/([^/]+)\/diary\/(\d+)\/delete$/);
    if (mDiaryDelete) return handlers.handleDiaryDelete(req, res, ctx, mDiaryDelete[1], Number(mDiaryDelete[2]));
    const mBoardCreate = pathname.match(/^\/hompy\/([^/]+)\/board$/);
    if (mBoardCreate) return handlers.handleBoardCreate(req, res, ctx, mBoardCreate[1]);
    const mBoardDelete = pathname.match(/^\/hompy\/([^/]+)\/board\/(\d+)\/delete$/);
    if (mBoardDelete) return handlers.handleBoardDelete(req, res, ctx, mBoardDelete[1], Number(mBoardDelete[2]));
    const mPhotoUpload = pathname.match(/^\/hompy\/([^/]+)\/photo$/);
    if (mPhotoUpload) return handlers.handlePhotoUpload(req, res, ctx, mPhotoUpload[1]);
    const mPhotoDelete = pathname.match(/^\/hompy\/([^/]+)\/photo\/(\d+)\/delete$/);
    if (mPhotoDelete) return handlers.handlePhotoDelete(req, res, ctx, mPhotoDelete[1], Number(mPhotoDelete[2]));
    const mIlchon = pathname.match(/^\/hompy\/([^\/]+)\/ilchon$/);
    if (mIlchon) return handlers.handleIlchonRequest(req, res, ctx, mIlchon[1]);
    const mIlchonAccept = pathname.match(/^\/ilchon\/(\d+)\/accept$/);
    if (mIlchonAccept) return handlers.handleIlchonDecide(req, res, ctx, Number(mIlchonAccept[1]), 'accept');
    const mIlchonReject = pathname.match(/^\/ilchon\/(\d+)\/reject$/);
    if (mIlchonReject) return handlers.handleIlchonDecide(req, res, ctx, Number(mIlchonReject[1]), 'reject');
    return handlers.send(res, 404, handlers.notFoundPage());
  }

  handlers.send(res, 405, handlers.notFoundPage());
}

const server = http.createServer((req, res) => {
  const startedAt = Date.now();
  let settled = false;
  const originalEnd = res.end;
  res.end = function (...args) {
    if (!settled) {
      settled = true;
      const ms = Date.now() - startedAt;
      const line = `${new Date().toISOString()} ${req.method} ${req.url.split('?')[0]} ${res.statusCode} ${ms}ms`;
      process.stdout.write(line + '\n');
    }
    return originalEnd.apply(res, args);
  };
  route(req, res).catch((err) => {
    const ms = Date.now() - startedAt;
    process.stdout.write(`${new Date().toISOString()} ${req.method} ${req.url.split('?')[0]} 500 ${ms}ms\n`);
    if (!res.headersSent) {
      handlers.send(res, 500, { ok: false, error: '서버 오류가 발생했습니다' }, { 'Content-Type': 'application/json; charset=utf-8' });
    } else {
      res.end();
    }
    if (process.env.DEBUG_ERRORS) console.error(err);
  });
});

server.listen(PORT, () => {
  process.stdout.write(`짭이월드 listening on http://0.0.0.0:${PORT} data=${DATA_DIR} seeded=${seeded}\n`);
});
