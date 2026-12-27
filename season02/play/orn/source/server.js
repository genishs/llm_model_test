'use strict';

const http = require('http');
const crypto = require('crypto');
const { openDB } = require('./db');
const auth = require('./auth');
const pages = require('./pages');
const tabs = require('./tabs');
const view = require('./view');
const ilchon = require('./ilchon');
const security = require('./security');

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || './data';
const SESSION_COOKIE = auth.SESSION_COOKIE;

const db = openDB(DATA_DIR);

ilchon.setUiDb(db);

// ---------- 일촌 핸들러 ----------
async function handleIlchonApply(req, res, finish) {
  const me = await loadSessionUser(req);
  if (!me) return finish(401, '로그인이 필요합니다');
  const form = JSON.parse(await readBody(req) || '{}');
  const target = (form.target || '').trim().toLowerCase();
  const message = String(form.message != null ? form.message : (form.message2 || '')).slice(0, 100);
  const fromName = String(form.fromName != null ? form.fromName : (form.from || '')).trim();
  const toName = String(form.toName != null ? form.toName : (form.to || '')).trim();

  if (target === me.id) return finish(400, '자기 자신에는 신청할 수 없습니다');
  const targetUser = db.prepare('SELECT id FROM users WHERE id = ?').get(target);
  if (!targetUser) return finish(400, '없는 사용자입니다');
  if (ilchon.isIlchon(db, me.id, target)) return finish(400, '이미 일촌 관계입니다');
  if (ilchon.hasPendingBetween(db, me.id, target)) return finish(400, '이미 신청이 가 있습니다');
  if (fromName.length < 1 || fromName.length > 10) return finish(400, '상대를 부름 이름은 1~10자입니다');
  if (toName.length < 1 || toName.length > 10) return finish(400, '내가 부름 이름은 1~10자입니다');

  const now = view.seoulNow().datetime;
  try {
    db.prepare('INSERT INTO ilchon (from_id, to_id, from_name, to_name, message, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(me.id, target, fromName, toName, message, 'pending', now, now);
  } catch (e) {
    return finish(400, '이미 신청이 가 있거나 처리할 수 없습니다');
  }
  return finish(200, JSON.stringify({ ok: true }));
}

async function handleIlchonManage(req, res, finish) {
  const me = await loadSessionUser(req);
  if (!me) return finish(302, '/', 'text/plain');
  const url2 = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const target = url2.searchParams.get('target');
  let incomingCount = 0;
  let received = [];
  if (target && target === me.id) {
    received = ilchon.myReceivedAll(db, me.id).map(r => {
      const fromUser = db.prepare('SELECT nickname FROM users WHERE id = ?').get(r.from_id);
      return { ...r, from_nickname: fromUser ? fromUser.nickname : r.from_id };
    });
    incomingCount = received.filter(r => r.status === 'pending').length;
  }
  const ilchons = ilchon.myIlchons(db, me.id);
  const html = ilchon.renderIlchonManage(me, me, received, ilchons, incomingCount, target);
  return finish(200, html);
}

async function handleIlchonAccept(req, res, finish, idStr) {
  const me = await loadSessionUser(req);
  if (!me) return finish(401, '로그인이 필요합니다');
  const id = Number(idStr);
  if (!Number.isInteger(id)) return finish(400, '잘못된 요청입니다');
  const rec = db.prepare('SELECT * FROM ilchon WHERE id = ? AND to_id = ?').get(id, me.id);
  if (!rec) return finish(404, '신청을 찾을 수 없습니다');
  if (rec.status !== 'pending') return finish(400, '처리할 수 없는 신청입니다');
  const now = view.seoulNow().datetime;
  try {
    db.exec('BEGIN');
    db.prepare('UPDATE ilchon SET status = ?, updated_at = ? WHERE id = ?').run('accepted', now, id);
    db.prepare("UPDATE ilchon SET status = 'accepted', updated_at = ? WHERE from_id = ? AND to_id = ? AND status = 'pending'").run(now, rec.to_id, rec.from_id);
    db.exec('COMMIT');
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch (_) {}
    return finish(400, '처리할 수 없습니다');
  }
  return finish(200, JSON.stringify({ ok: true }));
}

async function handleIlchonReject(req, res, finish, idStr) {
  const me = await loadSessionUser(req);
  if (!me) return finish(401, '로그인이 필요합니다');
  const id = Number(idStr);
  if (!Number.isInteger(id)) return finish(400, '잘못된 요청입니다');
  const rec = db.prepare('SELECT * FROM ilchon WHERE id = ? AND to_id = ?').get(id, me.id);
  if (!rec) return finish(404, '신청을 찾을 수 없습니다');
  db.prepare('DELETE FROM ilchon WHERE id = ?').run(id);
  return finish(200, JSON.stringify({ ok: true }));
}


// ---------- 유틸 ----------
function send(res, code, body, contentType = 'text/html; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': contentType });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 1e6) { reject(new Error('too large')); req.destroy(); return; }
      data += c;
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function readBodyBuf(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 5e6) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(Buffer.from(c));
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function urlDecode(s) {
  try { return decodeURIComponent(s); } catch { return s; }
}

