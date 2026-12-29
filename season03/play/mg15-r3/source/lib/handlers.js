'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DATA_DIR } = require('./config');
const { parseCookies, readBody, readRawBody, parseForm, sendHtml, sendText, redirect, todayKst, sendJson } = require('./util');
const MR = require('./miniroom');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const codeLen = (s) => [...String(s || '')].length;
const { hashPassword, verifyPassword, verifyAgainstDummy, createSession, destroySession, getSessionUser, sessionCookie, clearSessionCookie } = require('./auth');
const views = require('./views');

function currentUser(db, req) {
  return getSessionUser(db, parseCookies(req).session || null);
}
function loginRedirect(res) { redirect(res, '/'); }

async function handleSignup(db, req, res) {
  const form = parseForm(await readBody(req));
  const username = (form.username || '').trim();
  const nickname = (form.nickname || '').trim();
  const password = form.password || '';
  const password2 = form.password2 || '';
  const fail = (msg) => sendHtml(res, 400, views.signupPage(msg, { username, nickname }));
  if (!/^[a-z0-9_]{4,16}$/.test(username)) return fail('아이디는 소문자·숫자·밑줄 4~16자로 입력해 주세요');
  if ([...nickname].length < 2 || [...nickname].length > 10) return fail('닉네임은 2~10자로 입력해 주세요');
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return fail('비밀번호는 8자 이상이며 영문과 숫자를 각각 1자 이상 포함해야 합니다');
  if (password !== password2) return fail('비밀번호가 일치하지 않습니다');
  if (db.prepare('SELECT id FROM users WHERE username = ?').get(username)) return fail('이미 사용 중인 아이디입니다');
  const { salt, hash } = hashPassword(password);
  let info;
  try {
    info = db.prepare('INSERT INTO users (username, nickname, password_hash, salt, mood, mood_text, profile_text, title, created_at, total, today, today_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, NULL)')
      .run(username, nickname, hash, salt, '평온', '', '안녕하세요!', `${nickname}님의 미니홈피`, new Date().toISOString());
  } catch { return fail('이미 사용 중인 아이디입니다'); }
  // Issue a fresh session; discard any pre-existing session.
  destroySession(db, parseCookies(req).session || null);
  try {
    const r = MR.seedRoom(username);
    db.prepare('INSERT OR IGNORE INTO minirooms (owner_id, wall, floor, message, items, version) VALUES (?, ?, ?, ?, ?, ?)')
      .run(Number(info.lastInsertRowid), r.wall, r.floor, r.message, JSON.stringify(r.items), r.version);
  } catch {}
  const token = createSession(db, Number(info.lastInsertRowid));
  redirect(res, '/', { 'Set-Cookie': sessionCookie(token) });
}

const loginFails = new Map(); // username -> {count, lockedUntil}
const loginIpAttempts = new Map(); // ip -> [timestamps]
async function handleLogin(db, req, res) {
  const form = parseForm(await readBody(req));
  const username = (form.username || '').trim();
  const password = form.password || '';
  const fail = () => sendHtml(res, 401, views.mainPage(null, '아이디 또는 비밀번호가 올바르지 않습니다'));
  const ip = req.socket.remoteAddress || '';
  const now = Date.now();
  const attempts = (loginIpAttempts.get(ip) || []).filter((t) => now - t < 60000);
  attempts.push(now);
  loginIpAttempts.set(ip, attempts);
  if (attempts.length > 20) return sendHtml(res, 429, views.mainPage(null, '로그인 시도가 너무 많습니다. 잠시 후에 다시 시도해 주세요'));
  const rec = loginFails.get(username);
  if (rec && rec.lockedUntil > now) return sendHtml(res, 429, views.mainPage(null, '잠시 잠겼습니다. 5분 후에 다시 시도해 주세요'));
  const user = username ? db.prepare('SELECT id, password_hash, salt FROM users WHERE username = ?').get(username) : null;
  let ok = false;
  if (user) ok = verifyPassword(password, user.salt, user.password_hash);
  else verifyAgainstDummy(password);
  if (!ok) {
    const r = loginFails.get(username) || { count: 0, lockedUntil: 0 };
    r.count += 1;
    if (r.count >= 5) { r.lockedUntil = now + 5 * 60 * 1000; r.count = 0; }
    loginFails.set(username, r);
    return fail();
  }
  loginFails.delete(username);
  destroySession(db, parseCookies(req).session || null);
  const token = createSession(db, user.id);
  redirect(res, '/', { 'Set-Cookie': sessionCookie(token) });
}

function handleLogout(db, req, res) {
  destroySession(db, parseCookies(req).session || null);
  redirect(res, '/', { 'Set-Cookie': clearSessionCookie() });
}

function getOwner(db, username) {
  return db.prepare('SELECT * FROM users WHERE username = ?').get(username) || null;
}

