'use strict';

const http = require('node:http');
const url = require('node:url');
const config = require('./lib/config');
const db = require('./lib/db');
const auth = require('./lib/auth');
const account = require('./lib/account');
const content = require('./lib/content');
const render = require('./lib/render');
const upload = require('./lib/upload');
const ilchon = require('./lib/ilchon');
const util = require('./lib/util');
const fs = require('node:fs');
const path = require('node:path');

const COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 days, seconds
const MAX_BODY = 1024 * 512;
const MAX_JSON = 1024 * 700;

// ---------- low-level response helpers ------------------------------------

function sendHtml(res, status, html) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

function sendText(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

function encodeLocation(loc) {
  let out = '';
  for (const cp of loc) {
    if (/[A-Za-z0-9\-._~\/?=&#%]/.test(cp)) out += cp;
    else out += '%' + Buffer.from(cp, 'utf8').toString('hex').toUpperCase();
  }
  return out;
}

function redirect(res, location) {
  res.writeHead(303, { Location: encodeLocation(location) });
  res.end();
}

function setAuthCookie(res, sid) {
  res.setHeader(
    'Set-Cookie',
    `zzali_sid=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}`
  );
}

function clearAuthCookie(res) {
  res.setHeader('Set-Cookie', 'zzali_sid=""; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
}

// ---------- body & auth ----------------------------------------------------

function readBody(req) {
  return new Promise((resolve, reject) => {
    let buf = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('payload too large'));
        req.destroy();
        return;
      }
      buf += chunk.toString('utf8');
    });
    req.on('end', () => {
      let parsed = {};
      if (buf) {
        try {
          parsed = Object.fromEntries(new URLSearchParams(buf));
        } catch {
          parsed = {};
        }
      }
      resolve(parsed);
    });
    req.on('error', reject);
  });
}