function formParse(body) {
  const out = {};
  if (!body) return out;
  for (const part of body.split('&')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = urlDecode(part.slice(0, idx));
    const v = urlDecode(part.slice(idx + 1));
    out[k] = v;
  }
  return out;
}

// multipart/form-data 파서 (파일 업로드용). body는 Buffer여야 함.
function multipartParse(buf, boundary) {
  const out = {};
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  const delim = Buffer.from('--' + boundary);
  const parts = [];
  let idx = 0;
  while (idx <= b.length - delim.length) {
    const found = b.indexOf(delim, idx);
    if (found === -1) break;
    parts.push(b.slice(idx, found));
    idx = found + delim.length;
  }
  for (const part of parts) {
    if (part.length === 0) continue;
    const headerEnd = part.indexOf(Buffer.from('\r\n\r\n'));
    if (headerEnd === -1) continue;
    const header = part.slice(0, headerEnd).toString('latin1');
    if (header.startsWith('--')) continue;
    const nameMatch = header.match(/name="([^"]+)"/);
    if (!nameMatch) continue;
    const name = nameMatch[1];
    let value = part.slice(headerEnd + 4);
    if (value.slice(-2).toString('latin1') === '\r\n') value = value.slice(0, -2);
    const filenameMatch = header.match(/filename="([^"]+)"/);
    if (filenameMatch) {
      out[name] = { filename: filenameMatch[1], data: value };
    } else {
      out[name] = value.toString('utf8');
    }
  }
  return out;
}

// ---------- 세션 ----------
function getSessionToken(req) {
  return auth.parseCookies(req.headers.cookie)[SESSION_COOKIE] || null;
}

async function loadSessionUser(req) {
  const token = getSessionToken(req);
  if (!token) return null;
  const userRow = db.prepare(
    'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?'
  ).get(token);
  if (!userRow) return null;
  return userRow;
}

function createSession(userId) {
  const token = auth.newSessionToken();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?,?,?)').run(token, userId, now);
  return token;
}

function destroySession(token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

// ---------- 방문자 수 ----------
function seoulDateStr() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).replace(/-/g, '.');
}

// 오늘 방문자수(TODAY) + 누적(TOTAL) 계산. me가 이 홈피를 열 때 본인 방문은 세지 않는다.
function updateVisitStats(hompyId, me) {
  const todayStr = seoulDateStr();
  let today = 0;
  const todayRow = db.prepare('SELECT COUNT(*) AS c FROM visits WHERE hompy_id = ? AND visit_date = ?').get(hompyId, todayStr);
  today = todayRow.c;

  // 주인 본인 방문은 세지 않는다.
  if (me && me.id !== hompyId) {
    const already = db.prepare('SELECT 1 FROM visits WHERE hompy_id=? AND visitor_id=? AND visit_date=?').get(hompyId, me.id, todayStr);
    if (!already) {
      db.prepare('INSERT OR IGNORE INTO visits (hompy_id, visitor_id, visit_date) VALUES (?,?,?)').run(hompyId, me.id, todayStr);
      today += 1;
      db.prepare('UPDATE users SET total_visits = total_visits + 1 WHERE id = ?').run(hompyId);
    }
  }
  const user = db.prepare('SELECT total_visits AS total FROM users WHERE id = ?').get(hompyId);
  return { today, total: user.total };
}

function getRecentGuestbook(hompyId, limit = 4) {
  return db.prepare('SELECT body, author_nickname, created_at FROM guestbook WHERE hompy_id = ? ORDER BY id DESC LIMIT ?').all(hompyId, limit);
}

