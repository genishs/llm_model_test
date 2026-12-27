const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { esc, fmtNum, parseForm, readBody, readBodyBuffer, parseMultipart, redirect, send, todayKST } = require('./util');
const { verifyPassword, verifyWithDummy, makeCredentials, getSessionUser, createSession, destroySession, sessionCookie, clearCookie } = require('./auth');
const { uploadsDir } = require('./db');
const views = require('./views');
const OWNER_Q = 'SELECT id, username, nickname, mood, mood_text, profile_text, title, created_at, today_count, total_count, today_date FROM users WHERE username = ?';
function validDate(s) { if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false; const [y, mo, d] = s.split('-').map(Number); const dt = new Date(Date.UTC(y, mo - 1, d)); return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d; }

function allUsers(db) { return db.prepare('SELECT id, username, nickname FROM users ORDER BY username').all(); }
const VISIBILITIES = ['전체', '일촌', '비공개'];
function getFriendship(db, aId, bId) {
  if (!aId || !bId || aId === bId) return null;
  return db.prepare('SELECT * FROM friendships WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?)').get(aId, bId, bId, aId) || null;
}
function isFriend(db, aId, bId) { return !!getFriendship(db, aId, bId); }
function canViewDiary(db, me, owner, visibility) {
  if (!me) return false;
  if (me.id === owner.id) return true;
  if (visibility === '전체') return true;
  if (visibility === '일촌') return isFriend(db, me.id, owner.id);
  return false;
}
function ilchonStatus(db, me, owner) {
  if (!me || me.id === owner.id) return { type: 'self' };
  const f = getFriendship(db, me.id, owner.id);
  if (f) {
    const myCall = f.user_a === me.id ? f.name_a_calls_b : f.name_b_calls_a;
    const theirCall = f.user_a === me.id ? f.name_b_calls_a : f.name_a_calls_b;
    return { type: 'friend', myCall, theirCall, created_at: f.created_at };
  }
  const sent = db.prepare('SELECT * FROM ilchon_requests WHERE requester_id = ? AND recipient_id = ?').get(me.id, owner.id);
  if (sent) return { type: 'sent', request: sent };
  const incoming = db.prepare('SELECT * FROM ilchon_requests WHERE requester_id = ? AND recipient_id = ?').get(owner.id, me.id);
  if (incoming) return { type: 'incoming', request: incoming };
  return { type: 'none' };
}
function receivedCount(db, meId) { return meId ? db.prepare('SELECT COUNT(*) AS n FROM ilchon_requests WHERE recipient_id = ?').get(meId).n : 0; }
function renderMain(db, req, res, error = '', status = 200) {
  const user = getSessionUser(db, req);
  send(res, status, views.mainPage(user, allUsers(db), error, user ? receivedCount(db, user.id) : 0));
}
async function handleSignup(db, req, res) {
  const f = parseForm(await readBody(req));
  const username = (f.username || '').trim(), nickname = (f.nickname || '').trim(), password = f.password || '', password2 = f.password2 || '';
  let error = '';
  if (!/^[a-z0-9_]{4,16}$/.test(username)) error = '아이디는 소문자·숫자·밑줄 4~16자로 입력해 주세요';
  else if ([...nickname].length < 2 || [...nickname].length > 10) error = '닉네임은 2~10자로 입력해 주세요';
  else if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) error = '비밀번호는 8자 이상, 영문과 숫자를 각각 1자 이상 포함해야 합니다';
  else if (password !== password2) error = '비밀번호 확인이 일치하지 않습니다';
  else if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) error = '이미 사용 중인 아이디입니다';
  if (error) return send(res, 200, views.signupPage(error, { username, nickname }));
  const { salt, hash } = makeCredentials(password);
  const r = db.prepare('INSERT INTO users (username, nickname, password_hash, salt, mood, mood_text, profile_text, title, today_count, total_count, today_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(username, nickname, hash, salt, '평온', '', '안녕하세요!', `${nickname}님의 미니홈피`, 0, 0, '', new Date().toISOString());
  const token = createSession(db, Number(r.lastInsertRowid));
  res.setHeader('Set-Cookie', sessionCookie(token));
  redirect(res, '/');
}
async function handleLogin(db, req, res) {
  const f = parseForm(await readBody(req));
  const username = (f.username || '').trim(), password = f.password || '';
  const ip = req.socket && req.socket.remoteAddress ? req.socket.remoteAddress : '';
  if (ip) {
    const nowIso = new Date().toISOString(); const nowMs = Date.now();
    const row = db.prepare('SELECT * FROM login_ip WHERE ip = ?').get(ip);
    if (row && nowMs - new Date(row.window_start).getTime() < 60000) {
      if (row.count >= 20) return send(res, 429, views.mainPage(null, allUsers(db), '로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요'));
      db.prepare('UPDATE login_ip SET count = count + 1 WHERE ip = ?').run(ip);
    } else db.prepare('INSERT INTO login_ip (ip, window_start, count) VALUES (?, ?, 1) ON CONFLICT(ip) DO UPDATE SET window_start = excluded.window_start, count = 1').run(ip, nowIso);
  }
  if (username) {
    const lock = db.prepare('SELECT * FROM login_failures WHERE username = ?').get(username);
    if (lock && lock.locked_until && new Date(lock.locked_until).getTime() > Date.now()) {
      return send(res, 429, views.mainPage(null, allUsers(db), '로그인 시도가 너무 많아 계정이 잠겼습니다. 5분 후 다시 시도해 주세요'));
    }
  }
  const user = username ? db.prepare('SELECT * FROM users WHERE username = ?').get(username) : null;
  let ok = false;
  if (user) ok = verifyPassword(password, user.salt, user.password_hash);
  else verifyWithDummy(password);
  if (!ok) {
    if (username) {
      const prev = db.prepare('SELECT * FROM login_failures WHERE username = ?').get(username);
      const fails = (prev ? prev.fails : 0) + 1;
      const locked = fails >= 5 ? new Date(Date.now() + 5 * 60000).toISOString() : '';
      db.prepare('INSERT INTO login_failures (username, fails, locked_until) VALUES (?, ?, ?) ON CONFLICT(username) DO UPDATE SET fails = excluded.fails, locked_until = excluded.locked_until').run(username, fails, locked);
    }
    return send(res, 401, views.mainPage(null, allUsers(db), '아이디 또는 비밀번호가 올바르지 않습니다'));
  }
  if (username) db.prepare('DELETE FROM login_failures WHERE username = ?').run(username);
  const oldHash = destroySession(req);
  if (oldHash) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(oldHash);
  const token = createSession(db, user.id);
  res.setHeader('Set-Cookie', sessionCookie(token));
  redirect(res, '/');
}
function handleLogout(db, req, res) {
  const h = destroySession(req);
  if (h) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(h);
  res.setHeader('Set-Cookie', clearCookie());
  redirect(res, '/');
}
function recordVisit(db, owner, me) {
  if (me.id === owner.id) return;
  const { todayKST } = require('./util'); const today = todayKST();
  let changed = false;
  if (owner.today_date !== today) {
    db.prepare('UPDATE users SET today_date = ?, today_count = 0 WHERE id = ?').run(today, owner.id);
    owner.today_date = today; owner.today_count = 0; changed = true;
  }
  const exists = db.prepare('SELECT 1 FROM visits WHERE owner_id = ? AND visitor_id = ? AND visit_date = ?').get(owner.id, me.id, today);
  if (!exists) {
    db.prepare('INSERT INTO visits (owner_id, visitor_id, visit_date) VALUES (?, ?, ?)').run(owner.id, me.id, today);
    db.prepare('UPDATE users SET today_count = today_count + 1, total_count = total_count + 1 WHERE id = ?').run(owner.id);
    owner.today_count += 1; owner.total_count += 1;
  }
}
function hompyData(db, owner, tab, url, me = null) {
  const data = {};
  if (tab === 'home') {
    data.guestbook = db.prepare('SELECT body, created_at FROM guestbook WHERE owner_id = ? ORDER BY id DESC LIMIT 3').all(owner.id);
    data.diary = db.prepare('SELECT id, title, entry_date, visibility FROM diary WHERE owner_id = ? ORDER BY entry_date DESC, id DESC').all(owner.id).filter((e) => canViewDiary(db, me, owner, e.visibility || '전체')).slice(0, 3);
    data.photos = db.prepare('SELECT id, title, created_at FROM photos WHERE owner_id = ? ORDER BY id DESC LIMIT 3').all(owner.id);
    data.board = db.prepare('SELECT id, title, created_at FROM board WHERE owner_id = ? ORDER BY id DESC LIMIT 3').all(owner.id);
  }
  if (tab === 'diary') {
    data.entries = db.prepare('SELECT id, entry_date, title, body, created_at, visibility FROM diary WHERE owner_id = ? ORDER BY entry_date DESC, id DESC').all(owner.id).filter((e) => canViewDiary(db, me, owner, e.visibility || '전체')).slice(0, 20);
    const id = parseInt(url.searchParams.get('id') || '', 10);
    if (Number.isInteger(id)) {
      const row = db.prepare('SELECT * FROM diary WHERE id = ? AND owner_id = ?').get(id, owner.id) || null;
      data.detail = row && canViewDiary(db, me, owner, row.visibility || '전체') ? row : null;
      data.detailBlocked = !!(row && !canViewDiary(db, me, owner, row.visibility || '전체'));
    }
  }
  if (tab === 'photo') {
    data.entries = db.prepare('SELECT id, title, filename, mime, created_at FROM photos WHERE owner_id = ? ORDER BY id DESC LIMIT 30').all(owner.id);
    const id = parseInt(url.searchParams.get('id') || '', 10);
    if (Number.isInteger(id)) data.detail = db.prepare('SELECT * FROM photos WHERE id = ? AND owner_id = ?').get(id, owner.id) || null;
  }
  if (tab === 'board') {
    data.entries = db.prepare('SELECT id, title, body, created_at FROM board WHERE owner_id = ? ORDER BY id DESC LIMIT 20').all(owner.id);
    const id = parseInt(url.searchParams.get('id') || '', 10);
    if (Number.isInteger(id)) data.detail = db.prepare('SELECT * FROM board WHERE id = ? AND owner_id = ?').get(id, owner.id) || null;
  }
  if (tab === 'guestbook') {
    let page = parseInt(url.searchParams.get('page') || '1', 10); if (!Number.isFinite(page) || page < 1) page = 1;
    const total = db.prepare('SELECT COUNT(*) AS n FROM guestbook WHERE owner_id = ?').get(owner.id).n;
    const pages = Math.max(1, Math.ceil(total / 10)); if (page > pages) page = pages;
    data.total = total; data.page = page;
    data.entries = db.prepare(`SELECT g.id, g.body, g.created_at, g.author_id, u.username AS author_username, u.nickname AS author_nickname FROM guestbook g JOIN users u ON u.id = g.author_id WHERE g.owner_id = ? ORDER BY g.id DESC LIMIT 10 OFFSET ?`).all(owner.id, (page - 1) * 10);
  }
  return data;
}
function handleHompy(db, req, res, username, url) {
  const me = getSessionUser(db, req);
  if (!me) return redirect(res, '/');
  const owner = db.prepare('SELECT id, username, nickname, mood, mood_text, profile_text, title, created_at, today_count, total_count, today_date FROM users WHERE username = ?').get(username);
  if (!owner) return send(res, 404, views.layout('찾을 수 없음', '<main class="main-wrap"><section class="main-box"><h1>찾을 수 없습니다</h1><p><a href="/">메인으로</a></p></section></main>'));
  recordVisit(db, owner, me);
  let tab = url.searchParams.get('tab') || 'home';
  if (!views.TABS.some(([id]) => id === tab)) tab = 'home';
  const data = hompyData(db, owner, tab, url, me);
  if (tab === 'diary' && data.detailBlocked) return send(res, 403, '이 글은 볼 수 없습니다', 'text/plain; charset=utf-8');
  send(res, 200, views.hompyPage({ owner, tab, me, data, ilchon: ilchonStatus(db, me, owner) }));
}
async function handleGuestbookPost(db, req, res, username, url) {
  const me = getSessionUser(db, req); if (!me) return redirect(res, '/');
  const owner = db.prepare('SELECT id, username, nickname, mood, mood_text, profile_text, title, created_at, today_count, total_count, today_date FROM users WHERE username = ?').get(username);
  if (!owner) return send(res, 404, '찾을 수 없습니다', 'text/plain; charset=utf-8');
  const f = parseForm(await readBody(req)); const body = f.body ?? '';
  if (!body.trim() || body.length > 500) {
    recordVisit(db, owner, me);
    const data = hompyData(db, owner, 'guestbook', new URL(`http://x/?page=1`), me);
    return send(res, 200, views.hompyPage({ owner, tab: 'guestbook', me, data, error: !body.trim() ? '방명록 내용을 입력해 주세요' : '500자 이하로 입력해 주세요', ilchon: ilchonStatus(db, me, owner) }));
  }
  db.prepare('INSERT INTO guestbook (owner_id, author_id, body, created_at) VALUES (?, ?, ?, ?)').run(owner.id, me.id, body, new Date().toISOString());
  redirect(res, `/hompy/${encodeURIComponent(username)}?tab=guestbook&page=1`);
}
async function handleGuestbookDelete(db, req, res, username, idStr, url) {
  const me = getSessionUser(db, req); if (!me) return redirect(res, '/');
  await readBody(req).catch(() => {});
  const owner = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (!owner) return send(res, 404, '찾을 수 없습니다', 'text/plain; charset=utf-8');
  const id = Number(idStr); if (!Number.isInteger(id)) return send(res, 400, '잘못된 요청입니다', 'text/plain; charset=utf-8');
  const entry = db.prepare('SELECT * FROM guestbook WHERE id = ? AND owner_id = ?').get(id, owner.id);
  if (!entry) return send(res, 404, '찾을 수 없습니다', 'text/plain; charset=utf-8');
  if (me.id !== entry.author_id && me.id !== owner.id) return send(res, 403, '삭제할 수 없습니다', 'text/plain; charset=utf-8');
  db.prepare('DELETE FROM guestbook WHERE id = ?').run(id);
  let page = parseInt(url.searchParams.get('page') || '1', 10); if (!Number.isFinite(page) || page < 1) page = 1;
  redirect(res, `/hompy/${encodeURIComponent(username)}?tab=guestbook&page=${page}`);
}
function ownerCtx(db, req, res, username) {
  const me = getSessionUser(db, req); if (!me) { redirect(res, '/'); return null; }
  const owner = db.prepare(OWNER_Q).get(username);
  if (!owner) { send(res, 404, '찾을 수 없습니다', 'text/plain; charset=utf-8'); return null; }
  return { me, owner };
}
function renderTabError(db, req, res, owner, me, tab, error) {
  const data = hompyData(db, owner, tab, new URL(`http://x/?tab=${tab}`), me);
  return send(res, 200, views.hompyPage({ owner, tab, me, data, error, ilchon: ilchonStatus(db, me, owner) }));
}
function ownerOnly(ctx, res) {
  if (ctx.me.id !== ctx.owner.id) { send(res, 403, '주인만 쓸 수 있습니다', 'text/plain; charset=utf-8'); return false; }
  return true;
}
async function handleDiaryPost(db, req, res, username) {
  const ctx = ownerCtx(db, req, res, username); if (!ctx) return; if (!ownerOnly(ctx, res)) return;
  const f = parseForm(await readBody(req));
  const title = (f.title || '').trim(), body = f.body ?? '', entry_date = (f.entry_date || '').trim() || todayKST();
  let error = '';
  const visibility = f.visibility || f.range || '전체';
  if (!title || title.length > 50) error = '제목은 1~50자로 입력해 주세요';
  else if (!body.trim() || body.length > 5000) error = '본문은 1~5,000자로 입력해 주세요';
  else if (!validDate(entry_date)) error = '올바른 날짜를 입력해 주세요';
  else if (!VISIBILITIES.includes(visibility)) error = '공개 범위를 올바르게 선택해 주세요';
  if (error) return renderTabError(db, req, res, ctx.owner, ctx.me, 'diary', error);
  const r = db.prepare('INSERT INTO diary (owner_id, entry_date, title, body, visibility, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(ctx.owner.id, entry_date, title, body, visibility, new Date().toISOString());
  redirect(res, `/hompy/${encodeURIComponent(username)}?tab=diary&id=${r.lastInsertRowid}`);
}
async function handleBoardPost(db, req, res, username) {
  const ctx = ownerCtx(db, req, res, username); if (!ctx) return; if (!ownerOnly(ctx, res)) return;
  const f = parseForm(await readBody(req));
  const title = (f.title || '').trim(), body = f.body ?? '';
  let error = '';
  if (!title || title.length > 50) error = '제목은 1~50자로 입력해 주세요';
  else if (!body.trim() || body.length > 3000) error = '본문은 1~3,000자로 입력해 주세요';
  if (error) return renderTabError(db, req, res, ctx.owner, ctx.me, 'board', error);
  const r = db.prepare('INSERT INTO board (owner_id, title, body, created_at) VALUES (?, ?, ?, ?)').run(ctx.owner.id, title, body, new Date().toISOString());
  redirect(res, `/hompy/${encodeURIComponent(username)}?tab=board&id=${r.lastInsertRowid}`);
}
async function handlePhotoPost(db, req, res, username) {
  const ctx = ownerCtx(db, req, res, username); if (!ctx) return; if (!ownerOnly(ctx, res)) return;
  let buf;
  try { buf = await readBodyBuffer(req, 1048576); } catch { return renderTabError(db, req, res, ctx.owner, ctx.me, 'photo', '파일 크기는 200KB 이하로 올려 주세요'); }
  const ct = req.headers['content-type'] || '';
  const bm = ct.match(/boundary=(?:"([^"]+)"|([^;]+))/);
  const { fields, file } = parseMultipart(buf, bm ? (bm[1] || bm[2]).trim() : '');
  const title = (fields.title || '').trim();
  const err = (msg) => renderTabError(db, req, res, ctx.owner, ctx.me, 'photo', msg);
  if (!file || !file.data.length) return err('사진을 선택해 주세요');
  if (!title || title.length > 30) return err('제목은 1~30자로 입력해 주세요');
  if (file.data.length > 204800) return err('사진 파일은 200KB(204,800바이트) 이하만 올릴 수 있습니다');
  const isPng = file.data.length >= 8 && file.data[0] === 0x89 && file.data[1] === 0x50 && file.data[2] === 0x4e && file.data[3] === 0x47 && file.data[4] === 0x0d && file.data[5] === 0x0a && file.data[6] === 0x1a && file.data[7] === 0x0a;
  const isJpeg = file.data.length >= 3 && file.data[0] === 0xff && file.data[1] === 0xd8 && file.data[2] === 0xff;
  if (!isPng && !isJpeg) return err('PNG 또는 JPEG 형식의 사진만 올릴 수 있습니다');
  const ext = isPng ? 'png' : 'jpg';
  const filename = crypto.randomBytes(16).toString('hex') + '.' + ext;
  fs.writeFileSync(path.join(uploadsDir(), filename), file.data);
  const r = db.prepare('INSERT INTO photos (owner_id, title, filename, mime, created_at) VALUES (?, ?, ?, ?, ?)').run(ctx.owner.id, title, filename, isPng ? 'image/png' : 'image/jpeg', new Date().toISOString());
  redirect(res, `/hompy/${encodeURIComponent(username)}?tab=photo&id=${r.lastInsertRowid}`);
}
async function handleEntryDelete(db, req, res, username, kind, idStr) {
  const ctx = ownerCtx(db, req, res, username); if (!ctx) return;
  await readBody(req).catch(() => {});
  const id = Number(idStr); if (!Number.isInteger(id)) return send(res, 400, '잘못된 요청입니다', 'text/plain; charset=utf-8');
  const table = { diary: 'diary', photo: 'photos', board: 'board' }[kind];
  if (!table) return send(res, 404, '찾을 수 없습니다', 'text/plain; charset=utf-8');
  const entry = db.prepare(`SELECT * FROM ${table} WHERE id = ? AND owner_id = ?`).get(id, ctx.owner.id);
  if (!entry) return send(res, 404, '찾을 수 없습니다', 'text/plain; charset=utf-8');
  if (ctx.me.id !== ctx.owner.id) return send(res, 403, '삭제할 수 없습니다', 'text/plain; charset=utf-8');
  db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
  if (kind === 'photo' && /^[a-f0-9]+\.(png|jpg)$/.test(entry.filename || '')) {
    const p = path.join(uploadsDir(), entry.filename);
    if (p.startsWith(uploadsDir() + path.sep)) try { fs.unlinkSync(p); } catch {}
  }
  redirect(res, `/hompy/${encodeURIComponent(username)}?tab=${kind}`);
}
function handleUploadFile(req, res, filename) {
  if (!/^[a-f0-9]{32}\.(png|jpg)$/.test(filename)) return send(res, 404, '찾을 수 없습니다', 'text/plain; charset=utf-8');
  const dir = uploadsDir(); const p = path.join(dir, filename);
  if (!p.startsWith(dir + path.sep)) return send(res, 404, '찾을 수 없습니다', 'text/plain; charset=utf-8');
  try { return send(res, 200, fs.readFileSync(p), filename.endsWith('.png') ? 'image/png' : 'image/jpeg'); } catch { return send(res, 404, '찾을 수 없습니다', 'text/plain; charset=utf-8'); }
}
function handleIlchon(db, req, res) {
  const me = getSessionUser(db, req); if (!me) return redirect(res, '/');
  const received = db.prepare(`SELECT r.*, u.username AS requester_username, u.nickname AS requester_nickname FROM ilchon_requests r JOIN users u ON u.id = r.requester_id WHERE r.recipient_id = ? ORDER BY r.id DESC`).all(me.id);
  const sent = db.prepare(`SELECT r.*, u.username AS recipient_username, u.nickname AS recipient_nickname FROM ilchon_requests r JOIN users u ON u.id = r.recipient_id WHERE r.requester_id = ? ORDER BY r.id DESC`).all(me.id);
  const friendsRaw = db.prepare('SELECT * FROM friendships WHERE user_a = ? OR user_b = ? ORDER BY created_at DESC').all(me.id, me.id);
  const friends = friendsRaw.map((f) => {
    const otherId = f.user_a === me.id ? f.user_b : f.user_a;
    const myCall = f.user_a === me.id ? f.name_a_calls_b : f.name_b_calls_a;
    const theirCall = f.user_a === me.id ? f.name_b_calls_a : f.name_a_calls_b;
    const u = db.prepare('SELECT username, nickname FROM users WHERE id = ?').get(otherId);
    return { username: u.username, nickname: u.nickname, myCall, theirCall, created_at: f.created_at };
  });
  send(res, 200, views.ilchonPage(me, received, sent, friends));
}
async function handleIlchonRequest(db, req, res, username) {
  const me = getSessionUser(db, req); if (!me) return redirect(res, '/');
  const owner = db.prepare('SELECT id, username, nickname, mood, mood_text, profile_text, title, created_at, today_count, total_count, today_date FROM users WHERE username = ?').get(username);
  if (!owner) return send(res, 404, '찾을 수 없습니다', 'text/plain; charset=utf-8');
  const fail = (msg) => { const data = hompyData(db, owner, 'home', new URL('http://x/?tab=home'), me); return send(res, 200, views.hompyPage({ owner, tab: 'home', me, data, error: msg, ilchon: ilchonStatus(db, me, owner) })); };
  const f = parseForm(await readBody(req));
  const message = f.message ?? '';
  const nameForRecipient = (f.name_for_them || f.name_for_recipient || f.call_name || f.my_name || f.name_for_owner || '').trim();
  const nameForRequester = (f.name_for_me || f.name_for_requester || f.their_name || f.my_call_name || '').trim();
  if (me.id === owner.id) return fail('자기 자신에게는 일촌 신청을 할 수 없습니다');
  if (message.length > 100) return fail('메시지는 0~100자로 입력해 주세요');
  if ([...nameForRecipient].length < 1 || [...nameForRecipient].length > 10) return fail('내가 상대를 부를 이름은 1~10자로 입력해 주세요');
  if ([...nameForRequester].length < 1 || [...nameForRequester].length > 10) return fail('상대가 나를 부를 이름은 1~10자로 입력해 주세요');
  try {
    db.exec('BEGIN IMMEDIATE');
    if (getFriendship(db, me.id, owner.id)) { db.exec('ROLLBACK'); return fail('이미 일촌입니다'); }
    const pending = db.prepare('SELECT 1 FROM ilchon_requests WHERE (requester_id = ? AND recipient_id = ?) OR (requester_id = ? AND recipient_id = ?)').get(me.id, owner.id, owner.id, me.id);
    if (pending) { db.exec('ROLLBACK'); return fail('이미 신청이 대기 중입니다'); }
    db.prepare('INSERT INTO ilchon_requests (requester_id, recipient_id, message, name_for_recipient, name_for_requester, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(me.id, owner.id, message, nameForRecipient, nameForRequester, new Date().toISOString());
    db.exec('COMMIT');
  } catch { try { db.exec('ROLLBACK'); } catch {} return fail('이미 신청이 대기 중이거나 일촌입니다'); }
  redirect(res, `/hompy/${encodeURIComponent(username)}`);
}
async function handleIlchonDecision(db, req, res, idStr, accept) {
  const me = getSessionUser(db, req); if (!me) return redirect(res, '/');
  await readBody(req).catch(() => {});
  const id = Number(idStr); if (!Number.isInteger(id)) return send(res, 400, '잘못된 요청입니다', 'text/plain; charset=utf-8');
  try {
    db.exec('BEGIN IMMEDIATE');
    const r = db.prepare('SELECT * FROM ilchon_requests WHERE id = ?').get(id);
    if (!r) { db.exec('ROLLBACK'); return send(res, 404, '찾을 수 없습니다', 'text/plain; charset=utf-8'); }
    if (r.recipient_id !== me.id) { db.exec('ROLLBACK'); return send(res, 403, '본인이 받은 신청만 처리할 수 있습니다', 'text/plain; charset=utf-8'); }
    if (accept) {
      const [a, b] = r.requester_id < r.recipient_id ? [r.requester_id, r.recipient_id] : [r.recipient_id, r.requester_id];
      const nameA = a === r.requester_id ? r.name_for_recipient : r.name_for_requester;
      const nameB = b === r.requester_id ? r.name_for_recipient : r.name_for_requester;
      db.prepare('INSERT OR IGNORE INTO friendships (user_a, user_b, name_a_calls_b, name_b_calls_a, created_at) VALUES (?, ?, ?, ?, ?)').run(a, b, nameA, nameB, new Date().toISOString());
    }
    db.prepare('DELETE FROM ilchon_requests WHERE id = ?').run(id);
    db.exec('COMMIT');
  } catch { try { db.exec('ROLLBACK'); } catch {} return send(res, 500, '서버 오류가 발생했습니다', 'text/plain; charset=utf-8'); }
  redirect(res, '/ilchon');
}
module.exports = { renderMain, handleSignup, handleLogin, handleLogout, handleHompy, handleGuestbookPost, handleGuestbookDelete, handleDiaryPost, handleBoardPost, handlePhotoPost, handleEntryDelete, handleUploadFile, handleIlchon, handleIlchonRequest, handleIlchonDecision };