function resolveUser(req) {
  const cookies = util.parseCookies(req);
  return db.getSessionUser(cookies.zzali_sid);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let buf = Buffer.alloc(0);
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_JSON) {
        reject(new Error('payload too large'));
        req.destroy();
        return;
      }
      buf = Buffer.concat([buf, chunk]);
    });
    req.on('end', () => {
      let parsed = {};
      if (buf.length) {
        try {
          parsed = JSON.parse(buf.toString('utf8'));
        } catch {
          parsed = {};
        }
      }
      resolve(parsed);
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

// ---------- route handlers -----------------------------------------------

async function handleLogin(req, res) {
  let body;
  try {
    body = await readBody(req);
  } catch {
    redirect(res, '/');
    return;
  }
  const id = auth.attemptLogin(db.getDb(), body.id, body.password);
  if (id) {
    const sid = db.createSession(id);
    setAuthCookie(res, sid);
    redirect(res, '/');
  } else {
    redirect(res, '/?error=아이디 또는 비밀번호가 올바르지 않습니다');
  }
}

async function handleSignup(req, res) {
  let body;
  try {
    body = await readBody(req);
  } catch {
    redirect(res, '/signup');
    return;
  }
  const result = account.signup(db.getDb(), body);
  if (result.error) {
    redirect(res, `/signup?error=${encodeURIComponent(result.error)}`);
  } else {
    setAuthCookie(res, db.createSession(result.id));
    redirect(res, '/');
  }
}

function handleLogout(req, res) {
  readBody(req).catch(() => {});
  const cookies = util.parseCookies(req);
  if (cookies.zzali_sid) db.destroySession(cookies.zzali_sid);
  clearAuthCookie(res);
  redirect(res, '/');
}

async function handleHompy(req, res, reqPath) {
  const id = reqPath.split('/')[2] || '';
  if (!account.ID_RE.test(id)) {
    sendHtml(res, 404, '<html lang="ko"><head><meta charset="utf-8"><title>404</title></head>' +
      '<body style="font-family:sans-serif;text-align:center;padding-top:80px;">404 — 없는 미니홈피입니다.</body></html>');
    return;
  }

  const viewer = resolveUser(req);
  if (!viewer) {
    redirect(res, '/');
    return;
  }

  const hompy = db
    .getDb()
    .prepare('SELECT * FROM users WHERE id = ?')
    .get(id);
  if (!hompy) {
    sendHtml(res, 404, '<html lang="ko"><head><meta charset="utf-8"><title>404</title></head>' +
      '<body style="font-family:sans-serif;text-align:center;padding-top:80px;">404 — 없는 미니홈피입니다.</body></html>');
    return;
  }

  const params = url.parse(req.url, true).query;
  const tab = typeof params.tab === 'string' ? params.tab : 'home';
  const page = typeof params.page === 'string' ? parseInt(params.page, 10) : 1;
  const diaryId = typeof params.diary_id === 'string' ? parseInt(params.diary_id, 10) : NaN;
  const photoId = typeof params.photo_id === 'string' ? parseInt(params.photo_id, 10) : NaN;
  const boardId = typeof params.board_id === 'string' ? parseInt(params.board_id, 10) : NaN;
  if (Number.isInteger(diaryId)) {
    const diary = db.getDb().prepare('SELECT visibility FROM diary WHERE id = ? AND hompy_id = ?').get(diaryId, hompy.id);
    if (diary && !content.canViewDiary(viewer.id, hompy.id, diary.visibility)) {
      sendHtml(res, diary.visibility === '비공개' ? 404 : 403, '<html lang="ko"><head><meta charset="utf-8"><title>404</title></head><body style="font-family:sans-serif;text-align:center;padding-top:80px;">404</body></html>');
      return;
    }
  }
  const html = render.renderHompy({ viewer, hompy, tab, page, diaryId, photoId, boardId });
  sendHtml(res, 200, html);
}

async function handleGuestbookWrite(req, res) {
  const body = await readBody(req);
  const viewer = resolveUser(req);
  const hompy = body.hompy_id && db.getDb().prepare('SELECT id FROM users WHERE id = ?').get(body.hompy_id);
  if (!viewer || !hompy) {
    sendHtml(res, 400, 'bad request');
    return;
  }
  const raw = String(body.content || '');
  if (util.countCodePoints(raw) > 500) {
    sendHtml(res, 400, 'too long');
    return;
  }
  const content = raw.slice(0, 500);
  if (!content.trim()) {
    sendHtml(res, 400, 'empty message');
    return;
  }
  db.getDb()
    .prepare('INSERT INTO guestbook (hompy_id, author_id, content, created_at) VALUES (?, ?, ?, ?)')
    .run(hompy.id, viewer.id, content, util.formatDateTime(new Date()));
  redirect(res, `/hompy/${hompy.id}?tab=guestbook`);
}

async function handleGuestbookDelete(req, res) {
  const body = await readJson(req);
  const viewer = resolveUser(req);
  const entryId = parseInt(body.id, 10);
  const hompyId = body.hompy_id;
  if (!viewer || !hompyId || !Number.isInteger(entryId)) {
    return sendJson(res, 400, { error: 'bad request' });
  }
  const d = db.getDb();
  const entry = d.prepare('SELECT * FROM guestbook WHERE id = ?').get(entryId);
  const hompy = d.prepare('SELECT id FROM users WHERE id = ?').get(hompyId);
  const deletable =
    entry &&
    hompy &&
    entry.hompy_id === hompy.id &&
    (entry.author_id === viewer.id || entry.author_id === hompy.id);
  if (deletable) {
    d.prepare('DELETE FROM guestbook WHERE id = ?').run(entryId);
  }
  sendJson(res, 200, { ok: true });
}

async function handleDiaryWrite(req, res) {
  const body = await readJson(req);
  const viewer = resolveUser(req);
  const hompy = body.hompy_id && db.getDb().prepare('SELECT id FROM users WHERE id = ?').get(body.hompy_id);
  if (!viewer || !hompy) {
    return sendJson(res, 401, { error: '로그인이 필요합니다.' });
  }
  if (hompy.id !== viewer.id) {
    return sendJson(res, 403, { error: '본인의 미니홈피에만 작성할 수 있습니다.' });
  }
  const result = content.writeDiary(hompy.id, { title: body.title, body: body.body, date: body.date, visibility: body.visibility });
  if (result.error) {
    return sendJson(res, 400, { error: result.error });
  }
  return sendJson(res, 200, { ok: true, id: Number(result.id) });
}

async function handleDiaryDelete(req, res) {
  const body = await readJson(req);
  const viewer = resolveUser(req);
  const hompyId = body.hompy_id;
  if (!viewer || !hompyId) {
    return sendJson(res, 401, { error: '로그인이 필요합니다.' });
  }
  if (content.deleteDiary(hompyId, Number(body.id), viewer.id)) {
    return sendJson(res, 200, { ok: true });
  }
  return sendJson(res, 403, { error: '삭제할 수 없습니다.' });
}

async function handleBoardWrite(req, res) {
  const body = await readJson(req);
  const viewer = resolveUser(req);
  const hompy = body.hompy_id && db.getDb().prepare('SELECT id FROM users WHERE id = ?').get(body.hompy_id);
  if (!viewer || !hompy) {
    return sendJson(res, 401, { error: '로그인이 필요합니다.' });
  }
  if (hompy.id !== viewer.id) {
    return sendJson(res, 403, { error: '본인의 미니홈피에만 작성할 수 있습니다.' });
  }
  const result = content.writeBoard(hompy.id, { title: body.title, body: body.body });
  if (result.error) {
    return sendJson(res, 400, { error: result.error });
  }
  return sendJson(res, 200, { ok: true, id: Number(result.id) });
}

async function handleBoardDelete(req, res) {
  const body = await readJson(req);
  const viewer = resolveUser(req);
  const hompyId = body.hompy_id;
  if (!viewer || !hompyId) {
    return sendJson(res, 401, { error: '로그인이 필요합니다.' });
  }
  if (content.deleteBoard(hompyId, Number(body.id), viewer.id)) {
    return sendJson(res, 200, { ok: true });
  }
  return sendJson(res, 403, { error: '삭제할 수 없습니다.' });
}

async function handlePhotoWrite(req, res) {
  const body = await readJson(req);
  const viewer = resolveUser(req);
  const hompy = body.hompy_id && db.getDb().prepare('SELECT id FROM users WHERE id = ?').get(body.hompy_id);
  if (!viewer || !hompy) {
    return sendJson(res, 401, { error: '로그인이 필요합니다.' });
  }
  if (hompy.id !== viewer.id) {
    return sendJson(res, 403, { error: '본인의 미니홈피에만 작성할 수 있습니다.' });
  }
  const buf = Buffer.isBuffer(body.data) ? body.data : Buffer.from(String(body.data || ''), 'base64');
  const result = content.writePhoto(hompy.id, { title: body.title, buffer: buf });
  if (result.error) {
    return sendJson(res, 400, { error: result.error });
  }
  return sendJson(res, 200, { ok: true, id: Number(result.id) });
}

async function handlePhotoDelete(req, res) {
  const body = await readJson(req);
  const viewer = resolveUser(req);
  const hompyId = body.hompy_id;
  if (!viewer || !hompyId) {
    return sendJson(res, 401, { error: '로그인이 필요합니다.' });
  }
  if (content.deletePhoto(hompyId, Number(body.id), viewer.id)) {
    return sendJson(res, 200, { ok: true });
  }
  return sendJson(res, 403, { error: '삭제할 수 없습니다.' });
}

function handlePhotoFile(req, res, query) {
  const hompyId = query.hompy_id;
  const f = Number(query.f);
  if (!hompyId || !Number.isInteger(f)) {
    sendText(res, 404, 'not found');
    return;
  }
  const viewer = resolveUser(req);
  const row = content.getPhoto(hompyId, f);
  if (!row) {
    sendText(res, 404, 'not found');
    return;
  }
  if (!viewer || viewer.id !== hompyId) {
    sendText(res, 403, 'forbidden');
    return;
  }
  const fp = content.photoFilePath(row);
  if (!fp || !fs.existsSync(fp)) {
    sendText(res, 404, 'not found');
    return;
  }
  res.writeHead(200, {
    'Content-Type': row.content_type || 'application/octet-stream',
    'Content-Length': fs.statSync(fp).size,
    'Cache-Control': 'no-cache',
  });
  try {
    fs.createReadStream(fp).pipe(res);
  } catch {
    res.destroy();
  }
}

async function handleIlchonApply(req, res) {
  const body = await readJson(req);
  const viewer = resolveUser(req);
  const hompy = body.hompy_id && db.getDb().prepare('SELECT id FROM users WHERE id = ?').get(body.hompy_id);
  if (!viewer || !hompy) {
    return sendJson(res, 401, { error: '로그인이 필요합니다.' });
  }
  const result = ilchon.apply(db.getDb(), { viewerId: viewer.id, hompyId: hompy.id, message: body.message, fromName: body.from_name, toName: body.to_name });
  if (result.error) {
    return sendJson(res, 400, { error: result.error });
  }
  return sendJson(res, 200, { ok: true });
}

async function handleIlchonAccept(req, res) {
  const body = await readJson(req);
  const viewer = resolveUser(req);
  if (!viewer) {
    return sendJson(res, 401, { error: '로그인이 필요합니다.' });
  }
  const result = ilchon.accept(db.getDb(), { viewerId: viewer.id, requestId: body.id });
  if (result.error) {
    return sendJson(res, result.status, { error: result.error });
  }
  return sendJson(res, 200, { ok: true });
}

async function handleIlchonReject(req, res) {
  const body = await readJson(req);
  const viewer = resolveUser(req);
  if (!viewer) {
    return sendJson(res, 401, { error: '로그인이 필요합니다.' });
  }
  const result = ilchon.reject(db.getDb(), { viewerId: viewer.id, requestId: body.id });
  if (result.error) {
    return sendJson(res, result.status, { error: result.error });
  }
  return sendJson(res, 200, { ok: true });
}

function handleIlchonPage(req, res) {
  const viewer = resolveUser(req);
  if (!viewer) {
    redirect(res, '/');
    return;
  }
  const d = db.getDb();
  const requests = ilchon.getReceivedRequests(d, viewer.id);
  const incoming = requests.map((r) => {
    const applicant = d.prepare('SELECT id FROM users WHERE id = ?').get(r.from_id);
    return { ...r, applicant: applicant ? applicant.id : null };
  });
  const friends = ilchon.getIlchonList(d, viewer.id);
  sendHtml(res, 200, render.renderIlchonPage({ user: viewer, incoming, friends }));
}

// ---------- dispatcher -----------------------------------------------------

function dispatch(req, res) {
  const started = Date.now();
  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname || '/';

  const finish = () => {
    const status = res.statusCode;
    const ms = Date.now() - started;
    console.log(
      `${new Date().toISOString()} ${req.method} ${pathname} ${status} ${ms}ms`
    );
  };
  res.once('finish', finish);

  // GET /healthz — liveness with a real DB access.
  if (req.method === 'GET' && pathname === '/healthz') {
    db.getDb().prepare('SELECT 1').get();
    sendText(res, 200, 'ok');
    return;
  }

  switch (true) {
    case req.method === 'GET' && pathname === '/':
      {
        const user = resolveUser(req);
        const ilchonCount = user ? ilchon.getReceivedRequestCount(db.getDb(), user.id) : 0;
        sendHtml(res, 200, render.renderMain({ user, ilchonCount }));
      }
      return;
    case req.method === 'GET' && pathname === '/signup':
      if (resolveUser(req)) {
        redirect(res, '/');
      } else {
        sendHtml(res, 200, render.renderSignup({ error: null }));
      }
      return;
    case req.method === 'GET' && /^\/hompy\//.test(pathname):
      handleHompy(req, res, pathname);
      return;
    case req.method === 'POST' && pathname === '/login':
      handleLogin(req, res);
      return;
    case req.method === 'POST' && pathname === '/signup':
      handleSignup(req, res);
      return;
    case req.method === 'POST' && pathname === '/logout':
      handleLogout(req, res);
      return;
    case req.method === 'POST' && pathname === '/api/guestbook':
      handleGuestbookWrite(req, res);
      return;
    case req.method === 'POST' && pathname === '/api/guestbook/delete':
      handleGuestbookDelete(req, res);
      return;
    case req.method === 'POST' && pathname === '/api/diary':
      handleDiaryWrite(req, res);
      return;
    case req.method === 'POST' && pathname === '/api/diary/delete':
      handleDiaryDelete(req, res);
      return;
    case req.method === 'POST' && pathname === '/api/photo':
      handlePhotoWrite(req, res);
      return;
    case req.method === 'POST' && pathname === '/api/photo/delete':
      handlePhotoDelete(req, res);
      return;
    case req.method === 'POST' && pathname === '/api/board':
      handleBoardWrite(req, res);
      return;
    case req.method === 'POST' && pathname === '/api/board/delete':
      handleBoardDelete(req, res);
      return;
    case req.method === 'GET' && pathname === '/api/photo/file':
      handlePhotoFile(req, res, parsed.query);
      return;
    case req.method === 'GET' && pathname === '/ilchon':
      handleIlchonPage(req, res);
      return;
    case req.method === 'POST' && pathname === '/api/ilchon/apply':
      handleIlchonApply(req, res);
      return;
    case req.method === 'POST' && pathname === '/api/ilchon/accept':
      handleIlchonAccept(req, res);
      return;
    case req.method === 'POST' && pathname === '/api/ilchon/reject':
      handleIlchonReject(req, res);
      return;
    default:
      sendHtml(res, 404, '<html lang="ko"><head><meta charset="utf-8"><title>404</title></head>' +
        '<body style="font-family:sans-serif;text-align:center;padding-top:80px;">404</body></html>');
  }
}

function start() {
  db.initDb(config.DB_PATH);
  const server = http.createServer((req, res) => {
    Promise.resolve(dispatch(req, res)).catch((err) => {
      console.error(err);
      if (!res.headersSent) sendText(res, 500, 'internal error');
      else res.end();
    });
  });
  server.listen(config.PORT, () => {
    console.log(`짭이월드 running at http://localhost:${config.PORT}`);
    console.log(`DATA_DIR=${config.DATA_DIR}`);
  });
  return server;
}

module.exports = { start };

if (require.main === module) {
  start();
}