// ---------- 라우트 ----------
async function handle(req, res) {
  const t0 = Date.now();
  let url;
  try { url = new URL(req.url, `http://${req.headers.host || 'localhost'}`); }
  catch { return finish(400, 'bad url'); }
  const method = req.method;
  const pathname = url.pathname;

  async function finish(code, body, contentType) {
    if (code === 302) {
      if (!res.headersSent) res.writeHead(302, { Location: body });
      if (!res.writableEnded) res.end();
    } else {
      send(res, code, body, contentType);
    }
    logRequest(method, pathname, code, Date.now() - t0);
  }

  try {
    // health check
    if (pathname === '/healthz' && method === 'GET') {
      const row = db.prepare('SELECT COUNT(*) AS c FROM users').get();
      return finish(200, 'ok ' + row.c);
    }

    const me = await loadSessionUser(req);

    // CSRF Origin 검사: 인증이 필요한 변경 요청(POST/PUT/PATCH/DELETE)은 Origin이 동일 소스일 것.
    // (GET/healthz는 제외. Origin이 없고 host와 다르면 403)
    if (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') {
      const origin = req.headers.origin;
      if (origin) {
        let host = req.headers.host || 'localhost';
        let sameOrigin = false;
        try {
          sameOrigin = new URL(origin).host.toLowerCase() === host.toLowerCase();
        } catch {
          sameOrigin = false;
        }
        if (!sameOrigin) {
          return finish(403, 'CSRF 검사 실패');
        }
      }
    }

    if (pathname === '/' && method === 'GET') {
      return finish(200, pages.renderMain({ me }));
    }

    if (pathname === '/signup' && method === 'GET') {
      return me ? finish(302, '/', 'text/plain') : finish(200, pages.renderSignup({}));
    }
    if (pathname === '/signup' && method === 'POST') {
      return handleSignup(req, res, finish);
    }

    if (pathname === '/login' && method === 'POST') {
      return handleLogin(req, res, finish);
    }
    if (pathname === '/logout' && (method === 'GET' || method === 'POST')) {
      const tok = getSessionToken(req);
      destroySession(tok);
      return finish(302, '/');
    }

    // ---------- 일촌 (v3) ----------
    if (pathname === '/ilchon' && method === 'GET') {
      return handleIlchonManage(req, res, finish);
    }
    if (pathname === '/ilchon/apply' && method === 'POST') {
      return handleIlchonApply(req, res, finish);
    }
    if (pathname.match(/^\/ilchon\/accept\/(\d+)$/)) {
      const m = pathname.match(/^\/ilchon\/accept\/(\d+)$/);
      return handleIlchonAccept(req, res, finish, m[1]);
    }
    if (pathname.match(/^\/ilchon\/reject\/(\d+)$/)) {
      const m = pathname.match(/^\/ilchon\/reject\/(\d+)$/);
      return handleIlchonReject(req, res, finish, m[1]);
    }

    // 미니홈피 (사진 업로드: multipart/form-data)
    const pu = pathname.match(/^\/hompy\/([a-z0-9_]{4,16})\/photo$/);
    const puD = pathname.match(/^\/hompy\/([a-z0-9_]{4,16})\/photo\/(\d+)$/);
    if (pu && method === 'POST') {
      return handlePhotoUpload(req, res, finish, pu[1]);
    }
    if (puD && method === 'DELETE') {
      return handleDelete(req, res, finish, puD[1], puD[2], 'photo');
    }

    // 미니홈피
    const m = pathname.match(/^\/hompy\/([a-z0-9_]{4,16})$/);
    const gm = pathname.match(/^\/hompy\/([a-z0-9_]{4,16})\/guestbook$/);
    const dm = pathname.match(/^\/hompy\/([a-z0-9_]{4,16})\/guestbook\/(\d+)$/);
    const di = pathname.match(/^\/hompy\/([a-z0-9_]{4,16})\/diary$/);
    const diD = pathname.match(/^\/hompy\/([a-z0-9_]{4,16})\/diary\/(\d+)$/);
    const bi = pathname.match(/^\/hompy\/([a-z0-9_]{4,16})\/board$/);
    const biD = pathname.match(/^\/hompy\/([a-z0-9_]{4,16})\/board\/(\d+)$/);

    if (gm && method === 'POST') {
      return handleGuestbookWrite(req, res, finish, gm[1]);
    }
    if (di && method === 'POST') {
      return handleDiaryWrite(req, res, finish, di[1]);
    }
    if (bi && method === 'POST') {
      return handleBoardWrite(req, res, finish, bi[1]);
    }
    if (diD && method === 'DELETE') {
      return handleDelete(req, res, finish, diD[1], diD[2], 'diary');
    }
    if (biD && method === 'DELETE') {
      return handleDelete(req, res, finish, biD[1], biD[2], 'board');
    }
    if (dm && method === 'DELETE') {
      return handleGuestbookDeleteReq(req, res, finish, dm[1], dm[2]);
    }

    if (m && (method === 'GET')) {
      const hompyId = m[1];
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(hompyId);
      if (!user) return finish(404, '없는 미니홈피입니다');
      if (!me) return finish(302, '/', 'text/plain');

      const counts = updateVisitStats(hompyId, me);
      const tab = url.searchParams.get('tab') || 'home';
      const page = Math.max(1, Number(url.searchParams.get('page') || 1));
      const detailId = url.searchParams.get('detail');

      let bodyHtml;
      if (tab === 'home') {
        bodyHtml = tabs.homeBody(user, {
          guestbook: getRecentGuestbook(hompyId),
          diary: getRecentDiary(hompyId, me.id),
          photo: getRecentPhoto(hompyId),
          board: getRecentBoard(hompyId),
        });
      } else if (tab === 'profile') {
        bodyHtml = tabs.profileBody(user);
      } else if (tab === 'guestbook') {
        const per = 10;
        const total = db.prepare('SELECT COUNT(*) AS c FROM guestbook WHERE hompy_id=?').get(hompyId).c;
        const totalPages = Math.max(1, Math.ceil(total / per));
        const p = Math.min(page, totalPages);
        const posts = db.prepare(
          'SELECT id, author_nickname, body, created_at FROM guestbook WHERE hompy_id=? ORDER BY id DESC LIMIT ? OFFSET ?'
        ).all(hompyId, per, (p - 1) * per);
        bodyHtml = tabs.guestbookBody({ user, me, page: p, totalPages, posts });
      } else if (tab === 'diary') {
        if (detailId) {
          const entry = db.prepare('SELECT * FROM diary WHERE id=? AND hompy_id=?').get(detailId, hompyId);
          if (!entry) return finish(404, '글을 찾을 수 없습니다');
          const acc = ilchon.checkDiaryAccess(db, entry, me.id, hompyId);
          if (!acc.present) return finish(404, '글을 찾을 수 없습니다');
          if (!acc.allowed) return finish(403, '글을 볼 권한이 없습니다');
          bodyHtml = tabs.diaryDetailBody({ user, me, entry });
        } else {
          const allEntries = db.prepare('SELECT * FROM diary WHERE hompy_id=? ORDER BY id DESC').all(hompyId);
          const entries = allEntries.filter(e => ilchon.checkDiaryAccess(db, e, me.id, hompyId).allowed);
          bodyHtml = tabs.diaryListBody({ user, me, entries });
        }
      } else if (tab === 'photo') {
        if (detailId) {
          const entry = db.prepare('SELECT * FROM photo WHERE id=? AND hompy_id=?').get(detailId, hompyId);
          if (entry) entry.bytes = Buffer.from(entry.bytes);
          bodyHtml = tabs.photoDetailBody({ user, me, entry });
        } else {
          const entries = db.prepare('SELECT id, hompy_id, title, mime, width, height, created_at, saved_as FROM photo WHERE hompy_id=? ORDER BY id DESC').all(hompyId);
          bodyHtml = tabs.photoListBody({ user, me, entries });
        }
      } else if (tab === 'board') {
        if (detailId) {
          const entry = db.prepare('SELECT * FROM board WHERE id=? AND hompy_id=?').get(detailId, hompyId);
          bodyHtml = tabs.boardDetailBody({ user, me, entry });
        } else {
          const entries = db.prepare('SELECT * FROM board WHERE hompy_id=? ORDER BY id DESC').all(hompyId);
          bodyHtml = tabs.boardListBody({ user, me, entries });
        }
      } else {
        const labels = { diary: '다이어리', photo: '사진첩', board: '게시판' };
        bodyHtml = tabs.readyBody(labels[tab] || '준비 중');
      }

      const html = view.renderHompy({ user, tab, bodyHtml, counts, me });
      const patched = html.replace('/hompy/<HOMPY>/guestbook/', `/hompy/${hompyId}/guestbook/`)
        .replace('/hompy/<HOMPY>/diary/', `/hompy/${hompyId}/diary/`)
        .replace('/hompy/<HOMPY>/photo/', `/hompy/${hompyId}/photo/`)
        .replace('/hompy/<HOMPY>/board/', `/hompy/${hompyId}/board/`)
        .replace(/<HOMPY>/g, hompyId);
      return finish(200, patched);
    }

    return finish(404, '찾을 수 없습니다');
  } catch (err) {
    console.error('ERROR', err && err.stack ? err.stack : err);
    return finish(500, '서버 오류가 발생했습니다');
  }
}