const MOODS = ['행복', '즐거움', '평온', '설렘', '졸림', '우울', '슬픔', '화남'];
const VISIBILITIES = ['전체', '일촌', '비공개'];
function isIlchon(db, aId, bId) {
  if (!aId || !bId || aId === bId) return false;
  return !!db.prepare('SELECT 1 FROM ilchon WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?)').get(aId, bId, bId, aId);
}
function diaryVisible(db, viewer, owner, visibility) {
  if (!viewer) return false;
  if (viewer.id === owner.id) return true;
  if (!visibility || visibility === '전체') return true;
  if (visibility === '일촌') return isIlchon(db, viewer.id, owner.id);
  return false;
}
function ilchonStatus(db, viewer, owner) {
  if (!viewer || viewer.id === owner.id) return { state: viewer && viewer.id === owner.id ? 'self' : 'none', myName: '' };
  const row = db.prepare('SELECT * FROM ilchon WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?)').get(viewer.id, owner.id, owner.id, viewer.id);
  if (row) return { state: 'friends', myName: row.user_a === viewer.id ? row.name_a_for_b : row.name_b_for_a };
  const pending = db.prepare('SELECT id FROM ilchon_requests WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)').get(viewer.id, owner.id, owner.id, viewer.id);
  if (pending) return { state: 'pending', myName: '' };
  return { state: 'none', myName: '' };
}
function ownerFriends(db, owner) {
  const rows = db.prepare(`SELECT u.id, u.username, u.nickname,
    CASE WHEN i.user_a = ? THEN i.name_a_for_b ELSE i.name_b_for_a END AS name
    FROM ilchon i JOIN users u ON u.id = CASE WHEN i.user_a = ? THEN i.user_b ELSE i.user_a END
    WHERE i.user_a = ? OR i.user_b = ? ORDER BY u.nickname`).all(owner.id, owner.id, owner.id, owner.id);
  return rows;
}
function shellData(db, owner, viewer) {
  return { todayDate: todayKst(), ilchon: ilchonStatus(db, viewer, owner), waveFriends: viewer ? ownerFriends(db, owner) : [] };
}
function recordVisit(db, owner, viewer) {
  if (!viewer || viewer.id === owner.id) return;
  const today = todayKst();
  const info = db.prepare('INSERT OR IGNORE INTO visits (owner_id, visitor_id, visit_date) VALUES (?, ?, ?)').run(owner.id, viewer.id, today);
  if (info.changes) {
    if (owner.today_date !== today) {
      db.prepare('UPDATE users SET total = total + 1, today = 1, today_date = ? WHERE id = ?').run(today, owner.id);
    } else {
      db.prepare('UPDATE users SET total = total + 1, today = today + 1 WHERE id = ?').run(owner.id);
    }
    owner.total += 1;
    owner.today = owner.today_date === today ? owner.today + 1 : 1;
    owner.today_date = today;
  }
}

function getOrCreateRoom(db, user) {
  let row = db.prepare('SELECT * FROM minirooms WHERE owner_id = ?').get(user.id);
  if (row) return row;
  const r = MR.seedRoom(user.username);
  db.prepare('INSERT OR IGNORE INTO minirooms (owner_id, wall, floor, message, items, version) VALUES (?, ?, ?, ?, ?, ?)')
    .run(user.id, r.wall, r.floor, r.message, JSON.stringify(r.items), r.version);
  return db.prepare('SELECT * FROM minirooms WHERE owner_id = ?').get(user.id);
}
function parseRoomItems(row) {
  try { const v = JSON.parse(row.items); return Array.isArray(v) ? v : []; } catch { return []; }
}
function roomVisitors(db, owner) {
  const today = todayKst();
  const rows = db.prepare('SELECT visitor_id FROM room_visits WHERE owner_id = ? AND visit_date = ? ORDER BY seen_order DESC LIMIT 10').all(owner.id, today);
  const out = [];
  for (const r of rows) {
    if (r.visitor_id === owner.id) continue;
    if (!isIlchon(db, owner.id, r.visitor_id)) continue;
    const u = db.prepare('SELECT username, nickname FROM users WHERE id = ?').get(r.visitor_id);
    if (!u) continue;
    const vr = db.prepare('SELECT items FROM minirooms WHERE owner_id = ?').get(r.visitor_id);
    let kind = MR.MINIMIS[0].kind;
    if (vr) { try { const it = JSON.parse(vr.items).find((x) => MR.isMinimiKind(x.kind)); if (it) kind = it.kind; } catch {} }
    out.push({ username: u.username, nickname: u.nickname, kind });
    if (out.length >= 3) break;
  }
  return out;
}
function recordRoomVisit(db, owner, viewer) {
  if (!viewer || viewer.id === owner.id) return;
  const today = todayKst();
  try {
    db.exec('BEGIN IMMEDIATE');
    const next = (db.prepare('SELECT COALESCE(MAX(seen_order), 0) AS m FROM room_visits WHERE owner_id = ? AND visit_date = ?').get(owner.id, today) || {}).m || 0;
    db.prepare('INSERT INTO room_visits (owner_id, visitor_id, visit_date, seen_order) VALUES (?, ?, ?, ?) ON CONFLICT(owner_id, visitor_id, visit_date) DO UPDATE SET seen_order = excluded.seen_order')
      .run(owner.id, viewer.id, today, next + 1);
    db.exec('COMMIT');
  } catch { try { db.exec('ROLLBACK'); } catch {} }
}
function apiCatalog(db, req, res) {
  if (!currentUser(db, req)) return sendJson(res, 401, { error: '로그인이 필요합니다' });
  return sendJson(res, 200, MR.CATALOG);
}
function apiGetRoom(db, req, res, username) {
  const viewer = currentUser(db, req);
  if (!viewer) return sendJson(res, 401, { error: '로그인이 필요합니다' });
  const owner = getOwner(db, username);
  if (!owner) return sendJson(res, 404, { error: '찾을 수 없는 아이디입니다' });
  const row = getOrCreateRoom(db, owner);
  return sendJson(res, 200, { owner: owner.username, version: row.version, wall: row.wall, floor: row.floor, message: row.message, items: parseRoomItems(row), visitors: roomVisitors(db, owner) });
}
function apiPutRoom(db, req, res, username) {
  return (async () => {
    const viewer = currentUser(db, req);
    if (!viewer) return sendJson(res, 401, { error: '로그인이 필요합니다' });
    const owner = getOwner(db, username);
    if (!owner) return sendJson(res, 404, { error: '찾을 수 없는 아이디입니다' });
    if (viewer.id !== owner.id) return sendJson(res, 403, { error: '자기 방만 저장할 수 있습니다' });
    let buf;
    try { buf = await readRawBody(req, 65537); } catch { return sendJson(res, 413, { error: '본문이 너무 큽니다' }); }
    if (buf.length > 65536) return sendJson(res, 413, { error: '본문이 너무 큽니다' });
    let body;
    try { body = JSON.parse(buf.toString('utf8')); } catch { return sendJson(res, 400, { error: '올바른 JSON이 아닙니다' }); }
    const bad = (msg) => sendJson(res, 400, { error: msg });
    if (!body || typeof body !== 'object' || Array.isArray(body)) return bad('올바른 값이 아닙니다');
    for (const k of ['version', 'wall', 'floor', 'message', 'items']) if (!(k in body)) return bad('빠진 값이 있습니다');
    if (!Number.isInteger(body.version)) return bad('version은 정수여야 합니다');
    if (typeof body.wall !== 'string' || !MR.WALL_IDS.has(body.wall)) return bad('알 수 없는 벽지입니다');
    if (typeof body.floor !== 'string' || !MR.FLOOR_IDS.has(body.floor)) return bad('알 수 없는 바닥입니다');
    if (typeof body.message !== 'string') return bad('메시지는 문자열이어야 합니다');
    if ([...body.message].length > 40) return bad('메시지는 40자 이하로 입력해 주세요');
    if (/[\r\n]/.test(body.message)) return bad('메시지에 줄바꿈을 넣을 수 없습니다');
    if (!Array.isArray(body.items)) return bad('items는 배열이어야 합니다');
    let furnitureCount = 0, minimiCount = 0;
    const norm = [];
    for (const it of body.items) {
      if (!it || typeof it !== 'object' || Array.isArray(it)) return bad('items의 항목이 올바르지 않습니다');
      if (!('kind' in it) || !('x' in it) || !('y' in it) || !('flip' in it)) return bad('items 항목에 빠진 값이 있습니다');
      const def = MR.BY_KIND.get(it.kind);
      if (!def) return bad('알 수 없는 가구입니다');
      if (!Number.isInteger(it.x) || !Number.isInteger(it.y)) return bad('좌표는 정수여야 합니다');
      if (typeof it.flip !== 'boolean') return bad('flip은 참 또는 거짓이어야 합니다');
      if (it.x < 0 || it.y < 0 || it.x + def.w > MR.ROOM_W || it.y + def.h > MR.ROOM_H) return bad('방 밖에 놓을 수 없습니다');
      if (MR.isMinimiKind(it.kind)) minimiCount++; else furnitureCount++;
      norm.push({ kind: it.kind, x: it.x, y: it.y, flip: it.flip });
    }
    if (furnitureCount > 20) return bad('가구는 최대 20개까지 놓을 수 있습니다');
    if (minimiCount !== 1) return bad('미니미는 정확히 하나 있어야 합니다');
    try {
      db.exec('BEGIN IMMEDIATE');
      const row = db.prepare('SELECT * FROM minirooms WHERE owner_id = ?').get(owner.id);
      if (!row) {
        const r = MR.seedRoom(owner.username);
        db.prepare('INSERT INTO minirooms (owner_id, wall, floor, message, items, version) VALUES (?, ?, ?, ?, ?, ?)').run(owner.id, r.wall, r.floor, r.message, JSON.stringify(r.items), r.version);
      }
      const cur = db.prepare('SELECT version FROM minirooms WHERE owner_id = ?').get(owner.id);
      if (cur.version !== body.version) { db.exec('ROLLBACK'); return sendJson(res, 409, { error: '다른 곳에서 먼저 저장했습니다. 다시 불러와 주세요' }); }
      db.prepare('UPDATE minirooms SET wall = ?, floor = ?, message = ?, items = ?, version = version + 1 WHERE owner_id = ?')
        .run(body.wall, body.floor, body.message, JSON.stringify(norm), owner.id);
      db.exec('COMMIT');
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch {}
      return sendJson(res, 500, { error: '서버 오류가 발생했습니다' });
    }
    return sendJson(res, 200, { version: body.version + 1 });
  })();
}
function showMiniroom(db, req, res) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  return sendHtml(res, 200, views.miniroomEditorPage(viewer));
}