// ---------- 핸들러 ----------
async function handleSignup(req, res, finish) {
  const form = formParse(await readBody(req));
  const id = (form.id || '').trim().toLowerCase();
  const password = form.password || '';
  const password2 = form.password2 || '';
  const nickname = (form.nickname || '').trim();

  const idRe = /^[a-z0-9_]{4,16}$/;
  if (!idRe.test(id)) return finish(400, '아이디는 소문자·숫자·밑줄 4~16자입니다');
  if (password.length < 8) return finish(400, '비밀번호는 8자 이상이어야 합니다');
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) return finish(400, '비밀번호는 영문과 숫자를 각각 1자 이상 포함해야 합니다');
  if (password !== password2) return finish(400, '비밀번호가 일치하지 않습니다');
  if (nickname.length < 2 || nickname.length > 10) return finish(400, '닉네임은 2~10자입니다');

  const exists = db.prepare('SELECT 1 FROM users WHERE id = ?').get(id);
  if (exists) return finish(400, '이미 사용 중인 아이디입니다');

  const { hash, salt } = auth.hashPassword(password);
  const now = new Date().toISOString().slice(0, 10) + ' 00:00';
  db.prepare(
    'INSERT INTO users (id, nickname, password_hash, salt, profile_text, mood, mood_text, total_visits, created_at) VALUES (?,?,?,?,?,?,?,?,?)'
  ).run(id, nickname, hash, salt, '안녕하세요!', '평온', '', 0, now);

  const token = createSession(id);
  res.writeHead(302, { Location: '/', 'Set-Cookie': `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/` });
  res.end();
  logRequest(method, pathname, 302, Date.now() - t0);
}

async function handleLogin(req, res, finish) {
  const now = Date.now();
  const ip = (req.socket && req.socket.remoteAddress) || '';
  const form = formParse(await readBody(req));
  const id = (form.id || '').trim().toLowerCase();
  const password = form.password || '';
  if (!id || !password) return finish(401, auth.COMMON_FAIL);

  // IP별 로그인 속도제한 (1분간 LOGIN_RATE_LIMIT회 초과 시 429)
  if (security.checkRateLimit(db, ip, now)) {
    return finish(429, '요청이 너무 많습니다. 잠시 후 다시 시도해주세요');
  }

  // 계정 잠금 상태 확인 (5회 연속 실패 시 5분간 잠금). 잠금 기간 중에는 올바른 비밀번호도 거부.
  const lock = security.checkAccountLock(db, id, now);
  if (lock.locked) {
    return finish(429, `보안상 잠시 후 다시 시도해주세요 (${lock.retryAfterSec}초 후)`);
  }

  const user = auth.login(db, id, password);
  if (!user) {
    security.recordAccountFail(db, id, now);
    return finish(401, auth.COMMON_FAIL);
  }
  security.clearAccountFail(db, id, now);

  // 세션 재발급: 이전 세션 폐기 후 새 토큰 발급
  destroySession(getSessionToken(req));
  const token = createSession(user.id);
  res.writeHead(302, { Location: '/', 'Set-Cookie': `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/` });
  res.end();
  logRequest(req.method, '/login', 302, Date.now() - Date.now());
}

async function handleGuestbookWrite(req, res, finish, hompyId) {
  const me = await loadSessionUser(req);
  if (!me) return finish(401, '로그인이 필요합니다');

  const form = formParse(await readBody(req));
  const body = form.body || '';
  if (body.trim() === '') return finish(400, '방명록 내용을 입력해주세요');
  if (body.length > 500) return finish(400, '방명록은 500자까지 입력할 수 있습니다');

  const user = db.prepare('SELECT nickname FROM users WHERE id = ?').get(me.id);
  db.prepare(
    'INSERT INTO guestbook (hompy_id, author_id, author_nickname, body, created_at) VALUES (?,?,?,?,?)'
  ).run(hompyId, me.id, user ? user.nickname : me.id, body, view.seoulNow().datetime);

  res.writeHead(302, { Location: `/hompy/${hompyId}?tab=guestbook` });
  res.end();
  logRequest(req.method, `/hompy/${hompyId}?tab=guestbook`, 302, 0);
}