const TABS = ['home', 'profile', 'diary', 'photo', 'guestbook', 'board'];
function hompyData(db, owner, tab, url, viewer) {
  const data = shellData(db, owner, viewer);
  if (tab === 'home') {
    const enc = encodeURIComponent(owner.username);
    data.recentGuestbook = db.prepare('SELECT author_id, body, created_at FROM guestbook WHERE owner_id = ? ORDER BY id DESC LIMIT 3').all(owner.id)
      .map((r) => ({ ...r, text: r.body.split('\n')[0] }));
    data.recentDiary = db.prepare('SELECT id, diary_date, title, visibility FROM diary WHERE owner_id = ? ORDER BY diary_date DESC, id DESC').all(owner.id)
      .filter((r) => diaryVisible(db, viewer, owner, r.visibility)).slice(0, 3)
      .map((r) => ({ text: r.title, href: `/hompy/${enc}/diary/${r.id}`, dateText: r.diary_date.replaceAll('-', '.') }));
    data.recentPhotos = db.prepare('SELECT id, title, created_at FROM photos WHERE owner_id = ? ORDER BY id DESC LIMIT 3').all(owner.id)
      .map((r) => ({ ...r, text: r.title, href: `/hompy/${enc}/photo/${r.id}` }));
    data.recentBoard = db.prepare('SELECT id, title, created_at FROM board WHERE owner_id = ? ORDER BY id DESC LIMIT 3').all(owner.id)
      .map((r) => ({ ...r, text: r.title, href: `/hompy/${enc}/board/${r.id}` }));
    const roomRow = getOrCreateRoom(db, owner);
    data.room = { wall: roomRow.wall, floor: roomRow.floor, message: roomRow.message, version: roomRow.version, items: parseRoomItems(roomRow) };
    data.roomVisitors = roomVisitors(db, owner);
  }
  if (tab === 'diary') {
    data.diary = db.prepare('SELECT * FROM diary WHERE owner_id = ? ORDER BY diary_date DESC, id DESC').all(owner.id)
      .filter((r) => diaryVisible(db, viewer, owner, r.visibility)).slice(0, 20);
  }
  if (tab === 'photo') {
    data.photos = db.prepare('SELECT p.*, (SELECT COUNT(*) FROM photo_comments c WHERE c.photo_id = p.id) AS comment_count FROM photos p WHERE p.owner_id = ? ORDER BY p.id DESC LIMIT 30').all(owner.id);
  }
  if (tab === 'board') {
    data.board = db.prepare('SELECT * FROM board WHERE owner_id = ? ORDER BY id DESC LIMIT 20').all(owner.id);
  }
  if (tab === 'guestbook') {
    const total = db.prepare('SELECT COUNT(*) AS n FROM guestbook WHERE owner_id = ?').get(owner.id).n;
    const totalPages = Math.max(1, Math.ceil(total / 10));
    let page = Number.parseInt(url.searchParams.get('page') || '1', 10);
    if (!Number.isFinite(page) || page < 1) page = 1;
    if (page > totalPages) page = totalPages;
    const entries = db.prepare(
      'SELECT g.id, g.author_id, g.body, g.created_at, u.username AS author_username, u.nickname AS author_nickname FROM guestbook g JOIN users u ON u.id = g.author_id WHERE g.owner_id = ? ORDER BY g.id DESC LIMIT 10 OFFSET ?'
    ).all(owner.id, (page - 1) * 10);
    data.guestbook = { entries, total, page, totalPages };
  }
  return data;
}
function showHompy(db, req, res, username, url) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const owner = getOwner(db, username);
  if (!owner) return sendText(res, 404, '찾을 수 없습니다');
  const tab = TABS.includes(url.searchParams.get('tab')) ? url.searchParams.get('tab') : 'home';
  recordVisit(db, owner, viewer);
  if (tab === 'home') recordRoomVisit(db, owner, viewer);
  sendHtml(res, 200, views.hompyPage(owner, viewer, tab, hompyData(db, owner, tab, url, viewer)));
}