async function finishDelete(res, finish, hompyId, id, me) {
  if (!me) return finish(401, '로그인이 필요합니다');
  const rec = db.prepare('SELECT * FROM guestbook WHERE id = ? AND hompy_id = ?').get(id, hompyId);
  if (!rec) return finish(404, '방명록을 찾을 수 없습니다');
  if (rec.author_id !== me.id && hompyId !== me.id) return finish(403, '삭제할 권한이 없습니다');
  db.prepare('DELETE FROM guestbook WHERE id = ?').run(id);
  return finish(200, 'ok');
}

// guestbook delete는 DELETE 메서드에서 req를 직접 받으므로 별도 처리
async function handleGuestbookDeleteReq(req, res, finish, hompyId, idStr) {
  const me = await loadSessionUser(req);
  return finishDelete(res, finish, hompyId, Number(idStr), me);
}

// ---------- v2 컨텐츠 헬퍼 ----------
function getRecentDiary(hompyId, meId, limit = 4) {
  const all = db.prepare('SELECT id, ddate, title, visibility FROM diary WHERE hompy_id = ? ORDER BY id DESC').all(hompyId);
  const visible = all.filter(e => ilchon.checkDiaryAccess(db, e, meId, hompyId).allowed);
  return visible.slice(0, limit).map(e => ({ id: e.id, ddate: e.ddate, title: e.title }));
}
function getRecentPhoto(hompyId, limit = 4) {
  return db.prepare('SELECT id, title, created_at, width, height FROM photo WHERE hompy_id = ? ORDER BY id DESC LIMIT ?').all(hompyId, limit);
}
function getRecentBoard(hompyId, limit = 4) {
  return db.prepare('SELECT id, title, created_at FROM board WHERE hompy_id = ? ORDER BY id DESC LIMIT ?').all(hompyId, limit);
}

async function handleDiaryWrite(req, res, finish, hompyId) {
  const me = await loadSessionUser(req);
  if (!me) return finish(401, '로그인이 필요합니다');
  if (hompyId !== me.id) return finish(403, '나만의 미니홈피에만 쓸 수 있습니다');

  const form = formParse(await readBody(req));
  const ddate = (form.ddate || seoulDateStr()).slice(0, 10);
  const title = (form.title || '').trim();
  const body = (form.body || '').trim();
  if (!title) return finish(400, '제목을 입력해주세요');
  if (title.length > 50) return finish(400, '제목은 50자까지 입력할 수 있습니다');
  if (!body) return finish(400, '본문을 입력해주세요');
  if (body.length > 5000) return finish(400, '본문은 5000자까지 입력할 수 있습니다');

  let visibility = (form.visibility || '전체').trim();
  if (visibility !== '전체' && visibility !== '일촌' && visibility !== '비공개') visibility = '전체';

  db.prepare(
    'INSERT INTO diary (hompy_id, ddate, title, body, visibility, created_at) VALUES (?,?,?,?,?,?)'
  ).run(hompyId, ddate, title, body, visibility, view.seoulNow().datetime);

  return finish(302, `/hompy/${hompyId}?tab=diary`);
}

async function handleBoardWrite(req, res, finish, hompyId) {
  const me = await loadSessionUser(req);
  if (!me) return finish(401, '로그인이 필요합니다');
  if (hompyId !== me.id) return finish(403, '나만의 미니홈피에만 쓸 수 있습니다');

  const form = formParse(await readBody(req));
  const title = (form.title || '').trim();
  const body = (form.body || '').trim();
  if (!title) return finish(400, '제목을 입력해주세요');
  if (title.length > 50) return finish(400, '제목은 50자까지 입력할 수 있습니다');
  if (!body) return finish(400, '본문을 입력해주세요');
  if (body.length > 3000) return finish(400, '본문은 3000자까지 입력할 수 있습니다');

  db.prepare(
    'INSERT INTO board (hompy_id, title, body, created_at) VALUES (?,?,?,?)'
  ).run(hompyId, title, body, view.seoulNow().datetime);

  return finish(302, `/hompy/${hompyId}?tab=board`);
}