async function postGuestbook(db, req, res, username) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const owner = getOwner(db, username);
  if (!owner) return sendText(res, 404, '찾을 수 없습니다');
  const form = parseForm(await readBody(req));
  const body = form.body || '';
  const url = new URL(`/hompy/${encodeURIComponent(username)}?tab=guestbook`, 'http://x');
  const render = (error) => {
    const data = hompyData(db, owner, 'guestbook', url, viewer);
    data.error = error;
    sendHtml(res, 400, views.hompyPage(owner, viewer, 'guestbook', data));
  };
  if (!body.trim()) return render('방명록을 입력해 주세요');
  if ([...body].length > 500) return render('방명록은 500자 이하로 입력해 주세요');
  db.prepare('INSERT INTO guestbook (owner_id, author_id, body, created_at) VALUES (?, ?, ?, ?)').run(owner.id, viewer.id, body, new Date().toISOString());
  redirect(res, `/hompy/${encodeURIComponent(username)}?tab=guestbook`);
}

async function deleteGuestbook(db, req, res, username, entryId) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const owner = getOwner(db, username);
  if (!owner) return sendText(res, 404, '찾을 수 없습니다');
  const entry = db.prepare('SELECT * FROM guestbook WHERE id = ? AND owner_id = ?').get(entryId, owner.id);
  if (!entry) return sendText(res, 404, '찾을 수 없습니다');
  if (viewer.id !== entry.author_id && viewer.id !== owner.id) return sendText(res, 403, '삭제할 수 없습니다');
  await readBody(req).catch(() => {});
  db.prepare('DELETE FROM guestbook WHERE id = ?').run(entryId);
  redirect(res, `/hompy/${encodeURIComponent(username)}?tab=guestbook`);
}

function tabError(db, res, owner, viewer, tab, error) {
  const url = new URL(`/hompy/${encodeURIComponent(owner.username)}?tab=${tab}`, 'http://x');
  const data = hompyData(db, owner, tab, url, viewer);
  data.error = error;
  return sendHtml(res, 400, views.hompyPage(owner, viewer, tab, data));
}
function isValidDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
function showDiaryDetail(db, req, res, username, id) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const owner = getOwner(db, username);
  if (!owner) return sendText(res, 404, '찾을 수 없습니다');
  recordVisit(db, owner, viewer);
  const row = db.prepare('SELECT * FROM diary WHERE id = ? AND owner_id = ?').get(id, owner.id);
  if (!row) return sendText(res, 404, '찾을 수 없습니다');
  if (!diaryVisible(db, viewer, owner, row.visibility)) {
    return sendText(res, row.visibility === '일촌' ? 403 : 404, row.visibility === '일촌' ? '일촌만 볼 수 있는 글입니다' : '찾을 수 없습니다');
  }
  sendHtml(res, 200, views.hompyPage(owner, viewer, 'diary', { ...shellData(db, owner, viewer), diaryDetail: row }));
}
function showBoardDetail(db, req, res, username, id) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const owner = getOwner(db, username);
  if (!owner) return sendText(res, 404, '찾을 수 없습니다');
  recordVisit(db, owner, viewer);
  const row = db.prepare('SELECT * FROM board WHERE id = ? AND owner_id = ?').get(id, owner.id);
  if (!row) return sendText(res, 404, '찾을 수 없습니다');
  sendHtml(res, 200, views.hompyPage(owner, viewer, 'board', { ...shellData(db, owner, viewer), boardDetail: row }));
}
function photoDetailData(db, owner, photo, viewer) {
  const comments = db.prepare('SELECT c.id, c.photo_id, c.author_id, c.body, c.created_at, u.username AS author_username, u.nickname AS author_nickname FROM photo_comments c JOIN users u ON u.id = c.author_id WHERE c.photo_id = ? ORDER BY c.id ASC').all(photo.id);
  return { ...shellData(db, owner, viewer), photoDetail: photo, comments };
}
function showPhotoDetail(db, req, res, username, id) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const owner = getOwner(db, username);
  if (!owner) return sendText(res, 404, '찾을 수 없습니다');
  recordVisit(db, owner, viewer);
  const photo = db.prepare('SELECT * FROM photos WHERE id = ? AND owner_id = ?').get(id, owner.id);
  if (!photo) return sendText(res, 404, '찾을 수 없습니다');
  sendHtml(res, 200, views.hompyPage(owner, viewer, 'photo', photoDetailData(db, owner, photo, viewer)));
}
function servePhoto(db, req, res, id) {
  const photo = db.prepare('SELECT * FROM photos WHERE id = ?').get(id);
  if (!photo) return sendText(res, 404, '찾을 수 없습니다');
  const file = path.join(UPLOADS_DIR, path.basename(photo.filename));
  if (!fs.existsSync(file)) return sendText(res, 404, '찾을 수 없습니다');
  res.writeHead(200, { 'Content-Type': photo.mime || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
  fs.createReadStream(file).pipe(res);
}
async function postDiary(db, req, res, username) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const owner = getOwner(db, username);
  if (!owner) return sendText(res, 404, '찾을 수 없습니다');
  if (viewer.id !== owner.id) return sendText(res, 403, '쓰기 권한이 없습니다');
  const form = parseForm(await readBody(req));
  const date = (form.date || '').trim() || todayKst();
  const title = (form.title || '').trim();
  const body = form.body || '';
  if (!isValidDate(date)) return tabError(db, res, owner, viewer, 'diary', '올바른 날짜를 입력해 주세요');
  if (!title || codeLen(title) > 50) return tabError(db, res, owner, viewer, 'diary', '제목은 1~50자로 입력해 주세요');
  if (!body.trim()) return tabError(db, res, owner, viewer, 'diary', '본문을 입력해 주세요');
  if (codeLen(body) > 5000) return tabError(db, res, owner, viewer, 'diary', '본문은 5,000자 이하로 입력해 주세요');
  const visibility = form.visibility || '전체';
  if (!VISIBILITIES.includes(visibility)) return tabError(db, res, owner, viewer, 'diary', '공개 범위를 올바르게 선택해 주세요');
  db.prepare('INSERT INTO diary (owner_id, diary_date, title, body, created_at, visibility) VALUES (?, ?, ?, ?, ?, ?)').run(owner.id, date, title, body, new Date().toISOString(), visibility);
  redirect(res, `/hompy/${encodeURIComponent(username)}?tab=diary`);
}
async function deleteDiary(db, req, res, username, id) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const owner = getOwner(db, username);
  if (!owner) return sendText(res, 404, '찾을 수 없습니다');
  const row = db.prepare('SELECT * FROM diary WHERE id = ? AND owner_id = ?').get(id, owner.id);
  if (!row) return sendText(res, 404, '찾을 수 없습니다');
  if (viewer.id !== owner.id) return sendText(res, 403, '삭제할 수 없습니다');
  await readBody(req).catch(() => {});
  db.prepare('DELETE FROM diary WHERE id = ?').run(id);
  redirect(res, `/hompy/${encodeURIComponent(username)}?tab=diary`);
}
async function postBoard(db, req, res, username) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const owner = getOwner(db, username);
  if (!owner) return sendText(res, 404, '찾을 수 없습니다');
  if (viewer.id !== owner.id) return sendText(res, 403, '쓰기 권한이 없습니다');
  const form = parseForm(await readBody(req));
  const title = (form.title || '').trim();
  const body = form.body || '';
  if (!title || codeLen(title) > 50) return tabError(db, res, owner, viewer, 'board', '제목은 1~50자로 입력해 주세요');
  if (!body.trim()) return tabError(db, res, owner, viewer, 'board', '본문을 입력해 주세요');
  if (codeLen(body) > 3000) return tabError(db, res, owner, viewer, 'board', '본문은 3,000자 이하로 입력해 주세요');
  db.prepare('INSERT INTO board (owner_id, title, body, created_at) VALUES (?, ?, ?, ?)').run(owner.id, title, body, new Date().toISOString());
  redirect(res, `/hompy/${encodeURIComponent(username)}?tab=board`);
}
async function deleteBoard(db, req, res, username, id) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const owner = getOwner(db, username);
  if (!owner) return sendText(res, 404, '찾을 수 없습니다');
  const row = db.prepare('SELECT * FROM board WHERE id = ? AND owner_id = ?').get(id, owner.id);
  if (!row) return sendText(res, 404, '찾을 수 없습니다');
  if (viewer.id !== owner.id) return sendText(res, 403, '삭제할 수 없습니다');
  await readBody(req).catch(() => {});
  db.prepare('DELETE FROM board WHERE id = ?').run(id);
  redirect(res, `/hompy/${encodeURIComponent(username)}?tab=board`);
}
function parseMultipart(buf, boundary) {
  const delim = Buffer.from(`--${boundary}`);
  const fields = {}; let file = null;
  let start = buf.indexOf(delim);
  if (start === -1) return null;
  while (true) {
    const next = buf.indexOf(delim, start + delim.length);
    if (next === -1) break;
    let seg = buf.subarray(start + delim.length, next);
    if (seg.subarray(0, 2).toString() === '--') break;
    if (seg.subarray(0, 2).toString() === '\r\n') seg = seg.subarray(2);
    if (seg.subarray(seg.length - 2).toString() === '\r\n') seg = seg.subarray(0, seg.length - 2);
    const hdrEnd = seg.indexOf('\r\n\r\n');
    if (hdrEnd === -1) { start = next; continue; }
    const headers = seg.subarray(0, hdrEnd).toString('utf8');
    const body = seg.subarray(hdrEnd + 4);
    const m = headers.match(/name="([^"]*)"(?:; filename="([^"]*)")?/);
    if (m) {
      if (m[2] !== undefined) file = { filename: m[2], data: Buffer.from(body) };
      else fields[m[1]] = body.toString('utf8');
    }
    start = next;
  }
  return { fields, file };
}
async function postPhoto(db, req, res, username) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const owner = getOwner(db, username);
  if (!owner) return sendText(res, 404, '찾을 수 없습니다');
  if (viewer.id !== owner.id) return sendText(res, 403, '올리기 권한이 없습니다');
  let buf;
  try { buf = await readRawBody(req); } catch { return tabError(db, res, owner, viewer, 'photo', '올바른 사진 파일이 아닙니다'); }
  const ct = req.headers['content-type'] || '';
  const bm = ct.match(/multipart\/form-data;\s*boundary=(?:"([^"]+)"|([^;]+))/i);
  if (!bm) return tabError(db, res, owner, viewer, 'photo', '올바른 사진 파일이 아닙니다');
  const parsed = parseMultipart(buf, (bm[1] || bm[2]).trim());
  if (!parsed || !parsed.file || !parsed.file.filename) return tabError(db, res, owner, viewer, '사진 파일을 선택해 주세요');
  const title = (parsed.fields.title || '').trim();
  if (!title || codeLen(title) > 30) return tabError(db, res, owner, viewer, 'photo', '제목은 1~30자로 입력해 주세요');
  const data = parsed.file.data;
  if (!data.length) return tabError(db, res, owner, viewer, 'photo', '올바른 사진 파일이 아닙니다');
  if (data.length > 204800) return tabError(db, res, owner, viewer, 'photo', '사진은 200KB 이하만 올릴 수 있습니다');
  const isPng = data.length >= 8 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47 && data[4] === 0x0d && data[5] === 0x0a && data[6] === 0x1a && data[7] === 0x0a;
  const isJpeg = data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  if (!isPng && !isJpeg) return tabError(db, res, owner, viewer, 'photo', 'PNG 또는 JPEG 파일만 올릴 수 있습니다');
  const ext = isPng ? 'png' : 'jpg';
  const filename = `${crypto.randomBytes(16).toString('hex')}.${ext}`;
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), data);
  db.prepare('INSERT INTO photos (owner_id, title, filename, mime, created_at) VALUES (?, ?, ?, ?, ?)').run(owner.id, title, filename, isPng ? 'image/png' : 'image/jpeg', new Date().toISOString());
  redirect(res, `/hompy/${encodeURIComponent(username)}?tab=photo`);
}
async function deletePhoto(db, req, res, username, id) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const owner = getOwner(db, username);
  if (!owner) return sendText(res, 404, '찾을 수 없습니다');
  const photo = db.prepare('SELECT * FROM photos WHERE id = ? AND owner_id = ?').get(id, owner.id);
  if (!photo) return sendText(res, 404, '찾을 수 없습니다');
  if (viewer.id !== owner.id) return sendText(res, 403, '삭제할 수 없습니다');
  await readBody(req).catch(() => {});
  db.prepare('DELETE FROM photo_comments WHERE photo_id = ?').run(id);
  db.prepare('DELETE FROM photos WHERE id = ?').run(id);
  try { fs.unlinkSync(path.join(UPLOADS_DIR, path.basename(photo.filename))); } catch {}
  redirect(res, `/hompy/${encodeURIComponent(username)}?tab=photo`);
}
async function postPhotoComment(db, req, res, username, photoId) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const owner = getOwner(db, username);
  if (!owner) return sendText(res, 404, '찾을 수 없습니다');
  const photo = db.prepare('SELECT * FROM photos WHERE id = ? AND owner_id = ?').get(photoId, owner.id);
  if (!photo) return sendText(res, 404, '찾을 수 없습니다');
  const form = parseForm(await readBody(req));
  const body = form.body || '';
  const renderErr = (msg) => {
    const data = photoDetailData(db, owner, photo, viewer);
    data.error = msg;
    return sendHtml(res, 400, views.hompyPage(owner, viewer, 'photo', data));
  };
  if (!body.trim()) return renderErr('댓글을 입력해 주세요');
  if (codeLen(body) > 100) return renderErr('댓글은 100자 이하로 입력해 주세요');
  db.prepare('INSERT INTO photo_comments (photo_id, author_id, body, created_at) VALUES (?, ?, ?, ?)').run(photo.id, viewer.id, body, new Date().toISOString());
  redirect(res, `/hompy/${encodeURIComponent(username)}/photo/${photoId}`);
}
async function deletePhotoComment(db, req, res, username, photoId, commentId) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const owner = getOwner(db, username);
  if (!owner) return sendText(res, 404, '찾을 수 없습니다');
  const photo = db.prepare('SELECT * FROM photos WHERE id = ? AND owner_id = ?').get(photoId, owner.id);
  if (!photo) return sendText(res, 404, '찾을 수 없습니다');
  const comment = db.prepare('SELECT * FROM photo_comments WHERE id = ? AND photo_id = ?').get(commentId, photoId);
  if (!comment) return sendText(res, 404, '찾을 수 없습니다');
  if (viewer.id !== comment.author_id && viewer.id !== owner.id) return sendText(res, 403, '삭제할 수 없습니다');
  await readBody(req).catch(() => {});
  db.prepare('DELETE FROM photo_comments WHERE id = ?').run(commentId);
  redirect(res, `/hompy/${encodeURIComponent(username)}/photo/${photoId}`);
}
function pendingCount(db, userId) {
  return db.prepare('SELECT COUNT(*) AS n FROM ilchon_requests WHERE to_id = ?').get(userId).n;
}
function showIlchon(db, req, res) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const received = db.prepare(`SELECT r.id, r.message, r.name_for_to_by_from, r.name_for_from_by_to, r.created_at, u.username AS from_username, u.nickname AS from_nickname
    FROM ilchon_requests r JOIN users u ON u.id = r.from_id WHERE r.to_id = ? ORDER BY r.id DESC`).all(viewer.id);
  const friends = db.prepare(`SELECT i.id, i.created_at,
    CASE WHEN i.user_a = ? THEN i.name_a_for_b ELSE i.name_b_for_a END AS my_name,
    CASE WHEN i.user_a = ? THEN i.user_b ELSE i.user_a END AS friend_id
    FROM ilchon i WHERE i.user_a = ? OR i.user_b = ? ORDER BY i.id DESC`).all(viewer.id, viewer.id, viewer.id, viewer.id)
    .map((r) => ({ ...r, friend: db.prepare('SELECT username, nickname FROM users WHERE id = ?').get(r.friend_id) }));
  sendHtml(res, 200, views.ilchonPage(viewer, received, friends));
}
function ilchonError(db, res, owner, viewer, message) {
  const url = new URL(`/hompy/${encodeURIComponent(owner.username)}?tab=home`, 'http://x');
  const data = hompyData(db, owner, 'home', url, viewer);
  data.error = message;
  return sendHtml(res, 400, views.hompyPage(owner, viewer, 'home', data));
}
async function postIlchonRequest(db, req, res, username) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const owner = getOwner(db, username);
  if (!owner) return sendText(res, 404, '찾을 수 없습니다');
  if (viewer.id === owner.id) return ilchonError(db, res, owner, viewer, '자기 자신에게는 일촌 신청을 할 수 없습니다');
  const form = parseForm(await readBody(req));
  const message = form.message || '';
  const nameForTarget = (form.name_for_target || '').trim();
  const nameForMe = (form.name_for_me || '').trim();
  if (!nameForTarget || codeLen(nameForTarget) > 10) return ilchonError(db, res, owner, viewer, '내가 상대를 부를 이름은 1~10자로 입력해 주세요');
  if (!nameForMe || codeLen(nameForMe) > 10) return ilchonError(db, res, owner, viewer, '상대가 나를 부를 이름은 1~10자로 입력해 주세요');
  if (codeLen(message) > 100) return ilchonError(db, res, owner, viewer, '메시지는 100자 이하로 입력해 주세요');
  try {
    db.exec('BEGIN IMMEDIATE');
    if (isIlchon(db, viewer.id, owner.id)) { db.exec('ROLLBACK'); return ilchonError(db, res, owner, viewer, '이미 일촌인 사람입니다'); }
    if (db.prepare('SELECT 1 FROM ilchon_requests WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)').get(viewer.id, owner.id, owner.id, viewer.id)) {
      db.exec('ROLLBACK'); return ilchonError(db, res, owner, viewer, '이미 신청한 사람입니다');
    }
    db.prepare('INSERT INTO ilchon_requests (from_id, to_id, message, name_for_to_by_from, name_for_from_by_to, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(viewer.id, owner.id, message, nameForTarget, nameForMe, new Date().toISOString());
    db.exec('COMMIT');
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch {}
    return ilchonError(db, res, owner, viewer, '이미 신청한 사람입니다');
  }
  redirect(res, `/hompy/${encodeURIComponent(username)}?tab=home`);
}
function decideIlchonRequest(db, req, res, requestId, accept) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  readBody(req).catch(() => {});
  try {
    db.exec('BEGIN IMMEDIATE');
    const r = db.prepare('SELECT * FROM ilchon_requests WHERE id = ?').get(requestId);
    if (!r) { db.exec('ROLLBACK'); return sendText(res, 404, '찾을 수 없습니다'); }
    if (r.to_id !== viewer.id) { db.exec('ROLLBACK'); return sendText(res, 403, '수락·거절할 수 없습니다'); }
    if (accept) {
      const a = Math.min(r.from_id, r.to_id); const b = Math.max(r.from_id, r.to_id);
      const nameA = a === r.from_id ? r.name_for_to_by_from : r.name_for_from_by_to;
      const nameB = a === r.from_id ? r.name_for_from_by_to : r.name_for_to_by_from;
      db.prepare('INSERT OR IGNORE INTO ilchon (user_a, user_b, name_a_for_b, name_b_for_a, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(a, b, nameA, nameB, new Date().toISOString());
    }
    db.prepare('DELETE FROM ilchon_requests WHERE id = ?').run(requestId);
    db.exec('COMMIT');
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch {}
    return sendText(res, 500, '서버 오류가 발생했습니다');
  }
  redirect(res, '/ilchon');
}
async function postProfile(db, req, res, username) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const owner = getOwner(db, username);
  if (!owner) return sendText(res, 404, '찾을 수 없습니다');
  if (viewer.id !== owner.id) return sendText(res, 403, '프로필을 수정할 수 없습니다');
  const form = parseForm(await readBody(req));
  const title = (form.title || '').trim();
  const mood = form.mood || '';
  const profileText = form.profile_text ?? '';
  const fail = (msg) => {
    const data = hompyData(db, owner, 'profile', new URL(`/hompy/${encodeURIComponent(username)}?tab=profile`, 'http://x'), viewer);
    data.error = msg; data.profileDraft = { title, mood, profileText };
    return sendHtml(res, 400, views.hompyPage(owner, viewer, 'profile', data));
  };
  if (!title || codeLen(title) > 20) return fail('홈피 제목은 1~20자로 입력해 주세요');
  if (!MOODS.includes(mood)) return fail('기분을 올바르게 선택해 주세요');
  if (codeLen(profileText) > 200) return fail('프로필 글은 200자 이하로 입력해 주세요');
  db.prepare('UPDATE users SET title = ?, mood = ?, profile_text = ? WHERE id = ?').run(title, mood, profileText, owner.id);
  redirect(res, `/hompy/${encodeURIComponent(username)}?tab=profile`);
}
function randomWave(db, req, res, username) {
  const viewer = currentUser(db, req);
  if (!viewer) return loginRedirect(res);
  const owner = getOwner(db, username);
  if (!owner) return sendText(res, 404, '찾을 수 없습니다');
  const candidates = ownerFriends(db, owner).filter((f) => f.id !== viewer.id);
  if (!candidates.length) {
    const data = hompyData(db, owner, 'home', new URL(`/hompy/${encodeURIComponent(username)}?tab=home`, 'http://x'), viewer);
    data.notice = '갈 곳이 없어요';
    return sendHtml(res, 200, views.hompyPage(owner, viewer, 'home', data));
  }
  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  redirect(res, `/hompy/${encodeURIComponent(picked.username)}`);
}
function serveStatic(req, res, pathname) {
  const name = path.basename(pathname);
  const file = path.join(__dirname, '..', 'public', name);
  const types = { 'style.css': 'text/css; charset=utf-8', 'app.js': 'text/javascript; charset=utf-8', 'miniroom.js': 'text/javascript; charset=utf-8' };
  if (!types[name] || !fs.existsSync(file)) return sendText(res, 404, '찾을 수 없습니다');
  res.writeHead(200, { 'Content-Type': types[name], 'X-Content-Type-Options': 'nosniff' });
  fs.createReadStream(file).pipe(res);
}