async function handleDelete(req, res, finish, hompyId, idStr, kind) {
  const me = await loadSessionUser(req);
  if (!me) return finish(401, '로그인이 필요합니다');
  const id = Number(idStr);
  if (!Number.isInteger(id)) return finish(400, '잘못된 요청입니다');
  const rec = db.prepare(`SELECT * FROM ${kind} WHERE id = ? AND hompy_id = ?`).get(id, hompyId);
  if (!rec) return finish(404, '글을 찾을 수 없습니다');
  if (rec.hompy_id !== me.id && hompyId !== me.id) return finish(403, '삭제할 권한이 없습니다');
  db.prepare(`DELETE FROM ${kind} WHERE id = ?`).run(id);
  return finish(200, 'ok');
}

async function handlePhotoUpload(req, res, finish, hompyId) {
  const me = await loadSessionUser(req);
  if (!me) return finish(401, '로그인이 필요합니다');
  if (hompyId !== me.id) return finish(403, '나만의 미니홈피에만 올릴 수 있습니다');

  const bodyBuf = await readBodyBuf(req);
  const boundaryMatch = (req.headers['content-type'] || '').match(/boundary=(.+?)(?:;|$)/);
  const form = boundaryMatch ? multipartParse(bodyBuf, boundaryMatch[1]) : formParse(bodyBuf.toString('utf8'));
  const title = (form.title || '').trim() || '사진';
  if (title.length > 30) return finish(400, '제목은 30자까지 입력할 수 있습니다');
  const raw = form.file && form.file.data;
  if (!raw) return finish(400, '사진을 선택해주세요');

  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const jpegSig = Buffer.from([0xff, 0xd8, 0xff]);
  let mime = null;
  let width = 0, height = 0;
  if (pngSig.equals(raw.slice(0, 8))) {
    mime = 'image/png';
    const w = raw.readUInt32BE(16), h = raw.readUInt32BE(20);
    if (w > 0 && h > 0) { width = w; height = h; }
  } else if (jpegSig.equals(raw.slice(0, 3))) {
    mime = 'image/jpeg';
    const meta = parseJpegMeta(raw);
    if (meta) { width = meta.w; height = meta.h; }
  }
  if (!mime) return finish(400, 'PNG 또는 JPEG 파일만 업로드할 수 있습니다');
  if (raw.length > 200 * 1024) return finish(400, '200KB 이하의 파일만 업로드할 수 있습니다');
  if (width <= 0 || height <= 0) { width = 1; height = 1; }

  const ext = mime === 'image/png' ? 'png' : 'jpeg';
  const savedAs = `photo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
  db.prepare(
    'INSERT INTO photo (hompy_id, title, mime, width, height, bytes, saved_as, created_at) VALUES (?,?,?,?,?,?,?,?)'
  ).run(hompyId, title, mime, width, height, Buffer.from(raw), savedAs, view.seoulNow().datetime);

  return finish(302, `/hompy/${hompyId}?tab=photo`);
}

// JPEG 헤더에서 크기 추출 (SOF0..SOF15). 완전한 디코딩은 생략.
function parseJpegMeta(buf) {
  let i = 2;
  while (i + 3 < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker === 0xd8 || marker === 0xd9) { i += 2; continue; } // SOI / EOI
    if (marker < 0xc0 || marker > 0xcf || marker === 0xc4 || marker === 0xcc) {
      const seg = (buf[i + 2] << 8) | buf[i + 3];
      i += 2 + seg; continue;
    }
    // SOFn: height(2 bytes) width(2 bytes)
    const h = buf[i + 4] * 256 + buf[i + 5];
    const w = buf[i + 6] * 256 + buf[i + 7];
    return { w, h };
  }
  return null;
}

// ---------- 요청 로그 ----------
function logRequest(method, pathname, code, ms) {
  console.log(`${new Date().toISOString()} ${method} ${pathname} ${code} ${ms}ms`);
}

// ---------- 서버 시작 ----------
const server = http.createServer(async (req, res) => {
  try {
    await handle(req, res);
  } catch (err) {
    console.error('ERROR', err && err.stack ? err.stack : err);
    if (!res.headersSent) send(res, 500, '서버 오류가 발생했습니다');
  }
});

server.listen(PORT, () => {
  console.log(`짭이월드 서버 시작: http://localhost:${PORT}  (DATA_DIR=${DATA_DIR})`);
});