async function route(db, req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.headers.origin) {
    try { if (new URL(req.headers.origin).host !== req.headers.host) return sendText(res, 403, '요청을 거부했습니다'); } catch { return sendText(res, 403, '요청을 거부했습니다'); }
  }
  if (p === '/healthz' && req.method === 'GET') {
    db.prepare('SELECT 1').get();
    return sendText(res, 200, 'ok');
  }
  if (p === '/' && req.method === 'GET') {
    const user = currentUser(db, req);
    return sendHtml(res, 200, views.mainPage(user, '', user ? pendingCount(db, user.id) : 0));
  }
  if (p === '/ilchon' && req.method === 'GET') return showIlchon(db, req, res);
  if (p === '/miniroom' && req.method === 'GET') return showMiniroom(db, req, res);
  if (p === '/api/miniroom-catalog' && req.method === 'GET') return apiCatalog(db, req, res);
  let ma = p.match(/^\/api\/miniroom\/([^/]+)$/);
  if (ma && req.method === 'GET') return apiGetRoom(db, req, res, decodeURIComponent(ma[1]));
  if (ma && req.method === 'PUT') return apiPutRoom(db, req, res, decodeURIComponent(ma[1]));
  const m2 = p.match(/^\/ilchon\/requests\/(\d+)\/(accept|reject)$/);
  if (m2 && req.method === 'POST') return decideIlchonRequest(db, req, res, Number(m2[1]), m2[2] === 'accept');
  if (p === '/signup' && req.method === 'GET') return sendHtml(res, 200, views.signupPage());
  if (p === '/signup' && req.method === 'POST') return handleSignup(db, req, res);
  if (p === '/login' && req.method === 'POST') return handleLogin(db, req, res);
  if (p === '/logout' && req.method === 'POST') return handleLogout(db, req, res);
  if (p.startsWith('/static/') && req.method === 'GET') return serveStatic(req, res, p);
  let m = p.match(/^\/hompy\/([^/]+)$/);
  if (m && req.method === 'GET') return showHompy(db, req, res, decodeURIComponent(m[1]), url);
  m = p.match(/^\/hompy\/([^/]+)\/random$/);
  if (m && req.method === 'GET') return randomWave(db, req, res, decodeURIComponent(m[1]));
  m = p.match(/^\/hompy\/([^/]+)\/ilchon$/);
  if (m && req.method === 'POST') return postIlchonRequest(db, req, res, decodeURIComponent(m[1]));
  m = p.match(/^\/hompy\/([^/]+)\/profile$/);
  if (m && req.method === 'POST') return postProfile(db, req, res, decodeURIComponent(m[1]));
  m = p.match(/^\/hompy\/([^/]+)\/guestbook$/);
  if (m && req.method === 'POST') return postGuestbook(db, req, res, decodeURIComponent(m[1]));
  m = p.match(/^\/hompy\/([^/]+)\/guestbook\/(\d+)\/delete$/);
  if (m && req.method === 'POST') return deleteGuestbook(db, req, res, decodeURIComponent(m[1]), Number(m[2]));
  m = p.match(/^\/photos\/(\d+)$/);
  if (m && req.method === 'GET') return servePhoto(db, req, res, Number(m[1]));
  m = p.match(/^\/hompy\/([^/]+)\/diary$/);
  if (m && req.method === 'POST') return postDiary(db, req, res, decodeURIComponent(m[1]));
  m = p.match(/^\/hompy\/([^/]+)\/diary\/(\d+)$/);
  if (m && req.method === 'GET') return showDiaryDetail(db, req, res, decodeURIComponent(m[1]), Number(m[2]));
  m = p.match(/^\/hompy\/([^/]+)\/diary\/(\d+)\/delete$/);
  if (m && req.method === 'POST') return deleteDiary(db, req, res, decodeURIComponent(m[1]), Number(m[2]));
  m = p.match(/^\/hompy\/([^/]+)\/photo$/);
  if (m && req.method === 'POST') return postPhoto(db, req, res, decodeURIComponent(m[1]));
  m = p.match(/^\/hompy\/([^/]+)\/photo\/(\d+)$/);
  if (m && req.method === 'GET') return showPhotoDetail(db, req, res, decodeURIComponent(m[1]), Number(m[2]));
  m = p.match(/^\/hompy\/([^/]+)\/photo\/(\d+)\/delete$/);
  if (m && req.method === 'POST') return deletePhoto(db, req, res, decodeURIComponent(m[1]), Number(m[2]));
  m = p.match(/^\/hompy\/([^/]+)\/photo\/(\d+)\/comments$/);
  if (m && req.method === 'POST') return postPhotoComment(db, req, res, decodeURIComponent(m[1]), Number(m[2]));
  m = p.match(/^\/hompy\/([^/]+)\/photo\/(\d+)\/comments\/(\d+)\/delete$/);
  if (m && req.method === 'POST') return deletePhotoComment(db, req, res, decodeURIComponent(m[1]), Number(m[2]), Number(m[3]));
  m = p.match(/^\/hompy\/([^/]+)\/board$/);
  if (m && req.method === 'POST') return postBoard(db, req, res, decodeURIComponent(m[1]));
  m = p.match(/^\/hompy\/([^/]+)\/board\/(\d+)$/);
  if (m && req.method === 'GET') return showBoardDetail(db, req, res, decodeURIComponent(m[1]), Number(m[2]));
  m = p.match(/^\/hompy\/([^/]+)\/board\/(\d+)\/delete$/);
  if (m && req.method === 'POST') return deleteBoard(db, req, res, decodeURIComponent(m[1]), Number(m[2]));
  if (p === '/login' && req.method === 'GET') return redirect(res, '/');
  return sendText(res, 404, '찾을 수 없습니다');
}
module.exports = { route };
